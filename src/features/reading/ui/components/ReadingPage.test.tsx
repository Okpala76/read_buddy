import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { BookStatus } from "@/features/books/domain";
import type { BookView } from "@/features/books/ui/book-view";
import { ReadingPage } from "./ReadingPage";

vi.mock("@/features/book-documents/ui/ContinueEpubButton", () => ({
  ContinueEpubButton: ({ bookId }: { bookId: string }) => (
    <button type="button">Resume {bookId}</button>
  ),
}));
vi.mock("@/features/books/ui/components/PhysicalCopyForm", () => ({
  PhysicalCopyForm: () => <div>Print setup form</div>,
}));
vi.mock("./SessionNoteEditor", () => ({ SessionNoteEditor: () => null }));
vi.mock("./LogReadingForm", () => ({
  LogReadingForm: () => <div>Reading log form</div>,
}));

afterEach(cleanup);

const book: BookView = {
  id: "current",
  title: "Current book",
  author: "Example Author",
  totalPages: 280,
  currentPage: 28,
  status: BookStatus.READING,
  completedAt: null,
  createdAt: new Date(0),
  updatedAt: new Date(0),
  progressPercent: 10,
};

const props = {
  dailyTarget: 10,
  recentSessions: [],
  timezone: "Africa/Lagos",
};

it("resumes the current EPUB directly while keeping reading history visible", () => {
  render(
    <ReadingPage
      {...props}
      currentBook={{
        ...book,
        epubProgress: {
          locationIndex: null,
          locationTotal: null,
          progressPercent: null,
        },
      }}
    />,
  );
  expect(screen.getByRole("button", { name: "Resume current" })).toBeVisible();
  expect(screen.getByRole("heading", { name: "Recent reading" })).toBeVisible();
  expect(screen.queryByText("Reading log form")).not.toBeInTheDocument();
});

it("keeps the physical-copy setup ahead of paper logging", () => {
  render(
    <ReadingPage
      {...props}
      currentBook={{ ...book, physicalPagesConfirmed: false }}
    />,
  );
  expect(screen.getByText("Print setup form")).toBeVisible();
  expect(screen.queryByText("Reading log form")).not.toBeInTheDocument();
});
