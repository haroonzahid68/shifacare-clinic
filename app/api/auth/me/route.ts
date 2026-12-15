import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getClinicToday, formatClinicDateDisplay } from "@/lib/clinic";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ user: null }, { status: 401 });
  }
  const clinicDate = getClinicToday();
  return NextResponse.json({
    user,
    clinicDate,
    clinicDateDisplay: formatClinicDateDisplay(clinicDate),
  });
}
