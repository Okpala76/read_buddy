"use server";

import { randomUUID } from "node:crypto";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { db } from "@/db/client";
import { bookDocuments } from "@/db/schema";
import { CreateBookUseCase } from "@/features/books/application";
import { DrizzleBookRepository } from "@/features/books/infrastructure";
import {
  getGutenbergCatalogBook,
  searchGutenbergCatalog,
} from "@/features/books/infrastructure/gutenberg-catalog";
import {
  createUploadUrl,
  deleteDocument,
} from "@/features/book-documents/infrastructure/r2-objects";
import {
  CatalogEpubUnavailable,
  downloadCatalogEpub,
} from "../infrastructure/catalog-epub-download";
import { requireAuth } from "@/lib/auth/server";

const EPUB_TYPE = "application/epub+zip";

function database() {
  if (!db) throw new Error("Database unavailable");
  return db;
}

export async function searchFreeBooks(input: unknown) {
  await requireAuth();
  const { query, page } = z
    .object({
      query: z.string().trim().max(100).default(""),
      page: z.number().int().min(1).max(10).default(1),
    })
    .parse(input);
  try {
    return {
      ok: true as const,
      data: await searchGutenbergCatalog(query, page),
    };
  } catch (error) {
    console.error("Gutenberg catalog search failed", error);
    return {
      ok: false as const,
      error: "Free books are temporarily unavailable. Please try again.",
    };
  }
}

export async function addFreeBook(input: unknown) {
  const user = await requireAuth();
  const { gutenbergId } = z
    .object({
      gutenbergId: z.number().int().min(1).max(2147483647),
    })
    .parse(input);
  const book = await getGutenbergCatalogBook(gutenbergId);
  if (!book) return { ok: false as const, error: "Free book not found" };
  const repo = new DrizzleBookRepository();
  const existing = await repo.findByUserId(user.id);
  const normalized = (value: string) => value.trim().toLocaleLowerCase();
  if (
    existing.some(
      (entry) =>
        normalized(entry.title) === normalized(book.title) &&
        normalized(entry.author) === normalized(book.author),
    )
  ) {
    return {
      ok: false as const,
      error: "This book is already in your library",
    };
  }

  let createdId: string | null = null;
  let storageKey: string | null = null;
  let attached = false;
  try {
    const epub = await downloadCatalogEpub(book);
    // EPUB uses CFI positions, not paper edition page counts.
    // A nonzero placeholder maintains existing physical-book constraints.
    const created = await new CreateBookUseCase(repo).execute(user.id, {
      title: book.title,
      author: book.author,
      totalPages: 1,
      startNow: false,
    });
    createdId = created.id;
    storageKey = `users/${user.id}/books/${created.id}/${randomUUID()}.epub`;
    const request = createUploadUrl(storageKey, EPUB_TYPE);
    const upload = await fetch(request.url, {
      method: "PUT",
      headers: request.headers,
      body: new Uint8Array(epub),
      signal: AbortSignal.timeout(25_000),
    });
    if (!upload.ok) throw new Error("Unable to store the EPUB in R2");
    await database()
      .insert(bookDocuments)
      .values({
        bookId: created.id,
        userId: user.id,
        format: "EPUB",
        storageKey,
        originalFileName: `gutenberg-${book.id}.epub`,
        contentType: EPUB_TYPE,
        sizeBytes: epub.byteLength,
      });
    attached = true;
  } catch (error) {
    if (createdId && !attached) {
      try {
        await repo.delete(createdId, user.id);
      } catch (cleanupError) {
        console.error("Failed to clean up book", cleanupError);
      }
    }
    if (storageKey && !attached) {
      try {
        await deleteDocument(storageKey);
      } catch {
        console.error("Could not remove an unused free-book upload");
      }
    }
    console.error("Adding Gutenberg EPUB failed", {
      stage: createdId ? "ATTACH" : "DOWNLOAD",
    });
    return {
      ok: false as const,
      error:
        error instanceof CatalogEpubUnavailable
          ? error.message
          : "Could not attach this EPUB. Try again.",
    };
  }
  revalidatePath("/books");
  revalidatePath("/dashboard");
  return { ok: true as const, title: book.title };
}
