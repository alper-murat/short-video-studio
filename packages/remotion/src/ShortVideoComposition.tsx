import React from "react";
import {
  AbsoluteFill,
  Audio,
  Img,
  Sequence,
  Video,
  interpolate,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import type { TimelineSpec, VisualSegment } from "@studio/core";
import { KineticCaptions } from "./KineticCaptions.tsx";
import { SafeZoneOverlay } from "./SafeZoneOverlay.tsx";

export interface ShortVideoCompositionProps {
  timeline: TimelineSpec;
  showSafeZone?: boolean;
  /** Preview içinde sesi oynat; FFmpeg 3-katmanlı final mix sırasında kapatılabilir */
  includeAudio?: boolean;
}

const isVideoSource = (src: string): boolean => /\.(mp4|mov|webm|mkv)(\?.*)?$/i.test(src);

const SceneLayer: React.FC<{
  segment: VisualSegment;
  durationInFrames: number;
  includeAudio: boolean;
}> = ({ segment, durationInFrames, includeAudio }) => {
  const frame = useCurrentFrame();

  const opacity =
    segment.transitionIn === "crossfade"
      ? interpolate(frame, [0, 10], [0, 1], { extrapolateRight: "clamp" })
      : 1;

  const zoomScale =
    segment.transitionIn === "zoom_in"
      ? interpolate(frame, [0, 12], [1.14, 1.0], { extrapolateRight: "clamp" })
      : segment.cameraMotion === "ken_burns_in" || !isVideoSource(segment.src)
        ? interpolate(frame, [0, Math.max(1, durationInFrames)], [1.0, 1.09], {
            extrapolateRight: "clamp",
          })
        : 1.0;

  const panX =
    segment.transitionIn === "whip_pan"
      ? interpolate(frame, [0, 8], [160, 0], { extrapolateRight: "clamp" })
      : 0;

  const videoUrl = isVideoSource(segment.src) ? segment.src : null;
  const imageUrl = !videoUrl ? segment.src : segment.fallbackImageSrc;

  return (
    <AbsoluteFill
      style={{
        opacity,
        backgroundColor: "#05070d",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          width: "100%",
          height: "100%",
          transform: `translateX(${panX}px) scale(${zoomScale})`,
          transformOrigin: "center center",
        }}
      >
        {videoUrl ? (
          <Video
            src={videoUrl}
            muted={!includeAudio || !segment.hasNativeSfx}
            volume={segment.hasNativeSfx ? 0.16 : 0}
            style={{ width: "100%", height: "100%", objectFit: "cover" }}
          />
        ) : imageUrl ? (
          <Img
            src={imageUrl}
            style={{ width: "100%", height: "100%", objectFit: "cover" }}
          />
        ) : null}
      </div>
      {/* Altyazı okunabilirliği için hafif alt sinematik vinyet */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background:
            "linear-gradient(180deg, rgba(0,0,0,0.22) 0%, rgba(0,0,0,0.02) 32%, rgba(0,0,0,0.12) 60%, rgba(0,0,0,0.62) 100%)",
          pointerEvents: "none",
        }}
      />
    </AbsoluteFill>
  );
};

export const ShortVideoComposition: React.FC<ShortVideoCompositionProps> = ({
  timeline,
  showSafeZone = false,
  includeAudio = true,
}) => {
  const { fps } = useVideoConfig();

  return (
    <AbsoluteFill style={{ backgroundColor: "#05070d" }}>
      {timeline.tracks.visuals.map((seg) => {
        const from = Math.max(0, Math.round(seg.startSec * fps));
        const durationInFrames = Math.max(1, Math.round((seg.endSec - seg.startSec) * fps));
        return (
          <Sequence key={seg.sceneId} from={from} durationInFrames={durationInFrames}>
            <SceneLayer
              segment={seg}
              durationInFrames={durationInFrames}
              includeAudio={includeAudio}
            />
          </Sequence>
        );
      })}

      {includeAudio && timeline.tracks.narration.src ? (
        <Audio src={timeline.tracks.narration.src} volume={1} />
      ) : null}

      {includeAudio && timeline.tracks.music?.src ? (
        <Audio src={timeline.tracks.music.src} volume={0.14} />
      ) : null}

      {timeline.tracks.captions.enabled ? (
        <KineticCaptions
          words={timeline.tracks.narration.words}
          stylePreset={timeline.tracks.captions.stylePreset}
          maxWordsPerLine={timeline.tracks.captions.maxWordsPerLine}
          safeZone={timeline.tracks.captions.safeZone}
        />
      ) : null}

      {showSafeZone ? <SafeZoneOverlay safeZone={timeline.tracks.captions.safeZone} /> : null}
    </AbsoluteFill>
  );
};
