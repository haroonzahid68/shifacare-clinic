import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { cancelAppointmentByDoctor } from "@/lib/db";

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user || user.role !== "DOCTOR" || !user.doctorName) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { appointmentId } = await req.json();
    const result = await cancelAppointmentByDoctor({
      appointmentId: Number(appointmentId),
      doctorName: user.doctorName,
    });
    if (!result.ok) {
      return NextResponse.json(result, { status: 400 });
    }
    return NextResponse.json({ ok: true, appointment: result.appointment });
  } catch (err) {
    console.error("Doctor cancel error:", err);
    return NextResponse.json({ error: "Failed to cancel appointment." }, { status: 500 });
  }
}
