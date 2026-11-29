import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

const download = vi.hoisted(() => vi.fn());
vi.mock("./document-actions", () => ({ getDocumentDownload: download }));
vi.mock("./PdfReader", () => ({
  PdfReader: ({ pdfBytes }: { pdfBytes?: Uint8Array }) => (
    <div>{pdfBytes ? "Reader with prefetched PDF" : "Reader with PDF URL"}</div>
  ),
}));

import { ContinuePdfButton } from "./ContinuePdfButton";

const attachment = {
  contentType: "application/pdf",
  fileName: "book.pdf",
  sizeBytes: 3,
  url: "https://storage.example.test/book.pdf",
};

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

it("reuses the dashboard download when the reader opens during prefetch", async () => {
  download.mockResolvedValue(attachment);
  let resolveDownload: (response: Response) => void = () => undefined;
  const fetchPdf = vi.fn(
    () =>
      new Promise<Response>((resolve) => {
        resolveDownload = resolve;
      }),
  );
  vi.stubGlobal("fetch", fetchPdf);
  render(<ContinuePdfButton bookId="active-book" currentPage={18} />);
  await waitFor(() => expect(fetchPdf).toHaveBeenCalledOnce());

  fireEvent.click(screen.getByRole("button", { name: "Continue reading" }));
  resolveDownload(new Response(new Uint8Array([1, 2, 3])));

  expect(await screen.findByText("Reader with prefetched PDF")).toBeVisible();
  expect(download).toHaveBeenCalledOnce();
  expect(fetchPdf).toHaveBeenCalledOnce();
});

it("opens a larger PDF on demand without prefetching the file", async () => {
  download.mockResolvedValue({ ...attachment, sizeBytes: 9 * 1024 * 1024 });
  const fetchPdf = vi.fn();
  vi.stubGlobal("fetch", fetchPdf);
  render(<ContinuePdfButton bookId="active-book" currentPage={18} />);
  await waitFor(() => expect(download).toHaveBeenCalledOnce());

  fireEvent.click(screen.getByRole("button", { name: "Continue reading" }));
  expect(await screen.findByText("Reader with PDF URL")).toBeVisible();
  expect(fetchPdf).not.toHaveBeenCalled();
});
