"use client";

import React, { useEffect, useState, useRef } from "react";
import {
  Calendar,
  Clock,
  LogOut,
  Send,
  RefreshCw,
  CheckCircle2,
  XCircle,
  AlertCircle,
  User,
  Stethoscope,
  History,
  Loader2,
  Mic,
  MicOff,
} from "lucide-react";

interface UserInfo {
  email: string;
  name: string;
  role: "PATIENT" | "RECEPTION" | "DOCTOR";
  doctorName?: string;
}

interface ChangeLog {
  id: number;
  action: string;
  old_start: string | null;
  new_start: string | null;
  changed_by: string;
  created_at: string;
}

interface Appointment {
  id: number;
  patient_email: string;
  patient_name: string;
  doctor_name: string;
  start_time: string;
  status: "BOOKED" | "CANCELLED";
  reason: string;
  changes?: ChangeLog[];
}

interface ConfirmationCard {
  action: "BOOK" | "RESCHEDULE" | "CANCEL";
  doctorName: string;
  appointmentId?: number;
  oldStartTime?: string;
  newStartTime?: string;
  reason?: string;
  summary: string;
}

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  confirmationCard?: ConfirmationCard | null;
  cardResolved?: "CONFIRMED" | "CANCELLED";
}

function formatReadable(isoLocal: string | null | undefined) {
  if (!isoLocal) return "";
  const [datePart, timePart] = isoLocal.split("T");
  const [y, m, d] = datePart.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${days[dt.getUTCDay()]} ${d} ${months[m - 1]} ${y}, ${timePart}`;
}

export default function Home() {
  const [user, setUser] = useState<UserInfo | null>(null);
  const [clinicDateDisplay, setClinicDateDisplay] = useState("Tue 15 Dec 2026");
  const [checkingAuth, setCheckingAuth] = useState(true);

  // Login state
  const [loginTab, setLoginTab] = useState<"PATIENT" | "STAFF">("PATIENT");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);

  // Appointments state
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loadingAppts, setLoadingAppts] = useState(false);

  // Patient Chat state
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [loadingText, setLoadingText] = useState("");
  const [confirmingIdx, setConfirmingIdx] = useState<number | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Reception filter & reset state
  const [filterDoctor, setFilterDoctor] = useState("ALL");
  const [filterDate, setFilterDate] = useState("");
  const [resetting, setResetting] = useState(false);
  const [bannerMsg, setBannerMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Free slots quick-view state
  const [slotDoctor, setSlotDoctor] = useState("Dr. Nadia Rehman");
  const [slotDate, setSlotDate] = useState("2026-12-16");
  const [freeSlots, setFreeSlots] = useState<string[]>([]);
  const [slotError, setSlotError] = useState("");
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [listening, setListening] = useState(false);

  useEffect(() => {
    checkSession();
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, chatLoading]);

  async function checkSession() {
    try {
      const res = await fetch("/api/auth/me");
      if (res.ok) {
        const data = await res.json();
        setUser(data.user);
        setClinicDateDisplay(data.clinicDateDisplay);
        fetchAppointments();
      }
    } finally {
      setCheckingAuth(false);
    }
  }

  async function fetchAppointments() {
    setLoadingAppts(true);
    try {
      const res = await fetch("/api/appointments");
      if (res.ok) {
        const data = await res.json();
        setAppointments(data.appointments || []);
      }
    } finally {
      setLoadingAppts(false);
    }
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginError("");
    setLoggingIn(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLoginError(data.error || "Login failed");
        return;
      }
      setUser(data.user);
      setClinicDateDisplay(data.clinicDateDisplay);
      setMessages([
        {
          role: "assistant",
          content: `Assalam-o-Alaikum ${data.user.name}! Welcome to ShifaCare Family Clinic. How can I help you with your appointment today?`,
        },
      ]);
      fetchAppointments();
    } catch {
      setLoginError("Network error. Please try again.");
    } finally {
      setLoggingIn(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setAppointments([]);
    setMessages([]);
    setBannerMsg(null);
  }

  async function handleSendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim() || chatLoading) return;

    const userMsg: ChatMessage = { role: "user", content: input.trim() };
    const updatedMessages = [...messages, userMsg];
    setMessages(updatedMessages);
    setInput("");
    setChatLoading(true);
    setLoadingText("Checking doctor schedules & availability...");

    try {
      const apiMessages = updatedMessages.map((m) => ({
        role: m.role,
        content: m.content,
      }));

      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: apiMessages }),
      });

      const data = await res.json();
      if (!res.ok) {
        setMessages((prev) => [
          ...prev,
          { role: "assistant", content: `⚠️ ${data.error || "AI service error. Please try again."}` },
        ]);
        return;
      }

      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: data.reply,
          confirmationCard: data.confirmationCard || null,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: "⚠️ Network error while contacting the assistant. Please try again." },
      ]);
    } finally {
      setChatLoading(false);
      setLoadingText("");
    }
  }

  async function handleConfirmAction(msgIdx: number, card: ConfirmationCard, confirmed: boolean) {
    if (!confirmed) {
      setMessages((prev) =>
        prev.map((m, i) => (i === msgIdx ? { ...m, cardResolved: "CANCELLED" } : m))
      );
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: "No problem! No changes were made to your appointments." },
      ]);
      return;
    }

    setConfirmingIdx(msgIdx);
    try {
      const res = await fetch("/api/appointments/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: card.action,
          appointmentId: card.appointmentId,
          doctorName: card.doctorName,
          newStartTime: card.newStartTime,
          reason: card.reason,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content: `❌ ${data.error || "Could not complete action."}${
              data.alternativeSlots?.length
                ? ` Available slots: ${data.alternativeSlots.join(", ")}`
                : ""
            }`,
          },
        ]);
        return;
      }

      setMessages((prev) =>
        prev.map((m, i) => (i === msgIdx ? { ...m, cardResolved: "CONFIRMED" } : m))
      );
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: `✅ ${data.message}` },
      ]);
      await fetchAppointments();
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: "❌ Network error while saving your appointment." },
      ]);
    } finally {
      setConfirmingIdx(null);
    }
  }

  async function fetchFreeSlots(doc = slotDoctor, dt = slotDate) {
    setLoadingSlots(true);
    setSlotError("");
    try {
      const res = await fetch(`/api/slots?doctor=${encodeURIComponent(doc)}&date=${encodeURIComponent(dt)}`);
      const data = await res.json();
      if (data.error) {
        setSlotError(data.error);
        setFreeSlots([]);
      } else {
        setFreeSlots(data.slots || []);
      }
    } catch {
      setSlotError("Failed to load slots.");
    } finally {
      setLoadingSlots(false);
    }
  }

  function toggleVoiceInput() {
    const SpeechRecognition =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert("Voice input is not supported in this browser. Please use Chrome or Edge.");
      return;
    }
    if (listening) return;
    const recognition = new SpeechRecognition() as {
      lang: string;
      interimResults: boolean;
      onstart: () => void;
      onend: () => void;
      onerror: () => void;
      onresult: (e: { results: { [k: number]: { [k: number]: { transcript: string } } } }) => void;
      start: () => void;
    };
    recognition.lang = "en-US";
    recognition.interimResults = false;
    recognition.onstart = () => setListening(true);
    recognition.onend = () => setListening(false);
    recognition.onerror = () => setListening(false);
    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript || "";
      if (transcript) {
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    recognition.start();
  }

  async function handleResetDemo() {
    setResetting(true);
    setBannerMsg(null);
    try {
      const res = await fetch("/api/admin/reset", { method: "POST" });
      const data = await res.json();
      if (res.ok) {
        setBannerMsg({ type: "success", text: data.message });
        await fetchAppointments();
      } else {
        setBannerMsg({ type: "error", text: data.error || "Reset failed" });
      }
    } catch {
      setBannerMsg({ type: "error", text: "Network error during reset" });
    } finally {
      setResetting(false);
    }
  }

  if (checkingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <Loader2 className="w-8 h-8 animate-spin text-teal-600" />
      </div>
    );
  }

  // LOGIN SCREEN
  if (!user) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center p-4">
        <div className="w-full max-w-md bg-white rounded-2xl shadow-lg border border-slate-200 p-8">
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2.5 bg-teal-600 text-white rounded-xl">
              <Stethoscope className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">ShifaCare Family Clinic</h1>
              <p className="text-xs text-slate-500">AI Clinic Booking Assistant • Islamabad</p>
            </div>
          </div>

          <div className="my-4 px-3 py-2 bg-teal-50 border border-teal-200 rounded-lg text-xs font-medium text-teal-800 flex items-center gap-2">
            <Calendar className="w-4 h-4" />
            <span>Clinic date: {clinicDateDisplay}</span>
          </div>

          <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl mt-4">
            <button
              type="button"
              onClick={() => {
                setLoginTab("PATIENT");
                setLoginError("");
              }}
              className={`py-2 text-xs font-semibold rounded-lg transition ${
                loginTab === "PATIENT"
                  ? "bg-white text-teal-700 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Patient Login
            </button>
            <button
              type="button"
              onClick={() => {
                setLoginTab("STAFF");
                setLoginError("");
              }}
              className={`py-2 text-xs font-semibold rounded-lg transition ${
                loginTab === "STAFF"
                  ? "bg-white text-teal-700 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Admin / Doctor Login
            </button>
          </div>

          <form onSubmit={handleLogin} className="space-y-4 mt-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={loginTab === "PATIENT" ? "bilal@shifacare.example" : "reception@shifacare.example"}
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Demo123!"
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>

            {loginError && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{loginError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loggingIn}
              className="w-full py-2.5 bg-teal-600 hover:bg-teal-700 text-white font-semibold rounded-xl text-sm transition disabled:opacity-50"
            >
              {loggingIn ? "Signing in..." : loginTab === "PATIENT" ? "Sign In as Patient" : "Sign In as Admin / Doctor"}
            </button>
          </form>

          {loginTab === "STAFF" && (
            <div className="mt-5 pt-4 border-t border-slate-200">
              <p className="text-xs font-medium text-slate-500 mb-2">Quick-fill Admin / Doctor (Demo123!):</p>
              <div className="flex flex-wrap gap-2">
                {[
                  { label: "Reception (Admin)", email: "reception@shifacare.example" },
                  { label: "Dr. Nadia", email: "nadia@shifacare.example" },
                  { label: "Dr. Kashif", email: "kashif@shifacare.example" },
                  { label: "Dr. Amna", email: "amna@shifacare.example" },
                ].map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => {
                      setEmail(acc.email);
                      setPassword("Demo123!");
                    }}
                    className="text-xs px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition"
                  >
                    {acc.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // RECEPTION (ADMIN) SCREEN
  if (user.role === "RECEPTION") {
    const filteredAppointments = appointments.filter((a) => {
      if (filterDoctor !== "ALL" && a.doctor_name !== filterDoctor) return false;
      if (filterDate && !a.start_time.startsWith(filterDate)) return false;
      return true;
    });

    return (
      <div className="min-h-screen bg-slate-50 text-slate-900">
        <header className="bg-white border-b border-slate-200 px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-teal-600 text-white rounded-xl">
              <Stethoscope className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-bold text-lg text-slate-900">ShifaCare Reception Dashboard</h1>
              <p className="text-xs text-slate-500">Clinic date: {clinicDateDisplay}</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={handleResetDemo}
              disabled={resetting}
              className="flex items-center gap-2 px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white text-sm font-semibold rounded-xl transition disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${resetting ? "animate-spin" : ""}`} />
              Reset demo data
            </button>
            <button
              onClick={handleLogout}
              className="flex items-center gap-2 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-medium rounded-xl transition"
            >
              <LogOut className="w-4 h-4" />
              Logout
            </button>
          </div>
        </header>

        <main className="max-w-6xl mx-auto p-6 space-y-6">
          {bannerMsg && (
            <div
              className={`p-3.5 rounded-xl text-sm flex items-center gap-2 ${
                bannerMsg.type === "success"
                  ? "bg-emerald-50 border border-emerald-200 text-emerald-800"
                  : "bg-red-50 border border-red-200 text-red-800"
              }`}
            >
              {bannerMsg.type === "success" ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
              <span>{bannerMsg.text}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4">
              <p className="text-xs font-medium text-slate-500">Total Booked</p>
              <p className="text-2xl font-bold text-emerald-600 mt-1">
                {appointments.filter((a) => a.status === "BOOKED").length}
              </p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4">
              <p className="text-xs font-medium text-slate-500">Cancelled</p>
              <p className="text-2xl font-bold text-slate-600 mt-1">
                {appointments.filter((a) => a.status === "CANCELLED").length}
              </p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4">
              <p className="text-xs font-medium text-slate-500">Active Doctors</p>
              <p className="text-2xl font-bold text-teal-600 mt-1">3</p>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
              <h2 className="font-bold text-base text-slate-800">All Appointments ({filteredAppointments.length})</h2>
              <div className="flex flex-wrap items-center gap-3">
                <select
                  value={filterDoctor}
                  onChange={(e) => setFilterDoctor(e.target.value)}
                  className="px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white"
                >
                  <option value="ALL">All Doctors</option>
                  <option value="Dr. Nadia Rehman">Dr. Nadia Rehman</option>
                  <option value="Dr. Kashif Mir">Dr. Kashif Mir</option>
                  <option value="Dr. Amna Farooq">Dr. Amna Farooq</option>
                </select>
                <input
                  type="date"
                  value={filterDate}
                  onChange={(e) => setFilterDate(e.target.value)}
                  className="px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white"
                />
                {filterDate && (
                  <button
                    onClick={() => setFilterDate("")}
                    className="text-xs text-teal-600 hover:underline"
                  >
                    Clear date
                  </button>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase">
                    <th className="py-3 px-4">Patient</th>
                    <th className="py-3 px-4">Doctor</th>
                    <th className="py-3 px-4">Date & Time</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Change History</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredAppointments.map((appt) => (
                    <tr key={appt.id} className="hover:bg-slate-50">
                      <td className="py-3.5 px-4 font-medium text-slate-900">{appt.patient_name}</td>
                      <td className="py-3.5 px-4 text-slate-700">{appt.doctor_name}</td>
                      <td className="py-3.5 px-4 text-slate-700">{formatReadable(appt.start_time)}</td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                            appt.status === "BOOKED"
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-slate-200 text-slate-700"
                          }`}
                        >
                          {appt.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-500">
                        {appt.changes && appt.changes.length > 0 ? (
                          <div className="space-y-1">
                            {appt.changes.map((c) => (
                              <div key={c.id} className="flex items-center gap-1.5">
                                <History className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                                <span>
                                  {c.action === "RESCHEDULED"
                                    ? `Rescheduled from ${formatReadable(c.old_start)} by ${c.changed_by}`
                                    : `${c.action} by ${c.changed_by}`}
                                </span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <span className="text-slate-400">Initial booking</span>
                        )}
                      </td>
                    </tr>
                  ))}
                  {filteredAppointments.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-400">
                        No appointments match the selected filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // DOCTOR SCREEN
  if (user.role === "DOCTOR") {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-900">
        <header className="bg-white border-b border-slate-200 px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-teal-600 text-white rounded-xl">
              <Stethoscope className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-bold text-lg text-slate-900">{user.name} — Schedule</h1>
              <p className="text-xs text-slate-500">Clinic date: {clinicDateDisplay}</p>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="flex items-center gap-2 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-medium rounded-xl transition"
          >
            <LogOut className="w-4 h-4" />
            Logout
          </button>
        </header>

        <main className="max-w-4xl mx-auto p-6 space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4">
              <p className="text-xs font-medium text-slate-500">Booked Appointments</p>
              <p className="text-2xl font-bold text-emerald-600 mt-1">
                {appointments.filter((a) => a.status === "BOOKED").length}
              </p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4">
              <p className="text-xs font-medium text-slate-500">Cancelled</p>
              <p className="text-2xl font-bold text-slate-600 mt-1">
                {appointments.filter((a) => a.status === "CANCELLED").length}
              </p>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
            <h2 className="font-bold text-base text-slate-800 mb-4">My Upcoming Appointments ({appointments.length})</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase">
                    <th className="py-3 px-4">Patient</th>
                    <th className="py-3 px-4">Date & Time</th>
                    <th className="py-3 px-4">Reason</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {appointments.map((appt) => (
                    <tr key={appt.id} className="hover:bg-slate-50">
                      <td className="py-3.5 px-4 font-medium text-slate-900">{appt.patient_name}</td>
                      <td className="py-3.5 px-4 text-slate-700">{formatReadable(appt.start_time)}</td>
                      <td className="py-3.5 px-4 text-slate-600">{appt.reason || "Consultation"}</td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                            appt.status === "BOOKED"
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-slate-200 text-slate-700"
                          }`}
                        >
                          {appt.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        {appt.status === "BOOKED" ? (
                          <button
                            onClick={async () => {
                              const res = await fetch("/api/appointments/doctor-cancel", {
                                method: "POST",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ appointmentId: appt.id }),
                              });
                              if (res.ok) fetchAppointments();
                            }}
                            className="px-2.5 py-1 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-lg text-xs font-semibold transition"
                          >
                            Cancel
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                  {appointments.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-400">
                        No appointments scheduled.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // PATIENT SCREEN
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col text-slate-900">
      <header className="bg-white border-b border-slate-200 px-6 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-teal-600 text-white rounded-xl">
            <Stethoscope className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-bold text-base text-slate-900">ShifaCare Family Clinic</h1>
            <p className="text-xs text-teal-700 font-medium">Clinic date: {clinicDateDisplay}</p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 text-sm text-slate-700">
            <User className="w-4 h-4 text-slate-400" />
            <span className="font-medium">{user.name}</span>
          </div>
          <button
            onClick={handleLogout}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium rounded-lg transition"
          >
            <LogOut className="w-3.5 h-3.5" />
            Logout
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto p-4 md:p-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* AI Chat Assistant */}
        <section className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-sm flex flex-col h-[75vh]">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h2 className="font-bold text-sm text-slate-800">AI Booking Assistant</h2>
            <span className="text-xs text-slate-400">English & Roman Urdu supported</span>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {messages.map((m, idx) => (
              <div key={idx} className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}>
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                    m.role === "user"
                      ? "bg-teal-600 text-white rounded-br-none"
                      : "bg-slate-100 text-slate-800 rounded-bl-none"
                  }`}
                >
                  {m.content}
                </div>

                {m.confirmationCard && (
                  <div className="mt-2.5 max-w-[85%] bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-3">
                    <p className="text-sm font-semibold text-amber-900">{m.confirmationCard.summary}</p>
                    {m.cardResolved ? (
                      <div className="text-xs font-semibold flex items-center gap-1.5">
                        {m.cardResolved === "CONFIRMED" ? (
                          <span className="text-emerald-700 flex items-center gap-1">
                            <CheckCircle2 className="w-4 h-4" /> Confirmed
                          </span>
                        ) : (
                          <span className="text-slate-600 flex items-center gap-1">
                            <XCircle className="w-4 h-4" /> Cancelled
                          </span>
                        )}
                      </div>
                    ) : (
                      <div className="flex items-center gap-2.5">
                        <button
                          onClick={() => handleConfirmAction(idx, m.confirmationCard!, true)}
                          disabled={confirmingIdx === idx}
                          className="px-4 py-1.5 bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold rounded-lg transition disabled:opacity-50"
                        >
                          {confirmingIdx === idx ? "Saving..." : "Confirm"}
                        </button>
                        <button
                          onClick={() => handleConfirmAction(idx, m.confirmationCard!, false)}
                          disabled={confirmingIdx === idx}
                          className="px-4 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs font-semibold rounded-lg transition"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}

            {chatLoading && (
              <div className="flex items-center gap-2 text-xs text-teal-700 bg-teal-50 border border-teal-100 px-3.5 py-2.5 rounded-xl w-fit">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{loadingText || "Checking doctor availability..."}</span>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          <div className="px-4 pt-2.5 pb-1 border-t border-slate-100 flex flex-wrap gap-1.5">
            {[
              "Move my Thu appointment to Friday",
              "parson busy hoon, Friday kar do",
              "Book Dentist on Wednesday at 4",
              "Check my appointments",
            ].map((promptText) => (
              <button
                key={promptText}
                type="button"
                onClick={() => setInput(promptText)}
                className="text-xs px-2.5 py-1 bg-slate-100 hover:bg-teal-50 hover:text-teal-700 text-slate-600 rounded-full border border-slate-200 transition"
              >
                {promptText}
              </button>
            ))}
          </div>

          <form onSubmit={handleSendMessage} className="p-4 pt-2 flex gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder='e.g. "I am busy the day after tomorrow, move my appointment to Friday"'
              className="flex-1 px-4 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
            <button
              type="button"
              onClick={toggleVoiceInput}
              title="Voice input"
              className={`px-3 py-2.5 rounded-xl border transition flex items-center justify-center ${
                listening
                  ? "bg-red-50 border-red-300 text-red-600 animate-pulse"
                  : "bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-700"
              }`}
            >
              {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
            <button
              type="submit"
              disabled={chatLoading || !input.trim()}
              className="px-4 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl transition disabled:opacity-50 flex items-center gap-1.5 text-sm font-semibold"
            >
              <Send className="w-4 h-4" />
              Send
            </button>
          </form>
        </section>

        {/* My Appointments Panel */}
        <aside className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
            <h2 className="font-bold text-sm text-slate-800 mb-3 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-teal-600" />
              My Appointments
            </h2>

            {loadingAppts ? (
              <p className="text-xs text-slate-400">Loading appointments...</p>
            ) : appointments.length === 0 ? (
              <p className="text-xs text-slate-500">You have no appointments yet. Ask the assistant to book one!</p>
            ) : (
              <div className="space-y-3">
                {appointments.map((a) => (
                  <div
                    key={a.id}
                    className={`p-3.5 rounded-xl border text-xs space-y-1 ${
                      a.status === "BOOKED"
                        ? "bg-teal-50/50 border-teal-200"
                        : "bg-slate-50 border-slate-200 opacity-60"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900">{a.doctor_name}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          a.status === "BOOKED"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-slate-200 text-slate-600"
                        }`}
                      >
                        {a.status}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-slate-600">
                      <Clock className="w-3.5 h-3.5" />
                      <span>{formatReadable(a.start_time)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 text-xs space-y-3">
            <h3 className="font-bold text-slate-800 flex items-center gap-2">
              <Clock className="w-4 h-4 text-teal-600" />
              Check Free Slots
            </h3>
            <div className="space-y-2">
              <select
                value={slotDoctor}
                onChange={(e) => {
                  setSlotDoctor(e.target.value);
                  fetchFreeSlots(e.target.value, slotDate);
                }}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
              >
                <option value="Dr. Nadia Rehman">Dr. Nadia Rehman (GP)</option>
                <option value="Dr. Kashif Mir">Dr. Kashif Mir (Dentist)</option>
                <option value="Dr. Amna Farooq">Dr. Amna Farooq (Paediatrician)</option>
              </select>
              <div className="flex gap-2">
                <input
                  type="date"
                  value={slotDate}
                  onChange={(e) => {
                    setSlotDate(e.target.value);
                    fetchFreeSlots(slotDoctor, e.target.value);
                  }}
                  className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs bg-white"
                />
                <button
                  type="button"
                  onClick={() => fetchFreeSlots(slotDoctor, slotDate)}
                  className="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded-lg font-semibold"
                >
                  Check
                </button>
              </div>
            </div>
            {loadingSlots ? (
              <p className="text-slate-400">Checking slots...</p>
            ) : slotError ? (
              <p className="text-amber-700 bg-amber-50 p-2 rounded-lg border border-amber-200">{slotError}</p>
            ) : freeSlots.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {freeSlots.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setInput(`Book ${slotDoctor} on ${slotDate} at ${s}`)}
                    className="px-2 py-1 bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 rounded-md font-medium"
                  >
                    {s}
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-slate-400">Click Check to see available slots.</p>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 text-xs space-y-2">
            <h3 className="font-bold text-slate-800">Clinic Doctors & Hours</h3>
            <p className="text-slate-600">
              <strong>Dr. Nadia Rehman</strong> (General Physician) — Mon-Fri, 10:00-13:00
            </p>
            <p className="text-slate-600">
              <strong>Dr. Kashif Mir</strong> (Dentist) — Mon, Wed, Fri, 15:00-18:00
            </p>
            <p className="text-slate-600">
              <strong>Dr. Amna Farooq</strong> (Paediatrician) — Tue, Thu, 11:00-14:00
            </p>
            <p className="text-slate-400 pt-1">Closed on Saturday & Sunday. 30-min slots.</p>
          </div>
        </aside>
      </main>
    </div>
  );
}
