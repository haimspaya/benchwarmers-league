"use client";

import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { Player } from "@/lib/types";

export default function PendingApproval({ me }: { me: Player }) {
  const router = useRouter();
  const supabase = createClient();
  const rejected = me.approval_status === "rejected";

  async function signOut() {
    await supabase.auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5 py-10 text-center">
      <div className="card p-6">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-white/5 text-4xl">
          {rejected ? "🚫" : "⏳"}
        </div>

        <h1 className="text-xl font-black">
          {rejected ? "הבקשה לא אושרה" : "הבקשה שלך ממתינה לאישור"}
        </h1>

        <p className="mt-2 text-sm text-slate-400">
          {rejected
            ? "מנהל הליגה לא אישר את ההצטרפות. אם לדעתך זו טעות, דבר איתו."
            : "נרשמת בהצלחה. מנהל הליגה צריך לאשר אותך לפני שתוכל להירשם למשחקים ולראות את הקבוצה."}
        </p>

        {!rejected && (
          <div className="mt-5 rounded-xl bg-white/5 px-4 py-3 text-right">
            <p className="text-xs text-slate-500">נרשמת בשם</p>
            <p className="font-bold">{me.full_name}</p>
          </div>
        )}

        {!rejected && (
          <button className="btn-ghost mt-4 w-full" onClick={() => router.refresh()}>
            🔄 בדוק שוב
          </button>
        )}

        <button className="btn-danger mt-2 w-full" onClick={signOut}>
          התנתקות
        </button>
      </div>

      <p className="mt-6 text-xs text-slate-600">
        {rejected ? "" : "ברגע שתאושר, המסך הזה יתחלף באפליקציה."}
      </p>
    </main>
  );
}
