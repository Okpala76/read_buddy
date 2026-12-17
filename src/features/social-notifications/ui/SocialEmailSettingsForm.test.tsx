import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { defaultSocialEmailSettings } from "../domain/social-email-settings";
import { SocialEmailSettingsForm } from "./SocialEmailSettingsForm";

const { saveMock } = vi.hoisted(() => ({ saveMock: vi.fn() }));
vi.mock("./social-email-actions", () => ({
  updateSocialEmailSettings: saveMock,
}));

describe("SocialEmailSettingsForm", () => {
  beforeEach(() => {
    saveMock.mockReset();
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  const saveButton = () =>
    screen.getByRole("button", { name: "Save social email preferences" });

  it("shows every category enabled by default without requiring a save", () => {
    render(
      <SocialEmailSettingsForm initialSettings={defaultSocialEmailSettings} />,
    );
    expect(screen.getAllByRole("switch")).toHaveLength(3);
    for (const toggle of screen.getAllByRole("switch")) {
      expect(toggle).toBeChecked();
    }
    expect(saveButton()).toBeDisabled();
    expect(saveMock).not.toHaveBeenCalled();
  });

  it.each([
    ["Friend requests", "friendInviteEmail"],
    ["Streak buddies", "streakBuddyEmail"],
    ["Friend nudges", "nudgeEmail"],
  ] as const)("saves only the changed %s category", async (label, key) => {
    const expected = { ...defaultSocialEmailSettings, [key]: false };
    saveMock.mockResolvedValue(expected);
    render(
      <SocialEmailSettingsForm initialSettings={defaultSocialEmailSettings} />,
    );
    fireEvent.click(screen.getByRole("switch", { name: label }));
    expect(screen.getByRole("switch", { name: label })).not.toBeChecked();
    expect(
      screen
        .getAllByRole("switch")
        .filter((toggle) => toggle.getAttribute("aria-checked") === "true"),
    ).toHaveLength(2);
    fireEvent.click(saveButton());

    await waitFor(() => expect(saveMock).toHaveBeenCalledWith(expected));
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Notification preferences saved.",
    );
    expect(saveButton()).toBeDisabled();
  });

  it("keeps saved opt-outs off when reopening settings", () => {
    render(
      <SocialEmailSettingsForm
        initialSettings={{ ...defaultSocialEmailSettings, nudgeEmail: false }}
      />,
    );
    expect(
      screen.getByRole("switch", { name: "Friend nudges" }),
    ).not.toBeChecked();
    expect(
      screen.getByRole("switch", { name: "Friend requests" }),
    ).toBeChecked();
    expect(saveButton()).toBeDisabled();
  });

  it("reports a failed save and leaves the changed preference retryable", async () => {
    saveMock.mockRejectedValueOnce(new Error("Unavailable"));
    render(
      <SocialEmailSettingsForm initialSettings={defaultSocialEmailSettings} />,
    );
    fireEvent.click(screen.getByRole("switch", { name: "Friend requests" }));
    fireEvent.click(saveButton());
    expect(await screen.findByRole("status")).toHaveTextContent(
      /could not save notification preferences/i,
    );
    expect(saveButton()).toBeEnabled();
  });
});
