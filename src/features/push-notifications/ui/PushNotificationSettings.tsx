"use client";

import { useEffect, useState } from "react";
import { BellOff, BellRing, Loader2, Send } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  registerPushSubscription,
  revokePushSubscription,
  sendTestPushNotification,
} from "@/features/push-notifications/ui/push-actions";
import {
  serializePushSubscription,
  subscriptionUsesVapidKey,
  supportsWebPush,
  vapidPublicKeyToBuffer,
} from "@/features/push-notifications/ui/push-browser";

type PushStatus =
  | "loading"
  | "unsupported"
  | "unavailable"
  | "not-enabled"
  | "enabled"
  | "sync-error"
  | "blocked";

interface StatusMessage {
  kind: "success" | "error";
  text: string;
}

export function PushNotificationSettings({
  vapidPublicKey,
}: {
  vapidPublicKey: string;
}) {
  const [status, setStatus] = useState<PushStatus>("loading");
  const [subscription, setSubscription] = useState<PushSubscription | null>(
    null,
  );
  const [busyAction, setBusyAction] = useState<
    "enable" | "disable" | "test" | "sync" | null
  >(null);
  const [message, setMessage] = useState<StatusMessage | null>(null);

  useEffect(() => {
    let cancelled = false;

    const loadStatus = async () => {
      if (!vapidPublicKey) {
        setStatus("unavailable");
        return;
      }
      if (!supportsWebPush()) {
        setStatus("unsupported");
        return;
      }
      if (Notification.permission === "denied") {
        setStatus("blocked");
        return;
      }

      const registration = await navigator.serviceWorker.getRegistration();
      if (!registration) {
        setStatus("not-enabled");
        return;
      }

      const currentSubscription =
        await registration.pushManager.getSubscription();
      if (cancelled) return;

      if (
        Notification.permission === "granted" &&
        currentSubscription &&
        subscriptionUsesVapidKey(currentSubscription, vapidPublicKey)
      ) {
        setSubscription(currentSubscription);
        setStatus("enabled");
        try {
          await registerPushSubscription(
            serializePushSubscription(currentSubscription),
          );
        } catch {
          if (!cancelled) {
            setStatus("sync-error");
            setMessage({
              kind: "error",
              text: "Notifications are enabled in this browser, but ReadOn could not connect this device. Retry the connection.",
            });
          }
        }
        return;
      }

      setStatus("not-enabled");
    };

    void loadStatus().catch(() => {
      if (!cancelled) {
        setStatus("not-enabled");
        setMessage({
          kind: "error",
          text: "ReadOn could not verify notification status.",
        });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [vapidPublicKey]);

  const enableNotifications = async () => {
    setBusyAction("enable");
    setMessage(null);
    let createdSubscription: PushSubscription | null = null;

    try {
      if (!supportsWebPush()) {
        setStatus("unsupported");
        return;
      }
      if (Notification.permission === "denied") {
        setStatus("blocked");
        return;
      }

      // The browser permission request must run directly in the click gesture.
      const permission =
        Notification.permission === "granted"
          ? "granted"
          : await Notification.requestPermission();
      if (permission !== "granted") {
        setStatus(permission === "denied" ? "blocked" : "not-enabled");
        return;
      }

      let timeout: ReturnType<typeof setTimeout> | undefined;
      const registration = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<never>((_, reject) => {
          timeout = setTimeout(
            () => reject(new Error("Service worker is not ready")),
            10_000,
          );
        }),
      ]).finally(() => clearTimeout(timeout));
      let currentSubscription =
        await registration.pushManager.getSubscription();
      if (
        currentSubscription &&
        !subscriptionUsesVapidKey(currentSubscription, vapidPublicKey)
      ) {
        await currentSubscription.unsubscribe();
        currentSubscription = null;
      }
      if (!currentSubscription) {
        currentSubscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: vapidPublicKeyToBuffer(vapidPublicKey),
        });
        createdSubscription = currentSubscription;
      }

      await registerPushSubscription(
        serializePushSubscription(currentSubscription),
      );
      setSubscription(currentSubscription);
      setStatus("enabled");
      setMessage({
        kind: "success",
        text: "Notifications are enabled on this device.",
      });
    } catch {
      if (createdSubscription) {
        await createdSubscription.unsubscribe().catch(() => false);
      }
      setMessage({
        kind: "error",
        text: "ReadOn could not enable notifications. Try again.",
      });
    } finally {
      setBusyAction(null);
    }
  };

  const retrySynchronization = async () => {
    if (!subscription) return;
    setBusyAction("sync");
    setMessage(null);
    try {
      await registerPushSubscription(serializePushSubscription(subscription));
      setStatus("enabled");
      setMessage({
        kind: "success",
        text: "This device is connected to ReadOn.",
      });
    } catch {
      setStatus("sync-error");
      setMessage({
        kind: "error",
        text: "ReadOn could not connect this device. Try again.",
      });
    } finally {
      setBusyAction(null);
    }
  };

  const disableNotifications = async () => {
    setBusyAction("disable");
    setMessage(null);

    let browserUnsubscribed = false;
    try {
      const registration = await navigator.serviceWorker.getRegistration();
      const currentSubscription =
        subscription ?? (await registration?.pushManager.getSubscription());

      if (currentSubscription) {
        const endpoint = currentSubscription.endpoint;
        await currentSubscription.unsubscribe();
        browserUnsubscribed = true;
        await revokePushSubscription({ endpoint });
      }

      setSubscription(null);
      setStatus("not-enabled");
      setMessage({
        kind: "success",
        text: "Notifications are disabled on this device.",
      });
    } catch {
      if (browserUnsubscribed) {
        setSubscription(null);
        setStatus("not-enabled");
      }
      setMessage({
        kind: "error",
        text: browserUnsubscribed
          ? "Notifications are off in this browser. Server cleanup will finish automatically."
          : "ReadOn could not disable notifications. Try again.",
      });
    } finally {
      setBusyAction(null);
    }
  };

  const sendTest = async () => {
    if (!subscription) return;

    setBusyAction("test");
    setMessage(null);
    try {
      const result = await sendTestPushNotification({
        endpoint: subscription.endpoint,
      });
      if (result.status === "SENT") {
        setMessage({
          kind: "success",
          text: "Test notification sent to this device.",
        });
      } else if (result.status === "SUBSCRIPTION_EXPIRED") {
        setSubscription(null);
        setStatus("not-enabled");
        setMessage({
          kind: "error",
          text: "This browser subscription expired. Enable notifications again.",
        });
      } else {
        setMessage({
          kind: "error",
          text: "The test notification could not be sent.",
        });
      }
    } catch {
      setMessage({
        kind: "error",
        text: "The test notification could not be sent.",
      });
    } finally {
      setBusyAction(null);
    }
  };

  const statusText = {
    loading: "Checking this device…",
    unsupported: "This browser does not support web push.",
    unavailable:
      "Push is unavailable here. Open the installed ReadOn app and try again.",
    "not-enabled": "Push is not connected on this device.",
    enabled:
      "Push is connected on this device. Email reminders are controlled separately.",
    "sync-error":
      "Push is enabled in the browser, but this device is not connected to ReadOn.",
    blocked: "Notifications are blocked in your browser settings.",
  }[status];

  return (
    <section
      id="push-notifications"
      className="border-border bg-card rounded-2xl border p-5 sm:p-6"
    >
      <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="max-w-xl">
          <div className="flex items-center gap-2">
            <BellRing className="text-primary size-5" aria-hidden="true" />
            <h2 className="text-foreground text-lg font-semibold">
              Notifications on this device
            </h2>
          </div>
          <p className="text-muted-foreground mt-2 text-sm" aria-live="polite">
            {statusText}
          </p>
        </div>

        {status === "enabled" && (
          <span className="bg-primary/10 text-primary inline-flex rounded-full px-3 py-1 text-xs font-semibold">
            Connected
          </span>
        )}
      </div>

      <div className="mt-5">
        {status === "not-enabled" && (
          <Button
            type="button"
            disabled={busyAction !== null}
            onClick={enableNotifications}
          >
            {busyAction === "enable" ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <BellRing className="size-4" aria-hidden="true" />
            )}
            Enable on this device
          </Button>
        )}

        {status === "enabled" && (
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button
              type="button"
              disabled={busyAction !== null}
              onClick={sendTest}
            >
              {busyAction === "test" ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="size-4" aria-hidden="true" />
              )}
              Send test
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={busyAction !== null}
              onClick={disableNotifications}
            >
              {busyAction === "disable" ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <BellOff className="size-4" aria-hidden="true" />
              )}
              Disconnect this device
            </Button>
          </div>
        )}

        {status === "sync-error" && (
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button
              type="button"
              disabled={busyAction !== null}
              onClick={retrySynchronization}
            >
              {busyAction === "sync" && (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              )}
              Retry connection
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={busyAction !== null}
              onClick={disableNotifications}
            >
              <BellOff className="size-4" aria-hidden="true" />
              Disconnect
            </Button>
          </div>
        )}

        {message && (
          <p
            className={
              message.kind === "error"
                ? "text-destructive mt-4 text-sm"
                : "text-primary mt-4 text-sm"
            }
            role={message.kind === "error" ? "alert" : "status"}
          >
            {message.text}
          </p>
        )}
      </div>
    </section>
  );
}
