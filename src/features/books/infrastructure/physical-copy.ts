import { and, eq, isNull, ne } from "drizzle-orm";
import { db } from "@/db/client";
import { books, bookDocuments, readingSessions } from "@/db/schema";
import { z } from "zod";

const copy = z
  .object({
    bookId: z.string().uuid(),
    firstPage: z.number().int().positive(),
    lastPage: z.number().int().positive().max(2147483647),
    expectedTotal: z.number().int().positive(),
    expectedPage: z.number().int().nonnegative(),
  })
  .refine((x) => x.firstPage <= x.lastPage);

export async function savePhysicalCopy(userId: string, input: unknown) {
  const data = copy.safeParse(input);
  if (!data.success)
    throw new Error("Choose a valid first page and final page.");
  const { bookId, firstPage, lastPage, expectedPage, expectedTotal } =
    data.data;
  if (!db) throw new Error("Database unavailable");
  await db.transaction(async (tx) => {
    const owned = and(
      eq(books.id, bookId),
      eq(books.userId, userId),
      isNull(books.removedAt),
      ne(books.status, "COMPLETED"),
    );
    const [book] = await tx.select().from(books).where(owned).for("update");
    if (
      !book ||
      book.currentPage !== expectedPage ||
      book.totalPages !== expectedTotal
    )
      throw new Error("Book changed. Refresh and try again.");
    const [pdf] = await tx
      .select()
      .from(bookDocuments)
      .where(
        and(
          eq(bookDocuments.userId, userId),
          eq(bookDocuments.bookId, bookId),
          eq(bookDocuments.format, "PDF"),
        ),
      )
      .for("update");
    if (!pdf) throw new Error("A PDF is required.");
    const [history] = await tx
      .select({ id: readingSessions.id })
      .from(readingSessions)
      .where(
        and(
          eq(readingSessions.userId, userId),
          eq(readingSessions.bookId, bookId),
          eq(readingSessions.source, "PHYSICAL"),
        ),
      )
      .limit(1);
    if ((history || expectedPage > 0) && firstPage !== expectedPage + 1)
      throw new Error("Keep the next page after your saved progress.");
    await tx
      .update(books)
      .set({
        physicalPagesConfirmed: true,
        totalPages: lastPage,
        currentPage: firstPage - 1,
        updatedAt: new Date(),
      })
      .where(owned);
  });
}
