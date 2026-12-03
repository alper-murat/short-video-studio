import React, { useMemo } from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import type { CaptionStylePreset, SafeZone, WordTimestamp } from "@studio/core";
import { chunkTurkishCaptions } from "./caption-chunker.ts";

interface KineticCaptionsProps {
  words: WordTimestamp[];
  stylePreset: CaptionStylePreset;
  maxWordsPerLine?: number;
  safeZone: SafeZone;
}

const PRESET_THEMES: Record<
  CaptionStylePreset,
  {
    activeColor: string;
    emphasisColor: string;
    inactiveColor: string;
    bgColor: string;
    strokeColor: string;
    fontWeight: number;
    uppercase: boolean;
  }
> = {
  hormozi_tr_gold: {
    activeColor: "#FACC15",
    emphasisColor: "#FB923C",
    inactiveColor: "#FFFFFF",
    bgColor: "rgba(9, 13, 24, 0.58)",
    strokeColor: "#000000",
    fontWeight: 900,
    uppercase: true,
  },
  cinematic_tr_white: {
    activeColor: "#FFFFFF",
    emphasisColor: "#FDE68A",
    inactiveColor: "rgba(255, 255, 255, 0.72)",
    bgColor: "rgba(0, 0, 0, 0.42)",
    strokeColor: "#000000",
    fontWeight: 800,
    uppercase: false,
  },
  neon_tr_cyan: {
    activeColor: "#22D3EE",
    emphasisColor: "#F472B6",
    inactiveColor: "#F8FAFC",
    bgColor: "rgba(15, 23, 42, 0.68)",
    strokeColor: "#020617",
    fontWeight: 900,
    uppercase: true,
  },
  minimal_tr_clean: {
    activeColor: "#FFFFFF",
    emphasisColor: "#A7F3D0",
    inactiveColor: "rgba(241, 245, 249, 0.75)",
    bgColor: "rgba(15, 23, 42, 0.5)",
    strokeColor: "rgba(0,0,0,0.7)",
    fontWeight: 700,
    uppercase: false,
  },
};

export const KineticCaptions: React.FC<KineticCaptionsProps> = ({
  words,
  stylePreset,
  maxWordsPerLine = 3,
  safeZone,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const currentSec = frame / fps;

  const chunks = useMemo(
    () => chunkTurkishCaptions(words, maxWordsPerLine),
    [words, maxWordsPerLine]
  );

  const activeChunk = chunks.find(
    (c) => currentSec >= c.startSec - 0.04 && currentSec <= c.endSec + 0.14
  );

  if (!activeChunk) return null;

  const theme = PRESET_THEMES[stylePreset] ?? PRESET_THEMES.hormozi_tr_gold;
  const chunkStartFrame = Math.round(activeChunk.startSec * fps);
  const pop = spring({
    frame: Math.max(0, frame - chunkStartFrame),
    fps,
    config: { damping: 16, stiffness: 260, mass: 0.6 },
  });
  const containerScale = interpolate(pop, [0, 1], [0.88, 1]);

  return (
    <div
      style={{
        position: "absolute",
        left: `${safeZone.leftPct}%`,
        right: `${safeZone.rightPct}%`,
        bottom: `${Math.max(safeZone.bottomPct, 28)}%`,
        display: "flex",
        justifyContent: "center",
        pointerEvents: "none",
        transform: `scale(${containerScale})`,
      }}
    >
      <div
        style={{
          backgroundColor: theme.bgColor,
          backdropFilter: "blur(6px)",
          borderRadius: 24,
          padding: "18px 28px",
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "center",
          gap: "12px 16px",
          maxWidth: "100%",
          boxShadow: "0 14px 36px rgba(0, 0, 0, 0.45)",
        }}
      >
        {activeChunk.words.map((w, idx) => {
          const isSpoken = currentSec >= w.startSec - 0.03 && currentSec <= w.endSec + 0.06;
          const label = theme.uppercase ? w.text.toLocaleUpperCase("tr-TR") : w.text;
          const color = isSpoken
            ? w.emphasis
              ? theme.emphasisColor
              : theme.activeColor
            : w.emphasis
              ? theme.emphasisColor
              : theme.inactiveColor;

          return (
            <span
              key={`${w.startSec}-${idx}`}
              style={{
                fontFamily: "Inter, 'Montserrat', system-ui, -apple-system, sans-serif",
                fontSize: 64,
                lineHeight: 1.15,
                fontWeight: theme.fontWeight,
                color,
                letterSpacing: "-0.01em",
                transform: isSpoken ? "scale(1.1)" : "scale(1)",
                transition: "transform 80ms ease-out",
                textShadow: `0 4px 12px ${theme.strokeColor}, 0 0 2px ${theme.strokeColor}`,
              }}
            >
              {label}
            </span>
          );
        })}
      </div>
    </div>
  );
};
