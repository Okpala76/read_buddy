import Link from "next/link";
import { Flame, Trophy } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import type {
  Leaderboard,
  LeaderboardEntry,
} from "../application/get-leaderboard";

function ReaderStats({ reader }: { reader: LeaderboardEntry }) {
  return (
    <p className="text-muted-foreground text-xs sm:text-sm">
      {reader.pagesRead.toLocaleString("en")} pages logged
      {reader.locationsRead > 0 &&
        ` · ${reader.locationsRead.toLocaleString("en")} EPUB locations`}
    </p>
  );
}

export function LeaderboardPage({ board }: { board: Leaderboard }) {
  return (
    <div className="space-y-6">
      <header className="max-w-2xl space-y-2">
        <p className="text-primary flex items-center gap-2 text-sm font-medium">
          <Trophy className="size-4" aria-hidden="true" /> Global leaderboard
        </p>
        <h1 className="text-foreground text-3xl font-semibold tracking-tight sm:text-4xl">
          Keep your streak going
        </h1>
        <p className="text-muted-foreground">
          Every ReadOn reader is included. Build your current reading streak,
          one day at a time.
        </p>
      </header>

      <Card className="border-primary/30 bg-primary/5">
        <CardContent className="flex flex-wrap items-center justify-between gap-4 pt-6">
          <div>
            <p className="text-primary text-sm font-medium">
              Your place · #{board.currentUser.rank.toLocaleString("en")}
            </p>
            <p className="mt-1 text-lg font-semibold">
              {board.currentUser.name}
            </p>
            <ReaderStats reader={board.currentUser} />
          </div>
          <p className="text-streak-foreground flex items-center gap-2 text-xl font-semibold">
            <Flame className="text-streak size-6" aria-hidden="true" />
            {board.currentUser.streak}{" "}
            {board.currentUser.streak === 1 ? "day" : "days"}
          </p>
        </CardContent>
      </Card>

      <section
        aria-labelledby="leaderboard-readers"
        className="border-border bg-card overflow-hidden rounded-2xl border"
      >
        <div className="border-border flex items-center justify-between gap-3 border-b px-4 py-4 sm:px-6">
          <h2 id="leaderboard-readers" className="font-semibold">
            Readers worldwide
          </h2>
          <span className="text-muted-foreground text-sm">
            {board.totalReaders.toLocaleString("en")} readers
          </span>
        </div>
        <ol
          className="divide-border divide-y"
          aria-label="Readers ranked by current streak"
        >
          {board.entries.map((reader) => (
            <li
              key={reader.position}
              className={`flex items-center gap-3 px-4 py-4 sm:gap-5 sm:px-6 ${reader.isCurrentUser ? "bg-primary/5" : ""}`}
            >
              <span
                className="text-muted-foreground w-10 shrink-0 text-center font-semibold tabular-nums"
                aria-label={`Rank ${reader.rank}`}
              >
                #{reader.rank}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate font-medium">{reader.name}</span>
                  {reader.isCurrentUser && (
                    <Badge variant="secondary">You</Badge>
                  )}
                </div>
                <ReaderStats reader={reader} />
              </div>
              <span className="text-streak-foreground flex shrink-0 items-center gap-1.5 font-semibold tabular-nums">
                <Flame className="text-streak size-4" aria-hidden="true" />
                {reader.streak}{" "}
                <span className="text-muted-foreground text-xs font-normal">
                  {reader.streak === 1 ? "day" : "days"}
                </span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      {board.totalPages > 1 && (
        <nav
          aria-label="Leaderboard pages"
          className="flex items-center justify-between gap-3 text-sm"
        >
          {board.page > 1 ? (
            <Link
              className="border-border min-h-11 rounded-lg border px-4 py-3"
              href={`/leaderboard?page=${board.page - 1}`}
            >
              Previous
            </Link>
          ) : (
            <span />
          )}
          <span className="text-muted-foreground">
            Page {board.page} of {board.totalPages}
          </span>
          {board.page < board.totalPages ? (
            <Link
              className="border-border min-h-11 rounded-lg border px-4 py-3"
              href={`/leaderboard?page=${board.page + 1}`}
            >
              Next
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}

      <section
        aria-labelledby="leaderboard-rules"
        className="text-muted-foreground max-w-2xl space-y-2 text-sm"
      >
        <h2 id="leaderboard-rules" className="text-foreground font-semibold">
          How the ranking works
        </h2>
        <p>
          Rank is based only on your current consecutive reading days. Reading
          yesterday keeps your streak alive while you still have today to read.
          Each day follows your account’s timezone.
        </p>
        <p>
          Equal streaks share a rank. Pages and EPUB locations are lifetime
          logged totals, shown for context; they never break a tie. Opening a
          book or moving a bookmark does not count until you confirm your
          reading.
        </p>
        <p>
          Your display name and these reading stats are visible to other
          signed-in ReadOn readers automatically. Your email address and book
          details stay private.
        </p>
      </section>
    </div>
  );
}
