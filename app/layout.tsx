import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Shell } from "@/components/Shell";
import { getPilot } from "@/lib/getPilot";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Anchorline pilot", description: "News-driven paper-trading pilot dashboard" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const initial = await getPilot();
  return (
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: `try{var t=localStorage.getItem('anc-theme');document.documentElement.dataset.theme=t||'light'}catch(e){}` }} /></head>
      <body><Shell initial={initial}>{children}</Shell><footer className="foot" data-testid="footer">Paper money only · not investment advice · build <code>{process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "dev"}</code> · <a href="https://github.com/dhuruchandan-png/anchorline-news-pilot">source</a></footer></body>
    </html>
  );
}
