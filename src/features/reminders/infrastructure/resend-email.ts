import {
  Resend,
  type CreateEmailOptions,
  type CreateEmailRequestOptions,
  type CreateEmailResponse,
} from "resend";

import { config } from "@/config/env";
import type { BuddyEmailInput } from "@/features/streak-buddies/application/process-buddy-emails";
import type { NudgeEmailInput } from "@/features/streak-buddies/application/process-nudge-emails";
import type {
  ReminderEmailFailureCode,
  ReminderEmailInput,
  ReminderEmailSendResult,
  ReminderEmailSender,
} from "@/features/reminders/application";

interface ResendClient {
  emails: {
    send(
      payload: CreateEmailOptions,
      requestOptions?: CreateEmailRequestOptions,
    ): Promise<CreateEmailResponse>;
  };
}

interface ResendErrorLike {
  name?: unknown;
  statusCode?: unknown;
  code?: unknown;
}

export interface ClassifiedEmailFailure {
  classification: "RETRYABLE" | "PERMANENT";
  errorCode: ReminderEmailFailureCode;
}

export interface ReminderEmailContent {
  subject: string;
  html: string;
  text: string;
}

const RETRYABLE_CONFLICTS = new Set([
  "concurrent_idempotent_requests",
  "resource_locked",
]);

function errorFields(error: unknown): {
  name: string;
  statusCode: number | null;
  code: string;
} {
  if (!error || typeof error !== "object") {
    return { name: "", statusCode: null, code: "" };
  }

  const value = error as ResendErrorLike;
  return {
    name: typeof value.name === "string" ? value.name : "",
    statusCode: typeof value.statusCode === "number" ? value.statusCode : null,
    code: typeof value.code === "string" ? value.code : "",
  };
}

export function classifyEmailFailure(error: unknown): ClassifiedEmailFailure {
  const { name, statusCode, code } = errorFields(error);

  if (
    name === "AbortError" ||
    name === "TimeoutError" ||
    code === "ETIMEDOUT"
  ) {
    return { classification: "RETRYABLE", errorCode: "RESEND_TIMEOUT" };
  }

  if (statusCode === 429 || name === "rate_limit_exceeded") {
    return { classification: "RETRYABLE", errorCode: "RESEND_RATE_LIMIT" };
  }

  if (statusCode !== null && statusCode >= 500) {
    return { classification: "RETRYABLE", errorCode: "RESEND_SERVER_ERROR" };
  }

  if (statusCode === 409 && RETRYABLE_CONFLICTS.has(name)) {
    return {
      classification: "RETRYABLE",
      errorCode: "RESEND_TEMPORARY_CONFLICT",
    };
  }

  if (statusCode === 409 || name === "invalid_idempotent_request") {
    return {
      classification: "PERMANENT",
      errorCode: "RESEND_IDEMPOTENCY_CONFLICT",
    };
  }

  if (statusCode === 401 || statusCode === 403) {
    return {
      classification: "PERMANENT",
      errorCode: "PROVIDER_AUTH_ERROR",
    };
  }

  if (statusCode !== null && statusCode >= 400 && statusCode < 500) {
    return {
      classification: "PERMANENT",
      errorCode: "RESEND_INVALID_REQUEST",
    };
  }

  if (error instanceof Error) {
    return {
      classification: "RETRYABLE",
      errorCode: "RESEND_NETWORK_ERROR",
    };
  }

  return {
    classification: "RETRYABLE",
    errorCode: "UNKNOWN_PROVIDER_ERROR",
  };
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function buildReminderEmail(
  input: ReminderEmailInput,
  appUrl: string,
): ReminderEmailContent {
  const bookTitle = input.bookTitle ?? "your current book";
  const progress =
    input.bookCurrentPage !== null && input.bookTotalPages !== null
      ? `You are on page ${input.bookCurrentPage} of ${input.bookTotalPages}.`
      : "Your current book is waiting for you.";
  const dashboardUrl = new URL("/dashboard", appUrl).toString();

  return {
    subject: `Time to read: ${bookTitle}`,
    html: `<!DOCTYPE html>
<html lang="en">
  <head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
  <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #1f2937; max-width: 600px; margin: 0 auto; padding: 24px;">
    <h1 style="font-size: 24px; margin-bottom: 16px;">Time for a reading break</h1>
    <p>Your next pages in <strong>${escapeHtml(bookTitle)}</strong> are ready.</p>
    <p>${escapeHtml(progress)}</p>
    <p>Today's reading target is <strong>${input.dailyPageTarget} pages</strong>.</p>
    <p><a href="${escapeHtml(dashboardUrl)}" style="display: inline-block; padding: 12px 20px; border-radius: 6px; background: #1d4ed8; color: #ffffff; text-decoration: none;">Open ReadOn</a></p>
    <p style="font-size: 12px; color: #6b7280;">You received this transactional email because reading reminders are enabled in ReadOn.</p>
  </body>
</html>`,
    text: `Time for a reading break

Your next pages in ${bookTitle} are ready.
${progress}
Today's reading target is ${input.dailyPageTarget} pages.

Open ReadOn: ${dashboardUrl}

You received this transactional email because reading reminders are enabled in ReadOn.`,
  };
}

export function buildNudgeEmail(
  input: NudgeEmailInput,
  appUrl: string,
): ReminderEmailContent {
  const name =
    input.senderName.replace(/\s+/g, " ").trim() || "Your streak buddy";
  const dashboardUrl = new URL("/dashboard", appUrl).toString();
  const settingsUrl = new URL("/reminders", appUrl).toString();
  return {
    subject: `${name} nudged you to read`,
    html: `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"></head><body style="font-family:Arial,sans-serif;line-height:1.6;max-width:600px;margin:0 auto;padding:24px"><h1>A little encouragement to read</h1><p><strong>${escapeHtml(name)}</strong> nudged you to pick up your book and keep your reading rhythm going.</p><p>A few pages can make a difference.</p><p><a href="${escapeHtml(dashboardUrl)}">Open ReadOn and read</a></p><p style="font-size:12px">You received this because a streak buddy nudged you and nudge emails are enabled. <a href="${escapeHtml(settingsUrl)}">Manage email notifications</a>.</p></body></html>`,
    text: `${name} nudged you to pick up your book and keep your reading rhythm going.\n\nA few pages can make a difference.\nOpen ReadOn and read: ${dashboardUrl}\n\nYou received this because a streak buddy nudged you and nudge emails are enabled. Manage email notifications: ${settingsUrl}`,
  };
}

export function buildBuddyEmail(
  input: BuddyEmailInput,
  appUrl: string,
): ReminderEmailContent {
  const name =
    input.senderName.replace(/\s+/g, " ").trim() || "A ReadOn reader";
  const friendsUrl = new URL("/friends", appUrl).toString();
  const settingsUrl = new URL("/reminders", appUrl).toString();
  const accepted = input.kind === "STREAK_ACCEPTED";
  const subject = accepted
    ? `You and ${name} are now streak buddies`
    : input.kind === "STREAK_INVITE"
      ? `${name} invited you to be streak buddies`
      : `${name} sent you a reading-friend invitation`;
  const message = accepted
    ? `You and ${name} are now streak buddies on ReadOn. Keep your reading streaks going and encourage each other along the way.`
    : input.kind === "STREAK_INVITE"
      ? `${name} invited you to be a streak buddy on ReadOn. Open your Friends page to accept or decline.`
      : `${name} would like to be your reading friend on ReadOn. Open your Friends page to accept or decline.`;
  const action = accepted ? "See your streak buddies" : "Review invitation";
  return {
    subject,
    html: `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"></head><body style="font-family:Arial,sans-serif;line-height:1.6;max-width:600px;margin:0 auto;padding:24px"><h1>${accepted ? "Your streak journey starts here" : "You have a reading invitation"}</h1><p>${escapeHtml(message)}</p><p><a href="${escapeHtml(friendsUrl)}">${action}</a></p><p style="font-size:12px">This email follows a ReadOn friendship or streak-buddy invitation. <a href="${escapeHtml(settingsUrl)}">Manage email notifications</a>.</p></body></html>`,
    text: `${message}\n\n${action}: ${friendsUrl}\n\nManage email notifications: ${settingsUrl}`,
  };
}

export class ResendEmailService implements ReminderEmailSender {
  private readonly client: ResendClient | null;

  constructor(
    private readonly settings: {
      apiKey?: string;
      fromEmail?: string;
      appUrl?: string;
      client?: ResendClient;
    } = {},
  ) {
    const apiKey = settings.apiKey ?? config.RESEND_API_KEY;
    this.client = settings.client ?? (apiKey ? new Resend(apiKey) : null);
  }

  async sendReminder(
    input: ReminderEmailInput,
  ): Promise<ReminderEmailSendResult> {
    const fromEmail = this.settings.fromEmail ?? config.RESEND_FROM_EMAIL;
    if (!this.client || !fromEmail) {
      return {
        status: "FAILED",
        classification: "PERMANENT",
        errorCode: "PROVIDER_CONFIG_ERROR",
      };
    }

    const content = buildReminderEmail(
      input,
      this.settings.appUrl ?? config.NEXT_PUBLIC_APP_URL,
    );

    try {
      const { data, error } = await this.client.emails.send(
        {
          from: fromEmail,
          to: input.recipientEmail,
          ...content,
        },
        { idempotencyKey: `reading-reminder/${input.deliveryId}` },
      );

      if (error) {
        return { status: "FAILED", ...classifyEmailFailure(error) };
      }

      return { status: "ACCEPTED", providerMessageId: data.id };
    } catch (error) {
      return { status: "FAILED", ...classifyEmailFailure(error) };
    }
  }

  async sendNudge(input: NudgeEmailInput): Promise<ReminderEmailSendResult> {
    const fromEmail = this.settings.fromEmail ?? config.RESEND_FROM_EMAIL;
    if (!this.client || !fromEmail)
      return {
        status: "FAILED",
        classification: "PERMANENT",
        errorCode: "PROVIDER_CONFIG_ERROR",
      };
    const content = buildNudgeEmail(
      input,
      this.settings.appUrl ?? config.NEXT_PUBLIC_APP_URL,
    );
    try {
      const { data, error } = await this.client.emails.send(
        { from: fromEmail, to: input.recipientEmail, ...content },
        { idempotencyKey: `buddy-nudge/${input.deliveryId}` },
      );
      if (error) return { status: "FAILED", ...classifyEmailFailure(error) };
      return { status: "ACCEPTED", providerMessageId: data.id };
    } catch (error) {
      return { status: "FAILED", ...classifyEmailFailure(error) };
    }
  }
  async sendBuddy(input: BuddyEmailInput): Promise<ReminderEmailSendResult> {
    const fromEmail = this.settings.fromEmail ?? config.RESEND_FROM_EMAIL;
    if (!this.client || !fromEmail)
      return {
        status: "FAILED",
        classification: "PERMANENT",
        errorCode: "PROVIDER_CONFIG_ERROR",
      };
    const content = buildBuddyEmail(
      input,
      this.settings.appUrl ?? config.NEXT_PUBLIC_APP_URL,
    );
    try {
      const { data, error } = await this.client.emails.send(
        { from: fromEmail, to: input.recipientEmail, ...content },
        { idempotencyKey: `buddy-relationship/${input.deliveryId}` },
      );
      if (error) return { status: "FAILED", ...classifyEmailFailure(error) };
      return { status: "ACCEPTED", providerMessageId: data.id };
    } catch (error) {
      return { status: "FAILED", ...classifyEmailFailure(error) };
    }
  }
}

export const resendEmailService = new ResendEmailService();
