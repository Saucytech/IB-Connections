import { NextResponse } from "next/server";
import { isTeacherPassword } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { password?: string };

  if (!isTeacherPassword(body.password ?? null)) {
    return NextResponse.json({ ok: false, error: "Invalid password." }, { status: 401 });
  }

  return NextResponse.json({ ok: true });
}
