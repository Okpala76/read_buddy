"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Search, UserRoundPlus, UsersRound, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { inviteStreakBuddy } from "@/features/streak-buddies/ui/streak-actions";
import { StreakPartnerships } from "@/features/streak-buddies/ui/StreakPartnerships";
import type { StreakPartnershipView } from "@/features/streak-buddies/ui/streak-actions";
import {
  findReadingFriends,
  removeFriendship,
  respondToFriendRequest,
  sendFriendRequest,
  type FriendView,
} from "./friend-actions";

type SearchResult = Awaited<ReturnType<typeof findReadingFriends>>[number];

export function FriendsPage({
  relationships,
  partnerships,
}: {
  relationships: FriendView[];
  partnerships: StreakPartnershipView[];
}) {
  const router = useRouter();
  const [searchOpen, setSearchOpen] = useState(false);
  const [visibleViewport, setVisibleViewport] = useState<{
    bottom: number;
    maxHeight: number;
  } | null>(null);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!searchOpen || !viewport) return;

    const resizeSheet = () => {
      const layoutHeight = document.documentElement.clientHeight;
      if (!layoutHeight || !viewport.height || viewport.scale !== 1) {
        setVisibleViewport(null);
        return;
      }
      setVisibleViewport({
        bottom: Math.max(
          0,
          layoutHeight - viewport.offsetTop - viewport.height,
        ),
        maxHeight: Math.floor(viewport.height * 0.85),
      });
    };

    resizeSheet();
    viewport.addEventListener("resize", resizeSheet);
    viewport.addEventListener("scroll", resizeSheet);
    window.addEventListener("resize", resizeSheet);
    return () => {
      viewport.removeEventListener("resize", resizeSheet);
      viewport.removeEventListener("scroll", resizeSheet);
      window.removeEventListener("resize", resizeSheet);
    };
  }, [searchOpen]);

  const [search, setSearch] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searched, setSearched] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const incoming = relationships.filter(
    (r) => r.status === "PENDING" && r.direction === "incoming",
  );
  const outgoing = relationships.filter(
    (r) => r.status === "PENDING" && r.direction === "outgoing",
  );
  const byFriend = new Map(
    partnerships.map((partnership) => [partnership.friendshipId, partnership]),
  );
  const friends = relationships.filter((r) => {
    const status = byFriend.get(r.requestId)?.status;
    return (
      r.status === "ACCEPTED" && status !== "ACTIVE" && status !== "PAUSED"
    );
  });
  const incomingCount =
    incoming.length +
    partnerships.filter(
      (p) => p.status === "PENDING" && p.direction === "incoming",
    ).length;
  const hasRequests =
    incomingCount > 0 ||
    outgoing.length > 0 ||
    partnerships.some((p) => p.status === "PENDING");

  function removeFriend(requestId: string, name: string) {
    if (window.confirm(`Remove ${name} from your friends?`)) {
      execute(() => removeFriendship({ requestId }), "Friend removed.");
    }
  }

  function execute(action: () => Promise<unknown>, successful: string) {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      try {
        await action();
        setNotice(successful);
        setResults([]);
        setSearched(false);
        router.refresh();
      } catch (cause) {
        setError(
          cause instanceof Error
            ? cause.message
            : "Something went wrong. Try again.",
        );
      }
    });
  }

  function lookup() {
    setError(null);
    setNotice(null);
    if (search.trim().length < 3) {
      setError(
        "Enter at least 3 characters of a name, or an exact email address.",
      );
      return;
    }
    startTransition(async () => {
      try {
        setResults(await findReadingFriends(search.trim()));
        setSearched(true);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Search failed");
      }
    });
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-foreground text-3xl font-semibold tracking-tight sm:text-4xl">
          Friends
        </h1>
        <Sheet
          open={searchOpen}
          onOpenChange={(open) => {
            setSearchOpen(open);
            setSearch("");
            setResults([]);
            setSearched(false);
            setError(null);
            setNotice(null);
          }}
        >
          <SheetTrigger asChild>
            <Button className="min-h-11">
              <UserRoundPlus className="size-4" aria-hidden="true" />
              Add friend
            </Button>
          </SheetTrigger>
          <SheetContent
            side="bottom"
            style={visibleViewport ?? undefined}
            className="max-h-[85dvh] space-y-4 overflow-y-auto p-4 sm:mx-auto sm:max-w-lg sm:p-6"
          >
            <SheetHeader className="pr-12 text-left">
              <SheetTitle>Add friend</SheetTitle>
              <SheetDescription>
                Search by name or exact email.
              </SheetDescription>
            </SheetHeader>
            {error && (
              <p
                role="alert"
                className="border-destructive/40 bg-destructive/10 text-destructive rounded-xl border p-3 text-sm"
              >
                {error}
              </p>
            )}
            {notice && (
              <p
                role="status"
                className="bg-primary/10 text-primary rounded-xl p-3 text-sm"
              >
                {notice}
              </p>
            )}

            <form
              onSubmit={(event) => {
                event.preventDefault();
                lookup();
              }}
              className="flex flex-col gap-2 sm:flex-row"
            >
              <label htmlFor="friend-search" className="sr-only">
                Search readers by name or exact email
              </label>
              <input
                id="friend-search"
                type="search"
                minLength={3}
                maxLength={100}
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setSearched(false);
                  setResults([]);
                }}
                placeholder="Name or exact email address"
                className="border-input bg-background min-h-11 w-full rounded-lg border px-3 text-base sm:flex-1"
              />
              <button
                type="submit"
                disabled={pending}
                className="motion-press bg-primary text-primary-foreground inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-5 text-sm font-medium disabled:opacity-50"
              >
                <Search className="size-4" aria-hidden="true" />
                Search
              </button>
            </form>
            {searched &&
              (results.length ? (
                <ul className="divide-border divide-y">
                  {results.map((person) => (
                    <li
                      key={person.id}
                      className="flex items-center justify-between gap-3 py-3"
                    >
                      <span className="min-w-0 font-medium break-words">
                        {person.name}
                      </span>
                      {person.relationship === "NONE" ? (
                        <button
                          disabled={pending}
                          type="button"
                          onClick={() =>
                            execute(
                              () => sendFriendRequest({ userId: person.id }),
                              "Friend request sent.",
                            )
                          }
                          className="border-border hover:bg-muted rounded-lg border px-3 py-2 text-sm font-semibold disabled:opacity-50"
                        >
                          Add friend
                        </button>
                      ) : (
                        <span className="text-muted-foreground text-xs">
                          {person.relationship === "ACCEPTED"
                            ? "Already friends"
                            : person.relationship === "DECLINED"
                              ? "Request declined"
                              : person.direction === "incoming"
                                ? "Incoming request"
                                : "Request pending"}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-muted-foreground text-sm">
                  No readers found. Try another name or an exact email.
                </p>
              ))}
          </SheetContent>
        </Sheet>
      </header>
      {!searchOpen && (
        <>
          {error && (
            <p
              role="alert"
              className="border-destructive/40 bg-destructive/10 text-destructive rounded-xl border p-3 text-sm"
            >
              {error}
            </p>
          )}
          {notice && (
            <p
              role="status"
              className="bg-primary/10 text-primary rounded-xl p-3 text-sm"
            >
              {notice}
            </p>
          )}
        </>
      )}
      {hasRequests && (
        <Link
          href="#friend-requests"
          className="text-primary inline-flex min-h-11 items-center text-sm font-semibold underline"
        >
          {incomingCount > 0 ? `Requests (${incomingCount})` : "Sent requests"}
        </Link>
      )}
      <StreakPartnerships
        partnerships={partnerships}
        section="buddies"
        onRemoveFriend={removeFriend}
      />
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <UsersRound className="text-primary size-5" aria-hidden="true" />
          <h2 className="text-xl font-semibold">Friends</h2>
        </div>
        {friends.length === 0 ? (
          <p className="text-muted-foreground rounded-xl border p-5 text-sm">
            No other friends yet.
          </p>
        ) : (
          <ul className="space-y-3">
            {friends.map((r) => (
              <li
                key={r.requestId}
                className="border-border bg-card flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4"
              >
                <div>
                  <p className="font-semibold">{r.name}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {(!byFriend.has(r.requestId) ||
                    byFriend.get(r.requestId)?.status === "ENDED") && (
                    <Button
                      variant="outline"
                      className="min-h-11"
                      disabled={pending}
                      onClick={() =>
                        execute(
                          () =>
                            inviteStreakBuddy({ friendshipId: r.requestId }),
                          "Reading nudge invite sent.",
                        )
                      }
                    >
                      Enable reading nudges
                    </Button>
                  )}
                  <button
                    disabled={pending}
                    onClick={() => {
                      removeFriend(r.requestId, r.name);
                    }}
                    className="text-muted-foreground min-h-11 rounded-lg border px-3 text-sm disabled:opacity-50"
                  >
                    Remove friend
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {hasRequests && (
        <section
          id="friend-requests"
          aria-labelledby="friend-requests-heading"
          className="space-y-3"
        >
          <h2 id="friend-requests-heading" className="text-xl font-semibold">
            Requests
          </h2>
          <div className="space-y-3">
            {incoming.map((r) => (
              <article
                key={r.requestId}
                id={`friend-invite-${r.requestId}`}
                className="border-border bg-card flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4"
              >
                <div>
                  <p className="font-semibold">{r.name}</p>
                </div>
                <div className="flex gap-2">
                  <button
                    disabled={pending}
                    onClick={() =>
                      execute(
                        () =>
                          respondToFriendRequest({
                            requestId: r.requestId,
                            decision: "ACCEPTED",
                          }),
                        "Friend request accepted.",
                      )
                    }
                    className="bg-primary text-primary-foreground inline-flex min-h-11 items-center gap-1 rounded-lg px-3 text-sm font-semibold disabled:opacity-50"
                  >
                    <Check className="size-4" />
                    Accept
                  </button>
                  <button
                    disabled={pending}
                    onClick={() =>
                      execute(
                        () =>
                          respondToFriendRequest({
                            requestId: r.requestId,
                            decision: "DECLINED",
                          }),
                        "Request declined.",
                      )
                    }
                    className="inline-flex min-h-11 items-center gap-1 rounded-lg border px-3 text-sm disabled:opacity-50"
                  >
                    <X className="size-4" />
                    Decline
                  </button>
                </div>
              </article>
            ))}
            {outgoing.map((r) => (
              <article
                key={r.requestId}
                className="border-border bg-card flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4"
              >
                <div>
                  <p className="font-semibold">{r.name}</p>
                  <p className="text-muted-foreground text-sm">
                    Sent · Pending
                  </p>
                </div>
                <button
                  disabled={pending}
                  onClick={() =>
                    execute(
                      () => removeFriendship({ requestId: r.requestId }),
                      "Invitation canceled.",
                    )
                  }
                  className="min-h-11 rounded-lg border px-3 text-sm disabled:opacity-50"
                >
                  Cancel invitation
                </button>
              </article>
            ))}
            <StreakPartnerships
              partnerships={partnerships}
              section="requests"
              onRemoveFriend={removeFriend}
            />
          </div>
        </section>
      )}
      <Link
        href="/notifications"
        className="text-primary inline-flex min-h-11 items-center text-sm underline"
      >
        Notifications
      </Link>
    </div>
  );
}
