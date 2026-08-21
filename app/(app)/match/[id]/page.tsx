import MatchHub from "@/components/match/MatchHub";

export const dynamic = "force-dynamic";

export default function MatchPage({ params }: { params: { id: string } }) {
  return <MatchHub matchId={params.id} showBack />;
}
