"use client";

import { useEffect, useRef, useState, type ComponentProps } from "react";

// Marks its content as revealed once it scrolls into view, which lets the
// charts inside draw in (the reveal-* classes in globals.css). Without
// scripting, or with reduced motion, the charts are simply shown.
export function Reveal({ children, ...props }: ComponentProps<"div">) {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element || shown) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShown(true);
          observer.disconnect();
        }
      },
      { rootMargin: "0px 0px -15% 0px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [shown]);

  return (
    <div ref={ref} data-reveal={shown ? "shown" : "hidden"} {...props}>
      {children}
    </div>
  );
}
