import React from "react";
import { Composition } from "remotion";
import type { TimelineSpec } from "@studio/core";
import {
  ShortVideoComposition,
  type ShortVideoCompositionProps,
} from "./ShortVideoComposition.tsx";

const DEFAULT_TIMELINE: TimelineSpec = {
  version: "1.0",
  projectId: "preview",
  meta: {
    title: "Önizleme",
    aspectRatio: "9:16",
    width: 1080,
    height: 1920,
    fps: 30,
    durationSec: 10,
    language: "tr",
    isAiGenerated: true,
  },
  tracks: {
    visuals: [],
    narration: { src: "", words: [] },
    sfx: [],
    music: null,
    captions: {
      enabled: true,
      stylePreset: "hormozi_tr_gold",
      maxWordsPerLine: 3,
      safeZone: { topPct: 14, bottomPct: 38, leftPct: 6, rightPct: 14 },
    },
  },
};

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="ShortVideo"
      component={ShortVideoComposition as unknown as React.ComponentType<Record<string, unknown>>}
      durationInFrames={300}
      fps={30}
      width={1080}
      height={1920}
      defaultProps={
        {
          timeline: DEFAULT_TIMELINE,
          showSafeZone: false,
          includeAudio: false,
        } satisfies ShortVideoCompositionProps
      }
      calculateMetadata={({ props }) => {
        const p = props as unknown as ShortVideoCompositionProps;
        const fps = p.timeline?.meta?.fps || 30;
        const durationSec = Math.max(1, p.timeline?.meta?.durationSec || 10);
        return {
          durationInFrames: Math.ceil(durationSec * fps),
          fps,
          width: p.timeline?.meta?.width || 1080,
          height: p.timeline?.meta?.height || 1920,
        };
      }}
    />
  );
};
