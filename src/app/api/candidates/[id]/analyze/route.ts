import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectToDatabase } from "@/lib/mongodb";
import { getSessionFromCookies } from "@/lib/auth";
import { Candidate, type EvaluationMode } from "@/models/Candidate";
import "@/models/User";
import {
  buildCompanyCandidateFilter,
  resolveCompanyScope,
} from "@/lib/company-scope";

function parseJsonObject(raw: string): Record<string, unknown> | null {
  const cleaned = raw.trim();
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(cleaned);
  const candidate = fenced ? fenced[1].trim() : cleaned;
  try {
    return JSON.parse(candidate) as Record<string, unknown>;
  } catch {
    const start = candidate.indexOf("{");
    const end = candidate.lastIndexOf("}");
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(candidate.slice(start, end + 1)) as Record<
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

    const companyName =
      scope.companyName ||
      candidate.companyName ||
      process.env.COMPANY_NAME ||
      "TalentBridge Technologies";

    const body = (await req.json().catch(() => ({}))) as {
      mode?: unknown;
      notes?: unknown;
    };
    const mode: EvaluationMode = body.mode === "voice" ? "voice" : "ai";
    const extraNotes = typeof body.notes === "string" ? body.notes.trim() : "";

    const responses = candidate.questionResponses || [];
    const answered = responses.filter((r) => r.answer !== "skipped");
    const accepted = responses.filter((r) => r.accepted || r.answer === "yes");
    const acceptanceRate =
      answered.length > 0
        ? Math.round((accepted.length / answered.length) * 100)
        : 70;

    // Group performance per sub-technology
    const subTechStats = new Map<string, { yes: number; total: number }>();
    for (const r of answered) {
      const key = r.subTech || "General";
      const prev = subTechStats.get(key) || { yes: 0, total: 0 };
      subTechStats.set(key, {
        yes: prev.yes + (r.accepted || r.answer === "yes" ? 1 : 0),
        total: prev.total + 1,
      });
    }

    const strongAreas: string[] = [];
    const weakAreas: string[] = [];
    for (const [tech, stat] of Array.from(subTechStats.entries())) {
      const pct = Math.round((stat.yes / stat.total) * 100);
      if (pct >= 65) {
        strongAreas.push(`${tech} (${stat.yes}/${stat.total} accepted)`);
      } else {
        weakAreas.push(`${tech} (${stat.yes}/${stat.total} accepted)`);
      }
    }

    const defaultTechnical = clampScore(acceptanceRate, 70);
    const defaultComm = clampScore(
      accepted.length > 0 ? Math.min(95, acceptanceRate + 5) : 72,
      72
    );
    const defaultProblemSolving = clampScore(
      answered.length > 0 ? Math.max(40, acceptanceRate - 2) : 70,
      70
    );

    let summary = `${candidate.fullName} was evaluated for ${companyName} in ${
      candidate.techStack || candidate.course || candidate.position || "General"
    }. ${
      answered.length > 0
        ? `Accepted ${accepted.length} of ${answered.length} answered questions (${acceptanceRate}%).`
        : "No individual questions have been marked yet."
    }`;
    let strengths =
      strongAreas.length > 0
        ? strongAreas
        : [
            candidate.qualification
              ? `Academic background: ${candidate.qualification}`
              : "Completed initial onboarding profile",
            candidate.course
              ? `Focused on ${candidate.course}`
              : "Ready for further technical rounds",
          ];
    let improvements =
      weakAreas.length > 0
        ? weakAreas
        : [
            answered.length === 0
              ? "Complete the question-by-question Voice or AI evaluation for deeper scoring"
              : "Explore deeper production edge-cases and system design scenarios",
          ];
    let recommendation =
      acceptanceRate >= 75
        ? `Recommended to shortlist for ${companyName}'s next round or offer review.`
        : acceptanceRate >= 50
          ? `Moderate fit for ${companyName}; consider a focused technical follow-up.`
          : `Needs further preparation before advancing at ${companyName}.`;
    let suggestedTechnical = defaultTechnical;
    let suggestedCommunication = defaultComm;
    let suggestedProblemSolving = defaultProblemSolving;
    let confidence: "ai" | "heuristic" = "heuristic";

    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    const openAiKey = process.env.OPENAI_API_KEY?.trim();

    if (geminiKey || openAiKey) {
      const prompt = `You are a hiring evaluation analyst for ${companyName}.
Analyze this candidate's mock interview and return STRICT JSON only:
Candidate: ${candidate.fullName}
Course: ${candidate.course || "N/A"}
Qualification: ${candidate.qualification || "N/A"}
Tech Stack: ${candidate.techStack || "N/A"}
Sub-Technologies: ${(candidate.subTechnologies || []).join(", ") || "N/A"}
Company Name (MUST mention naturally in summary and recommendation): ${companyName}
Evaluation Mode: ${mode}
Interviewer Notes: ${extraNotes || "None"}
Logged Question Responses:
${
  responses.length > 0
    ? responses
        .map(
          (r) =>
            `- [${r.subTech}] Q: ${r.question} | Answer: ${r.answer.toUpperCase()} (Accepted: ${r.accepted})${r.note ? ` | Note: ${r.note}` : ""}${r.transcript ? ` | Transcript: ${r.transcript}` : ""}`
        )
        .join("\n")
    : "None recorded yet"
}

Return JSON schema:
{
  "summary": "2 concise sentences mentioning ${companyName}",
  "strengths": ["2-3 short bullet strings"],
  "improvements": ["2-3 short bullet strings"],
  "recommendation": "1 clear hiring recommendation sentence for ${companyName}",
  "technical": 0-100,
  "communication": 0-100,
  "problemSolving": 0-100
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
          if (typeof parsed.summary === "string" && parsed.summary.trim()) {
            summary = parsed.summary.trim();
          }
          if (Array.isArray(parsed.strengths) && parsed.strengths.length > 0) {
            strengths = parsed.strengths
              .filter((s): s is string => typeof s === "string" && s.trim().length > 0)
              .slice(0, 5);
          }
          if (
            Array.isArray(parsed.improvements) &&
            parsed.improvements.length > 0
          ) {
            improvements = parsed.improvements
              .filter((s): s is string => typeof s === "string" && s.trim().length > 0)
              .slice(0, 5);
          }
          if (
            typeof parsed.recommendation === "string" &&
            parsed.recommendation.trim()
          ) {
            recommendation = parsed.recommendation.trim();
          }
          suggestedTechnical = clampScore(parsed.technical, defaultTechnical);
          suggestedCommunication = clampScore(
            parsed.communication,
            defaultComm
          );
          suggestedProblemSolving = clampScore(
            parsed.problemSolving,
            defaultProblemSolving
          );
          confidence = "ai";
        }
      } catch (aiError) {
        console.error("AI evaluation analysis fallback:", aiError);
      }
    }

    const aiAnalysis = {
      companyName,
      mode,
      summary,
      strengths,
      improvements,
      recommendation,
      confidence,
      analyzedAt: new Date(),
    };

    candidate.companyName = companyName;
    candidate.evaluationMode = mode;
    candidate.aiAnalysis = aiAnalysis;
    await candidate.save();

    return NextResponse.json({
      analysis: aiAnalysis,
      suggestedMarks: {
        technical: suggestedTechnical,
        communication: suggestedCommunication,
        problemSolving: suggestedProblemSolving,
        feedback: `${summary}\n\nRecommendation: ${recommendation}`,
      },
      companyName,
    });
  } catch (error) {
    console.error("Analyze candidate error:", error);
    return NextResponse.json(
      { error: "Failed to run AI evaluation analysis." },
      { status: 500 }
    );
  }
}
