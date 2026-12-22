"use client";
import { BookStatus } from "@/features/books/domain";
import { useState, useTransition } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { attachPhysicalCopy } from "../book-actions";
import type { BookView } from "../book-view";
export function PhysicalCopyForm({ book }: { book: BookView }) {
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();
  return (
    <form
      key={book.totalPages + "-" + book.currentPage}
      className="grid gap-3"
      onChange={() => setSaved(false)}
      onSubmit={(event) => {
        event.preventDefault();
        const fields = new FormData(event.currentTarget);
        startTransition(async () => {
          setError("");
          setSaved(false);
          try {
            await attachPhysicalCopy({
              bookId: book.id,
              firstPage: Number(fields.get("first")),
              lastPage: Number(fields.get("last")),
              expectedPage: book.currentPage,
              expectedTotal: book.totalPages,
            });
            setSaved(true);
          } catch {
            setError(
              "Check your physical page range and try again. Refresh if your reading progress changed.",
            );
          }
        });
      }}
    >
      <p>
        Enter the page count printed in your copy. It can differ from the PDF.
        Choose the next page to read. Earlier pages won’t earn streak credit.
        Your PDF stays unchanged.
      </p>
      <label>
        How many pages are in your physical book?
        <Input
          name="last"
          type="number"
          min={book.currentPage + 1}
          required
          defaultValue={
            book.physicalPagesConfirmed === false ? "" : book.totalPages
          }
        />
      </label>
      <label>
        Next physical page
        <Input
          name="first"
          type="number"
          min={1}
          required
          readOnly={book.currentPage > 0}
          defaultValue={book.currentPage + 1}
        />
      </label>
      <Button disabled={isPending}>Save physical copy</Button>
      {error && <p role="alert">{error}</p>}
      {saved && (
        <p role="status">
          Saved.{" "}
          {book.status === BookStatus.READING
            ? "Use Log physical pages for your print edition."
            : "Start reading to log pages."}
        </p>
      )}
    </form>
  );
}
