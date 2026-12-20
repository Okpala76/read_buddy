"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Flame, PauseCircle, PlayCircle, X } from "lucide-react";
import {
  manageStreakPartnership,
  respondToStreakInvitation,
  type StreakPartnershipView,
} from "./streak-actions";

export function StreakPartnerships({
  partnerships,
  section,
  onRemoveFriend,
}: {
  partnerships: StreakPartnershipView[];
  section: "buddies" | "requests";
  onRemoveFriend: (id: string, name: string) => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const incoming = partnerships.filter(
    (p) => p.status === "PENDING" && p.direction === "incoming",
  );
  const outgoing = partnerships.filter(
    (p) => p.status === "PENDING" && p.direction === "outgoing",
  );
  const active = partnerships.filter((p) => p.status === "ACTIVE");
  const paused = partnerships.filter((p) => p.status === "PAUSED");

  function execute(action: () => Promise<unknown>, confirmation: string) {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      try {
        await action();
        setNotice(confirmation);
        router.refresh();
      } catch (cause) {
        setError(
          cause instanceof Error
            ? cause.message
            : "Something went wrong. Please try again.",
        );
      }
    });
  }

  if (section === "requests") {
    if (!incoming.length && !outgoing.length) return null;
    return (
      <div className="space-y-3">
        {error && (
          <p
            role="alert"
            className="text-destructive border-destructive/40 bg-destructive/10 rounded-lg border p-3 text-sm"
          >
            {error}
          </p>
        )}
        {notice && (
          <p
            role="status"
            className="bg-primary/10 text-primary rounded-lg p-3 text-sm"
          >
            {notice}
          </p>
        )}

        {(incoming.length > 0 || outgoing.length > 0) && (
          <div className="space-y-3">
            <h3 className="font-semibold">Streak-buddy requests</h3>
            {incoming.map((p) => (
              <article
                key={p.id}
                id={`streak-invite-${p.id}`}
                className="border-border bg-card flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4"
              >
                <div>
                  <p className="font-semibold">{p.partnerName}</p>
                  <p className="text-muted-foreground text-sm">
                    Wants to exchange reading nudges.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    disabled={pending}
                    onClick={() =>
                      execute(
                        () =>
                          respondToStreakInvitation({
                            partnershipId: p.id,
                            decision: "ACTIVE",
                          }),
                        "Streak partnership accepted.",
                      )
                    }
                    className="bg-primary text-primary-foreground min-h-11 rounded-lg px-3 text-sm font-semibold disabled:opacity-50"
                  >
                    Accept nudges
                  </button>
                  <button
                    disabled={pending}
                    onClick={() =>
                      execute(
                        () =>
                          respondToStreakInvitation({
                            partnershipId: p.id,
                            decision: "DECLINED",
                          }),
                        "Streak invitation declined.",
                      )
                    }
                    className="border-border min-h-11 rounded-lg border px-3 text-sm disabled:opacity-50"
                  >
                    Decline
                  </button>
                </div>
              </article>
            ))}
            {outgoing.map((p) => (
              <article
                key={p.id}
                className="border-border bg-card flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4"
              >
                <div>
                  <p className="font-semibold">{p.partnerName}</p>
                  <p className="text-muted-foreground text-sm">
                    Sent · Pending
                  </p>
                </div>
                <button
                  disabled={pending}
                  onClick={() =>
                    execute(
                      () =>
                        manageStreakPartnership({
                          partnershipId: p.id,
                          action: "CANCEL",
                        }),
                      "Streak invitation canceled.",
                    )
                  }
                  className="border-border min-h-11 rounded-lg border px-3 text-sm disabled:opacity-50"
                >
                  Cancel invite
                </button>
              </article>
            ))}
          </div>
        )}
      </div>
    );
  }
  return (
    <section aria-labelledby="streak-buddies-heading" className="space-y-3">
      <h2
        id="streak-buddies-heading"
        className="flex items-center gap-2 text-xl font-semibold"
      >
        <Flame className="text-primary size-5" aria-hidden="true" />
        Streak buddies
      </h2>
      {error && (
        <p
          role="alert"
          className="text-destructive border-destructive/40 bg-destructive/10 rounded-lg border p-3 text-sm"
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="bg-primary/10 text-primary rounded-lg p-3 text-sm"
        >
          {notice}
        </p>
      )}

      {!active.length && !paused.length && (
        <p className="text-muted-foreground text-sm">No streak buddies yet.</p>
      )}
      {(active.length > 0 || paused.length > 0) && (
        <div className="space-y-3">
          {[...active, ...paused].map((p) => (
            <article
              key={p.id}
              className="border-border bg-card flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4"
            >
              <div>
                <p className="font-semibold">{p.partnerName}</p>
                <p className="text-muted-foreground text-sm">
                  {p.status === "PAUSED" ? "Nudges paused" : null}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {p.status === "ACTIVE" ? (
                  <button
                    disabled={pending}
                    onClick={() =>
                      execute(
                        () =>
                          manageStreakPartnership({
                            partnershipId: p.id,
                            action: "PAUSE",
                          }),
                        "Streak journey paused.",
                      )
                    }
                    className="border-border inline-flex min-h-11 items-center gap-1 rounded-lg border px-3 text-sm disabled:opacity-50"
                  >
                    <PauseCircle className="size-4" />
                    Pause
                  </button>
                ) : p.canResume ? (
                  <button
                    disabled={pending}
                    onClick={() =>
                      execute(
                        () =>
                          manageStreakPartnership({
                            partnershipId: p.id,
                            action: "RESUME",
                          }),
                        "Streak journey resumed.",
                      )
                    }
                    className="border-border inline-flex min-h-11 items-center gap-1 rounded-lg border px-3 text-sm disabled:opacity-50"
                  >
                    <PlayCircle className="size-4" />
                    Resume
                  </button>
                ) : null}
                <button
                  disabled={pending}
                  onClick={() => {
                    if (
                      window.confirm(
                        `End your streak journey with ${p.partnerName}? A new invitation will be required to restart.`,
                      )
                    )
                      execute(
                        () =>
                          manageStreakPartnership({
                            partnershipId: p.id,
                            action: "END",
                          }),
                        "Streak journey ended.",
                      );
                  }}
                  className="text-muted-foreground border-border inline-flex min-h-11 items-center gap-1 rounded-lg border px-3 text-sm disabled:opacity-50"
                >
                  <X className="size-4" />
                  End nudges
                </button>
                <button
                  type="button"
                  disabled={pending}
                  className="border-border min-h-11 rounded-lg border px-3 text-sm"
                  onClick={() => onRemoveFriend(p.friendshipId, p.partnerName)}
                >
                  Remove friend
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
