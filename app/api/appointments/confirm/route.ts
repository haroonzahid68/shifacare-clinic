import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { cancelAppointment, createAppointment, rescheduleAppointment } from "@/lib/db";
import { formatFullDateTime } from "@/lib/clinic";

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user || user.role !== "PATIENT") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const { action, appointmentId, doctorName, newStartTime, reason } = body;

    if (action === "BOOK") {
      const result = await createAppointment({
        patientEmail: user.email,
        patientName: user.name,
        doctorName,
        startTime: newStartTime,
        reason,
      });
      if (!result.ok) {
        return NextResponse.json(result, { status: result.conflict ? 409 : 400 });
      }
      return NextResponse.json({
        ok: true,
        message: `Booked! Your appointment with ${result.appointment.doctor_name} is confirmed for ${formatFullDateTime(result.appointment.start_time)}.`,
        appointment: result.appointment,
      });
    }

    if (action === "RESCHEDULE") {
      const result = await rescheduleAppointment({
        appointmentId: Number(appointmentId),
        patientEmail: user.email,
        newStartTime,
      });
      if (!result.ok) {
        return NextResponse.json(result, { status: result.conflict ? 409 : 400 });
      }
      return NextResponse.json({
        ok: true,
        message: `Rescheduled! Your appointment with ${result.appointment.doctor_name} has been moved from ${formatFullDateTime(result.oldStartTime)} to ${formatFullDateTime(result.appointment.start_time)}.`,
        appointment: result.appointment,
      });
    }

    if (action === "CANCEL") {
      const result = await cancelAppointment({
        appointmentId: Number(appointmentId),
        patientEmail: user.email,
      });
      if (!result.ok) {
        return NextResponse.json(result, { status: 400 });
      }
      return NextResponse.json({
        ok: true,
        message: `Cancelled! Your appointment with ${result.appointment.doctor_name} on ${formatFullDateTime(result.appointment.start_time)} has been cancelled.`,
        appointment: result.appointment,
      });
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (err) {
    console.error("Confirm error:", err);
    return NextResponse.json({ error: "Failed to process confirmation." }, { status: 500 });
  }
}
