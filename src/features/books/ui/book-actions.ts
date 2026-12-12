"use server";

import { savePhysicalCopy } from "../infrastructure/physical-copy";
import { requireAuth } from "@/lib/auth/server";
import { revalidatePath } from "next/cache";
import { DrizzleBookRepository } from "@/features/books/infrastructure";
import {
  CreateBookUseCase,
  createBookInputSchema,
  GetBooksUseCase,
  getBooksInputSchema,
  GetCurrentReadingUseCase,
  StartBookUseCase,
  startBookInputSchema,
  UpdateBookProgressUseCase,
  updateBookProgressInputSchema,
  CompleteBookUseCase,
  completeBookInputSchema,
  RequeueBookUseCase,
  requeueBookInputSchema,
  ReopenCompletedBookUseCase,
  reopenCompletedBookInputSchema,
  DeleteBookUseCase,
  deleteBookInputSchema,
} from "@/features/books/application";
import { toBookView } from "./book-view";

function getUseCases() {
  const repo = new DrizzleBookRepository();
  return {
    createBook: new CreateBookUseCase(repo),
    getBooks: new GetBooksUseCase(repo),
    getCurrentReading: new GetCurrentReadingUseCase(repo),
    startBook: new StartBookUseCase(repo),
    updateBookProgress: new UpdateBookProgressUseCase(repo),
    completeBook: new CompleteBookUseCase(repo),
    requeueBook: new RequeueBookUseCase(repo),
    reopenCompletedBook: new ReopenCompletedBookUseCase(repo),
    deleteBook: new DeleteBookUseCase(repo),
  };
}

function revalidateBookViews() {
  revalidatePath("/dashboard");
  revalidatePath("/books");
  revalidatePath("/sessions");
}

export async function createBook(input: unknown) {
  const user = await requireAuth();
  const { createBook } = getUseCases();
  const parsed = createBookInputSchema.parse(input);
  await createBook.execute(user.id, parsed);
  revalidateBookViews();
}

export async function getBooks(input: unknown = {}) {
  const user = await requireAuth();
  const { getBooks } = getUseCases();
  const parsed = getBooksInputSchema.parse(input);
  const books = await getBooks.execute(user.id, parsed);
  return books.map(toBookView);
}

export async function getCurrentReading() {
  const user = await requireAuth();
  const { getCurrentReading } = getUseCases();
  const book = await getCurrentReading.execute(user.id);
  return book ? toBookView(book) : null;
}

export async function startBook(input: unknown) {
  const user = await requireAuth();
  const { startBook } = getUseCases();
  const parsed = startBookInputSchema.parse(input);
  await startBook.execute(user.id, parsed);
  revalidateBookViews();
}

export async function updateBookProgress(input: unknown) {
  const user = await requireAuth();
  const { updateBookProgress } = getUseCases();
  const parsed = updateBookProgressInputSchema.parse(input);
  await updateBookProgress.execute(user.id, parsed);
  revalidateBookViews();
}

export async function completeBook(input: unknown) {
  const user = await requireAuth();
  const { completeBook } = getUseCases();
  const parsed = completeBookInputSchema.parse(input);
  await completeBook.execute(user.id, parsed);
  revalidateBookViews();
}

export async function requeueBook(input: unknown) {
  const user = await requireAuth();
  const { requeueBook } = getUseCases();
  const parsed = requeueBookInputSchema.parse(input);
  await requeueBook.execute(user.id, parsed);
  revalidateBookViews();
}

export async function reopenCompletedBook(input: unknown) {
  const user = await requireAuth();
  const { reopenCompletedBook } = getUseCases();
  const parsed = reopenCompletedBookInputSchema.parse(input);
  const result = await reopenCompletedBook.execute(user.id, parsed);
  revalidateBookViews();
  return { status: result.status };
}

export async function deleteBook(input: unknown) {
  const user = await requireAuth();
  const { deleteBook } = getUseCases();
  const parsed = deleteBookInputSchema.parse(input);
  const result = await deleteBook.execute(user.id, parsed);
  revalidateBookViews();
  return result;
}

export async function attachPhysicalCopy(input: unknown) {
  const user = await requireAuth();
  await savePhysicalCopy(user.id, input);
  revalidateBookViews();
}
