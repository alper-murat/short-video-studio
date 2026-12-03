"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, ExternalLink, HardDrive, Loader2, Terminal, XCircle } from "lucide-react";
import type { BrandPreset } from "@studio/core/client";
import type { ProviderStatusItem } from "@studio/providers";

interface StatusPayload {
  ffmpeg: {
    available: boolean;
    ffmpegPath: string | null;
    version: string | null;
    hasVideoToolbox: boolean;
    isBundledRemotion?: boolean;
  };
  providers: ProviderStatusItem[];
  presets: BrandPreset[];
  runtime: {
    nodeVersion: string;
    platform: string;
    arch: string;
  };
}

export default function SettingsPage() {
  const [data, setData] = useState<StatusPayload | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/status")
      .then((r) => r.json())
      .then((d) => setData(d))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex items-center gap-2 py-12 text-sm text-slate-400">
        <Loader2 className="h-4 w-4 animate-spin" />
        Sistem durumu kontrol ediliyor...
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-white">API Anahtarları & Lokal Sistem Durumu</h1>
        <p className="mt-1 text-sm text-slate-400">
          Proje kökündeki <code className="text-amber-300">.env.example</code> dosyasını{" "}
          <code className="text-amber-300">.env.local</code> olarak kopyalayıp anahtarlarınızı
          girdikten sonra stüdyoyu yeniden başlatın.
        </p>
      </div>

      {/* Lokal Mac & FFmpeg Durumu */}
      <section className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-bold text-white">
              <Terminal className="h-4 w-4 text-cyan-400" />
              Lokal FFmpeg & VideoToolbox
            </h2>
            {data?.ffmpeg.available ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" /> Hazır
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-300">
                <XCircle className="h-3.5 w-3.5" /> Kurulu Değil
              </span>
            )}
          </div>
          <p className="mt-2 text-xs text-slate-400">
            {data?.ffmpeg.available
              ? `${data.ffmpeg.version} · ${data.ffmpeg.isBundledRemotion ? "Remotion Yerleşik FFmpeg" : "Sistem FFmpeg"} (${data.ffmpeg.hasVideoToolbox ? "Apple Silicon h264_videotoolbox aktif" : "libx264 aktif"})`
              : "Final MP4 ve 3 katmanlı -14 LUFS ses miksajı için terminalde `brew install ffmpeg` çalıştırın."}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <h2 className="flex items-center gap-2 text-sm font-bold text-white">
            <HardDrive className="h-4 w-4 text-amber-400" />
            Çalışma Ortamı
          </h2>
          <p className="mt-2 text-xs text-slate-400">
            Node.js <strong className="text-slate-200">{data?.runtime.nodeVersion}</strong> ·{" "}
            {data?.runtime.platform} / {data?.runtime.arch} · SQLite (node:sqlite WAL)
          </p>
        </div>
      </section>

      {/* Sağlayıcı API Grid */}
      <section className="space-y-3">
        <h2 className="text-base font-bold text-white">Bağlı API Sağlayıcıları</h2>
        <div className="grid gap-4 md:grid-cols-2">
          {data?.providers.map((p) => (
            <div
              key={p.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/50 p-5"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-white">{p.name}</span>
                  {p.configured ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Bağlı
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-2.5 py-0.5 text-xs font-medium text-slate-400">
                      Demo / Eksik
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-400">{p.description}</p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {p.envVars.map((env) => (
                    <code
                      key={env}
                      className="rounded bg-slate-950 px-1.5 py-0.5 text-[11px] text-amber-300"
                    >
                      {env}
                    </code>
                  ))}
                </div>
              </div>

              <div className="mt-4 flex justify-end border-t border-slate-800/80 pt-3">
                <a
                  href={p.signupUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-400 hover:text-cyan-300"
                >
                  Hesap / Anahtar Sayfası
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Marka Şablonları */}
      <section className="space-y-3">
        <h2 className="text-base font-bold text-white">Hazır Türkçe Marka Şablonları</h2>
        <div className="grid gap-4 md:grid-cols-3">
          {data?.presets.map((pr) => (
            <div
              key={pr.id}
              className="space-y-2 rounded-2xl border border-slate-800 bg-slate-900/50 p-4"
            >
              <div className="text-sm font-bold text-white">{pr.name}</div>
              <div className="flex flex-wrap gap-1.5 text-[11px] text-slate-300">
                <span className="rounded bg-slate-800 px-2 py-0.5">LLM: {pr.defaultLlm}</span>
                <span className="rounded bg-slate-800 px-2 py-0.5">
                  Video: {pr.defaultVideoModel}
                </span>
                <span className="rounded bg-slate-800 px-2 py-0.5">
                  Altyazı: {pr.captionStyle}
                </span>
              </div>
              <p className="line-clamp-3 text-xs text-slate-400">{pr.defaultArtDirection}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
