import { Motion } from "@/components/Motion";
import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Instrument_Serif, Noto_Color_Emoji } from "next/font/google";
import "./globals.css";

const geist = Geist({ subsets: ["latin"], variable: "--font-geist" });
const mono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono" });
const serif = Instrument_Serif({ subsets: ["latin"], weight: "400", variable: "--font-serif" });
// Windows has no flag emojis; this font supplies them (loaded per-glyph via unicode-range).
const emoji = Noto_Color_Emoji({ subsets: ["emoji"], weight: "400", variable: "--font-emoji", preload: false });

export const metadata: Metadata = {
  title: "Draft Night",
  description: "A private draft night for friends. Pick any topic, draft in turns or bid at auction, and let the judges decide.",
};

export const viewport: Viewport = { themeColor: "#000000" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${geist.variable} ${mono.variable} ${serif.variable} ${emoji.variable}`}>
      <body>
        <Motion />
        {children}
      </body>
    </html>
  );
}
