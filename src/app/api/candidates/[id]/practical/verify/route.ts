import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getSessionFromCookies } from "@/lib/auth";
import {
  buildCompanyCandidateFilter,
  resolveCompanyScope,
} from "@/lib/company-scope";
import { Candidate } from "@/models/Candidate";
import "@/models/User";

function parseJsonObject(raw: string): Record<string, unknown> | null {
  const cleaned = raw.trim();
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(cleaned);
  const target = fenced ? fenced[1].trim() : cleaned;
  try {
    return JSON.parse(target) as Record<string, unknown>;
  } catch {
    const start = target.indexOf("{");
    const end = target.lastIndexOf("}");
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(target.slice(start, end + 1)) as Record<
          string,
          unknown
        >;
      } catch {
        return null;
      }
    }
    return null;
  }
}

function clampScore(value: unknown, fallback: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(0, Math.min(100, Math.round(num)));
}

function evaluateCodeHeuristically(params: {
  code: string;
  starterCode: string;
  language: string;
}) {
  const trimmedCode = params.code.trim();
  const starterTrimmed = params.starterCode.trim();
  const lines = trimmedCode
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("//") && !l.startsWith("#") && !l.startsWith("--"));

  const unchanged =
    starterTrimmed.length > 0 && trimmedCode === starterTrimmed;

  if (!trimmedCode || unchanged || lines.length <= 1) {
    return {
      score: 10,
      verdict: "Incomplete",
      summary:
        "No substantial implementation was added beyond the starter template.",
      strengths: ["Attempted the practical coding setup"],
      improvements: [
        "Implement the core logic before submitting",
        "Handle edge cases and return the expected output",
      ],
    };
  }

  let score = 45;
  const strengths: string[] = [];
  const improvements: string[] = [];

  if (lines.length >= 6) {
    score += 12;
    strengths.push("Structured multi-line implementation");
  }
  if (/(if|switch|try|catch|except|WHERE|CASE)/i.test(trimmedCode)) {
    score += 10;
    strengths.push("Includes conditional logic or error handling");
  } else {
    improvements.push("Add explicit validation and edge-case checks");
  }
  if (/(for|while|map|filter|reduce|GROUP BY|ORDER BY|SELECT|forEach)/i.test(trimmedCode)) {
    score += 12;
    strengths.push("Uses appropriate iteration/data transformation constructs");
  }
  if (/(return|System\.out|console\.log|print\(|SELECT)/i.test(trimmedCode)) {
    score += 10;
    strengths.push("Produces or returns output cleanly");
  } else {
    improvements.push("Ensure the function returns the expected result");
  }
  if (trimmedCode.length > starterTrimmed.length + 60) {
    score += 6;
  }
  if (!/TODO/i.test(trimmedCode)) {
    score += 5;
    strengths.push("Completed TODO sections");
  } else {
    improvements.push("Remove remaining TODO comments after finishing logic");
  }

  score = Math.max(0, Math.min(95, score));

  const verdict =
    score >= 80
      ? "Strong Coding Skill"
      : score >= 65
        ? "Good Implementation"
        : score >= 45
          ? "Average Attempt"
          : "Needs Improvement";

  if (strengths.length === 0) {
    strengths.push(`Provided a ${params.language} solution draft`);
  }
  if (improvements.length === 0) {
    improvements.push("Review time complexity and boundary cases");
  }

  return {
    score,
    verdict,
    summary: `Heuristic code review rated this ${params.language} attempt at ${score}/100 (${verdict}). Configure GEMINI_API_KEY or OPENAI_API_KEY for deep semantic AI grading.`,
    strengths,
    improvements,
  };
}

export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const session = await getSessionFromCookies();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (!mongoose.Types.ObjectId.isValid(params.id)) {
      return NextResponse.json(
        { error: "Invalid candidate ID." },
        { status: 400 }
      );
    }

    await connectToDatabase();
    const scope = await resolveCompanyScope(session);
    if (!scope || scope.portalExpired) {
      return NextResponse.json(
        {
          error: scope?.portalExpired
            ? "This interviewer portal has finished and expired."
            : "Unauthorized",
        },
        { status: scope?.portalExpired ? 403 : 401 }
      );
    }

    const candidate = await Candidate.findOne({
      _id: params.id,
      ...buildCompanyCandidateFilter(scope),
    });
    if (!candidate) {
      return NextResponse.json(
        { error: "Candidate not found." },
        { status: 404 }
      );
    }
    candidate.companyId = scope.companyObjectId;

    const body = (await req.json().catch(() => ({}))) as {
      language?: unknown;
      questionTitle?: unknown;
      questionPrompt?: unknown;
      starterCode?: unknown;
      code?: unknown;
      difficulty?: unknown;
      durationMinutes?: unknown;
      timeSpentSeconds?: unknown;
    };

    const language =
      typeof body.language === "string" && body.language.trim()
        ? body.language.trim().toLowerCase()
        : "javascript";
    const questionTitle =
      typeof body.questionTitle === "string" ? body.questionTitle.trim() : "";
    const questionPrompt =
      typeof body.questionPrompt === "string" ? body.questionPrompt.trim() : "";
    const starterCode =
      typeof body.starterCode === "string" ? body.starterCode : "";
    const code = typeof body.code === "string" ? body.code : "";
    const difficulty =
      body.difficulty === "easy" ||
      body.difficulty === "medium" ||
      body.difficulty === "hard"
        ? body.difficulty
        : "medium";
    const durationMinutes = Math.max(
      1,
      Math.min(180, Number(body.durationMinutes) || 15)
    );
    const timeSpentSeconds = Math.max(0, Number(body.timeSpentSeconds) || 0);

    if (!questionPrompt) {
      return NextResponse.json(
        { error: "Coding question prompt is required." },
        { status: 400 }
      );
    }

    const fallback = evaluateCodeHeuristically({
      code,
      starterCode,
      language,
    });

    let score = fallback.score;
    let verdict = fallback.verdict;
    let summary = fallback.summary;
    let strengths = fallback.strengths;
    let improvements = fallback.improvements;
    let confidence: "ai" | "heuristic" = "heuristic";

    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    const openAiKey = process.env.OPENAI_API_KEY?.trim();

    if (geminiKey || openAiKey) {
      const prompt = `You are a senior software engineer grading a candidate's practical coding test.
Language: ${language}
Question Title: ${questionTitle}
Problem Statement: ${questionPrompt}
Time Allocated: ${durationMinutes} minutes
Time Spent: ${Math.round(timeSpentSeconds / 60)} min ${timeSpentSeconds % 60} sec

Candidate's Submitted Code:
\`\`\`${language}
${code || "(empty submission)"}
\`\`\`

Evaluate correctness, edge cases, code quality, clarity, and efficiency.
Return STRICT JSON only:
{
  "score": 0-100,
  "verdict": "Strong Coding Skill" | "Good Implementation" | "Average Attempt" | "Needs Improvement" | "Incomplete",
  "summary": "2 concise sentences explaining the coding skill rating",
  "strengths": ["2-3 short bullet strings"],
  "improvements": ["2-3 short bullet strings"]
}`;

      try {
        let aiText = "";
        if (geminiKey) {
          const model = process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";
          const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
              model
            )}:generateContent?key=${encodeURIComponent(geminiKey)}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                contents: [{ role: "user", parts: [{ text: prompt }] }],
                generationConfig: {
                  temperature: 0.2,
                  responseMimeType: "application/json",
                },
              }),
            }
          );
          if (res.ok) {
            const data = (await res.json()) as {
              candidates?: Array<{
                content?: { parts?: Array<{ text?: string }> };
              }>;
            };
            aiText =
              data.candidates?.[0]?.content?.parts
                ?.map((p) => p.text || "")
                .join("\n") || "";
          }
        } else if (openAiKey) {
          const model = process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini";
          const res = await fetch(
            "https://api.openai.com/v1/chat/completions",
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${openAiKey}`,
              },
              body: JSON.stringify({
                model,
                temperature: 0.2,
                response_format: { type: "json_object" },
                messages: [{ role: "user", content: prompt }],
              }),
            }
          );
          if (res.ok) {
            const data = (await res.json()) as {
              choices?: Array<{ message?: { content?: string } }>;
            };
            aiText = data.choices?.[0]?.message?.content || "";
          }
        }

        const parsed = aiText ? parseJsonObject(aiText) : null;
        if (parsed) {
          score = clampScore(parsed.score, fallback.score);
          if (typeof parsed.verdict === "string" && parsed.verdict.trim()) {
            verdict = parsed.verdict.trim();
          }
          if (typeof parsed.summary === "string" && parsed.summary.trim()) {
            summary = parsed.summary.trim();
          }
          if (Array.isArray(parsed.strengths) && parsed.strengths.length > 0) {
            strengths = parsed.strengths
              .filter(
                (s): s is string => typeof s === "string" && s.trim().length > 0
              )
              .slice(0, 4);
          }
          if (
            Array.isArray(parsed.improvements) &&
            parsed.improvements.length > 0
          ) {
            improvements = parsed.improvements
              .filter(
                (s): s is string => typeof s === "string" && s.trim().length > 0
              )
              .slice(0, 4);
          }
          confidence = "ai";
        }
      } catch (aiErr) {
        console.error("Practical code AI verification fallback:", aiErr);
      }
    }

    const now = new Date();
    // Saved strictly in `practicalTest` — NEVER merged into theory `marks`!
    candidate.practicalTest = {
      completed: true,
      language,
      questionTitle: questionTitle || "Practical Coding Challenge",
      questionPrompt,
      starterCode,
      code,
      difficulty,
      durationMinutes,
      timeSpentSeconds,
      score,
      verdict,
      summary,
      strengths,
      improvements,
      confidence,
      generatedAt: candidate.practicalTest?.generatedAt || now,
      completedAt: now,
    };
    candidate.markModified("practicalTest");
    await candidate.save();

    return NextResponse.json({
      practicalTest: candidate.practicalTest,
    });
  } catch (error) {
    console.error("Verify practical code error:", error);
    return NextResponse.json(
      { error: "Failed to verify practical code." },
      { status: 500 }
    );
  }
}
