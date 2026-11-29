"use client";

import { QueryClient, queryOptions } from "@tanstack/react-query";
import { BookOpen } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { getDocumentDownload } from "./document-actions";
import { PdfReader } from "./PdfReader";

const PREFETCH_LIMIT = 8 * 1024 * 1024;

function pdfPrefetchOptions(bookId: string) {
  return queryOptions({
    queryKey: ["current-pdf", bookId],
    staleTime: 2 * 60_000,
    gcTime: 2 * 60_000,
    retry: false,
    queryFn: async ({ signal }) => {
      const attachment = await getDocumentDownload({ bookId });
      if (
        signal.aborted ||
        attachment?.contentType !== "application/pdf" ||
        attachment.sizeBytes > PREFETCH_LIMIT
      )
        return null;

      const response = await fetch(attachment.url, {
        cache: "no-store",
        credentials: "omit",
        signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
      });
      if (!response.ok) throw new Error("PDF download failed");
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (bytes.byteLength !== attachment.sizeBytes)
        throw new Error("PDF download was incomplete");

      return { ...attachment, bytes };
    },
  });
}

export function ContinuePdfButton({
  bookId,
  currentPage,
}: {
  bookId: string;
  currentPage: number;
}) {
  const [client] = useState(() => new QueryClient());
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState("");
  const [document, setDocument] = useState<{
    url: string;
    fileName: string;
    bytes?: Uint8Array;
  } | null>(null);

  useEffect(() => {
    const connection = (
      navigator as Navigator & {
        connection?: { saveData?: boolean; effectiveType?: string };
      }
    ).connection;
    if (
      !navigator.onLine ||
      connection?.saveData ||
      ["slow-2g", "2g", "3g"].includes(connection?.effectiveType ?? "")
    )
      return;

    const options = pdfPrefetchOptions(bookId);
    void client.prefetchQuery(options);
    return () => client.removeQueries({ queryKey: options.queryKey });
  }, [bookId, client]);

  async function openPdf() {
    setOpening(true);
    setError("");
    try {
      const options = pdfPrefetchOptions(bookId);
      const query = client.getQueryState(options.queryKey);
      const prefetched =
        query?.fetchStatus === "fetching"
          ? await client.fetchQuery(options).catch(() => null)
          : client.getQueryData(options.queryKey);
      if (prefetched) {
        setDocument(prefetched);
        return;
      }
      const attachment = await getDocumentDownload({ bookId });
      if (attachment?.contentType !== "application/pdf") {
        setError("No PDF is attached to this book.");
        return;
      }
      setDocument(attachment);
    } catch {
      setError("Could not open this PDF. Please try again.");
    } finally {
      setOpening(false);
    }
  }

  return (
    <div>
      <Button
        type="button"
        disabled={opening}
        onClick={() => void openPdf()}
        className="min-h-12 w-full rounded-xl px-5 sm:w-auto"
      >
        <BookOpen aria-hidden="true" />
        {opening ? "Opening PDF…" : "Continue reading"}
      </Button>
      {error && (
        <p role="alert" className="text-destructive mt-2 text-sm">
          {error}
        </p>
      )}
      {document && (
        <PdfReader
          bookId={bookId}
          url={document.url}
          pdfBytes={document.bytes}
          fileName={document.fileName}
          initialCompletedPage={currentPage}
          isReading
          onClose={() => setDocument(null)}
        />
      )}
    </div>
  );
}
