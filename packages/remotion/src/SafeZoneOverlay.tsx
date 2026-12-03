import React from "react";
import type { SafeZone } from "@studio/core";

interface SafeZoneOverlayProps {
  safeZone: SafeZone;
}

/**
 * Yalnızca Stüdyo önizlemesinde açılabilen TikTok + Instagram Reels UI güvenli alan rehberi.
 * Final MP4 render'da gizlenir.
 */
export const SafeZoneOverlay: React.FC<SafeZoneOverlayProps> = ({ safeZone }) => {
  return (
    <div style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
      {/* Üst UI alanı (TikTok/IG üst bar - %14) */}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: `${safeZone.topPct}%`,
          backgroundColor: "rgba(239, 68, 68, 0.22)",
          borderBottom: "2px dashed rgba(248, 113, 113, 0.85)",
          display: "flex",
          alignItems: "flex-end",
          justifyContent: "center",
          paddingBottom: 12,
          color: "#fecaca",
          fontSize: 24,
          fontWeight: 700,
          fontFamily: "system-ui, sans-serif",
        }}
      >
        ÜST UI BÖLGESİ (%{safeZone.topPct})
      </div>

      {/* Alt UI alanı (Açıklama, profil, ses şeridi - %38) */}
      <div
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          height: `${safeZone.bottomPct}%`,
          backgroundColor: "rgba(239, 68, 68, 0.22)",
          borderTop: "2px dashed rgba(248, 113, 113, 0.85)",
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "center",
          paddingTop: 14,
          color: "#fecaca",
          fontSize: 24,
          fontWeight: 700,
          fontFamily: "system-ui, sans-serif",
        }}
      >
        ALT AÇIKLAMA & REELS/TIKTOK UI (%{safeZone.bottomPct})
      </div>

      {/* Sağ etkileşim ikon sütunu (%14) */}
      <div
        style={{
          position: "absolute",
          top: `${safeZone.topPct}%`,
          bottom: `${safeZone.bottomPct}%`,
          right: 0,
          width: `${safeZone.rightPct}%`,
          backgroundColor: "rgba(245, 158, 11, 0.18)",
          borderLeft: "2px dashed rgba(251, 191, 36, 0.8)",
        }}
      />

      {/* Instagram 3:4 profil ızgarası merkez kılavuzu */}
      <div
        style={{
          position: "absolute",
          top: "12.5%",
          bottom: "12.5%",
          left: 0,
          right: 0,
          borderTop: "2px dotted rgba(56, 189, 248, 0.7)",
          borderBottom: "2px dotted rgba(56, 189, 248, 0.7)",
        }}
      />
    </div>
  );
};
