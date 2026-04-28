import { NextResponse } from "next/server";
import { getRounds, isTeacherPassword, replaceRounds } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = request.headers.get("x-teacher-password");
  if (!isTeacherPassword(auth)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  try {
    const rounds = await getRounds();
    return NextResponse.json({ rounds });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unable to load rounds." },
      { status: 500 },
    );
  }
}

export async function PUT(request: Request) {
  const auth = request.headers.get("x-teacher-password");
  if (!isTeacherPassword(auth)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  try {
    const body = (await request.json()) as { rounds?: unknown };
    const rounds = await replaceRounds(Array.isArray(body.rounds) ? body.rounds : []);
    return NextResponse.json({ rounds });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unable to save rounds." },
      { status: 400 },
    );
  }
}
