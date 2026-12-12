import { render, screen, cleanup } from "@testing-library/react";
import { it, expect } from "vitest";
import { QuickNav } from "./QuickNav";

it("keeps reading one tap away and identifies the current nested route", () => {
  render(<QuickNav pathname="/books/detail" />);
  expect(screen.getByRole("link", { name: "Reading" })).toHaveAttribute(
    "href",
    "/sessions",
  );
  expect(screen.getByRole("link", { current: "page" })).toHaveTextContent(
    "Library",
  );
  cleanup();
});
