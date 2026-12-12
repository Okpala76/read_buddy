"use client";

import { useId, useState } from "react";
import { saveReadingNote } from "../session-note-actions";

export function SessionNoteEditor({
  sessionId,
  initialNote = "",
  onSaved,
  onContinue,
}: {
  sessionId: string;
  initialNote?: string;
  onContinue?: () => void;
  onSaved?: (content: string) => void;
}) {
  const id = useId();
  const [content, setContent] = useState(initialNote);
  const [saved, setSaved] = useState(initialNote);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  return (
    <form
      className="space-y-2 text-left"
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        setError("");
        setNotice("");
        try {
          const result = await saveReadingNote({ sessionId, content });
          setContent(result.content);
          setSaved(result.content);
          onSaved?.(result.content);
          setNotice("Note saved. Only you can see it.");
        } catch {
          setError(
            "Your reading is saved, but the note could not be saved. Please try again.",
          );
        } finally {
          setBusy(false);
        }
      }}
    >
      <label
        htmlFor={id}
        className="text-foreground block text-sm font-semibold"
      >
        What did you understand from this reading?
      </label>
      <textarea
        id={id}
        disabled={busy}
        value={content}
        onChange={(event) => {
          setContent(event.target.value);
          setNotice("");
        }}
        maxLength={4000}
        rows={3}
        placeholder="A main idea, something you learned, or a question to come back to…"
        className="border-input bg-background text-foreground focus-visible:ring-ring w-full resize-y rounded-lg border px-3 py-2 text-sm focus-visible:ring-2"
        aria-describedby={`${id}-help`}
      />
      <p id={`${id}-help`} className="text-muted-foreground text-xs">
        Optional · Private to you · {content.length}/4,000 characters
      </p>
      <button
        type="submit"
        disabled={busy || content.trim() === saved}
        className="border-border motion-press min-h-11 rounded-lg border px-4 py-2 text-sm font-semibold disabled:opacity-50"
      >
        {busy ? "Saving note…" : "Save note"}
      </button>
      {onContinue && (
        <button
          type="button"
          disabled={busy || content.trim() !== saved}
          className="bg-primary text-primary-foreground motion-press min-h-12 w-full rounded-xl font-semibold disabled:opacity-50"
          onClick={onContinue}
        >
          {saved ? "Continue" : "Skip note"}
        </button>
      )}
      {notice && (
        <p role="status" className="text-primary text-sm">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}
    </form>
  );
}
