import { NextRequest, NextResponse } from "next/server";
import { DEMO_USERS, getClinicToday, formatClinicDateDisplay } from "@/lib/clinic";
import { createSessionToken, SESSION_COOKIE_NAME } from "@/lib/auth";

export async function POST(req: NextRequest) {
  try {
    const { email, password } = await req.json();
    const normalizedEmail = String(email || "").trim().toLowerCase();

    if (password !== "Demo123!") {
      return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
    }

    const user = DEMO_USERS.find((u) => u.email === normalizedEmail);
    if (!user) {
      return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
    }

    const token = createSessionToken(user.email);
    const res = NextResponse.json({
      user,
      clinicDate: getClinicToday(),
      clinicDateDisplay: formatClinicDateDisplay(getClinicToday()),
    });

    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });

    return res;
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
}
