import type { Metadata } from "next";
import Link from "next/link";
import { Clapperboard, Film, Settings, Sparkles } from "lucide-react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Short Video Studio — TikTok & Reels AI Stüdyosu",
  description: "3 duraklı insan onaylı Türkçe hikayeleştirme ve hibrit kısa video üretim stüdyosu",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr" className="dark">
      <body className="min-h-screen bg-[#090b10] text-slate-100">
        <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#0b0e15]/90 backdrop-blur-md">
          <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
            <Link href="/" className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-orange-600 text-slate-950 shadow-lg shadow-amber-500/20">
                <Clapperboard className="h-5 w-5" />
              </span>
              <div>
                <div className="text-sm font-bold tracking-tight text-white">
                  Short Video Studio
                </div>
                <div className="text-[11px] text-slate-400">
                  TikTok & Reels · 9:16 Hibrit AI Motoru
                </div>
              </div>
            </Link>

            <nav className="flex items-center gap-2">
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium text-slate-200 transition hover:bg-slate-800/80"
              >
                <Film className="h-4 w-4 text-amber-400" />
                Projeler
              </Link>
              <Link
                href="/settings"
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium text-slate-200 transition hover:bg-slate-800/80"
              >
                <Settings className="h-4 w-4 text-cyan-400" />
                API & Ayarlar
              </Link>
              <span className="hidden items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-300 sm:inline-flex">
                <Sparkles className="h-3 w-3" />
                Lokal Mac Stüdyosu
              </span>
            </nav>
          </div>
        </header>

        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">{children}</main>
      </body>
    </html>
  );
}
