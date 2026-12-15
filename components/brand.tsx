import Image from "next/image";
import Link from "next/link";
import { cn } from "cn";

// Logo + wordmark, used by every header so the brand looks the same
// everywhere.
export function Brand({
  href = "/",
  className,
}: {
  href?: string;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "flex items-center gap-2.5 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        className,
      )}
    >
      <Image
        src="/Crimson Orbital Analytics Emblem Logo.png"
        alt=""
        width={32}
        height={32}
        loading="eager"
        className="size-8 shrink-0 rounded-lg object-cover"
      />
      <span className="font-heading text-lg leading-none font-semibold tracking-tight">
        Track<span className="text-primary">Zen</span>
      </span>
    </Link>
  );
}
