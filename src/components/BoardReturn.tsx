"use client";
import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { shouldReturn } from "@/lib/board-core";

/** Wanddisplay: nach einer Weile ohne Berührung zurück zur Familien-Tafel. */
export function BoardReturn({ backMin, except }: { backMin: number; except?: string }) {
  const router = useRouter();
  const path = usePathname();
  const last = useRef(Date.now());
  useEffect(() => {
    const touch = () => { last.current = Date.now(); };
    const ev = ["pointerdown", "keydown", "wheel", "touchstart", "scroll"] as const;
    for (const e of ev) window.addEventListener(e, touch, { passive: true, capture: true });
    return () => { for (const e of ev) window.removeEventListener(e, touch, { capture: true }); };
  }, []);
  useEffect(() => {
    const id = setInterval(() => {
      if (shouldReturn({ backMin, idleMs: Date.now() - last.current, path, busy: !!document.querySelector("[data-modal]"), except })) router.replace("/tafel");
    }, 5000);
    return () => clearInterval(id);
  }, [backMin, except, path, router]);
  return null;
}
