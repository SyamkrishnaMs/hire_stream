import { NextRequest, NextResponse } from "next/server";
import { getSessionFromCookies } from "@/lib/auth";
import { connectToDatabase } from "@/lib/mongodb";
import { User } from "@/models/User";
import {
  categorizeTechStackWithAI,
  getLocalCategorizedStack,
  TECH_STACK_PRESETS,
} from "@/lib/tech-stacks";

export async function GET() {
  const session = await getSessionFromCookies();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  return NextResponse.json({ presets: TECH_STACK_PRESETS });
}

export async function POST(req: NextRequest) {
  try {
    const session = await getSessionFromCookies();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await req.json()) as {
      techStack?: unknown;
      course?: unknown;
      position?: unknown;
      useAI?: unknown;
    };

    const techStack =
      typeof body.techStack === "string" ? body.techStack.trim() : "";
    const course = typeof body.course === "string" ? body.course.trim() : "";
    const position =
      typeof body.position === "string" ? body.position.trim() : "";
    const useAI = body.useAI !== false;

    if (!techStack && !course) {
      return NextResponse.json(
        { error: "Please provide a tech stack or course to categorize." },
        { status: 400 }
      );
    }

    if (!useAI) {
      return NextResponse.json(getLocalCategorizedStack(techStack || course));
    }

    await connectToDatabase();
    const user = await User.findById(session.userId)
      .select("companyName createdByHr")
      .lean();
    let companyName = user?.companyName || "";
    if (!companyName && user?.createdByHr) {
      const hrUser = await User.findById(user.createdByHr)
        .select("companyName")
        .lean();
      companyName = hrUser?.companyName || "";
    }

    const result = await categorizeTechStackWithAI({
      techStack: techStack || course,
      course,
      position,
      companyName,
    });

    return NextResponse.json({
      ...result,
      companyName,
    });
  } catch (error) {
    console.error("Categorize tech stack error:", error);
    return NextResponse.json(
      { error: "Failed to categorize tech stack and load questions." },
      { status: 500 }
    );
  }
}
