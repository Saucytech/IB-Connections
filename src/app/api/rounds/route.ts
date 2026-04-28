import { NextResponse } from "next/server";
import { getRounds } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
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
