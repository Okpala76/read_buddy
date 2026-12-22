"use client";

import { BookOpen } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { getDocumentDownload } from "./document-actions";
import { EpubReader } from "./EpubReader";

export function ContinueEpubButton({ bookId }: { bookId: string }) {
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState("");
  const [attachment, setAttachment] = useState<{
    url: string;
    fileName: string;
  } | null>(null);

  async function openEpub() {
    setOpening(true);
    setError("");
    try {
      const document = await getDocumentDownload({ bookId });
      if (document?.contentType !== "application/epub+zip") {
        setError("No EPUB is attached to this book.");
        return;
      }
      setAttachment(document);
    } catch {
      setError("Could not open this EPUB. Please try again.");
    } finally {
      setOpening(false);
    }
  }

  return (
    <div>
      <Button
        type="button"
        disabled={opening}
        onClick={() => void openEpub()}
        className="min-h-12 w-full rounded-xl px-5 sm:w-auto"
      >
        <BookOpen aria-hidden="true" />
        {opening ? "Opening EPUB…" : "Continue reading"}
      </Button>
      {error && (
        <p role="alert" className="text-destructive mt-2 text-sm">
          {error}
        </p>
      )}
      {attachment && (
        <EpubReader
          bookId={bookId}
          url={attachment.url}
          fileName={attachment.fileName}
          isReading
          onClose={() => setAttachment(null)}
        />
      )}
    </div>
  );
}
