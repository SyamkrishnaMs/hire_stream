import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { getSessionFromCookies } from "@/lib/auth";
import { User } from "@/models/User";

export async function GET() {
  try {
    const session = await getSessionFromCookies();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectToDatabase();
    const user = await User.findById(session.userId).select(
      "name email phone role companyId department companyName companyLogo registrationNumber companyLocation createdAt"
    );

    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 401 });
    }

    return NextResponse.json({
      user: {
        userId: String(user._id),
        companyId: user.companyId ? String(user.companyId) : String(user._id),
        name: user.name,
        email: user.email,
        phone: user.phone || "",
        role: user.role,
        department: user.department,
        companyName: user.companyName || "",
        companyLogo: user.companyLogo || "",
        registrationNumber: user.registrationNumber || "",
        companyLocation: user.companyLocation || null,
      },
    });
  } catch (error) {
    console.error("Session check error:", error);
    return NextResponse.json(
      { error: "Failed to verify session." },
      { status: 500 }
    );
  }
}
