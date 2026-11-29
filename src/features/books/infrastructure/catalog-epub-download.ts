import "server-only";

import { extractDocumentMetadata } from "@/features/book-documents/infrastructure/document-metadata";

const MAX_EPUB_SIZE = 20 * 1024 * 1024;
const MIRROR = "https://gutenberg.pglaf.org";

export class CatalogEpubUnavailable extends Error {
  constructor() {
    super(
      "Free-book downloads are temporarily unavailable. Try again later, or upload an EPUB from your device.",
    );
  }
}

/** Gutenberg's main website is for human visits. Download generated files from
 * its distribution mirror; never fetch a caller-supplied host or follow redirects.
 * Old catalog rows keep working without a catalog rewrite.
 */
export async function downloadCatalogEpub(book: {
  id: number;
  epubUrl: string;
}) {
  const stored = new URL(book.epubUrl);
  const legacyPath = `/ebooks/${book.id}.epub3.images`;
  const filePath = `/cache/epub/${book.id}/pg${book.id}-images-3.epub`;
  if (
    !Number.isSafeInteger(book.id) ||
    book.id < 1 ||
    stored.protocol !== "https:" ||
    stored.port ||
    stored.username ||
    stored.password ||
    stored.search ||
    stored.hash ||
    !(
      (stored.hostname === "www.gutenberg.org" &&
        stored.pathname === legacyPath) ||
      (stored.origin === MIRROR && stored.pathname === filePath)
    )
  ) {
    throw new Error("Catalog EPUB URL is not trusted");
  }
  const url = `${MIRROR}${filePath}`;
  let response: Response;
  try {
    response = await fetch(url, {
      signal: AbortSignal.timeout(25_000),
      redirect: "error",
      cache: "no-store",
    });
  } catch {
    throw new CatalogEpubUnavailable();
  }
  if (!response.ok || !response.body) {
    await response.body?.cancel();
    throw new CatalogEpubUnavailable();
  }
  if (Number(response.headers.get("content-length") || "0") > MAX_EPUB_SIZE) {
    await response.body.cancel();
    throw new Error("EPUB exceeds 20 MB");
  }
  const chunks: Uint8Array[] = [];
  let length = 0;
  const reader = response.body.getReader();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > MAX_EPUB_SIZE) throw new Error("EPUB exceeds 20 MB");
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
  const bytes = Buffer.concat(chunks, length);
  // ZIP magic alone also accepts unrelated archives and error-page ZIPs.
  await extractDocumentMetadata(
    bytes,
    "application/epub+zip",
    `gutenberg-${book.id}.epub`,
  );
  return bytes;
}
