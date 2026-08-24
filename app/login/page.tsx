"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { normalizePhone, phoneToEmail } from "@/lib/phone";

export default function LoginPage() {
  const router = useRouter();
  const supabase = createClient();

  const [mode, setMode] = useState<"login" | "signup">("login");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [nickname, setNickname] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);

    // every account is keyed on its number; the address handed to Auth is
    // synthetic and never leaves this function
    const normalized = normalizePhone(phone);
    if (!normalized) {
      setError("מספר טלפון לא תקין - צריך מספר נייד, למשל 050-1234567");
      setBusy(false);
      return;
    }
    const identifier = phoneToEmail(normalized);

    if (mode === "login") {
      const { error } = await supabase.auth.signInWithPassword({
        email: identifier,
        password,
      });
      if (error) setError(translate(error.message));
      else {
        router.replace("/");
        router.refresh();
      }
    } else {
      if (!fullName.trim()) {
        setError("צריך למלא שם מלא");
        setBusy(false);
        return;
      }
      const { error } = await supabase.auth.signUp({
        email: identifier,
        password,
        options: {
          data: {
            full_name: fullName.trim(),
            nickname: nickname.trim(),
            phone: normalized,
          },
        },
      });
      // confirmations are off, so a successful signup comes back signed in
      if (error) setError(translate(error.message));
      else {
        router.replace("/");
        router.refresh();
      }
    }
    setBusy(false);
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5 py-10">
      <div className="mb-8 text-center">
        <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl bg-pitch-500/15 text-4xl">
          ⚽
        </div>
        <h1 className="text-3xl font-black tracking-tight">ליגת השכונה</h1>
        <p className="mt-1 text-sm text-slate-400">
          הרשמה למשחק, חלוקת קבוצות, תוצאות וסטטיסטיקות
        </p>
      </div>

      <div className="mb-5 grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-white/5 p-1">
        {(["login", "signup"] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => {
              setMode(m);
              setError(null);
            }}
            className={`rounded-lg py-2 text-sm font-semibold transition ${
              mode === m ? "bg-pitch-500 text-ink-950" : "text-slate-400"
            }`}
          >
            {m === "login" ? "התחברות" : "הרשמה"}
          </button>
        ))}
      </div>

      <form onSubmit={onSubmit} className="space-y-3">
        {mode === "signup" && (
          <>
            <div>
              <label className="label">שם מלא</label>
              <input
                className="field"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="ישראל ישראלי"
                autoComplete="name"
              />
            </div>
            <div>
              <label className="label">כינוי במגרש (לא חובה)</label>
              <input
                className="field"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="מסי"
              />
            </div>
          </>
        )}

        <div>
          <label className="label">טלפון</label>
          <input
            className="field"
            type="tel"
            inputMode="tel"
            required
            dir="ltr"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="050-1234567"
            autoComplete="tel"
          />
        </div>

        <div>
          <label className="label">סיסמה</label>
          <input
            className="field"
            type="password"
            required
            minLength={6}
            dir="ltr"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="לפחות 6 תווים"
            autoComplete={mode === "login" ? "current-password" : "new-password"}
          />
        </div>

        {error && (
          <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
            {error}
          </p>
        )}

        <button className="btn-primary w-full" disabled={busy}>
          {busy ? "רגע..." : mode === "login" ? "כניסה" : "יאללה, תרשמו אותי"}
        </button>
      </form>

      <p className="mt-6 text-center text-xs text-slate-600">
        {mode === "signup"
          ? "בלי מייל ובלי אימות - מספר הטלפון והסיסמה, וזהו"
          : "השחקן הראשון שנרשם הופך אוטומטית למנהל הליגה"}
      </p>
    </main>
  );
}

function translate(msg: string) {
  const m = msg.toLowerCase();
  if (m.includes("invalid login")) return "מספר טלפון או סיסמה שגויים";
  if (m.includes("already registered") || m.includes("already been registered"))
    return "המספר הזה כבר רשום - נסה להתחבר";
  if (m.includes("password")) return "הסיסמה קצרה מדי (לפחות 6 תווים)";
  if (m.includes("email")) return "מספר טלפון לא תקין";
  return msg;
}
