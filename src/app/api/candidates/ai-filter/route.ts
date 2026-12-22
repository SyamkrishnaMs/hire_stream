import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getSessionFromCookies } from "@/lib/auth";
import {
  buildCompanyCandidateFilter,
  resolveCompanyScope,
} from "@/lib/company-scope";
import { Candidate, type ICandidate } from "@/models/Candidate";
import "@/models/User";

export type AiVerdict = "strong_hire" | "shortlist" | "maybe" | "reject";

export interface AiCandidateRanking {
  candidateId: string;
  fitScore: number;
  verdict: AiVerdict;
  reason: string;
}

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

function computeHeuristicRanking(candidate: ICandidate): AiCandidateRanking {
  const responses = candidate.questionResponses || [];
  const answered = responses.filter((r) => r.answer !== "skipped");
  const accepted = responses.filter((r) => r.accepted || r.answer === "yes");
  const questionRate =
    answered.length > 0
      ? Math.round((accepted.length / answered.length) * 100)
      : null;

  const hasMarks = typeof candidate.marks?.totalScore === "number";
  const totalScore = hasMarks ? candidate.marks!.totalScore : null;
  const technical = hasMarks ? candidate.marks!.technical : null;
  const communication = hasMarks ? candidate.marks!.communication : null;
  const problemSolving = hasMarks ? candidate.marks!.problemSolving : null;

  let fitScore = 0;
  if (totalScore !== null && questionRate !== null) {
    fitScore = Math.round(totalScore * 0.7 + questionRate * 0.3);
  } else if (totalScore !== null) {
    fitScore = totalScore;
  } else if (questionRate !== null) {
    fitScore = questionRate;
  } else {
    fitScore = 50;
  }

  // Slight boost if technical & problem solving are consistently strong
  if (
    technical !== null &&
    problemSolving !== null &&
    technical >= 75 &&
    problemSolving >= 75
  ) {
    fitScore = Math.min(100, fitScore + 4);
  }

  // Determine verdict
  let verdict: AiVerdict;
  if (fitScore >= 78 && (hasMarks || answered.length >= 2)) {
    verdict = "strong_hire";
  } else if (fitScore >= 62 && (hasMarks || answered.length >= 1)) {
    verdict = "shortlist";
  } else if (fitScore >= 45 || (!hasMarks && answered.length === 0)) {
    verdict = "maybe";
  } else {
    verdict = "reject";
  }

  const reasons: string[] = [];
  if (totalScore !== null) {
    reasons.push(
      `Overall score ${totalScore}% (Tech ${technical ?? "-"}, Comm ${communication ?? "-"}, PS ${problemSolving ?? "-"})`
    );
  }
  if (answered.length > 0) {
    reasons.push(
      `answered ${accepted.length}/${answered.length} questions positively`
    );
  }
  if (reasons.length === 0) {
    reasons.push("Not yet scored — complete interview evaluation to rank");
  }

  return {
    candidateId: String(candidate._id),
    fitScore,
    verdict,
    reason: `${reasons.join(" • ")}.`,
  };
}

export async function POST(req: NextRequest) {
  try {
    const session = await getSessionFromCookies("hr");
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await req.json().catch(() => ({}))) as {
      candidateIds?: unknown;
      category?: unknown;
    };

    const rawIds = Array.isArray(body.candidateIds) ? body.candidateIds : [];
    const validIds = rawIds.filter(
      (id): id is string =>
        typeof id === "string" && mongoose.Types.ObjectId.isValid(id)
    );
    const category =
      typeof body.category === "string" && body.category.trim()
        ? body.category.trim()
        : "this category";

    if (validIds.length === 0) {
      return NextResponse.json(
        { error: "No valid candidates provided for AI filtering." },
        { status: 400 }
      );
    }

    await connectToDatabase();
    const scope = await resolveCompanyScope(session);
    if (!scope) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const authorized = await Candidate.find({
      _id: { $in: validIds },
      ...buildCompanyCandidateFilter(scope),
    });

    if (authorized.length === 0) {
      return NextResponse.json(
        { error: "No authorized candidates found." },
        { status: 404 }
      );
    }

    // Build baseline heuristic rankings first
    const heuristicRankings = authorized
      .map(computeHeuristicRanking)
      .sort((a, b) => b.fitScore - a.fitScore);

    let rankings: AiCandidateRanking[] = heuristicRankings;
    let recommendedIds: string[] = heuristicRankings
      .filter((r) => r.verdict === "strong_hire" || r.verdict === "shortlist")
      .map((r) => r.candidateId);

    // If everyone fell just under shortlist threshold, surface the single highest-scoring evaluated candidate (if >= 55)
    if (recommendedIds.length === 0) {
      const top = heuristicRankings[0];
      if (top && top.fitScore >= 55) {
        recommendedIds = [top.candidateId];
      }
    }

    let provider: "gemini" | "openai" | "heuristic" = "heuristic";
    const companyName = scope.companyName || "your company";
    let summary =
      recommendedIds.length > 0
        ? `AI highlighted ${recommendedIds.length} strong candidate${
            recommendedIds.length === 1 ? "" : "s"
          } in ${category} based on evaluation marks and interview question acceptance rate.`
        : `No candidates in ${category} clearly crossed the shortlist threshold yet. Review scores below or complete pending evaluations.`;

    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    const openAiKey = process.env.OPENAI_API_KEY?.trim();

    if (geminiKey || openAiKey) {
      const candidateSummaries = authorized.map((c) => {
        const responses = c.questionResponses || [];
        const answered = responses.filter((r) => r.answer !== "skipped");
        const yesCount = responses.filter(
          (r) => r.accepted || r.answer === "yes"
        ).length;
        return {
          id: String(c._id),
          name: c.fullName,
          status: c.status,
          qualification: c.qualification || "",
          marks: c.marks
            ? {
                technical: c.marks.technical,
                communication: c.marks.communication,
                problemSolving: c.marks.problemSolving,
                totalScore: c.marks.totalScore,
                feedback: c.marks.feedback || "",
              }
            : null,
          questionsPositive: yesCount,
          questionsAnswered: answered.length,
          existingAiRecommendation: c.aiAnalysis?.recommendation || "",
        };
      });

      const prompt = `You are an AI hiring strategist for ${companyName}.
Evaluate and rank the following candidates for category "${category}". Identify the GOOD candidates worth selecting or sending an offer to.

Candidates JSON:
${JSON.stringify(candidateSummaries, null, 2)}

Return STRICT JSON only matching this schema:
{
  "summary": "1-2 concise sentences summarizing who stands out in ${category} for ${companyName}",
  "recommendedIds": ["id1", "id2"],
  "rankings": [
    {
      "candidateId": "id",
      "fitScore": 0-100,
      "verdict": "strong_hire" | "shortlist" | "maybe" | "reject",
      "reason": "1 crisp reason sentence"
    }
  ]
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
            provider = "gemini";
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
            provider = "openai";
          }
        }

        const parsed = aiText ? parseJsonObject(aiText) : null;
        if (parsed && Array.isArray(parsed.rankings)) {
          const allowedIdSet = new Set(authorized.map((c) => String(c._id)));
          const parsedRankings: AiCandidateRanking[] = [];
          for (const item of parsed.rankings) {
            if (!item || typeof item !== "object") continue;
            const r = item as Record<string, unknown>;
            const cid =
              typeof r.candidateId === "string" ? r.candidateId.trim() : "";
            if (!allowedIdSet.has(cid)) continue;
            const scoreNum = Number(r.fitScore);
            const fitScore = Number.isFinite(scoreNum)
              ? Math.max(0, Math.min(100, Math.round(scoreNum)))
              : 50;
            const verdict: AiVerdict =
              r.verdict === "strong_hire" ||
              r.verdict === "shortlist" ||
              r.verdict === "maybe" ||
              r.verdict === "reject"
                ? r.verdict
                : fitScore >= 75
                  ? "strong_hire"
                  : fitScore >= 60
                    ? "shortlist"
                    : fitScore >= 45
                      ? "maybe"
                      : "reject";
            const reason =
              typeof r.reason === "string" && r.reason.trim()
                ? r.reason.trim()
                : "Evaluated by AI based on interview performance.";
            parsedRankings.push({ candidateId: cid, fitScore, verdict, reason });
          }

          if (parsedRankings.length > 0) {
            // Merge any candidates AI skipped using heuristic fallback
            const covered = new Set(parsedRankings.map((r) => r.candidateId));
            for (const h of heuristicRankings) {
              if (!covered.has(h.candidateId)) parsedRankings.push(h);
            }
            rankings = parsedRankings.sort((a, b) => b.fitScore - a.fitScore);

            if (Array.isArray(parsed.recommendedIds)) {
              const filtered = parsed.recommendedIds
                .filter(
                  (id): id is string =>
                    typeof id === "string" && allowedIdSet.has(id)
                );
              recommendedIds =
                filtered.length > 0
                  ? filtered
                  : rankings
                      .filter(
                        (r) =>
                          r.verdict === "strong_hire" ||
                          r.verdict === "shortlist"
                      )
                      .map((r) => r.candidateId);
            }
            if (typeof parsed.summary === "string" && parsed.summary.trim()) {
              summary = parsed.summary.trim();
            }
          } else {
            provider = "heuristic";
          }
        } else {
          provider = "heuristic";
        }
      } catch (aiError) {
        console.error("AI batch filter fallback:", aiError);
        provider = "heuristic";
      }
    }

    return NextResponse.json({
      recommendedIds,
      rankings,
      summary,
      provider,
      confidence: provider === "heuristic" ? "heuristic" : "ai",
    });
  } catch (error) {
    console.error("AI filter error:", error);
    return NextResponse.json(
      { error: "Failed to run AI candidate filter." },
      { status: 500 }
    );
  }
}
