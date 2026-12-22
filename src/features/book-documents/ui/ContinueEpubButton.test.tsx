import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ContinueEpubButton } from "./ContinueEpubButton";

const getDocumentDownload = vi.hoisted(() => vi.fn());
vi.mock("./document-actions", () => ({ getDocumentDownload }));
vi.mock("./EpubReader", () => ({
  EpubReader: ({
    bookId,
    fileName,
    isReading,
    onClose,
  }: {
    bookId: string;
    fileName: string;
    isReading: boolean;
    onClose: () => void;
  }) => (
    <button type="button" onClick={onClose}>
      Close {fileName} ({bookId}, active: {String(isReading)})
    </button>
  ),
}));

afterEach(() => {
  cleanup();
  getDocumentDownload.mockReset();
});

describe("ContinueEpubButton", () => {
  it("opens the current book in the existing reader and can close it", async () => {
    getDocumentDownload.mockResolvedValue({
      contentType: "application/epub+zip",
      url: "https://example.test/book.epub",
      fileName: "book.epub",
    });
    render(<ContinueEpubButton bookId="current-book" />);
    fireEvent.click(screen.getByRole("button", { name: "Continue reading" }));
    const close = await screen.findByRole("button", {
      name: "Close book.epub (current-book, active: true)",
    });
    expect(getDocumentDownload).toHaveBeenCalledWith({
      bookId: "current-book",
    });
    fireEvent.click(close);
    expect(close).not.toBeInTheDocument();
  });

  it("shows a retryable error without opening the wrong document type", async () => {
    getDocumentDownload
      .mockRejectedValueOnce(new Error("Download failed"))
      .mockResolvedValueOnce({ contentType: "application/pdf" });
    render(<ContinueEpubButton bookId="current-book" />);
    const button = screen.getByRole("button", { name: "Continue reading" });
    fireEvent.click(button);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Please try again",
    );
    fireEvent.click(button);
    expect(await screen.findByRole("alert")).toHaveTextContent("No EPUB");
    expect(
      screen.queryByRole("button", { name: /Close/ }),
    ).not.toBeInTheDocument();
  });
});
