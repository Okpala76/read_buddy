import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { BookStatus } from "@/features/books/domain";
import type { BookView } from "@/features/books/ui/book-view";
import { DashboardContent } from "./DashboardContent";

vi.mock("@/features/book-documents/ui/ContinuePdfButton", () => ({
  ContinuePdfButton: () => <button type="button">Continue reading PDF</button>,
}));
vi.mock("@/features/book-documents/ui/ContinueEpubButton", () => ({
  ContinueEpubButton: () => <button type="button">Continue reading</button>,
}));
vi.mock("@/features/push-notifications/ui/PushAdoptionPrompt", () => ({
  PushAdoptionPrompt: () => null,
}));

afterEach(cleanup);

const book: BookView = {
  id: "current",
  title: "The Current Book",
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
  queuedBooks: [],
  queuedBookCount: 0,
  dailyTarget: 10,
  pagesReadToday: 12,
  currentStreak: 3,
  timezone: "Africa/Lagos",
  reminderSettings: { enabled: true, emailEnabled: true },
};

it.each([null, book])("shows today’s goal and streak once", (currentBook) => {
  render(<DashboardContent {...props} currentBook={currentBook} />);
  expect(
    screen.getByRole("progressbar", { name: "Daily reading target" }),
  ).toBeVisible();
  expect(screen.getByText("Daily goal complete")).toBeVisible();
  expect(
    screen.getByRole("link", { name: "3-day reading streak" }),
  ).toHaveAttribute("href", "/analytics");
});

it("gives the current EPUB one resume action, not duplicate Library links", () => {
  render(
    <DashboardContent
      {...props}
      currentBook={{
        ...book,
        epubProgress: {
          locationIndex: 3,
          locationTotal: 10,
          progressPercent: 30,
        },
      }}
    />,
  );
  expect(
    screen.getByRole("button", { name: "Continue reading" }),
  ).toBeVisible();
  expect(screen.queryByText("Open library reader")).not.toBeInTheDocument();
  expect(
    screen.queryByRole("link", { name: "Go to Library" }),
  ).not.toBeInTheDocument();
});

it("keeps print progress hidden until the physical copy is set up", () => {
  render(
    <DashboardContent
      {...props}
      currentBook={{
        ...book,
        documentFormat: "PDF",
        physicalPagesConfirmed: false,
        pdfProgress: { confirmedPage: 20, viewedPage: 25, pageCount: 300 },
      }}
    />,
  );
  expect(screen.getByText("PDF 20/300")).toBeVisible();
  expect(screen.queryByText(/28 of 280|Physical 28/)).not.toBeInTheDocument();
  expect(
    screen.getByRole("link", { name: "Add physical copy" }),
  ).toHaveAttribute("href", "/sessions");
});
