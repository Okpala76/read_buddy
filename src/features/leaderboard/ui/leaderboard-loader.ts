import "server-only";

import { z } from "zod";
import { requireAuth } from "@/lib/auth/server";
import { GetLeaderboard } from "../application/get-leaderboard";
import { DrizzleLeaderboardRepository } from "../infrastructure/drizzle-leaderboard-repository";

export async function loadLeaderboard(page: unknown) {
  const user = await requireAuth();
  const parsed = z.coerce
    .number()
    .int()
    .min(1)
    .max(100_000)
    .safeParse(page ?? 1);
  return new GetLeaderboard(new DrizzleLeaderboardRepository()).execute(
    user.id,
    parsed.success ? parsed.data : 1,
  );
}
