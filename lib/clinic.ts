export interface Doctor {
  id: string;
  name: string;
  speciality: string;
  workingDays: number[]; // 0=Sun, 1=Mon, ..., 6=Sat
  startHour: number; // e.g., 10
  endHour: number; // e.g., 13 (last slot 12:30)
}

export const DOCTORS: Doctor[] = [
  {
    id: "nadia",
    name: "Dr. Nadia Rehman",
    speciality: "General Physician",
    workingDays: [1, 2, 3, 4, 5], // Mon - Fri
    startHour: 10,
    endHour: 13,
  },
  {
    id: "kashif",
    name: "Dr. Kashif Mir",
    speciality: "Dentist",
    workingDays: [1, 3, 5], // Mon, Wed, Fri
    startHour: 15,
    endHour: 18,
  },
  {
    id: "amna",
    name: "Dr. Amna Farooq",
    speciality: "Paediatrician (children)",
    workingDays: [2, 4], // Tue, Thu
    startHour: 11,
    endHour: 14,
  },
];

export interface DemoUser {
  email: string;
  name: string;
  role: "PATIENT" | "RECEPTION" | "DOCTOR";
  doctorName?: string;
}

export const DEMO_USERS: DemoUser[] = [
  { email: "reception@shifacare.example", name: "Reception", role: "RECEPTION" },
  { email: "bilal@shifacare.example", name: "Bilal Hassan", role: "PATIENT" },
  { email: "usama@shifacare.example", name: "Usama Tariq", role: "PATIENT" },
  { email: "rabia@shifacare.example", name: "Rabia Anwar", role: "PATIENT" },
  { email: "hira@shifacare.example", name: "Hira Siddiqui", role: "PATIENT" },
  { email: "nadia@shifacare.example", name: "Dr. Nadia Rehman", role: "DOCTOR", doctorName: "Dr. Nadia Rehman" },
  { email: "kashif@shifacare.example", name: "Dr. Kashif Mir", role: "DOCTOR", doctorName: "Dr. Kashif Mir" },
  { email: "amna@shifacare.example", name: "Dr. Amna Farooq", role: "DOCTOR", doctorName: "Dr. Amna Farooq" },
];

export const SEED_APPOINTMENTS = [
  {
    patientEmail: "bilal@shifacare.example",
    patientName: "Bilal Hassan",
    doctorName: "Dr. Nadia Rehman",
    startTime: "2026-12-17T11:00",
    reason: "General checkup",
  },
  {
    patientEmail: "usama@shifacare.example",
    patientName: "Usama Tariq",
    doctorName: "Dr. Kashif Mir",
    startTime: "2026-12-16T16:00",
    reason: "Dental consultation",
  },
  {
    patientEmail: "rabia@shifacare.example",
    patientName: "Rabia Anwar",
    doctorName: "Dr. Amna Farooq",
    startTime: "2026-12-17T11:00",
    reason: "Child checkup",
  },
];

export function getClinicToday(): string {
  return process.env.CLINIC_TODAY || "2026-12-15";
}

export function formatClinicDateDisplay(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${days[dt.getUTCDay()]} ${d} ${months[m - 1]} ${y}`;
}

export function formatFullDateTime(isoLocal: string): string {
  // isoLocal: "YYYY-MM-DDTHH:MM"
  const [datePart, timePart] = isoLocal.split("T");
  const [y, m, d] = datePart.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const months = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];
  return `${days[dt.getUTCDay()]} ${d} ${months[m - 1]} ${y} at ${timePart}`;
}

export function findDoctor(query: string): Doctor | undefined {
  const q = query.toLowerCase();
  return DOCTORS.find(
    (d) =>
      d.id === q ||
      d.name.toLowerCase().includes(q) ||
      d.speciality.toLowerCase().includes(q) ||
      (q.includes("child") && d.id === "amna") ||
      (q.includes("dent") && d.id === "kashif") ||
      (q.includes("gp") && d.id === "nadia")
  );
}

export function getDayOfWeek(dateStr: string): number {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function generateDoctorSlots(doctor: Doctor): string[] {
  const slots: string[] = [];
  for (let h = doctor.startHour; h < doctor.endHour; h++) {
    const hh = String(h).padStart(2, "0");
    slots.push(`${hh}:00`);
    slots.push(`${hh}:30`);
  }
  return slots;
}

export function validateSlot(
  doctorName: string,
  startTime: string
): { valid: boolean; error?: string; doctor?: Doctor } {
  const doctor = findDoctor(doctorName);
  if (!doctor) {
    return { valid: false, error: `Doctor "${doctorName}" not found.` };
  }

  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/.exec(startTime);
  if (!match) {
    return { valid: false, error: "Invalid date/time format. Expected YYYY-MM-DDTHH:MM." };
  }

  const [, datePart, timePart] = match;
  const clinicToday = getClinicToday();

  if (datePart < clinicToday) {
    return { valid: false, error: `Cannot book in the past (clinic date is ${clinicToday}).` };
  }
  if (datePart === clinicToday && timePart < "09:00") {
    return { valid: false, error: "Cannot book before current clinic time (09:00)." };
  }

  const dow = getDayOfWeek(datePart);
  if (dow === 0 || dow === 6) {
    return { valid: false, error: "ShifaCare Family Clinic is closed on Saturday and Sunday." };
  }

  if (!doctor.workingDays.includes(dow)) {
    const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    const workingNames = doctor.workingDays.map((d) => dayNames[d]).join(", ");
    return {
      valid: false,
      error: `${doctor.name} does not work on ${dayNames[dow]}. Working days: ${workingNames}.`,
    };
  }

  const validSlots = generateDoctorSlots(doctor);
  if (!validSlots.includes(timePart)) {
    return {
      valid: false,
      error: `${timePart} is outside ${doctor.name}'s working hours (${doctor.startHour}:00 - ${doctor.endHour}:00, 30-min slots).`,
    };
  }

  return { valid: true, doctor };
}
