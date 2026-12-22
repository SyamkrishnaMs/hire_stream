import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getSessionFromCookies } from "@/lib/auth";
import {
  buildCompanyCandidateFilter,
  resolveCompanyScope,
} from "@/lib/company-scope";
import {
  getFileExtForLanguage,
  getLocalPracticalChallenge,
  inferLanguageForCategory,
  type PracticalChallengeItem,
} from "@/lib/practical-challenges";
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

    const body = (await req.json().catch(() => ({}))) as {
      category?: unknown;
      language?: unknown;
      difficulty?: unknown;
    };

    const category =
      typeof body.category === "string" && body.category.trim()
        ? body.category.trim()
        : candidate.techStack || candidate.course || candidate.position || "General";

    const language =
      typeof body.language === "string" && body.language.trim()
        ? body.language.trim().toLowerCase()
        : inferLanguageForCategory(category);

    const requestedDifficulty =
      body.difficulty === "easy" ||
      body.difficulty === "medium" ||
      body.difficulty === "hard"
        ? body.difficulty
        : "medium";

    let challenge: PracticalChallengeItem = getLocalPracticalChallenge({
      category,
      language,
    });
    let confidence: "ai" | "catalog" = "catalog";

    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    const openAiKey = process.env.OPENAI_API_KEY?.trim();

    if (geminiKey || openAiKey) {
      const prompt = `You are a senior technical interviewer designing a live practical coding task.
Candidate category/stack: "${category}"
Sub-technologies: ${(candidate.subTechnologies || []).join(", ") || "General"}
Preferred language: "${language}"
Difficulty: "${requestedDifficulty}"
Position: "${candidate.position || category}"

Create ONE clear, practical, realistic coding task solvable in 10-25 minutes inside a code editor (no external libraries or network calls required).

Return STRICT JSON only:
{
  "title": "Short 4-8 word problem title",
  "prompt": "Clear problem statement with input/output expectations and edge cases (2-5 lines)",
  "language": "${language}",
  "fileName": "solution.${getFileExtForLanguage(language)}",
  "difficulty": "${requestedDifficulty}",
  "starterCode": "Minimal clean starter code template with TODO comments",
  "expectedPoints": ["3-4 concise evaluation criteria strings"]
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
                  temperature: 0.45,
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
                temperature: 0.45,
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
        if (
          parsed &&
          typeof parsed.title === "string" &&
          parsed.title.trim() &&
          typeof parsed.prompt === "string" &&
          parsed.prompt.trim()
        ) {
          const ext = getFileExtForLanguage(language);
          challenge = {
            title: parsed.title.trim(),
            prompt: parsed.prompt.trim(),
            language,
            fileName:
              typeof parsed.fileName === "string" && parsed.fileName.trim()
                ? parsed.fileName.trim()
                : `solution.${ext}`,
            starterCode:
              typeof parsed.starterCode === "string" &&
              parsed.starterCode.trim()
                ? parsed.starterCode
                : challenge.starterCode,
            difficulty:
              parsed.difficulty === "easy" ||
              parsed.difficulty === "medium" ||
              parsed.difficulty === "hard"
                ? parsed.difficulty
                : requestedDifficulty,
            expectedPoints: Array.isArray(parsed.expectedPoints)
              ? parsed.expectedPoints
                  .filter(
                    (s): s is string =>
                      typeof s === "string" && s.trim().length > 0
                  )
                  .slice(0, 5)
              : challenge.expectedPoints,
          };
          confidence = "ai";
        }
      } catch (aiErr) {
        console.error("Practical question AI generation fallback:", aiErr);
      }
    }

    return NextResponse.json({
      challenge,
      confidence,
    });
  } catch (error) {
    console.error("Generate practical question error:", error);
    return NextResponse.json(
      { error: "Failed to generate practical coding question." },
      { status: 500 }
    );
  }
}
