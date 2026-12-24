import type { Metadata } from "next";
import {
  Oxanium,
  Unbounded,
  Tektur,
  Plus_Jakarta_Sans,
  JetBrains_Mono,
} from "next/font/google";
import "./globals.css";

const oxanium = Oxanium({
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-oxanium",
});

const unbounded = Unbounded({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  variable: "--font-unbounded",
});

const tektur = Tektur({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  variable: "--font-tektur",
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-jakarta",
});

const mono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-mono",
});

export const metadata: Metadata = {
  title: "REIGNITE live quiz · IEEE Computer Society GITAM",
  description:
    "Live auditorium quiz for IEEE Computer Society GITAM. Join on your phone with the PIN on the projector and climb the leaderboard.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${oxanium.variable} ${unbounded.variable} ${tektur.variable} ${plusJakarta.variable} ${mono.variable} dark`}
    >
      <body className="min-h-screen bg-hall text-ivory selection:bg-gold selection:text-well">
        {children}
      </body>
    </html>
  );
}
