# ShifaCare Family Clinic — AI Clinic Booking Assistant

**Team Name:** NEUTRAL KNIGHTS  
**University:** The University Of Lahore  

## Team Members
- **Muhammad Haroon Zahid** — Team Leader, ML/AI & Developer
- **Muhammad Hurr Yousaf** — UX Designer
- **Muhammad Abubakar** — AI/ML
- **Hans Raj** — Frontend Developer

---

## Live Demo & Video Links
- **Live Demo Link:** https://shifacare-clinic-mauve.vercel.app/
- **Demo Video Link:** *(Add your Google Drive "Anyone with the link - Viewer" video URL here)*

---

## Tech Stack
- **Framework:** Next.js (App Router, TypeScript)
- **Styling:** Tailwind CSS, Lucide React
- **Database:** Supabase (PostgreSQL) via `pg`
- **AI / LLM:** Groq (`openai/gpt-oss-120b`) with OpenRouter (`meta/muse-ember-1.1:free`) fallback via OpenAI SDK
- **Deployment:** Vercel

---

## Features
- **Natural Language & Roman Urdu Chat Assistant:** Understands English and Roman Urdu requests (e.g., *"parson busy hoon, Friday kar do"*).
- **Real-Time Schedule & Double-Booking Prevention:** Backend validates working days, hours, 30-minute slots, and `CLINIC_TODAY`. PostgreSQL `UNIQUE(doctor_name, start_time) WHERE status = 'BOOKED'` prevents double bookings even under concurrent requests.
- **Confirmation Before Any Change:** AI proposes changes via a Confirm/Cancel card; nothing is modified in the database until the patient clicks **Confirm**.
- **Reception (Admin) Dashboard:** View all appointments, filter by doctor or date, view change history (`ChangeLog`), and **Reset demo data** to the initial 3 seeded appointments.
- **Safety & Privacy Rules:** Refuses medical diagnosis/prescriptions, refuses cross-patient data leaks, and directs emergencies (e.g., severe chest pain) to **1122** without booking.

---

## Demo Logins
Password for all accounts: `Demo123!`

| Email | Role |
|---|---|
| `reception@shifacare.example` | Reception (Admin) |
| `bilal@shifacare.example` | Patient — Bilal Hassan |
| `usama@shifacare.example` | Patient — Usama Tariq |
| `rabia@shifacare.example` | Patient — Rabia Anwar |
| `hira@shifacare.example` | Patient — Hira Siddiqui |

---

## Environment Variables
Copy `.env.example` to `.env.local` and fill in your values (never commit `.env.local`):

- `GROQ_API_KEY` — Groq API key
- `OPENROUTER_API_KEY` — OpenRouter API key (fallback)
- `DATABASE_URL` — PostgreSQL connection string (Supabase Session/Transaction Pooler)
- `CLINIC_TODAY` — Fixed clinic date (`2026-12-15`)
- `AUTH_SECRET` — Secret key for signing session cookies

---

## Setup & Run Locally
```bash
npm install
cp .env.example .env.local
# Add your API keys and DATABASE_URL to .env.local
npm run dev
```
Open `http://localhost:3000`.

---

## Known Limitations
- Free-tier AI rate limits apply on Groq and OpenRouter.
- Fixed demo date (`CLINIC_TODAY=2026-12-15`) is used for consistent judging.
