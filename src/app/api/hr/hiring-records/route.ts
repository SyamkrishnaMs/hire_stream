import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getSessionFromCookies } from "@/lib/auth";
import {
  buildCompanyCandidateFilter,
  resolveCompanyScope,
} from "@/lib/company-scope";
import { syncHiringRecord } from "@/lib/hiring-records";
import { formatInterviewDateLabel } from "@/lib/interview-grouping";
import { Candidate } from "@/models/Candidate";
import { HiringRecord } from "@/models/HiringRecord";
import "@/models/User";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await getSessionFromCookies("hr");
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectToDatabase();
    const scope = await resolveCompanyScope(session);
    if (!scope) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const dateFilter = req.nextUrl.searchParams.get("date")?.trim() || "";

    // Backfill any existing selected/offered candidates into HiringRecord strictly for this companyId
    const outcomeCandidates = await Candidate.find({
      ...buildCompanyCandidateFilter(scope),
      status: { $in: ["shortlisted", "offered"] },
    }).populate("marks.evaluatedBy", "name email phone livePhoto portalCode");

    await Promise.all(
      outcomeCandidates.map((c) => syncHiringRecord(c, scope.companyObjectId))
    );

    const query: Record<string, unknown> = {
      companyId: scope.companyObjectId,
      status: { $in: ["shortlisted", "offered"] },
    };
    if (dateFilter && /^\d{4}-\d{2}-\d{2}$/.test(dateFilter)) {
      query.dateKey = dateFilter;
    }

    const records = await HiringRecord.find(query)
      .sort({ dateKey: -1, recordedAt: -1 })
      .lean();

    // Group records date-wise
    const dateMap = new Map<
      string,
      {
        dateKey: string;
        dateLabel: string;
        selectedCount: number;
        offeredCount: number;
        records: typeof records;
      }
    >();

    let totalSelected = 0;
    let totalOffered = 0;

    for (const rec of records) {
      if (rec.status === "shortlisted") totalSelected += 1;
      else if (rec.status === "offered") totalOffered += 1;

      const existing = dateMap.get(rec.dateKey);
      if (existing) {
        existing.records.push(rec);
        if (rec.status === "shortlisted") existing.selectedCount += 1;
        else existing.offeredCount += 1;
      } else {
        dateMap.set(rec.dateKey, {
          dateKey: rec.dateKey,
          dateLabel: formatInterviewDateLabel(rec.dateKey),
          selectedCount: rec.status === "shortlisted" ? 1 : 0,
          offeredCount: rec.status === "offered" ? 1 : 0,
          records: [rec],
        });
      }
    }

    const dates = Array.from(dateMap.values()).sort((a, b) =>
      b.dateKey.localeCompare(a.dateKey)
    );

    return NextResponse.json({
      totalRecords: records.length,
      totalSelected,
      totalOffered,
      dates,
    });
  } catch (error) {
    console.error("List hiring records error:", error);
    return NextResponse.json(
      { error: "Failed to load selected and offered records." },
      { status: 500 }
    );
  }
}
