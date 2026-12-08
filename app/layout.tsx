import type { Metadata } from "next";
import "./globals.css";
import { Shell } from "@/components/Shell";
import { getPilot } from "@/lib/getPilot";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Anchorline pilot", description: "News-driven paper-trading pilot dashboard" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const initial = await getPilot();
  return (
    <html lang="en" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: `try{var t=localStorage.getItem('anc-theme');document.documentElement.dataset.theme=t||'dark'}catch(e){}` }} /></head>
      <body><Shell initial={initial}>{children}</Shell></body>
    </html>
  );
}
