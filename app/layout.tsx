import type { Metadata } from "next";
import "./globals.css";
import { Shell } from "@/components/Shell";

export const metadata: Metadata = { title: "Anchorline pilot", description: "News-driven paper-trading pilot dashboard" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: `try{var t=localStorage.getItem('anc-theme');if(t)document.documentElement.dataset.theme=t}catch(e){}` }} /></head>
      <body><Shell>{children}</Shell></body>
    </html>
  );
}
