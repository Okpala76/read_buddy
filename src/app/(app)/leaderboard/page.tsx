import { loadLeaderboard } from "@/features/leaderboard/ui/leaderboard-loader";
import { LeaderboardPage } from "@/features/leaderboard/ui/LeaderboardPage";

export const dynamic = "force-dynamic";

export default async function GlobalLeaderboardPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  const { page } = await searchParams;
  return <LeaderboardPage board={await loadLeaderboard(page)} />;
}
