// @vitest-environment node
import { beforeEach, expect, it, vi } from "vitest";
import { addFreeBook } from "./free-book-actions";
import { CatalogEpubUnavailable } from "../infrastructure/catalog-epub-download";
const m = vi.hoisted(() => ({
  auth: vi.fn(),
  catalog: vi.fn(),
  existing: vi.fn(),
  create: vi.fn(),
  remove: vi.fn(),
  download: vi.fn(),
  upload: vi.fn(),
  deleteObject: vi.fn(),
  insert: vi.fn(),
  values: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/server", () => ({ requireAuth: m.auth }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/db/client", () => ({ db: { insert: m.insert } }));
vi.mock("@/features/books/application", () => ({
  CreateBookUseCase: class {
    execute = m.create;
  },
}));
vi.mock("@/features/books/infrastructure", () => ({
  DrizzleBookRepository: class {
    findByUserId = m.existing;
    delete = m.remove;
  },
}));
vi.mock("@/features/books/infrastructure/gutenberg-catalog", () => ({
  getGutenbergCatalogBook: m.catalog,
  searchGutenbergCatalog: vi.fn(),
}));
vi.mock("@/features/book-documents/infrastructure/r2-objects", () => ({
  createUploadUrl: () => ({ url: "https://upload.example.test", headers: {} }),
  deleteDocument: m.deleteObject,
}));
vi.mock("../infrastructure/catalog-epub-download", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("../infrastructure/catalog-epub-download")
  >()),
  downloadCatalogEpub: m.download,
}));
beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  m.auth.mockResolvedValue({ id: "owner" });
  m.catalog.mockResolvedValue({
    id: 2701,
    title: "Moby Dick",
    author: "Melville",
    epubUrl: "https://www.gutenberg.org/ebooks/2701.epub3.images",
  });
  m.existing.mockResolvedValue([]);
  m.create.mockResolvedValue({ id: "new-book" });
  m.download.mockResolvedValue(Buffer.from("validated-epub"));
  m.insert.mockReturnValue({ values: m.values });
  m.upload.mockResolvedValue({ ok: true });
  vi.stubGlobal("fetch", m.upload);
});
import { afterEach } from "vitest";
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
it("attaches a catalog book beyond the original 25 entries", async () => {
  expect(await addFreeBook({ gutenbergId: 2701 })).toEqual({
    ok: true,
    title: "Moby Dick",
  });
  expect(m.catalog).toHaveBeenCalledWith(2701);
  expect(m.values).toHaveBeenCalledWith(
    expect.objectContaining({
      userId: "owner",
      bookId: "new-book",
      format: "EPUB",
    }),
  );
  expect(m.remove).not.toHaveBeenCalled();
});
it("reports a provider outage without leaving a library entry", async () => {
  m.download.mockRejectedValue(new CatalogEpubUnavailable());
  expect(await addFreeBook({ gutenbergId: 16 })).toEqual({
    ok: false,
    error: expect.stringContaining("temporarily unavailable"),
  });
  expect(m.create).not.toHaveBeenCalled();
});
it.each(["upload", "database"])(
  "cleans up a partial %s failure",
  async (stage) => {
    if (stage === "upload") m.upload.mockResolvedValue({ ok: false });
    else m.values.mockRejectedValue(new Error("database"));
    expect((await addFreeBook({ gutenbergId: 16 })).ok).toBe(false);
    expect(m.remove).toHaveBeenCalledWith("new-book", "owner");
    expect(m.deleteObject).toHaveBeenCalledWith(
      expect.stringContaining("users/owner/books/new-book/"),
    );
  },
);
it("rejects duplicates before download", async () => {
  m.existing.mockResolvedValue([{ title: "MOBY DICK", author: "Melville" }]);
  expect((await addFreeBook({ gutenbergId: 2701 })).ok).toBe(false);
  expect(m.download).not.toHaveBeenCalled();
});
