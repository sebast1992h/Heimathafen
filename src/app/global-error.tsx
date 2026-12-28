"use client";
import "./globals.css";
import { ErrorScreen } from "@/components/ErrorScreen";

export default function GlobalError() {
  return (
    <html lang="de">
      <body><ErrorScreen /></body>
    </html>
  );
}
