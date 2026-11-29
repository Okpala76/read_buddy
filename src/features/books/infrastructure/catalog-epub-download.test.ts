// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
import JSZip from "jszip";
import {
  CatalogEpubUnavailable,
  downloadCatalogEpub,
} from "./catalog-epub-download";
vi.mock("server-only", () => ({}));
afterEach(() => vi.unstubAllGlobals());
const book = {
  id: 16,
  epubUrl: "https://www.gutenberg.org/ebooks/16.epub3.images",
};
async function validEpub() {
  const zip = new JSZip();
  zip.file("mimetype", "application/epub+zip");
  zip.file(
    "META-INF/container.xml",
    '<container><rootfiles><rootfile full-path="book.opf"/></rootfiles></container>',
  );
  zip.file(
    "book.opf",
    '<package><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Peter Pan</dc:title></metadata><spine><itemref idref="chapter"/></spine></package>',
  );
  return zip.generateAsync({ type: "nodebuffer" });
}
it("downloads legacy catalog entries from the pinned distribution mirror and validates EPUB", async () => {
  const bytes = await validEpub();
  const fetcher = vi
    .fn()
    .mockResolvedValue(new Response(new Uint8Array(bytes)));
  vi.stubGlobal("fetch", fetcher);
  expect(await downloadCatalogEpub(book)).toEqual(bytes);
  expect(fetcher).toHaveBeenCalledWith(
    "https://gutenberg.pglaf.org/cache/epub/16/pg16-images-3.epub",
    expect.objectContaining({ redirect: "error", cache: "no-store" }),
  );
});
it.each([
  "https://evil.test/ebooks/16.epub3.images",
  "https://www.gutenberg.org/ebooks/17.epub3.images",
  "https://www.gutenberg.org/ebooks/16.epub3.images?url=evil",
  "https://user:password@www.gutenberg.org/ebooks/16.epub3.images",
  "http://www.gutenberg.org/ebooks/16.epub3.images",
])("refuses untrusted catalog URL %s before fetching", async (epubUrl) => {
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);
  await expect(downloadCatalogEpub({ ...book, epubUrl })).rejects.toThrow(
    "not trusted",
  );
  expect(fetcher).not.toHaveBeenCalled();
});
it("returns an actionable error for maintenance and transport failures", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(new Response("Maintenance", { status: 503 }))
    .mockRejectedValueOnce(new Error("network"));
  vi.stubGlobal("fetch", fetcher);
  await expect(downloadCatalogEpub(book)).rejects.toBeInstanceOf(
    CatalogEpubUnavailable,
  );
  await expect(downloadCatalogEpub(book)).rejects.toThrow("upload an EPUB");
});
it("rejects an HTML error returned with HTTP 200 and unrelated ZIPs", async () => {
  const zip = await new JSZip()
    .file("unrelated.txt", "hello")
    .generateAsync({ type: "uint8array" });
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(new Response("<html>error</html>"))
      .mockResolvedValueOnce(new Response(new Uint8Array(zip))),
  );
  await expect(downloadCatalogEpub(book)).rejects.toThrow();
  await expect(downloadCatalogEpub(book)).rejects.toThrow();
});
it("enforces the size limit with and without content-length", async () => {
  const cancel = vi.fn();
  const body = new ReadableStream({
    start(c) {
      c.enqueue(new Uint8Array(20 * 1024 * 1024 + 1));
    },
    cancel,
  });
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(
        new Response("x", {
          headers: { "content-length": String(21 * 1024 * 1024) },
        }),
      )
      .mockResolvedValueOnce(new Response(body)),
  );
  await expect(downloadCatalogEpub(book)).rejects.toThrow("20 MB");
  await expect(downloadCatalogEpub(book)).rejects.toThrow("20 MB");
  expect(cancel).toHaveBeenCalled();
});
