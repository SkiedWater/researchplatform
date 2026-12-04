import type { Metadata, Viewport } from "next";
import { Barlow_Condensed, Inter, Noto_Color_Emoji } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const barlow = Barlow_Condensed({ subsets: ["latin"], variable: "--font-barlow", weight: ["700", "800", "900"], style: ["normal", "italic"] });
// Windows has no flag emojis; this font supplies them (loaded per-glyph via unicode-range).
const emoji = Noto_Color_Emoji({ subsets: ["emoji"], weight: "400", variable: "--font-emoji", preload: false });

export const metadata: Metadata = {
  title: "Draft Night",
  description: "Draft dream teams with your friends — football legends or anything you can think of — and let the AI judges decide.",
};

export const viewport: Viewport = { themeColor: "#0a0a0b" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${barlow.variable} ${emoji.variable}`}>
      <body>{children}</body>
    </html>
  );
}
