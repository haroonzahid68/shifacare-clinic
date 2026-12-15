import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { resetDemoData } from "@/lib/db";

export async function POST() {
  const user = await getSessionUser();
  if (!user || user.role !== "RECEPTION") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    await resetDemoData();
    return NextResponse.json({ ok: true, message: "Demo data reset to initial state." });
  } catch (err) {
    console.error("Reset error:", err);
    return NextResponse.json({ error: "Failed to reset demo data." }, { status: 500 });
  }
}
