import { connection } from "next/server";
import { NextResponse } from "next/server";
import { getLandingPublicStatus } from "@/lib/landing/public-status";

export async function GET() {
  await connection();
  const status = await getLandingPublicStatus();

  return NextResponse.json(status, {
    headers: {
      "Cache-Control": "no-store, max-age=0",
    },
  });
}
