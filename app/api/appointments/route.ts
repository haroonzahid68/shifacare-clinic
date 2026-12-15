import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getAllAppointments, getAppointmentsForDoctor, getAppointmentsForPatient } from "@/lib/db";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    if (user.role === "RECEPTION") {
      const appointments = await getAllAppointments();
      return NextResponse.json({ appointments });
    }
    if (user.role === "DOCTOR" && user.doctorName) {
      const appointments = await getAppointmentsForDoctor(user.doctorName);
      return NextResponse.json({ appointments });
    }
    const appointments = await getAppointmentsForPatient(user.email);
    return NextResponse.json({ appointments });
  } catch (err) {
    console.error("Error fetching appointments:", err);
    return NextResponse.json({ error: "Database error" }, { status: 500 });
  }
}
