import Image from "next/image";

import { cn } from "@/lib/utils";
import { READON_NAME } from "@/lib/brand";
import wordmark from "../../../public/brand/readon-wordmark.webp";
import power from "../../../public/brand/readon-power.webp";

export function ReadOnLogo({
  variant = "wordmark",
  className,
}: {
  variant?: "wordmark" | "icon";
  className?: string;
}) {
  return (
    <Image
      src={variant === "icon" ? power : wordmark}
      width={variant === "icon" ? 512 : 525}
      height={variant === "icon" ? 512 : 224}
      alt={READON_NAME}
      unoptimized
      className={cn("object-contain mix-blend-multiply", className)}
    />
  );
}
