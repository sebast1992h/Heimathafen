import type { Metadata, Viewport } from "next";
import "@fontsource/nunito/400.css";
import "@fontsource/nunito/600.css";
import "@fontsource/nunito/700.css";
import "@fontsource/nunito/800.css";
import "@fontsource/noto-color-emoji/emoji.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Heimathafen",
  description: "Der Familienplaner für Kalender, Aufgaben und Schätze.",
  icons: { icon: "/icon/192", apple: "/icon/180" },
  appleWebApp: { capable: true, title: "Heimathafen", statusBarStyle: "default" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#ffffff" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de">
      <body>{children}</body>
    </html>
  );
}
