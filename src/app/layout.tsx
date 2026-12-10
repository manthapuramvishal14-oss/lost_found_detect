import type { Metadata } from "next";
import { AppStateProvider } from "@/components/AppStateProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: "Lost & Found Detective — Agentic AI Item Recovery Platform",
  description:
    "AI-powered lost & found investigation, multimodal matching, privacy-preserving ownership verification, and coordinated recovery.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-slate-50 text-slate-900">
        <AppStateProvider>{children}</AppStateProvider>
      </body>
    </html>
  );
}
