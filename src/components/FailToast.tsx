"use client";
import { useEffect, useState } from "react";
import { FAIL_EVENT } from "@/lib/use-safe-transition";

export function FailToast() {
  const [text, setText] = useState("");
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const show = (e: Event) => { setText((e as CustomEvent<string>).detail); clearTimeout(timer); timer = setTimeout(() => setText(""), 10_000); };
    window.addEventListener(FAIL_EVENT, show);
    return () => { window.removeEventListener(FAIL_EVENT, show); clearTimeout(timer); };
  }, []);
  if (!text) return null;
  return (
    <div className="failtoast" role="alert">
      <span>{text}</span>
      <button type="button" onClick={() => setText("")} aria-label="Meldung schließen">✕</button>
    </div>
  );
}
