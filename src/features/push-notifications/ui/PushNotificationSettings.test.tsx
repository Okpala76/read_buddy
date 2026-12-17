import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PushNotificationSettings } from "./PushNotificationSettings";

const actionMocks = vi.hoisted(() => ({
  register: vi.fn().mockResolvedValue({ enabled: true }),
  revoke: vi.fn().mockResolvedValue({ revoked: true }),
  sendTest: vi.fn().mockResolvedValue({ status: "SENT" }),
}));

vi.mock("./push-actions", () => ({
  registerPushSubscription: actionMocks.register,
  revokePushSubscription: actionMocks.revoke,
  sendTestPushNotification: actionMocks.sendTest,
}));

function createSubscription(applicationServerKey = new Uint8Array([1, 0, 1])) {
  return {
    endpoint: "https://fcm.googleapis.com/fcm/send/device-a",
    options: {
      applicationServerKey: applicationServerKey.buffer,
    },
    toJSON: () => ({
      endpoint: "https://fcm.googleapis.com/fcm/send/device-a",
      keys: {
        p256dh: "p256dh_key_value_123",
        auth: "auth_key_value_123",
      },
    }),
    unsubscribe: vi.fn().mockResolvedValue(true),
  } as unknown as PushSubscription;
}

function configureBrowser({
  permission,
  existingSubscription = null,
}: {
  permission: NotificationPermission;
  existingSubscription?: PushSubscription | null;
}) {
  const subscribe = vi.fn().mockResolvedValue(createSubscription());
  const registration = {
    pushManager: {
      getSubscription: vi.fn().mockResolvedValue(existingSubscription),
      subscribe,
    },
  } as unknown as ServiceWorkerRegistration;
  const requestPermission = vi.fn().mockResolvedValue("granted");

  Object.defineProperty(window, "PushManager", {
    configurable: true,
    value: class PushManager {},
  });
  Object.defineProperty(window, "Notification", {
    configurable: true,
    value: { permission, requestPermission },
  });
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value: {
      getRegistration: vi.fn().mockResolvedValue(registration),
      ready: Promise.resolve(registration),
    },
  });

  return { registration, requestPermission, subscribe };
}

describe("PushNotificationSettings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });
  afterEach(cleanup);

  it("does not prompt again when notifications are blocked", async () => {
    const { requestPermission } = configureBrowser({ permission: "denied" });

    render(<PushNotificationSettings vapidPublicKey="AQAB" />);

    expect(
      await screen.findByText(/blocked in your browser settings/i),
    ).toBeInTheDocument();
    expect(requestPermission).not.toHaveBeenCalled();
    expect(
      screen.queryByRole("button", { name: /enable on this device/i }),
    ).not.toBeInTheDocument();
  });

  it("requests permission only after the enable button is clicked", async () => {
    const { requestPermission, subscribe } = configureBrowser({
      permission: "default",
    });

    render(<PushNotificationSettings vapidPublicKey="AQAB" />);
    const button = await screen.findByRole("button", {
      name: /enable on this device/i,
    });
    expect(requestPermission).not.toHaveBeenCalled();

    fireEvent.click(button);

    await waitFor(() => expect(requestPermission).toHaveBeenCalledOnce());
    await waitFor(() => expect(subscribe).toHaveBeenCalledOnce());
    await waitFor(() => expect(actionMocks.register).toHaveBeenCalledOnce());
    expect(await screen.findByRole("status")).toHaveTextContent(
      /notifications are enabled on this device/i,
    );
  });

  it("allows permission setup before the service worker is registered", async () => {
    const { registration, requestPermission, subscribe } = configureBrowser({
      permission: "default",
    });
    vi.mocked(navigator.serviceWorker.getRegistration).mockResolvedValueOnce(
      undefined,
    );
    let resolveReady!: (value: ServiceWorkerRegistration) => void;
    Object.defineProperty(navigator.serviceWorker, "ready", {
      value: new Promise<ServiceWorkerRegistration>((resolve) => {
        resolveReady = resolve;
      }),
    });
    render(<PushNotificationSettings vapidPublicKey="AQAB" />);
    fireEvent.click(
      await screen.findByRole("button", { name: /enable on this device/i }),
    );

    // Permission must be requested synchronously in the user gesture,
    // even when the worker has not become ready yet.
    expect(requestPermission).toHaveBeenCalledOnce();
    expect(subscribe).not.toHaveBeenCalled();
    expect(actionMocks.register).not.toHaveBeenCalled();

    resolveReady(registration);
    await waitFor(() => expect(subscribe).toHaveBeenCalledOnce());
    await waitFor(() =>
      expect(actionMocks.register).toHaveBeenCalledWith({
        endpoint: "https://fcm.googleapis.com/fcm/send/device-a",
        keys: {
          p256dh: "p256dh_key_value_123",
          auth: "auth_key_value_123",
        },
        userAgent: navigator.userAgent,
      }),
    );
    expect(await screen.findByRole("status")).toHaveTextContent(
      /notifications are enabled on this device/i,
    );
  });

  it.each(["denied", "default"] as const)(
    "does not subscribe when the permission request returns %s",
    async (decision) => {
      const { requestPermission, subscribe } = configureBrowser({
        permission: "default",
      });
      requestPermission.mockResolvedValueOnce(decision);
      render(<PushNotificationSettings vapidPublicKey="AQAB" />);
      const button = await screen.findByRole("button", {
        name: /enable on this device/i,
      });
      fireEvent.click(button);
      await waitFor(() => expect(requestPermission).toHaveBeenCalledOnce());
      if (decision === "denied") {
        expect(
          await screen.findByText(/blocked in your browser settings/i),
        ).toBeVisible();
      } else {
        await waitFor(() => expect(button).toBeEnabled());
      }
      expect(subscribe).not.toHaveBeenCalled();
      expect(actionMocks.register).not.toHaveBeenCalled();
    },
  );

  it("restores an existing subscription without requesting permission", async () => {
    const existingSubscription = createSubscription();
    const { requestPermission } = configureBrowser({
      permission: "granted",
      existingSubscription,
    });

    render(<PushNotificationSettings vapidPublicKey="AQAB" />);

    expect(
      await screen.findByRole("button", { name: /send test/i }),
    ).toBeInTheDocument();
    expect(actionMocks.register).toHaveBeenCalledOnce();
    expect(requestPermission).not.toHaveBeenCalled();
  });

  it("keeps an existing browser subscription visible when server sync fails", async () => {
    const existingSubscription = createSubscription();
    configureBrowser({
      permission: "granted",
      existingSubscription,
    });
    actionMocks.register.mockRejectedValueOnce(new Error("network failure"));

    render(<PushNotificationSettings vapidPublicKey="AQAB" />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /enabled in this browser/i,
    );
    expect(
      screen.getByRole("button", { name: /retry connection/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /^enable on this device$/i }),
    ).not.toBeInTheDocument();
  });

  it("replaces a subscription created with an old VAPID key", async () => {
    const existingSubscription = createSubscription(new Uint8Array([2, 0, 2]));
    const { requestPermission, subscribe } = configureBrowser({
      permission: "granted",
      existingSubscription,
    });
    render(<PushNotificationSettings vapidPublicKey="AQAB" />);

    fireEvent.click(
      await screen.findByRole("button", { name: /enable on this device/i }),
    );

    await waitFor(() =>
      expect(existingSubscription.unsubscribe).toHaveBeenCalledOnce(),
    );
    expect(subscribe).toHaveBeenCalledOnce();
    expect(requestPermission).not.toHaveBeenCalled();
  });

  it("shows browser-disabled state when server revocation is interrupted", async () => {
    const existingSubscription = createSubscription();
    configureBrowser({ permission: "granted", existingSubscription });
    actionMocks.revoke.mockRejectedValueOnce(new Error("network failure"));
    render(<PushNotificationSettings vapidPublicKey="AQAB" />);

    fireEvent.click(
      await screen.findByRole("button", { name: /disconnect this device/i }),
    );

    expect(
      await screen.findByText(/server cleanup will finish automatically/i),
    ).toBeInTheDocument();
    expect(existingSubscription.unsubscribe).toHaveBeenCalledOnce();
    expect(
      screen.getByRole("button", { name: /enable on this device/i }),
    ).toBeInTheDocument();
  });
});
