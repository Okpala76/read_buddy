import { SignUp } from "@clerk/nextjs";
import Link from "next/link";

import { ReadOnLogo } from "@/components/brand/ReadOnLogo";
import { READON_SLOGAN } from "@/lib/brand";

export default function SignUpPage() {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-8 px-6 py-12">
      <div className="text-center">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-xl font-semibold"
        >
          <ReadOnLogo className="h-20 w-auto" />
        </Link>
        <p className="text-muted-foreground mt-2 text-sm">
          {READON_SLOGAN}
        </p>
      </div>
      <SignUp signInUrl="/sign-in" fallbackRedirectUrl="/dashboard" />
    </main>
  );
}
