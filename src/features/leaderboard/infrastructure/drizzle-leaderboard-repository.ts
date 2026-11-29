import "server-only";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db/client";
import {
  LEADERBOARD_PAGE_SIZE,
  type LeaderboardRepository,
} from "../application/get-leaderboard";

const integer = z.coerce.number().int().nonnegative().safe();
const rowSchema = z.object({
  user_id: z.string().uuid(),
  name: z.string().nullable(),
  streak: integer,
  pages_read: integer,
  locations_read: integer,
  rank: integer,
  position: integer,
  total_readers: integer,
  page: integer,
});

/** The only cross-user projection: authenticated member leaderboard aggregates.
 * Never selects emails, book titles, session details, or Clerk identities.
 * One query snapshot calculates complete streaks, ranks, and the viewer's row.
 */
export class DrizzleLeaderboardRepository implements LeaderboardRepository {
  async getLeaderboard(viewerId: string, page: number, now: Date) {
    if (!db) throw new Error("Database unavailable");
    const result = await db.execute(sql`
      with readers as (
        select u.id, u.name, coalesce(tz.name, 'UTC') as timezone,
          (${now.toISOString()}::timestamptz at time zone coalesce(tz.name, 'UTC'))::date as today
        from users u
        left join pg_timezone_names tz on tz.name = u.timezone
      ), sessions as (
        select s.user_id, s.pages_read, s.locations_read,
          (s.read_at at time zone r.timezone)::date as day
        from reading_sessions s join readers r on r.id = s.user_id
        where s.read_at <= ${now.toISOString()}::timestamptz
      ), daily as (
        select distinct user_id, day from sessions
      ), islands as (
        select user_id, day,
          day + (row_number() over (partition by user_id order by day desc))::int as island
        from daily
      ), runs as (
        select user_id, max(day) as last_day, count(*)::int as streak
        from islands group by user_id, island
      ), current_streaks as (
        select runs.user_id, runs.streak from runs join readers r on r.id = runs.user_id
        where runs.last_day between r.today - 1 and r.today
      ), totals as (
        select user_id, sum(pages_read) as pages_read, sum(locations_read) as locations_read
        from sessions group by user_id
      ), ranked as (
        select r.id as user_id, r.name, coalesce(s.streak, 0)::int as streak,
          coalesce(t.pages_read, 0) as pages_read, coalesce(t.locations_read, 0) as locations_read,
          rank() over (order by coalesce(s.streak, 0) desc) as rank,
          row_number() over (order by coalesce(s.streak, 0) desc, lower(coalesce(r.name, '')), r.id) as position,
          count(*) over () as total_readers
        from readers r left join current_streaks s on s.user_id = r.id
        left join totals t on t.user_id = r.id
      ), paged as (
        select *, least(${page}::int, greatest(1, ceil(total_readers::numeric / ${LEADERBOARD_PAGE_SIZE})::int)) as page
        from ranked
      )
      select * from paged
      where position between (page - 1) * ${LEADERBOARD_PAGE_SIZE} + 1 and page * ${LEADERBOARD_PAGE_SIZE}
         or user_id = ${viewerId}::uuid
      order by position
    `);
    const rows = z.array(rowSchema).parse(result.rows);
    const own = rows.find((row) => row.user_id === viewerId);
    if (!own) throw new Error("Reader not found");
    const entries = rows.map((row) => ({
      position: row.position,
      rank: row.rank,
      name: row.name?.trim() || "ReadOn reader",
      streak: row.streak,
      pagesRead: row.pages_read,
      locationsRead: row.locations_read,
      isCurrentUser: row.user_id === viewerId,
    }));
    return {
      entries: entries.filter(
        (row) =>
          row.position > (own.page - 1) * LEADERBOARD_PAGE_SIZE &&
          row.position <= own.page * LEADERBOARD_PAGE_SIZE,
      ),
      currentUser: entries.find((row) => row.isCurrentUser)!,
      totalReaders: own.total_readers,
      page: own.page,
      totalPages: Math.ceil(own.total_readers / LEADERBOARD_PAGE_SIZE),
    };
  }
}
