import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getSessionFromCookies } from "@/lib/auth";
import {
  buildCompanyCandidateFilter,
  buildCompanyUserFilter,
  resolveCompanyScope,
} from "@/lib/company-scope";
import { Candidate } from "@/models/Candidate";
import { HiringRecord } from "@/models/HiringRecord";
import { User } from "@/models/User";

/**
 * Deletes an interviewer portal account owned by the logged-in HR Manager so
 * its email can be immediately reused for a new portal.
 *
 * Before deleting the User doc, the interviewer's snapshot (name, email, phone,
 * photo, portalCode) is permanently stamped onto all evaluated candidates and
 * HiringRecord documents belonging to this company.
 */
export async function DELETE(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const session = await getSessionFromCookies("hr");
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (!mongoose.Types.ObjectId.isValid(params.id)) {
      return NextResponse.json(
        { error: "Invalid portal ID." },
        { status: 400 }
      );
    }

    await connectToDatabase();
    const scope = await resolveCompanyScope(session);
    if (!scope) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const portal = await User.findOne({
      _id: params.id,
      role: "interviewer",
      ...buildCompanyUserFilter(scope),
    })
      .select("name email phone livePhoto portalCode")
      .lean();

    if (!portal) {
      return NextResponse.json(
        { error: "Interviewer portal not found or access denied." },
        { status: 404 }
      );
    }

    const snapshot = {
      id: String(portal._id),
      name: portal.name || "Interviewer",
      email: portal.email || "",
      phone: portal.phone || "",
      photo: portal.livePhoto || "",
      portalCode: portal.portalCode || "",
    };

    // Preserve interviewer details on all evaluated candidates & hiring records
    // before removing the User doc to free up the email for reuse.
    await Promise.all([
      Candidate.updateMany(
        {
          ...buildCompanyCandidateFilter(scope),
          "marks.evaluatedBy": portal._id,
        },
        { $set: { "marks.evaluatorSnapshot": snapshot } }
      ),
      HiringRecord.updateMany(
        {
          companyId: scope.companyObjectId,
          "interviewer.id": String(portal._id),
        },
        { $set: { interviewer: snapshot } }
      ),
    ]);

    const deleted = await User.findOneAndDelete({
      _id: portal._id,
      role: "interviewer",
      ...buildCompanyUserFilter(scope),
    }).lean();

    if (!deleted) {
      return NextResponse.json(
        { error: "Interviewer portal not found or already deleted." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      ok: true,
      deletedId: String(deleted._id),
      reusableEmail: deleted.email,
      message: `Portal deleted. ${deleted.email} can now be reused to create a new portal, and all past candidate records remain saved.`,
    });
  } catch (error) {
    console.error("Delete interviewer portal error:", error);
    return NextResponse.json(
      { error: "Failed to delete interviewer portal." },
      { status: 500 }
    );
  }
}
