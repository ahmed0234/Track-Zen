"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Menu, X } from "lucide-react";

import { Button } from "@/components/ui/button";

// Section links (and, on phones, the account buttons) in a panel under the
// header. Closes on a link, Escape or a click outside.
export function MobileNav({
  links,
  children,
}: {
  links: readonly { href: string; label: string }[];
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  return (
    <div ref={root} className="lg:hidden">
      <Button
        variant="ghost"
        size="icon-lg"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={open ? "Close menu" : "Open menu"}
        onClick={() => setOpen((value) => !value)}
      >
        {open ? <X /> : <Menu />}
      </Button>
      {open && (
        <div
          id={panelId}
          className="absolute inset-x-0 top-[calc(100%+0.5rem)] rounded-2xl bg-popover/95 p-2 shadow-landing backdrop-blur-xl motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-top-1"
        >
          <nav aria-label="Page sections">
            <ul className="flex flex-col">
              {links.map((link) => (
                <li key={link.href}>
                  <a
                    href={link.href}
                    onClick={() => setOpen(false)}
                    className="block rounded-xl px-3.5 py-3 text-base font-medium outline-none hover:bg-foreground/6 focus-visible:ring-2 focus-visible:ring-ring/60"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <div className="mt-1 flex items-center justify-end gap-2 border-t border-foreground/8 px-1.5 pt-3 pb-1 sm:hidden">
            {children}
          </div>
        </div>
      )}
    </div>
  );
}
