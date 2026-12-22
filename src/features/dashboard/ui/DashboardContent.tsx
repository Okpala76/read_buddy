import Link from "next/link";
import { ContinueEpubButton } from "@/features/book-documents/ui/ContinueEpubButton";
import { ContinuePdfButton } from "@/features/book-documents/ui/ContinuePdfButton";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Flame,
  Library,
} from "lucide-react";

import type { BookView } from "@/features/books/ui/book-view";
import { overallConfirmedProgress } from "@/features/books/domain/overall-confirmed-progress";
import { PushAdoptionPrompt } from "@/features/push-notifications/ui/PushAdoptionPrompt";

interface DashboardContentProps {
  currentBook: BookView | null;
  queuedBooks: BookView[];
  queuedBookCount: number;
  dailyTarget: number;
  pagesReadToday: number;
  hasReadToday?: boolean;
  currentStreak: number;
  timezone: string;
  reminderSettings: {
    enabled: boolean;
    emailEnabled: boolean;
  };
}

export function DashboardContent({
  currentBook,
  queuedBooks,
  queuedBookCount,
  dailyTarget,
  pagesReadToday,
  hasReadToday: hasAnyReading,
  currentStreak,
  timezone,
  reminderSettings,
}: DashboardContentProps) {
  const safeTarget = Math.max(1, dailyTarget);
  const dailyProgress = Math.min(
    100,
    Math.round((pagesReadToday / safeTarget) * 100),
  );
  const dailyGoalComplete = pagesReadToday >= safeTarget;
  const hasReadToday = hasAnyReading ?? pagesReadToday > 0;
  const isEpub =
    currentBook?.documentFormat === "EPUB" ||
    Boolean(currentBook?.epubProgress);
  const todayLabel = new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
    timeZone: timezone,
  }).format(new Date());

  const bookProgress = currentBook
    ? (currentBook.epubProgress?.progressPercent ??
      overallConfirmedProgress(currentBook, currentBook.pdfProgress))
    : 0;

  const streakMessage = hasReadToday
    ? "Streak protected today"
    : currentStreak > 0
      ? "Read today to keep it going"
      : "Start a new streak today";

  return (
    <div className="space-y-8">
      <header className="flex items-start justify-between gap-4">
        <div>
          <p className="text-muted-foreground text-sm font-medium">
            {todayLabel}
          </p>
          <h1 className="text-foreground mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">
            {currentBook ? "Continue reading" : "Choose your next book"}
          </h1>
        </div>
      </header>

      {currentBook ? (
        <section className="border-border bg-card overflow-hidden rounded-2xl border shadow-sm">
          <div className="p-5 sm:p-7 lg:p-8">
            <div className="text-primary mb-6 flex items-center gap-2 text-sm font-medium">
              <span
                className="bg-primary size-2 rounded-full"
                aria-hidden="true"
              />
              Currently reading
            </div>

            <div className="max-w-2xl">
              <p className="text-muted-foreground text-sm">
                {currentBook.author}
              </p>
              <h2 className="text-foreground mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">
                {currentBook.title}
              </h2>

              <div className="mt-7 space-y-2">
                <div className="flex items-center justify-between gap-4 text-sm">
                  <span className="text-foreground font-medium">
                    {currentBook.epubProgress
                      ? `EPUB · ${currentBook.epubProgress.progressPercent ?? 0}% confirmed`
                      : currentBook.physicalPagesConfirmed === false
                        ? currentBook.pdfProgress
                          ? `PDF ${currentBook.pdfProgress.confirmedPage}/${currentBook.pdfProgress.pageCount}`
                          : "PDF"
                        : currentBook.pdfProgress
                          ? `Physical ${currentBook.currentPage}/${currentBook.totalPages} · PDF ${currentBook.pdfProgress.confirmedPage}/${currentBook.pdfProgress.pageCount}`
                          : `${currentBook.currentPage} of ${currentBook.totalPages} pages`}
                  </span>
                  <span className="text-muted-foreground">
                    {bookProgress}% overall complete
                  </span>
                </div>
                <div
                  className="bg-muted h-2.5 overflow-hidden rounded-full"
                  role="progressbar"
                  aria-label="Book progress"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={bookProgress}
                >
                  <div
                    className="bg-primary motion-progress h-full w-full rounded-full"
                    style={{ transform: `scaleX(${bookProgress / 100})` }}
                  />
                </div>
              </div>
            </div>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              {currentBook.documentFormat === "PDF" ? (
                <ContinuePdfButton
                  key={currentBook.id}
                  bookId={currentBook.id}
                  currentPage={currentBook.currentPage}
                />
              ) : isEpub ? (
                <ContinueEpubButton
                  key={currentBook.id}
                  bookId={currentBook.id}
                />
              ) : (
                <Link
                  href="/sessions"
                  className="bg-primary text-primary-foreground hover:bg-primary/90 motion-press inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold transition-colors"
                >
                  <BookOpen className="size-4" aria-hidden="true" />
                  Log reading
                </Link>
              )}
              {currentBook.documentFormat === "PDF" && (
                <Link
                  href="/sessions"
                  className="motion-press bg-secondary text-secondary-foreground hover:bg-accent inline-flex min-h-12 items-center justify-center rounded-xl px-5 text-sm font-semibold"
                >
                  {currentBook.physicalPagesConfirmed === false
                    ? "Add physical copy"
                    : "Log physical pages"}
                </Link>
              )}
              {!isEpub && (
                <Link
                  href="/books"
                  className="border-border bg-background hover:bg-muted motion-press inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border px-5 text-sm font-semibold transition-colors"
                >
                  Go to Library
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              )}
            </div>
          </div>
        </section>
      ) : (
        <section className="border-border bg-card rounded-2xl border p-6 shadow-sm sm:p-8">
          <div className="max-w-2xl">
            <div className="bg-primary/10 text-primary mb-5 grid size-12 place-items-center rounded-2xl">
              <Library className="size-6" aria-hidden="true" />
            </div>
            <h2 className="text-foreground text-2xl font-semibold tracking-tight">
              No book is active right now
            </h2>
            <p className="text-muted-foreground mt-2">
              Choose a book from your library and ReadOn will make it the focus
              of your Home screen.
            </p>
            <Link
              href="/books"
              className="bg-primary text-primary-foreground hover:bg-primary/90 motion-press mt-6 inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold transition-colors"
            >
              Choose a book
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
        </section>
      )}

      <section
        aria-label="Today’s reading"
        className="border-border bg-card grid gap-4 rounded-2xl border p-5 sm:grid-cols-2"
      >
        <div>
          <p className="text-foreground text-sm font-semibold">
            {pagesReadToday} of {dailyTarget} pages today
          </p>
          <div
            className="bg-muted mt-2 h-2 overflow-hidden rounded-full"
            role="progressbar"
            aria-label="Daily reading target"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={dailyProgress}
          >
            <div
              className="bg-primary motion-progress h-full w-full rounded-full"
              style={{ transform: `scaleX(${dailyProgress / 100})` }}
            />
          </div>
          {dailyGoalComplete && (
            <p className="text-primary mt-2 flex items-center gap-1 text-sm">
              <CheckCircle2 className="size-4" aria-hidden="true" />
              Daily goal complete
            </p>
          )}
        </div>
        <div className="flex items-start gap-2">
          <Flame
            className="text-primary mt-0.5 size-4 shrink-0"
            aria-hidden="true"
          />
          <div>
            <Link
              href="/analytics"
              className="text-foreground text-sm font-semibold hover:underline"
            >
              {currentStreak}-day reading streak
            </Link>
            <p className="text-muted-foreground text-sm">{streakMessage}</p>
          </div>
        </div>
      </section>

      <section>
        <div className="mb-4 flex items-end justify-between gap-4">
          <div>
            <p className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
              Next up
            </p>
            <h2 className="text-foreground mt-1 text-xl font-semibold">
              Your reading queue
            </h2>
          </div>
          {queuedBookCount > 0 && (
            <Link href="/books" className="text-primary text-sm font-semibold">
              View library
            </Link>
          )}
        </div>

        <div className="border-border bg-card overflow-hidden rounded-2xl border">
          {queuedBooks.length === 0 ? (
            <div className="p-6 sm:p-7">
              <p className="text-foreground font-medium">
                Your queue is clear.
              </p>
              <p className="text-muted-foreground mt-1 text-sm">
                Add another book when you know what you want to read next.
              </p>
              <Link
                href="/books"
                className="text-primary mt-4 inline-flex items-center gap-1 text-sm font-semibold"
              >
                Add a book
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </div>
          ) : (
            <ul className="divide-border divide-y">
              {queuedBooks.map((book) => (
                <li key={book.id}>
                  <Link
                    href="/books"
                    className="hover:bg-muted/50 flex items-center gap-4 p-4 transition-colors sm:px-5"
                  >
                    <div className="bg-primary/10 text-primary grid size-11 shrink-0 place-items-center rounded-xl">
                      <BookOpen className="size-5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-foreground truncate font-medium">
                        {book.title}
                      </p>
                      <p className="text-muted-foreground truncate text-sm">
                        {book.author} ·{" "}
                        {book.epubProgress
                          ? "EPUB"
                          : book.physicalPagesConfirmed === false
                            ? "PDF"
                            : `${book.totalPages} pages`}
                      </p>
                    </div>
                    <ArrowRight
                      className="text-muted-foreground size-4 shrink-0"
                      aria-hidden="true"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {currentBook && <PushAdoptionPrompt {...reminderSettings} />}
    </div>
  );
}
