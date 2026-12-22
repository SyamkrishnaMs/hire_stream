import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getSessionFromCookies } from "@/lib/auth";
import {
  buildCompanyUserFilter,
  resolveCompanyScope,
} from "@/lib/company-scope";
import { User } from "@/models/User";

export async function PATCH(req: NextRequest) {
  try {
    const session = await getSessionFromCookies("hr");
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await req.json().catch(() => ({}))) as { phone?: unknown };
    const phone = typeof body.phone === "string" ? body.phone.trim() : "";
    const digits = phone.replace(/\D/g, "");

    if (!phone || digits.length < 8) {
      return NextResponse.json(
        {
          error:
            "Please enter a valid WhatsApp phone number (include country code, at least 8 digits).",
        },
        { status: 400 }
      );
    }

    await connectToDatabase();
    const scope = await resolveCompanyScope(session);
    if (!scope) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const updated = await User.findOneAndUpdate(
      {
        _id: scope.userId,
        role: "hr",
        ...buildCompanyUserFilter(scope),
      },
      { $set: { phone } },
      { new: true }
    )
      .select("name email phone companyName")
      .lean();

    if (!updated) {
      return NextResponse.json({ error: "Account not found." }, { status: 404 });
    }

    return NextResponse.json({
      message: "HR WhatsApp number saved.",
      phone: updated.phone || "",
      user: {
        userId: String(updated._id),
        name: updated.name,
        email: updated.email,
        phone: updated.phone || "",
        companyName: updated.companyName || "",
      },
    });
  } catch (error) {
    console.error("Update HR profile error:", error);
    return NextResponse.json(
      { error: "Failed to update HR WhatsApp number." },
      { status: 500 }
    );
  }
}
