import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getAvailableSlots } from "@/lib/db";

export async function GET(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const doctor = req.nextUrl.searchParams.get("doctor") || "Dr. Nadia Rehman";
  const date = req.nextUrl.searchParams.get("date") || "2026-12-16";

  try {
    const result = await getAvailableSlots(doctor, date);
    return NextResponse.json(result);
  } catch (err) {
    console.error("Slots error:", err);
    return NextResponse.json({ error: "Failed to fetch slots" }, { status: 500 });
  }
}
