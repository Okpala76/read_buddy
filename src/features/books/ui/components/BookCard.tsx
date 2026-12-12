"use client";

import Link from "next/link";
import { BookDocumentControl } from "@/features/book-documents/ui/BookDocumentControl";
import { useId, useState, useTransition } from "react";
import {
  BookOpen,
  CheckCircle2,
  Loader2,
  Play,
  RotateCcw,
  Trash2,
  Undo2,
} from "lucide-react";

import {
  attachPhysicalCopy,
  deleteBook,
  reopenCompletedBook,
  requeueBook,
  startBook,
} from "@/features/books/ui/book-actions";
import { BookStatus } from "@/features/books/domain";
import { overallConfirmedProgress } from "@/features/books/domain/overall-confirmed-progress";
import type { BookView } from "@/features/books/ui/book-view";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";

interface BookCardProps {
  book: BookView;
  isCurrentReading?: boolean;
  hasCurrentReading?: boolean;
}

export function BookCard({
  book,
  isCurrentReading = false,
  hasCurrentReading = false,
}: BookCardProps) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [undoResumePage, setUndoResumePage] = useState("");
  const [undoError, setUndoError] = useState<string | null>(null);
  const [undoOpen, setUndoOpen] = useState(false);
  const [removeOpen, setRemoveOpen] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const undoPageId = useId();

  const remainingPages = Math.max(0, book.totalPages - book.currentPage);
  const isEpub = book.epubProgress !== undefined;
  const isPdf = book.documentFormat === "PDF" || book.pdfProgress !== undefined;
  const shownPercent = isEpub
    ? (book.epubProgress?.progressPercent ?? 0)
    : overallConfirmedProgress(book, book.pdfProgress);
  const canStartQueuedBook =
    book.status === BookStatus.QUEUED && !hasCurrentReading;

  function handleAction(action: () => Promise<unknown>) {
    startTransition(async () => {
      try {
        setError(null);
        await action();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Action failed");
      }
    });
  }

  function handleRemoveBook() {
    startTransition(async () => {
      setRemoveError(null);
      try {
        await deleteBook({ bookId: book.id });
        setRemoveOpen(false);
      } catch (err) {
        setRemoveError(
          err instanceof Error
            ? err.message
            : "Could not remove the book. Please try again.",
        );
      }
    });
  }

  function handleUndoComplete() {
    startTransition(async () => {
      try {
        setUndoError(null);
        const page = Number(undoResumePage);
        if (
          undoResumePage.trim() === "" ||
          !Number.isInteger(page) ||
          page < 0 ||
          page >= book.totalPages
        ) {
          setUndoError(`Enter a page between 0 and ${book.totalPages - 1}`);
          return;
        }

        await reopenCompletedBook({
          bookId: book.id,
          resumePage: page,
        });
        setUndoResumePage("");
        setUndoOpen(false);
      } catch (err) {
        setUndoError(
          err instanceof Error ? err.message : "Failed to reopen book",
        );
      }
    });
  }

  const statusLabel =
    book.status === BookStatus.READING
      ? "Reading now"
      : book.status === BookStatus.QUEUED
        ? "Up next"
        : "Finished";

  return (
    <article
      className={cn(
        "border-border bg-card rounded-2xl border p-4 shadow-sm transition-shadow focus-within:shadow-md hover:shadow-md sm:p-5",
        (isCurrentReading || book.status === BookStatus.READING) &&
          "border-primary/30 bg-primary/5",
      )}
    >
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 gap-y-4">
        <div
          className={cn(
            "border-primary/30 grid h-16 w-11 shrink-0 place-items-center rounded-xl border-l-4 shadow-sm",
            isCurrentReading
              ? "bg-primary text-primary-foreground"
              : "bg-muted text-muted-foreground",
          )}
        >
          {book.status === BookStatus.COMPLETED ? (
            <CheckCircle2 className="size-5" aria-hidden="true" />
          ) : (
            <BookOpen className="size-5" aria-hidden="true" />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-foreground min-w-0 text-lg font-bold break-words">
              {book.title}
            </h3>
            <span className="bg-secondary text-secondary-foreground rounded-full px-2 py-1 text-xs font-medium">
              {statusLabel}
            </span>
          </div>
          <p className="text-muted-foreground mt-0.5 text-sm break-words">
            {book.author}
          </p>

          <div className="mt-4">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-1 text-xs">
              <span className="text-muted-foreground">
                {isEpub
                  ? book.epubProgress?.locationIndex &&
                    book.epubProgress?.locationTotal
                    ? `Location ${book.epubProgress.locationIndex} of ${book.epubProgress.locationTotal}`
                    : "EPUB · Ready to read"
                  : book.pdfProgress
                    ? `PDF ${book.pdfProgress.confirmedPage} of ${book.pdfProgress.pageCount} pages`
                    : isPdf
                      ? "PDF · Ready to read"
                      : `${book.currentPage} of ${book.totalPages} pages`}
              </span>
              <span className="text-muted-foreground">
                {shownPercent}% overall complete
              </span>
            </div>
            <div
              className="bg-muted h-2 overflow-hidden rounded-full"
              role="progressbar"
              aria-label={`${book.title} progress`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={shownPercent}
            >
              <div
                className="bg-primary motion-progress h-full w-full rounded-full"
                style={{
                  transform: `scaleX(${shownPercent / 100})`,
                }}
              />
            </div>
          </div>

          {book.status === BookStatus.READING && !isEpub && !isPdf && (
            <p className="text-muted-foreground mt-2 text-xs">
              {remainingPages} pages remaining. Log reading to update progress.
            </p>
          )}

          {book.status === BookStatus.COMPLETED && book.completedAt && (
            <p className="text-muted-foreground mt-2 text-xs">
              Finished {book.completedAt.toLocaleDateString()}
            </p>
          )}

          {book.status === BookStatus.QUEUED && hasCurrentReading && (
            <p className="text-muted-foreground mt-2 text-xs">
              Move your current book back to the queue before starting this one.
            </p>
          )}

          {isPdf && (
            <p className="text-muted-foreground mt-2 text-xs">
              Print page {book.currentPage} of {book.totalPages}. PDF progress
              is tracked separately. Overall progress uses the furthest
              confirmed percentage.
            </p>
          )}
          {isPdf && book.status !== BookStatus.COMPLETED && (
            <details className="mt-3 text-sm">
              <summary className="text-primary cursor-pointer py-2 font-semibold">
                Set up physical copy
              </summary>
              <form
                key={book.totalPages + "-" + book.currentPage}
                className="grid gap-3"
                onChange={() => setSaved(false)}
                onSubmit={(event) => {
                  event.preventDefault();
                  const fields = new FormData(event.currentTarget);
                  handleAction(async () => {
                    await attachPhysicalCopy({
                      bookId: book.id,
                      firstPage: Number(fields.get("first")),
                      lastPage: Number(fields.get("last")),
                      expectedPage: book.currentPage,
                      expectedTotal: book.totalPages,
                    });
                    setSaved(true);
                  });
                }}
              >
                <p>
                  Choose the next page to read. Earlier pages won’t earn streak
                  credit. Your PDF stays unchanged.
                </p>
                <label>
                  Next physical page
                  <Input
                    name="first"
                    type="number"
                    min={1}
                    required
                    readOnly={book.currentPage > 0}
                    defaultValue={book.currentPage + 1}
                  />
                </label>
                <label>
                  Final physical page
                  <Input
                    name="last"
                    type="number"
                    min={book.currentPage + 1}
                    required
                    defaultValue={book.totalPages}
                  />
                </label>
                <Button disabled={isPending}>Save physical copy</Button>
                {saved && (
                  <p role="status">
                    Saved.{" "}
                    {book.status === BookStatus.READING
                      ? "Use Log reading for your print edition."
                      : "Start reading to log pages."}
                  </p>
                )}
              </form>
            </details>
          )}
          <BookDocumentControl
            bookId={book.id}
            documentFormat={book.documentFormat}
            currentPage={book.currentPage}
            isReading={book.status === BookStatus.READING}
          />

          {error && (
            <p className="text-destructive mt-3 text-sm" role="alert">
              {error}
            </p>
          )}
        </div>

        <div className="col-span-2 flex flex-wrap items-center gap-2 border-t pt-3 [&>:first-child]:grow sm:[&>:first-child]:grow-0">
          {book.status === BookStatus.READING && (
            <>
              {!isEpub && (
                <Link
                  href="/sessions"
                  className="bg-primary text-primary-foreground hover:bg-primary/90 motion-press inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-3.5 text-sm font-semibold transition-colors"
                >
                  <BookOpen className="size-4" aria-hidden="true" />
                  {isPdf ? "Log physical pages" : "Log reading"}
                </Link>
              )}
              <button
                type="button"
                onClick={() =>
                  handleAction(() => requeueBook({ bookId: book.id }))
                }
                disabled={isPending}
                className="border-border bg-background text-foreground hover:bg-muted motion-press inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border px-3.5 text-sm font-medium transition-colors disabled:opacity-50"
              >
                {isPending ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Undo2 className="size-4" aria-hidden="true" />
                )}
                Move to queue
              </button>
            </>
          )}

          {book.status === BookStatus.QUEUED && (
            <button
              type="button"
              onClick={() => handleAction(() => startBook({ bookId: book.id }))}
              disabled={isPending || !canStartQueuedBook}
              title={
                canStartQueuedBook
                  ? "Start reading this book"
                  : "Move your current book back to the queue first"
              }
              className="bg-primary text-primary-foreground hover:bg-primary/90 motion-press inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-3.5 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45"
            >
              {isPending ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Play className="size-4" aria-hidden="true" />
              )}
              Start reading
            </button>
          )}

          {book.status !== BookStatus.COMPLETED && (
            <AlertDialog
              open={removeOpen}
              onOpenChange={(open) => {
                if (isPending) return;
                setRemoveOpen(open);
                if (open) setRemoveError(null);
              }}
            >
              <AlertDialogTrigger asChild>
                <button
                  type="button"
                  disabled={isPending}
                  className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive motion-press inline-flex size-11 items-center justify-center rounded-lg transition-colors disabled:opacity-50"
                  aria-label={`Remove ${book.title} from library`}
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Remove this book?</AlertDialogTitle>
                  <AlertDialogDescription>
                    {book.title} will disappear from your library. Reading
                    sessions you already logged will stay in your history,
                    streak, and analytics.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                {removeError && (
                  <p className="text-destructive text-sm" role="alert">
                    {removeError}
                  </p>
                )}
                <AlertDialogFooter>
                  <AlertDialogCancel disabled={isPending}>
                    Keep book
                  </AlertDialogCancel>
                  <Button
                    type="button"
                    variant="destructive"
                    disabled={isPending}
                    onClick={handleRemoveBook}
                  >
                    {isPending && (
                      <Loader2
                        className="size-4 animate-spin"
                        aria-hidden="true"
                      />
                    )}
                    Remove book
                  </Button>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}

          {book.status === BookStatus.COMPLETED && (
            <AlertDialog
              open={undoOpen}
              onOpenChange={(open) => {
                setUndoOpen(open);
                if (open) setUndoError(null);
              }}
            >
              <AlertDialogTrigger asChild>
                <button
                  type="button"
                  disabled={isPending}
                  className="border-border bg-background text-foreground hover:bg-muted motion-press inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border px-3.5 text-sm font-medium transition-colors disabled:opacity-50"
                >
                  <RotateCcw className="size-4" aria-hidden="true" />
                  Reopen
                </button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Reopen {book.title}?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Enter the page you were actually on. If another book is
                    active, this one will return to Up next instead.
                  </AlertDialogDescription>
                </AlertDialogHeader>

                <div className="space-y-2">
                  <Label htmlFor={undoPageId}>Resume page</Label>
                  <Input
                    id={undoPageId}
                    type="number"
                    min={0}
                    max={book.totalPages - 1}
                    value={undoResumePage}
                    onChange={(event) => setUndoResumePage(event.target.value)}
                    placeholder={`0-${book.totalPages - 1}`}
                    aria-invalid={Boolean(undoError)}
                    aria-describedby={
                      undoError ? `${undoPageId}-error` : undefined
                    }
                    autoFocus
                  />
                  {undoError && (
                    <p
                      id={`${undoPageId}-error`}
                      className="text-destructive text-sm"
                      role="alert"
                    >
                      {undoError}
                    </p>
                  )}
                </div>

                <AlertDialogFooter>
                  <AlertDialogCancel disabled={isPending}>
                    Cancel
                  </AlertDialogCancel>
                  <Button
                    type="button"
                    onClick={handleUndoComplete}
                    disabled={isPending}
                  >
                    Reopen book
                  </Button>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </div>
      </div>
    </article>
  );
}
