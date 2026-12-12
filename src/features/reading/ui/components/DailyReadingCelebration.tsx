"use client";

import { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { SessionNoteEditor } from "./SessionNoteEditor";
import {
  BookOpen,
  Flame,
  PartyPopper,
  NotebookPen,
  Users,
  X,
} from "lucide-react";
import { nudgeMyBuddies } from "@/features/streak-buddies/ui/nudge-actions";
import type { DailyCelebration } from "@/features/reading/ui/celebration-types";

export function DailyReadingCelebration({
  celebration,
  onDismiss,
  sessionId,
}: {
  celebration: DailyCelebration | null;
  sessionId?: string;
  onDismiss: () => void;
}) {
  const [step, setStep] = useState(
    celebration ? "streak" : sessionId ? "note" : "friends",
  );
  const Icon =
    step === "streak" ? PartyPopper : step === "note" ? NotebookPen : Users;
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  async function sendNudges() {
    setSending(true);
    setError(null);
    try {
      const response = await nudgeMyBuddies();
      setResult(
        response.alreadySent
          ? "You already used today’s nudge."
          : response.sent > 0
            ? `Encouraged ${response.sent} ${response.sent === 1 ? "buddy" : "buddies"} today!`
            : "All your buddies have already read, received a nudge, or are not active.",
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not send nudges. Try again.",
      );
    } finally {
      setSending(false);
    }
  }
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) onDismiss();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="bg-foreground/60 fixed inset-0 z-[100]" />
        <Dialog.Content
          aria-labelledby={undefined}
          aria-label={
            celebration ? "Daily reading celebration" : "Reading session saved"
          }
          className="bg-background border-border fixed top-1/2 left-1/2 z-[101] max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 space-y-5 overflow-y-auto rounded-2xl border p-6 text-center shadow-xl sm:p-8"
        >
          <button
            type="button"
            aria-label={
              celebration ? "Dismiss celebration" : "Dismiss reading review"
            }
            onClick={onDismiss}
            className="motion-press text-muted-foreground hover:bg-muted absolute top-4 right-4 rounded-lg p-2"
          >
            <X className="size-5" />
          </button>
          <div
            key={step}
            className="motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 space-y-5"
          >
            <div aria-hidden className="mx-auto flex w-1/2 gap-1">
              {[
                ...(celebration ? ["streak"] : []),
                ...(sessionId ? ["note"] : []),
                "friends",
              ].map((item) => (
                <span
                  key={item}
                  className={
                    "h-1.5 flex-1 rounded-full " +
                    (item === step ? "bg-primary" : "bg-muted")
                  }
                />
              ))}
            </div>
            <div className="bg-primary/10 text-primary mx-auto grid size-16 place-items-center rounded-full">
              <Icon className="size-8" aria-hidden="true" />
            </div>
            <div className="space-y-2">
              <Dialog.Title
                tabIndex={-1}
                ref={(node) => {
                  if (node && document.activeElement === document.body)
                    node.focus();
                }}
                className="text-foreground text-2xl font-bold"
              >
                {step === "streak"
                  ? "Great job! 🎉"
                  : step === "note"
                    ? "Reading saved"
                    : "Cheer on your buddies"}
              </Dialog.Title>
              <Dialog.Description className="text-muted-foreground">
                {step === "friends"
                  ? "Want to encourage your streak buddies to read today too?"
                  : step === "streak"
                    ? "You finished today’s first reading session."
                    : "Take a moment to capture what you understood."}
              </Dialog.Description>
            </div>
            {step === "streak" && celebration && (
              <div className="bg-muted/50 space-y-3 rounded-xl p-5">
                <p className="text-foreground font-semibold">
                  <BookOpen
                    className="text-primary mr-2 inline size-4"
                    aria-hidden="true"
                  />
                  {celebration.source === "EPUB"
                    ? `${celebration.locationsRead} locations`
                    : `${celebration.pagesRead} ${celebration.pagesRead === 1 ? "page" : "pages"}`}{" "}
                  of {celebration.bookTitle}
                </p>
                <p className="text-primary flex items-center justify-center gap-2 text-xl font-bold">
                  <Flame className="size-5" aria-hidden="true" />
                  {celebration.streakDays}-day reading streak
                </p>
                <p className="text-muted-foreground text-xs">
                  {celebration.source === "PDF"
                    ? "Read in PDF"
                    : celebration.source === "EPUB"
                      ? "Read in EPUB"
                      : "Physical reading log"}
                </p>
              </div>
            )}
            {step === "streak" && (
              <button
                type="button"
                className="motion-press bg-primary text-primary-foreground min-h-12 w-full rounded-xl font-bold"
                onClick={() => setStep(sessionId ? "note" : "friends")}
              >
                Continue
              </button>
            )}
            {step === "note" && sessionId && (
              <SessionNoteEditor
                sessionId={sessionId}
                onContinue={() => setStep("friends")}
              />
            )}
            {step === "friends" && (
              <>
                {" "}
                <div className="space-y-3">
                  {error && (
                    <p role="alert" className="text-destructive text-sm">
                      {error}
                    </p>
                  )}
                  {result && (
                    <p role="status" className="text-primary text-sm">
                      {result}
                    </p>
                  )}
                  <button
                    type="button"
                    disabled={sending || result !== null}
                    onClick={sendNudges}
                    className="motion-press bg-primary text-primary-foreground min-h-12 w-full rounded-xl px-4 font-semibold disabled:opacity-55"
                  >
                    {sending ? "Sending…" : "Nudge my buddies"}
                  </button>
                  <button
                    type="button"
                    onClick={onDismiss}
                    className="motion-press border-border min-h-12 w-full rounded-xl border px-4 font-semibold"
                  >
                    {result ? "Done" : "Maybe later"}
                  </button>
                </div>
                <p className="text-muted-foreground text-xs">
                  Only active buddies who have not read or received a nudge
                  today will be notified. Your reading is saved.
                </p>
              </>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
