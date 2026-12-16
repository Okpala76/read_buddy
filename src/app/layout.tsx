import { ClerkProvider } from "@clerk/nextjs";
import { shadcn } from "@clerk/ui/themes";
import { SerwistProvider } from "@serwist/turbopack/react";
import type { Metadata, Viewport } from "next";

import { READON_DESCRIPTION, READON_SLOGAN } from "@/lib/brand";

import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_APP_URL ?? "https://www.readon.com.ng",
  ),
  applicationName: "ReadOn",
  title: `ReadOn — ${READON_SLOGAN}`,
  description: READON_DESCRIPTION,
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "ReadOn",
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: [
      {
        url: "/icons/readon-power-32.png",
        type: "image/png",
        sizes: "32x32",
      },
      {
        url: "/icons/readon-power-192.png",
        type: "image/png",
        sizes: "192x192",
      },
      {
        url: "/icons/readon-power-512.png",
        type: "image/png",
        sizes: "512x512",
      },
    ],
    apple: [
      {
        url: "/icons/readon-power-180.png",
        type: "image/png",
        sizes: "180x180",
      },
    ],
  },
};

export const viewport: Viewport = {
  themeColor: "#00522c",
  colorScheme: "light",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <ClerkProvider
          appearance={{ theme: shadcn }}
          localization={{
            signIn: {
              start: {
                title: "Sign in to ReadOn",
                titleCombined: "Continue to ReadOn",
              },
            },
            signUp: {
              start: {
                title: "Create your ReadOn account",
                titleCombined: "Create your ReadOn account",
              },
            },
          }}
        >
          <SerwistProvider
            swUrl="/serwist/sw.js"
            disable={process.env.NODE_ENV !== "production"}
            cacheOnNavigation={false}
            reloadOnOnline={false}
            options={{ updateViaCache: "none" }}
          >
            {children}
          </SerwistProvider>
        </ClerkProvider>
      </body>
    </html>
  );
}
