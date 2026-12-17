"use client";

import { useState } from "react";
import { Mail } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import type { SocialEmailSettings } from "../domain/social-email-settings";
import { updateSocialEmailSettings } from "./social-email-actions";

const categories = [
  ["friendInviteEmail", "Friend requests", "New reading friend invitations"],
  [
    "streakBuddyEmail",
    "Streak buddies",
    "Streak invitations and acceptance confirmations",
  ],
  ["nudgeEmail", "Friend nudges", "Encouragement from streak buddies"],
] as const;

export function SocialEmailSettingsForm({
  initialSettings,
}: {
  initialSettings: SocialEmailSettings;
}) {
  const [settings, setSettings] = useState(initialSettings);
  const [saved, setSaved] = useState(initialSettings);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const dirty = categories.some(([key]) => settings[key] !== saved[key]);

  async function save() {
    setBusy(true);
    setMessage("");
    try {
      const result = await updateSocialEmailSettings(settings);
      setSettings(result);
      setSaved(result);
      setMessage("Notification preferences saved.");
    } catch {
      setMessage("Could not save notification preferences. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="border-border bg-card space-y-5 rounded-2xl border p-5 sm:p-6">
      <div>
        <h2 className="text-foreground flex items-center gap-2 text-lg font-semibold">
          <Mail className="text-primary size-5" aria-hidden="true" />
          Social email notifications
        </h2>
        <p className="text-muted-foreground mt-2 text-sm">
          These are on by default and independent of scheduled reading reminders
          and device notification permission.
        </p>
      </div>
      {categories.map(([key, title, description]) => (
        <div
          className="border-border flex items-center justify-between gap-4 border-t pt-4"
          key={key}
        >
          <div>
            <label htmlFor={key} className="font-medium">
              {title}
            </label>
            <p className="text-muted-foreground text-sm">{description}</p>
          </div>
          <Switch
            id={key}
            checked={settings[key]}
            disabled={busy}
            onCheckedChange={(checked) => {
              setSettings((current) => ({ ...current, [key]: checked }));
              setMessage("");
            }}
          />
        </div>
      ))}
      <Button
        type="button"
        disabled={!dirty || busy}
        onClick={() => void save()}
      >
        {busy ? "Saving…" : "Save social email preferences"}
      </Button>
      {message && (
        <p role="status" className="text-muted-foreground text-sm">
          {message}
        </p>
      )}
    </section>
  );
}
