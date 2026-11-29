"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requireAuth } from "@/lib/auth/server";
import { saveSessionNote } from "../infrastructure/session-note-repository";

export async function saveReadingNote(input: unknown) {
  const user = await requireAuth();
  const { sessionId, content } = z
    .object({
      sessionId: z.string().uuid(),
      content: z.string().trim().max(4000),
    })
    .parse(input);
  await saveSessionNote(user.id, sessionId, content);
  revalidatePath("/sessions");
  return { content };
}
