import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { SessionNoteEditor } from "./SessionNoteEditor";
import { SessionItem } from "./SessionList";
const save = vi.hoisted(() => vi.fn());
vi.mock("../session-note-actions", () => ({ saveReadingNote: save }));
afterEach(cleanup);
beforeEach(() => {
  save
    .mockReset()
    .mockImplementation(async ({ content }) => ({ content: content.trim() }));
});
it("retains a failed draft and retries without re-logging reading", async () => {
  save.mockRejectedValueOnce(new Error("network"));
  render(<SessionNoteEditor sessionId="session" />);
  fireEvent.change(screen.getByRole("textbox"), {
    target: { value: "I learned patience" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save note" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Your reading is saved",
  );
  expect(screen.getByRole("textbox")).toHaveValue("I learned patience");
  fireEvent.click(screen.getByRole("button", { name: "Save note" }));
  expect(await screen.findByRole("status")).toHaveTextContent(
    "Only you can see it",
  );
  expect(save).toHaveBeenLastCalledWith({
    sessionId: "session",
    content: "I learned patience",
  });
});
it("updates and clears the displayed history note immediately", async () => {
  render(
    <SessionItem
      timezone="UTC"
      session={{
        id: "session",
        note: "Old reflection",
        startPage: 0,
        endPage: 10,
        pagesRead: 10,
        mood: null,
        readAt: new Date("2026-11-29T12:00:00Z"),
      }}
    />,
  );
  fireEvent.click(screen.getByText("Edit private note"));
  fireEvent.change(screen.getByRole("textbox"), {
    target: { value: "New reflection" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save note" }));
  expect(
    await screen.findByText("New reflection", { selector: "p" }),
  ).toBeVisible();
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "" } });
  fireEvent.click(screen.getByRole("button", { name: "Save note" }));
  expect(await screen.findByText("Add a private note")).toBeVisible();
  expect(
    screen.queryByText("New reflection", { selector: "p" }),
  ).not.toBeInTheDocument();
});
