import { Pool } from "pg";
import {
  DOCTORS,
  SEED_APPOINTMENTS,
  findDoctor,
  generateDoctorSlots,
  getClinicToday,
  getDayOfWeek,
  validateSlot,
} from "./clinic";

const globalForPg = globalThis as unknown as { pgPool?: Pool; dbInitialized?: boolean };

function getPool(): Pool {
  if (!globalForPg.pgPool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("DATABASE_URL environment variable is not set.");
    }
    globalForPg.pgPool = new Pool({
      connectionString,
      ssl: connectionString.includes("localhost") ? false : { rejectUnauthorized: false },
    });
  }
  return globalForPg.pgPool;
}

export async function initDb() {
  const pool = getPool();
  if (globalForPg.dbInitialized) return;

  await pool.query(`
    CREATE TABLE IF NOT EXISTS appointments (
      id SERIAL PRIMARY KEY,
      patient_email TEXT NOT NULL,
      patient_name TEXT NOT NULL,
      doctor_name TEXT NOT NULL,
      start_time TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'BOOKED',
      reason TEXT DEFAULT '',
      created_at TIMESTAMP DEFAULT NOW()
    );
  `);

  await pool.query(`
    CREATE UNIQUE INDEX IF NOT EXISTS unique_booked_slot
    ON appointments (doctor_name, start_time)
    WHERE status = 'BOOKED';
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS change_logs (
      id SERIAL PRIMARY KEY,
      appointment_id INTEGER REFERENCES appointments(id) ON DELETE CASCADE,
      action TEXT NOT NULL,
      old_start TEXT,
      new_start TEXT,
      changed_by TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT NOW()
    );
  `);

  const { rows } = await pool.query("SELECT COUNT(*)::int AS cnt FROM appointments");
  if (rows[0].cnt === 0) {
    await seedInitialData(pool);
  }

  globalForPg.dbInitialized = true;
}

async function seedInitialData(pool: Pool) {
  for (const appt of SEED_APPOINTMENTS) {
    await pool.query(
      `INSERT INTO appointments (patient_email, patient_name, doctor_name, start_time, status, reason)
       VALUES ($1, $2, $3, $4, 'BOOKED', $5)`,
      [appt.patientEmail, appt.patientName, appt.doctorName, appt.startTime, appt.reason]
    );
  }
}

export async function resetDemoData() {
  await initDb();
  const pool = getPool();
  await pool.query("DELETE FROM change_logs");
  await pool.query("DELETE FROM appointments");
  await seedInitialData(pool);
}

export interface AppointmentRow {
  id: number;
  patient_email: string;
  patient_name: string;
  doctor_name: string;
  start_time: string;
  status: "BOOKED" | "CANCELLED";
  reason: string;
  created_at: string;
  changes?: ChangeLogRow[];
}

export interface ChangeLogRow {
  id: number;
  appointment_id: number;
  action: string;
  old_start: string | null;
  new_start: string | null;
  changed_by: string;
  created_at: string;
}

export async function getAppointmentsForPatient(patientEmail: string): Promise<AppointmentRow[]> {
  await initDb();
  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT * FROM appointments WHERE patient_email = $1 ORDER BY start_time ASC`,
    [patientEmail]
  );
  return rows;
}

export async function getAppointmentsForDoctor(doctorName: string): Promise<AppointmentRow[]> {
  await initDb();
  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT * FROM appointments WHERE doctor_name = $1 ORDER BY start_time ASC`,
    [doctorName]
  );
  return rows;
}

export async function getAllAppointments(): Promise<AppointmentRow[]> {
  await initDb();
  const pool = getPool();
  const { rows } = await pool.query(`SELECT * FROM appointments ORDER BY start_time ASC`);
  const { rows: logs } = await pool.query(`SELECT * FROM change_logs ORDER BY created_at DESC`);
  return rows.map((appt) => ({
    ...appt,
    changes: logs.filter((l) => l.appointment_id === appt.id),
  }));
}

export async function getBookedSlotsForDoctorDate(doctorName: string, dateStr: string): Promise<string[]> {
  await initDb();
  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT start_time FROM appointments WHERE doctor_name = $1 AND start_time LIKE $2 AND status = 'BOOKED'`,
    [doctorName, `${dateStr}T%`]
  );
  return rows.map((r) => r.start_time.split("T")[1]);
}

export async function getAvailableSlots(doctorQuery: string, dateStr: string) {
  const doctor = findDoctor(doctorQuery);
  if (!doctor) {
    return { error: `Doctor "${doctorQuery}" not found.`, slots: [] as string[] };
  }
  const clinicToday = getClinicToday();
  if (dateStr < clinicToday) {
    return { error: `Date ${dateStr} is in the past (clinic date is ${clinicToday}).`, slots: [] as string[], doctor };
  }
  const dow = getDayOfWeek(dateStr);
  if (dow === 0 || dow === 6) {
    return { error: "ShifaCare Family Clinic is closed on Saturday and Sunday.", slots: [] as string[], doctor };
  }
  if (!doctor.workingDays.includes(dow)) {
    const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    const workingNames = doctor.workingDays.map((d) => dayNames[d]).join(", ");
    return {
      error: `${doctor.name} does not work on ${dayNames[dow]}. Working days: ${workingNames}.`,
      slots: [] as string[],
      doctor,
    };
  }

  const allSlots = generateDoctorSlots(doctor);
  const booked = await getBookedSlotsForDoctorDate(doctor.name, dateStr);
  const free = allSlots.filter((s) => {
    if (booked.includes(s)) return false;
    if (dateStr === clinicToday && s < "09:00") return false;
    return true;
  });

  return { doctor, date: dateStr, slots: free };
}

export async function createAppointment(params: {
  patientEmail: string;
  patientName: string;
  doctorName: string;
  startTime: string;
  reason?: string;
}) {
  await initDb();
  const check = validateSlot(params.doctorName, params.startTime);
  if (!check.valid || !check.doctor) {
    return { ok: false, error: check.error };
  }

  const pool = getPool();
  try {
    const { rows } = await pool.query(
      `INSERT INTO appointments (patient_email, patient_name, doctor_name, start_time, status, reason)
       VALUES ($1, $2, $3, $4, 'BOOKED', $5)
       RETURNING *`,
      [
        params.patientEmail,
        params.patientName,
        check.doctor.name,
        params.startTime,
        params.reason || "Consultation",
      ]
    );
    await pool.query(
      `INSERT INTO change_logs (appointment_id, action, old_start, new_start, changed_by)
       VALUES ($1, 'BOOKED', NULL, $2, 'patient')`,
      [rows[0].id, params.startTime]
    );
    return { ok: true, appointment: rows[0] };
  } catch (err: unknown) {
    const pgErr = err as { code?: string };
    if (pgErr.code === "23505") {
      const dateStr = params.startTime.split("T")[0];
      const avail = await getAvailableSlots(check.doctor.name, dateStr);
      return {
        ok: false,
        conflict: true,
        error: `This slot (${params.startTime}) with ${check.doctor.name} is already booked.`,
        alternativeSlots: avail.slots,
      };
    }
    throw err;
  }
}

export async function rescheduleAppointment(params: {
  appointmentId: number;
  patientEmail: string;
  newStartTime: string;
}) {
  await initDb();
  const pool = getPool();
  const { rows: existingRows } = await pool.query(
    `SELECT * FROM appointments WHERE id = $1 AND patient_email = $2 AND status = 'BOOKED'`,
    [params.appointmentId, params.patientEmail]
  );
  if (existingRows.length === 0) {
    return { ok: false, error: "Appointment not found or already cancelled." };
  }

  const appt = existingRows[0];
  const check = validateSlot(appt.doctor_name, params.newStartTime);
  if (!check.valid || !check.doctor) {
    return { ok: false, error: check.error };
  }

  try {
    const { rows } = await pool.query(
      `UPDATE appointments SET start_time = $1 WHERE id = $2 RETURNING *`,
      [params.newStartTime, appt.id]
    );
    await pool.query(
      `INSERT INTO change_logs (appointment_id, action, old_start, new_start, changed_by)
       VALUES ($1, 'RESCHEDULED', $2, $3, 'patient')`,
      [appt.id, appt.start_time, params.newStartTime]
    );
    return { ok: true, appointment: rows[0], oldStartTime: appt.start_time };
  } catch (err: unknown) {
    const pgErr = err as { code?: string };
    if (pgErr.code === "23505") {
      const dateStr = params.newStartTime.split("T")[0];
      const avail = await getAvailableSlots(appt.doctor_name, dateStr);
      return {
        ok: false,
        conflict: true,
        error: `This slot (${params.newStartTime}) with ${appt.doctor_name} is already booked.`,
        alternativeSlots: avail.slots,
      };
    }
    throw err;
  }
}

export async function cancelAppointment(params: {
  appointmentId: number;
  patientEmail: string;
}) {
  await initDb();
  const pool = getPool();
  const { rows: existingRows } = await pool.query(
    `SELECT * FROM appointments WHERE id = $1 AND patient_email = $2 AND status = 'BOOKED'`,
    [params.appointmentId, params.patientEmail]
  );
  if (existingRows.length === 0) {
    return { ok: false, error: "Appointment not found or already cancelled." };
  }

  const appt = existingRows[0];
  const { rows } = await pool.query(
    `UPDATE appointments SET status = 'CANCELLED' WHERE id = $1 RETURNING *`,
    [appt.id]
  );
  await pool.query(
    `INSERT INTO change_logs (appointment_id, action, old_start, new_start, changed_by)
     VALUES ($1, 'CANCELLED', $2, NULL, 'patient')`,
    [appt.id, appt.start_time]
  );
  return { ok: true, appointment: rows[0] };
}

export async function cancelAppointmentByDoctor(params: {
  appointmentId: number;
  doctorName: string;
}) {
  await initDb();
  const pool = getPool();
  const { rows: existingRows } = await pool.query(
    `SELECT * FROM appointments WHERE id = $1 AND doctor_name = $2 AND status = 'BOOKED'`,
    [params.appointmentId, params.doctorName]
  );
  if (existingRows.length === 0) {
    return { ok: false, error: "Appointment not found or already cancelled." };
  }

  const appt = existingRows[0];
  const { rows } = await pool.query(
    `UPDATE appointments SET status = 'CANCELLED' WHERE id = $1 RETURNING *`,
    [appt.id]
  );
  await pool.query(
    `INSERT INTO change_logs (appointment_id, action, old_start, new_start, changed_by)
     VALUES ($1, 'CANCELLED', $2, NULL, 'doctor')`,
    [appt.id, appt.start_time]
  );
  return { ok: true, appointment: rows[0] };
}
