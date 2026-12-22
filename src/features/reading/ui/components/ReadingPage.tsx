import { PhysicalCopyForm } from "@/features/books/ui/components/PhysicalCopyForm";
import { ContinueEpubButton } from "@/features/book-documents/ui/ContinueEpubButton";
import type { BookView } from "@/features/books/ui/book-view";
import { LogReadingForm } from "./LogReadingForm";
import { SessionList, type SessionData } from "./SessionList";

export function ReadingPage({
  currentBook,
  dailyTarget,
  recentSessions,
  timezone,
}: {
  currentBook: BookView | null;
  dailyTarget: number;
  recentSessions: SessionData[];
  timezone: string;
}) {
  return (
    <div className="space-y-10">
      <header className="max-w-2xl">
        <h1 className="text-foreground mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">
          {currentBook?.epubProgress ? "Continue reading" : "Log reading"}
        </h1>
      </header>

      {currentBook?.physicalPagesConfirmed === false ? (
        <section className="bg-card mx-auto max-w-xl space-y-4 rounded-2xl border p-5">
          <h2 className="text-xl font-bold">
            Set up your physical copy of {currentBook.title}
          </h2>
          <PhysicalCopyForm book={currentBook} />
        </section>
      ) : currentBook?.epubProgress ? (
        <section className="border-border space-y-3 rounded-xl border p-5">
          <h2 className="font-semibold">{currentBook.title}</h2>
          <ContinueEpubButton key={currentBook.id} bookId={currentBook.id} />
        </section>
      ) : (
        <LogReadingForm currentBook={currentBook} dailyTarget={dailyTarget} />
      )}

      <section className="border-border border-t pt-8">
        <div className="mb-4">
          <p className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
            History
          </p>
          <h2 className="text-foreground mt-1 text-xl font-semibold">
            Recent reading
          </h2>
        </div>
        <SessionList sessions={recentSessions} timezone={timezone} />
      </section>
    </div>
  );
}
