import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { FriendView } from "./friend-actions";
import type { StreakPartnershipView } from "@/features/streak-buddies/ui/streak-actions";
import { FriendsPage } from "./FriendsPage";

const mocks = vi.hoisted(() => ({
  lookup: vi.fn(),
  respond: vi.fn(),
  buddyRespond: vi.fn(),
  refresh: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: mocks.refresh }),
}));
vi.mock("./friend-actions", () => ({
  findReadingFriends: mocks.lookup,
  respondToFriendRequest: mocks.respond,
  removeFriendship: vi.fn(),
  sendFriendRequest: vi.fn(),
}));
vi.mock("@/features/streak-buddies/ui/streak-actions", () => ({
  inviteStreakBuddy: vi.fn(),
  manageStreakPartnership: vi.fn(),
  respondToStreakInvitation: mocks.buddyRespond,
}));

const buddy: FriendView = {
  requestId: "friend-buddy",
  userId: "buddy",
  name: "Ayo",
  status: "ACCEPTED",
  direction: "friends",
};
const active: StreakPartnershipView = {
  id: "buddy-1",
  friendshipId: buddy.requestId,
  partnerId: buddy.userId,
  partnerName: buddy.name,
  status: "ACTIVE",
  direction: "accepted",
  canResume: false,
  pausedByYou: false,
};
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

it("shows the buddy first and only once, without showing search or empty requests", () => {
  render(
    <FriendsPage
      relationships={[buddy, { ...buddy, requestId: "other", name: "Chidi" }]}
      partnerships={[active]}
    />,
  );
  expect(screen.getAllByText("Ayo")).toHaveLength(1);
  const headings = screen
    .getAllByRole("heading")
    .map((heading) => heading.textContent?.trim());
  expect(headings).toEqual(["Friends", "Streak buddies", "Friends"]);
  expect(screen.queryByRole("searchbox")).not.toBeInTheDocument();
  expect(
    screen.queryByRole("link", { name: /requests/i }),
  ).not.toBeInTheDocument();
});

it("opens search in a named sheet and restores focus on close", async () => {
  mocks.lookup.mockResolvedValue([]);
  render(<FriendsPage relationships={[]} partnerships={[]} />);
  const trigger = screen.getByRole("button", { name: "Add friend" });
  fireEvent.click(trigger);
  const sheet = screen.getByRole("dialog", { name: "Add friend" });
  fireEvent.change(within(sheet).getByRole("searchbox"), {
    target: { value: "reader" },
  });
  fireEvent.click(within(sheet).getByRole("button", { name: "Search" }));
  expect(await within(sheet).findByText(/No readers found/)).toBeVisible();
  expect(mocks.lookup).toHaveBeenCalledWith("reader");
  fireEvent.click(within(sheet).getByRole("button", { name: "Close" }));
  await waitFor(() => expect(trigger).toHaveFocus());
});

it("keeps Add friend above the keyboard as the visual viewport resizes and pans", () => {
  const viewport = Object.assign(new EventTarget(), {
    height: 800,
    offsetTop: 0,
    scale: 1,
  });
  vi.stubGlobal("visualViewport", viewport);
  const layoutHeight = vi
    .spyOn(document.documentElement, "clientHeight", "get")
    .mockReturnValue(800);

  try {
    render(<FriendsPage relationships={[]} partnerships={[]} />);
    fireEvent.click(screen.getByRole("button", { name: "Add friend" }));
    const sheet = screen.getByRole("dialog", { name: "Add friend" });
    expect(sheet).toHaveStyle({ bottom: "0px", maxHeight: "680px" });

    viewport.height = 480;
    act(() => {
      viewport.dispatchEvent(new Event("resize"));
    });
    expect(sheet).toHaveStyle({ bottom: "320px", maxHeight: "408px" });

    viewport.offsetTop = 40;
    act(() => {
      viewport.dispatchEvent(new Event("scroll"));
    });
    expect(sheet).toHaveStyle({ bottom: "280px", maxHeight: "408px" });

    viewport.height = 800;
    viewport.offsetTop = 0;
    act(() => {
      viewport.dispatchEvent(new Event("resize"));
    });
    expect(sheet).toHaveStyle({ bottom: "0px", maxHeight: "680px" });
  } finally {
    cleanup();
    layoutHeight.mockRestore();
    vi.unstubAllGlobals();
  }
});

it("keeps incoming invite deep links and existing acceptance actions", async () => {
  render(
    <FriendsPage
      relationships={[{ ...buddy, status: "PENDING", direction: "incoming" }]}
      partnerships={[{ ...active, status: "PENDING", direction: "incoming" }]}
    />,
  );
  expect(screen.getByRole("link", { name: "Requests (2)" })).toHaveAttribute(
    "href",
    "#friend-requests",
  );
  const friendRow = document.getElementById("friend-invite-friend-buddy")!;
  const buddyRow = document.getElementById("streak-invite-buddy-1")!;
  fireEvent.click(within(friendRow).getByRole("button", { name: "Accept" }));
  fireEvent.click(
    within(buddyRow).getByRole("button", { name: "Accept nudges" }),
  );
  await waitFor(() => {
    expect(mocks.respond).toHaveBeenCalledWith({
      requestId: "friend-buddy",
      decision: "ACCEPTED",
    });
    expect(mocks.buddyRespond).toHaveBeenCalledWith({
      partnershipId: "buddy-1",
      decision: "ACTIVE",
    });
  });
});
