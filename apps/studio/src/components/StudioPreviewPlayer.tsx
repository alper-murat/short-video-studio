"use client";

import React, { useState } from "react";
import { Player } from "@remotion/player";
import { ShieldAlert, Type } from "lucide-react";
import type { CaptionStylePreset, TimelineSpec } from "@studio/core/client";
import { ShortVideoComposition } from "@studio/remotion";

interface StudioPreviewPlayerProps {
  timeline: TimelineSpec;
  captionStyle: CaptionStylePreset;
  onChangeCaptionStyle: (style: CaptionStylePreset) => void;
}

const CAPTION_OPTIONS: Array<{ id: CaptionStylePreset; label: string }> = [
  { id: "hormozi_tr_gold", label: "Altın Vurgu (Viral)" },
  { id: "cinematic_tr_white", label: "Sinematik Beyaz" },
  { id: "neon_tr_cyan", label: "Neon Cyan" },
  { id: "minimal_tr_clean", label: "Minimal Temiz" },
];

export function StudioPreviewPlayer({
  timeline,
  captionStyle,
  onChangeCaptionStyle,
}: StudioPreviewPlayerProps) {
  const [showSafeZone, setShowSafeZone] = useState(true);

  const effectiveTimeline: TimelineSpec = {
    ...timeline,
    tracks: {
      ...timeline.tracks,
      captions: {
        ...timeline.tracks.captions,
        stylePreset: captionStyle,
      },
    },
  };

  const fps = effectiveTimeline.meta.fps || 30;
  const durationInFrames = Math.max(30, Math.ceil((effectiveTimeline.meta.durationSec || 10) * fps));

  return (
    <div className="flex flex-col items-center gap-4">
      {/* 9:16 Telefon Çerçevesi */}
      <div className="relative overflow-hidden rounded-[28px] border-4 border-slate-800 bg-black shadow-2xl shadow-black/70">
        <Player
          component={ShortVideoComposition}
          inputProps={{
            timeline: effectiveTimeline,
            showSafeZone,
            includeAudio: true,
          }}
          durationInFrames={durationInFrames}
          compositionWidth={1080}
          compositionHeight={1920}
          fps={fps}
          controls
          loop
          style={{
            width: 320,
            height: 568,
          }}
        />
      </div>

      {/* Canlı Önizleme Kontrolleri */}
      <div className="w-full max-w-[340px] space-y-3 rounded-xl border border-slate-800 bg-slate-900/70 p-3.5">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
            <ShieldAlert className="h-3.5 w-3.5 text-rose-400" />
            TikTok & Reels Safe Zone
          </span>
          <button
            type="button"
            onClick={() => setShowSafeZone((v) => !v)}
            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold transition ${
              showSafeZone
                ? "bg-rose-500/20 text-rose-300 ring-1 ring-rose-500/40"
                : "bg-slate-800 text-slate-400"
            }`}
          >
            {showSafeZone ? "Açık" : "Kapalı"}
          </button>
        </div>

        <div className="space-y-1.5">
          <label className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
            <Type className="h-3.5 w-3.5 text-amber-400" />
            Kinetik Türkçe Altyazı Stili
          </label>
          <div className="grid grid-cols-2 gap-1.5">
            {CAPTION_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeCaptionStyle(opt.id)}
                className={`rounded-lg px-2 py-1.5 text-left text-xs font-medium transition ${
                  captionStyle === opt.id
                    ? "bg-amber-400/20 text-amber-300 ring-1 ring-amber-400/50"
                    : "bg-slate-950/70 text-slate-400 hover:bg-slate-800"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
