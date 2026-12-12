"use client";

import { QuickNav } from "./QuickNav";
import { type ReactNode, useEffect, useState } from "react";
import { usePathname } from "next/navigation";

import { Sheet } from "@/components/ui/sheet";
import {
  InstallAppBanner,
  InstallAppGuide,
} from "@/features/pwa/ui/InstallAppExperience";
import { PwaInstallProvider } from "@/features/pwa/ui/PwaInstallProvider";
import { InstalledPushActivation } from "@/features/push-notifications/ui/InstalledPushActivation";
import { PushSubscriptionReconciler } from "@/features/push-notifications/ui/PushSubscriptionReconciler";
import { Header } from "./Header";
import { MobileNav } from "./MobileNav";
import { Sidebar } from "./Sidebar";

export function AppShell({
  children,
  vapidPublicKey,
  currentStreak,
}: {
  children: ReactNode;
  vapidPublicKey: string;
  currentStreak: number;
}) {
  const pathname = usePathname();
  useEffect(() => {
    try {
      sessionStorage.setItem("readon:last-path", pathname);
    } catch {
      /* Storage may be unavailable. */
    }
  }, [pathname]);
  const [mobileNavState, setMobileNavState] = useState({
    pathname,
    open: false,
  });
  const mobileNavOpen =
    mobileNavState.pathname === pathname && mobileNavState.open;
  const setMobileNavOpen = (open: boolean) => {
    setMobileNavState({ pathname, open });
  };

  useEffect(() => {
    const desktopMedia = window.matchMedia("(min-width: 1024px)");
    const closeOnDesktop = (event: MediaQueryListEvent) => {
      if (event.matches) {
        setMobileNavState((state) => ({ ...state, open: false }));
      }
    };

    desktopMedia.addEventListener("change", closeOnDesktop);
    return () => desktopMedia.removeEventListener("change", closeOnDesktop);
  }, []);

  return (
    <PwaInstallProvider>
      <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
        <PushSubscriptionReconciler vapidPublicKey={vapidPublicKey} />
        <div className="readon-shell bg-background min-h-svh lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]">
          <a
            className="focus:bg-card sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:p-3"
            href="#main-content"
          >
            Skip to content
          </a>
          <Sidebar />
          <div className="min-w-0">
            <Header currentStreak={currentStreak} />
            <main
              id="main-content"
              tabIndex={-1}
              className="mx-auto w-full max-w-7xl min-w-0 px-4 py-6 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-6 lg:px-8 lg:py-8"
            >
              <InstallAppBanner />
              {children}
            </main>
          </div>
          <QuickNav pathname={pathname} />
          <MobileNav onNavigate={() => setMobileNavOpen(false)} />
        </div>
      </Sheet>
      <InstallAppGuide />
      <InstalledPushActivation vapidPublicKey={vapidPublicKey} />
    </PwaInstallProvider>
  );
}
