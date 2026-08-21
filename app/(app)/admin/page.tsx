import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui";
import AdminPanel from "@/components/AdminPanel";
import ApprovalQueue from "@/components/ApprovalQueue";
import type { Player } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: me } = await supabase
    .from("players")
    .select("is_admin")
    .eq("id", user!.id)
    .single();

  if (!me?.is_admin) redirect("/");

  const { data: players } = await supabase
    .from("players")
    .select("*")
    .order("full_name");

  const roster = (players ?? []) as Player[];
  const pending = roster.filter((p) => p.approval_status === "pending");
  const approved = roster.filter((p) => p.approval_status === "approved");

  return (
    <>
      <PageHeader title="ניהול הליגה" subtitle="פתיחת משחקים, דירוגים והרשאות" />
      <div className="mb-5">
        <ApprovalQueue pending={pending} />
      </div>
      <AdminPanel players={approved} />
    </>
  );
}
