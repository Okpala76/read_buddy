import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LogReadingForm } from "./LogReadingForm";

const { logReadingMock, nudgeMock, refreshMock } = vi.hoisted(() => ({
  logReadingMock: vi.fn(),
  nudgeMock: vi.fn(),
  refreshMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: refreshMock }),
}));
vi.mock("@/features/streak-buddies/ui/nudge-actions", () => ({
  nudgeMyBuddies: nudgeMock,
}));
vi.mock("@/features/reading/ui/reading-actions", () => ({
  logReading: logReadingMock,
}));

const book = {
  id: "550e8400-e29b-41d4-a716-446655440001",
  title: "A Long Read",
  author: "Someone",
  currentPage: 85,
  totalPages: 300,
};

afterEach(cleanup);

describe("LogReadingForm", () => {
  beforeEach(() => {
    logReadingMock.mockReset().mockResolvedValue({
      pagesRead: 15,
      newCurrentPage: 100,
      wasCompleted: false,
    });
    refreshMock.mockReset();
    nudgeMock
      .mockReset()
      .mockResolvedValue({ sent: 1, skipped: 0, alreadySent: false });
  });

  it("automatically previews pages read from the previous page", () => {
    render(<LogReadingForm currentBook={book} dailyTarget={20} />);

    expect(screen.getByText(/Last saved page: 85 of 300/)).toBeVisible();
    fireEvent.change(screen.getByLabelText("What page did you stop at?"), {
      target: { value: "100" },
    });

    expect(screen.getByText("15 pages read")).toBeVisible();
    expect(screen.getByRole("button", { name: "Save page 100" })).toBeEnabled();
  });

  it("submits only the ending page and confirms actual saved delta", async () => {
    render(<LogReadingForm currentBook={book} dailyTarget={20} />);
    fireEvent.change(screen.getByLabelText("What page did you stop at?"), {
      target: { value: "100" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save page 100" }));

    await waitFor(() =>
      expect(logReadingMock).toHaveBeenCalledWith({
        bookId: book.id,
        endPage: 100,
        mood: null,
      }),
    );
    expect(
      await screen.findByText(/15 pages logged\. You reached page 100/),
    ).toBeVisible();
    expect(refreshMock).toHaveBeenCalledOnce();
  });

  it("separates first-day celebration, optional note and nudge", async () => {
    logReadingMock.mockResolvedValueOnce({
      sessionId: book.id,
      pagesRead: 15,
      newCurrentPage: 100,
      wasCompleted: false,
      celebration: {
        bookTitle: "A Long Read",
        pagesRead: 15,
        streakDays: 3,
        source: "PHYSICAL",
      },
    });
    render(<LogReadingForm currentBook={book} dailyTarget={20} />);
    fireEvent.change(screen.getByLabelText("What page did you stop at?"), {
      target: { value: "100" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save page 100" }));
    expect(
      await screen.findByRole("dialog", { name: "Daily reading celebration" }),
    ).toBeVisible();
    expect(screen.getByText(/3-day reading streak/)).toBeVisible();
    expect(screen.queryByText("Nudge my buddies")).toBeNull();
    fireEvent.click(screen.getByText("Continue"));
    expect(screen.getByRole("textbox")).toBeVisible();
    expect(screen.queryByText(/3-day reading streak/)).toBeNull();
    expect(screen.queryByText("Nudge my buddies")).toBeNull();
    fireEvent.click(screen.getByText("Skip note"));
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(
      screen.getByRole("button", { name: /Nudge my buddies/ }),
    ).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Maybe later" }));
    expect(
      screen.queryByRole("dialog", { name: "Daily reading celebration" }),
    ).not.toBeInTheDocument();
  });

  it("sends an optional nudge once and confirms delivery", async () => {
    logReadingMock.mockResolvedValueOnce({
      pagesRead: 15,
      newCurrentPage: 100,
      wasCompleted: false,
      celebration: {
        bookTitle: "A Long Read",
        pagesRead: 15,
        streakDays: 3,
        source: "PHYSICAL",
      },
    });
    render(<LogReadingForm currentBook={book} dailyTarget={20} />);
    fireEvent.change(screen.getByLabelText("What page did you stop at?"), {
      target: { value: "100" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save page 100" }));
    fireEvent.click(await screen.findByText("Continue"));
    fireEvent.click(
      await screen.findByRole("button", { name: "Nudge my buddies" }),
    );
    expect(await screen.findByText(/Encouraged 1 buddy today!/)).toBeVisible();
    expect(nudgeMock).toHaveBeenCalledOnce();
    expect(
      screen.getByRole("button", { name: "Nudge my buddies" }),
    ).toBeDisabled();
  });

  it("does not show celebration for subsequent sessions", async () => {
    render(<LogReadingForm currentBook={book} dailyTarget={20} />);
    fireEvent.change(screen.getByLabelText("What page did you stop at?"), {
      target: { value: "100" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save page 100" }));
    await screen.findByText(/15 pages logged/);
    expect(
      screen.queryByRole("dialog", { name: "Daily reading celebration" }),
    ).not.toBeInTheDocument();
  });

  it("rejects a page that is not after the last saved page", () => {
    render(<LogReadingForm currentBook={book} dailyTarget={20} />);
    fireEvent.change(screen.getByLabelText("What page did you stop at?"), {
      target: { value: "85" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save reading" }));

    expect(screen.getByRole("alert")).toHaveTextContent(
      /whole-number page after 85/,
    );
    expect(logReadingMock).not.toHaveBeenCalled();
  });

  it("confirms book completion at the final page", async () => {
    logReadingMock.mockResolvedValueOnce({
      pagesRead: 215,
      newCurrentPage: 300,
      wasCompleted: true,
    });
    render(<LogReadingForm currentBook={book} dailyTarget={20} />);
    fireEvent.change(screen.getByLabelText("What page did you stop at?"), {
      target: { value: "300" },
    });

    expect(screen.getByText(/Book complete!/)).toBeVisible();
    fireEvent.click(
      screen.getByRole("button", { name: "Log reading and finish book" }),
    );

    expect(await screen.findByText(/You finished A Long Read/)).toBeVisible();
  });
});

vi.mock("@/features/reading/ui/session-note-actions", () => ({
  saveReadingNote: vi.fn(async ({ content }: { content: string }) => ({
    content: content.trim(),
  })),
}));

it("keeps notes and nudges available after a later manual session, even when the book completes", async () => {
  vi.clearAllMocks();
  logReadingMock.mockResolvedValueOnce({
    sessionId: book.id,
    pagesRead: 215,
    newCurrentPage: 300,
    wasCompleted: true,
    celebration: null,
  });
  const { rerender } = render(
    <LogReadingForm currentBook={book} dailyTarget={20} />,
  );
  fireEvent.change(screen.getByLabelText("What page did you stop at?"), {
    target: { value: "300" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Log reading and finish book" }),
  );
  expect(
    await screen.findByRole("dialog", { name: "Reading session saved" }),
  ).toBeVisible();
  expect(refreshMock).not.toHaveBeenCalled();
  rerender(<LogReadingForm currentBook={null} dailyTarget={20} />);
  fireEvent.change(screen.getByRole("textbox"), {
    target: { value: "The main idea was courage." },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save note" }));
  expect(
    await screen.findByText("Note saved. Only you can see it."),
  ).toBeVisible();
  expect(logReadingMock).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByText("Continue"));
  fireEvent.click(screen.getByRole("button", { name: "Nudge my buddies" }));
  expect(await screen.findByText(/Encouraged 1 buddy/)).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Done" }));
  expect(refreshMock).toHaveBeenCalledOnce();
});
