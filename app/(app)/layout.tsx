import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { SessionProvider } from "@/components/SessionProvider";
import BottomNav from "@/components/BottomNav";
import PendingApproval from "@/components/PendingApproval";
import type { Player } from "@/lib/types";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: me } = await supabase.from("players").select("*").eq("id", user.id).single();

  if (!me) {
    return (
      <main className="mx-auto max-w-md px-5 py-20 text-center">
        <p className="text-slate-300">הפרופיל שלך עדיין בהקמה. רענן את הדף בעוד רגע.</p>
      </main>
    );
  }

  const player = me as Player;

  // a member who has not been approved yet never reaches the league itself
  if (player.approval_status !== "approved") {
    return <PendingApproval me={player} />;
  }

  return (
    <SessionProvider me={player}>
      <div className="mx-auto min-h-dvh max-w-lg px-4 pb-24 pt-5">{children}</div>
      <BottomNav />
    </SessionProvider>
  );
}
