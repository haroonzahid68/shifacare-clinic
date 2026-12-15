import { cookies } from "next/headers";
import crypto from "crypto";
import { DEMO_USERS, DemoUser } from "./clinic";

const COOKIE_NAME = "shifacare_session";

function getSecret(): string {
  return process.env.AUTH_SECRET || "shifacare-hackathon-secret-key-2026";
}

function sign(payload: string): string {
  return crypto.createHmac("sha256", getSecret()).update(payload).digest("hex");
}

export function createSessionToken(email: string): string {
  const sig = sign(email);
  return `${email}|${sig}`;
}

export function verifySessionToken(token: string | undefined): DemoUser | null {
  if (!token) return null;
  const parts = token.split("|");
  if (parts.length !== 2) return null;
  const [email, sig] = parts;
  if (sign(email) !== sig) return null;
  return DEMO_USERS.find((u) => u.email === email) || null;
}

export async function getSessionUser(): Promise<DemoUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

export const SESSION_COOKIE_NAME = COOKIE_NAME;
