"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  Clapperboard,
  DollarSign,
  Download,
  Film,
  Image as ImageIcon,
  Loader2,
  Mic,
  Plus,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Trash2,
  Upload,
  Video,
  Wand2,
} from "lucide-react";
import type {
  CaptionStylePreset,
  CharacterRecord,
  ProjectRecord,
  PublicationRecord,
  SceneRecord,
  TimelineSpec,
  VideoModelId,
  VideoStageCostEstimate,
  VisualSourceType,
} from "@studio/core/client";
import { STATE_LABELS_TR } from "@studio/core/client";
import type { StockVideoItem } from "@studio/providers";
import { StudioPreviewPlayer } from "@/components/StudioPreviewPlayer";

interface ProjectDetailResponse {
  project: ProjectRecord;
  characters: CharacterRecord[];
  scenes: SceneRecord[];
  publications: PublicationRecord[];
  timeline: TimelineSpec | null;
  videoCostEstimate: VideoStageCostEstimate;
  mediaUrls: {
    narration: string;
    finalVideo: string;
    cover9x16: string;
    cover3x4: string;
    characters: Record<string, string>;
    scenes: Record<string, { keyframe: string; video: string }>;
  };
}

type StudioTab = 1 | 2 | 3 | 4;

function defaultTabForState(state: ProjectRecord["state"]): StudioTab {
  if (state === "DRAFT" || state === "SCRIPT_GENERATING" || state === "GATE_1_SCRIPT") return 1;
  if (state === "KEYFRAMES_AUDIO_GEN" || state === "GATE_2_KEYFRAMES_AUDIO") return 2;
  if (state === "VIDEOS_GENERATING" || state === "GATE_3_TIMELINE") return 3;
  return 4;
}

export default function ProjectStudioPage() {
  const params = useParams<{ id: string }>();
  const projectId = params.id;

  const [detail, setDetail] = useState<ProjectDetailResponse | null>(null);
  const [activeTab, setActiveTab] = useState<StudioTab>(1);
  const [loading, setLoading] = useState(true);
  const [busyLabel, setBusyLabel] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Durak 1 revize & sahne bazlı değişiklik notu
  const [revisionNotes, setRevisionNotes] = useState("");
  const [sceneNotes, setSceneNotes] = useState<Record<string, string>>({});

  // Pexels stok arama durumu (sahne bazlı)
  const [stockSceneId, setStockSceneId] = useState<string | null>(null);
  const [stockQuery, setStockQuery] = useState("");
  const [stockItems, setStockItems] = useState<StockVideoItem[]>([]);
  const [stockConfigured, setStockConfigured] = useState(true);
  const [stockLoading, setStockLoading] = useState(false);

  // Yayınlama formu
  const [pubCaption, setPubCaption] = useState("");
  const [pubHashtags, setPubHashtags] = useState("");
  const [pubTikTok, setPubTikTok] = useState(true);
  const [pubInstagram, setPubInstagram] = useState(true);
  const [tiktokMode, setTiktokMode] = useState<"draft" | "direct">("draft");
  const [isAiGenerated, setIsAiGenerated] = useState(true);

  const costDialogRef = useRef<HTMLDialogElement>(null);

  const fetchDetail = useCallback(
    async (syncTab = false) => {
      const res = await fetch(`/api/projects/${projectId}`, { cache: "no-store" });
      if (!res.ok) {
        setError("Proje yüklenemedi.");
        setLoading(false);
        return;
      }
      const data = (await res.json()) as ProjectDetailResponse;
      setDetail(data);
      if (syncTab) {
        setActiveTab(defaultTabForState(data.project.state));
      }
      if (!pubCaption && data.project.socialCopy) {
        setPubCaption(data.project.socialCopy.tiktokCaption || data.project.title);
        setPubHashtags((data.project.socialCopy.hashtags ?? []).join(" "));
      }
      setIsAiGenerated(data.project.isAiGenerated);
      setLoading(false);
    },
    [projectId, pubCaption]
  );

  useEffect(() => {
    fetchDetail(true);
  }, [projectId]);

  const runAction = async (label: string, fn: () => Promise<void>) => {
    setBusyLabel(label);
    setError(null);
    setNotice(null);
    try {
      await fn();
      await fetchDetail(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "İşlem sırasında hata oluştu");
    } finally {
      setBusyLabel(null);
    }
  };

  const handleGate1Revise = () =>
    runAction("Storyboard yeniden üretiliyor...", async () => {
      const res = await fetch(`/api/projects/${projectId}/gate1`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ revisionNotes }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setRevisionNotes("");
      setNotice(
        json.demoMode
          ? "Demo Modu ile örnek Türkçe storyboard üretildi (Gerçek LLM için .env.local'a GEMINI_API_KEY ekleyin)."
          : `Storyboard ${json.providerUsed} ile güncellendi.`
      );
      setActiveTab(1);
    });

  const handleRunGate2 = () =>
    runAction("Karakter referansları, FLUX keyframe'ler ve ElevenLabs Türkçe ses üretiliyor...", async () => {
      const res = await fetch(`/api/projects/${projectId}/gate2`, { method: "POST" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setNotice(
        json.demoMode
          ? "Durak 2 Demo Modu ile tamamlandı (Gerçek görsel & Türkçe ses için FAL_KEY ve ELEVENLABS_API_KEY ekleyin)."
          : "Tüm keyframe görselleri ve Türkçe seslendirme hazır!"
      );
      setActiveTab(2);
    });

  const handleConfirmGate3 = () => {
    costDialogRef.current?.close();
    runAction("Onaylı karelerden paralel AI Video (Image-to-Video) üretiliyor...", async () => {
      const res = await fetch(`/api/projects/${projectId}/gate3`, { method: "POST" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setNotice(
        json.demoMode
          ? "Durak 3 Demo Modu ile tamamlandı — Remotion Player önizlemesi aktif!"
          : "AI videolar tamamlandı! Canlı önizlemeyi kontrol edip final render alabilirsiniz."
      );
      setActiveTab(3);
    });
  };

  const handleFinalRender = () =>
    runAction("Remotion 9:16 + FFmpeg 3 katmanlı sinematik ses (-14 LUFS) render alınıyor...", async () => {
      const res = await fetch(`/api/projects/${projectId}/render`, { method: "POST" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setNotice("Final 1080×1920 MP4 ve 3:4 / 9:16 kapaklar başarıyla oluşturuldu!");
      setActiveTab(4);
    });

  const handlePublish = () =>
    runAction("Cloudflare R2 yükleniyor ve sosyal medya API'lerine gönderiliyor...", async () => {
      const platforms: Array<"tiktok" | "instagram"> = [];
      if (pubTikTok) platforms.push("tiktok");
      if (pubInstagram) platforms.push("instagram");
      if (!platforms.length) throw new Error("En az bir platform seçin.");

      const res = await fetch(`/api/projects/${projectId}/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          platforms,
          tiktokMode,
          caption: pubCaption,
          hashtags: pubHashtags.split(/\s+/).filter(Boolean),
          isAiGenerated,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setNotice("Yayınlama isteği işlendi. Detayları aşağıdaki yayın geçmişinden görebilirsiniz.");
    });

  const patchScene = async (sceneId: string, body: Record<string, unknown>, label?: string) => {
    await runAction(label || "Sahne güncelleniyor...", async () => {
      const res = await fetch(`/api/projects/${projectId}/scenes/${sceneId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
    });
  };

  const handleAddScene = async (afterOrderIndex?: number) => {
    await runAction("Yeni sahne ekleniyor...", async () => {
      const res = await fetch(`/api/projects/${projectId}/scenes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ afterOrderIndex }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setNotice("Yeni sahne eklendi. Metnini düzenleyebilir veya AI ile doldurabilirsiniz.");
    });
  };

  const handleDeleteScene = async (sceneId: string) => {
    await runAction("Sahne siliniyor...", async () => {
      const res = await fetch(`/api/projects/${projectId}/scenes/${sceneId}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setNotice("Sahne kaldırıldı ve sıralama güncellendi.");
    });
  };

  const handleAiProposeScene = async (sceneId: string, orderIndex: number) => {
    const instruction = sceneNotes[sceneId] || "";
    await runAction(`Sahne ${orderIndex + 1} için yeni AI önerisi hazırlanıyor...`, async () => {
      const res = await fetch(`/api/projects/${projectId}/scenes/${sceneId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "ai_propose_scene", instruction }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setSceneNotes((prev) => ({ ...prev, [sceneId]: "" }));
      setNotice(`Sahne ${orderIndex + 1} yeni öneriyle güncellendi.`);
    });
  };

  const handleUploadUserClip = async (sceneId: string, file: File) => {
    await runAction("Kendi klibiniz sahneye yükleniyor...", async () => {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch(`/api/projects/${projectId}/scenes/${sceneId}/upload`, {
        method: "POST",
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setNotice("Kendi dosyanız sahneye eklendi (Hibrit mod).");
    });
  };

  const handleSearchStock = async (query: string) => {
    setStockLoading(true);
    try {
      const res = await fetch(`/api/stock/pexels?q=${encodeURIComponent(query)}`);
      const json = await res.json();
      setStockItems(json.items ?? []);
      setStockConfigured(Boolean(json.configured));
    } finally {
      setStockLoading(false);
    }
  };

  const handleCaptionStyleChange = async (style: CaptionStylePreset) => {
    await fetch(`/api/projects/${projectId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ captionStyle: style }),
    });
    await fetchDetail(false);
  };

  if (loading || !detail) {
    return (
      <div className="flex items-center gap-2 py-16 text-sm text-slate-400">
        <Loader2 className="h-4 w-4 animate-spin" />
        Stüdyo yükleniyor...
      </div>
    );
  }

  const { project, characters, scenes, publications, timeline, videoCostEstimate, mediaUrls } = detail;
  const stateInfo = STATE_LABELS_TR[project.state];

  const steps: Array<{ id: StudioTab; title: string; subtitle: string }> = [
    { id: 1, title: "Durak 1: Senaryo", subtitle: "Kanca, Karakter & Storyboard" },
    { id: 2, title: "Durak 2: Keyframe & Ses", subtitle: "FLUX Kareler + TR Seslendirme" },
    { id: 3, title: "Durak 3: Canlı Önizleme", subtitle: "AI Video + Remotion Player" },
    { id: 4, title: "Render & Yayınla", subtitle: "FFmpeg -14 LUFS + R2/TikTok/IG" },
  ];

  return (
    <div className="space-y-6">
      {/* Üst Başlık & Maliyet Şeridi */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <Link
            href="/"
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-400 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Projelere Dön
          </Link>
          <h1 className="text-xl font-bold text-white">{project.title}</h1>
          <p className="text-xs text-slate-400">{stateInfo?.description}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
            <DollarSign className="h-3.5 w-3.5" />
            Harcanan: ${project.costUsd.toFixed(3)}
          </span>
          <span className="rounded-full bg-slate-800 px-3 py-1 text-xs font-semibold text-amber-300">
            {stateInfo?.label ?? project.state}
          </span>
        </div>
      </div>

      {/* 4 Adımlı Durak Çubuğu */}
      <div className="grid gap-2 sm:grid-cols-4">
        {steps.map((st) => {
          const isActive = activeTab === st.id;
          return (
            <button
              key={st.id}
              type="button"
              onClick={() => setActiveTab(st.id)}
              className={`rounded-xl border p-3 text-left transition ${
                isActive
                  ? "border-amber-400/70 bg-amber-400/10"
                  : "border-slate-800 bg-slate-900/50 hover:border-slate-700"
              }`}
            >
              <div className={`text-xs font-bold ${isActive ? "text-amber-300" : "text-slate-200"}`}>
                {st.title}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-400">{st.subtitle}</div>
            </button>
          );
        })}
      </div>

      {/* Durum / Hata Bildirimleri */}
      {busyLabel ? (
        <div className="flex items-center gap-2.5 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-4 py-3 text-xs font-medium text-cyan-200">
          <Loader2 className="h-4 w-4 animate-spin text-cyan-400" />
          {busyLabel}
        </div>
      ) : null}

      {error || project.errorMessage ? (
        <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <div>{error || project.errorMessage}</div>
        </div>
      ) : null}

      {notice ? (
        <div className="flex items-center gap-2.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          {notice}
        </div>
      ) : null}

      {/* ================================================================= */}
      {/* DURAK 1: SENARYO, KANCA, KARAKTER & STİL İNCİLİ                    */}
      {/* ================================================================= */}
      {activeTab === 1 ? (
        <div className="space-y-6">
          {/* Kanca & Stil İncili */}
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/50 p-5">
              <div className="text-xs font-bold uppercase tracking-wider text-amber-400">
                İlk 3 Saniye Kanca (Hook) & Döngü
              </div>
              <p className="rounded-xl bg-slate-950 p-3 text-sm font-semibold text-white">
                “{project.hookText || "Henüz üretilmedi"}”
              </p>
              {project.loopBridgeNote ? (
                <p className="text-xs text-slate-400">
                  <strong className="text-slate-300">Seamless Loop:</strong> {project.loopBridgeNote}
                </p>
              ) : null}
            </div>

            <div className="space-y-2 rounded-2xl border border-slate-800 bg-slate-900/50 p-5">
              <div className="text-xs font-bold uppercase tracking-wider text-cyan-400">
                Stil İncili (Tüm Sahnelerde Sabit)
              </div>
              <p className="text-xs text-slate-300">{project.styleBible?.artDirection}</p>
              <p className="text-xs text-slate-400">
                <strong className="text-slate-300">Palet:</strong> {project.styleBible?.colorPalette}
              </p>
              <p className="text-xs text-slate-400">
                <strong className="text-slate-300">Lens & Işık:</strong>{" "}
                {project.styleBible?.lightingAndLens}
              </p>
            </div>
          </div>

          {/* Karakter İncili */}
          {characters.length > 0 ? (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5">
              <h2 className="mb-3 text-sm font-bold text-white">
                Karakter Tutarlılık İncili ({characters.length})
              </h2>
              <div className="grid gap-3 md:grid-cols-2">
                {characters.map((ch) => (
                  <div
                    key={ch.id}
                    className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 text-xs"
                  >
                    <div className="font-bold text-amber-300">
                      {ch.name} <span className="font-normal text-slate-400">· {ch.role}</span>
                    </div>
                    <p className="mt-1 text-slate-300">{ch.visualDescription}</p>
                    <p className="mt-1 text-slate-400">
                      <strong>Kıyafet:</strong> {ch.wardrobe}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {/* Sahne Storyboard Listesi */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-white">
                  Önerilen Sahneler ({scenes.length})
                </h2>
                <p className="text-xs text-slate-400">
                  Beğenmediğiniz sahneyi doğrudan düzenleyin, AI&apos;dan tek sahnelik alternatif
                  isteyin, yerini değiştirin, silin veya araya yeni sahne ekleyin.
                </p>
              </div>
              <button
                type="button"
                disabled={Boolean(busyLabel)}
                onClick={() => handleAddScene()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-400/10 px-3.5 py-2 text-xs font-bold text-amber-300 transition hover:bg-amber-400/20"
              >
                <Plus className="h-3.5 w-3.5" />
                Yeni Sahne Ekle
              </button>
            </div>

            {scenes.map((sc, idx) => (
              <div
                key={`${sc.id}-${sc.updatedAt}`}
                className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/50 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded-lg bg-amber-400/15 px-2.5 py-1 text-xs font-bold text-amber-300">
                      Sahne {sc.orderIndex + 1}
                    </span>
                    <span className="hidden rounded-md bg-slate-800 px-2 py-0.5 text-[11px] text-slate-300 sm:inline">
                      {sc.shotType} · {sc.cameraMovement}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0 || Boolean(busyLabel)}
                        onClick={() =>
                          patchScene(sc.id, { action: "reorder", direction: "up" }, "Sıra güncelleniyor...")
                        }
                        title="Yukarı Taşı"
                        className="rounded-md border border-slate-800 bg-slate-950 p-1 text-slate-400 hover:text-white disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === scenes.length - 1 || Boolean(busyLabel)}
                        onClick={() =>
                          patchScene(sc.id, { action: "reorder", direction: "down" }, "Sıra güncelleniyor...")
                        }
                        title="Aşağı Taşı"
                        className="rounded-md border border-slate-800 bg-slate-950 p-1 text-slate-400 hover:text-white disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={Math.round(sc.targetDurationSec)}
                      onChange={(e) =>
                        patchScene(sc.id, { targetDurationSec: Number(e.target.value) })
                      }
                      className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-200"
                    >
                      <option value={3}>3 sn</option>
                      <option value={4}>4 sn</option>
                      <option value={5}>5 sn</option>
                      <option value={6}>6 sn</option>
                    </select>
                    <select
                      value={sc.sourceType}
                      onChange={(e) =>
                        patchScene(sc.id, { sourceType: e.target.value as VisualSourceType })
                      }
                      className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-200"
                    >
                      <option value="ai_video">Tam AI Video</option>
                      <option value="stock_video">Stok B-Roll</option>
                      <option value="user_clip">Kendi Klibim</option>
                      <option value="image_motion">Sadece Görsel + Zoom</option>
                    </select>
                    <select
                      value={sc.videoModel}
                      onChange={(e) =>
                        patchScene(sc.id, { videoModel: e.target.value as VideoModelId })
                      }
                      className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-cyan-300"
                    >
                      <option value="kling_3">Kling 3.0 ($0.45)</option>
                      <option value="veo_3_1">Veo 3.1 + SFX ($0.75)</option>
                      <option value="seedance_2_5">Seedance 2.5 ($0.28)</option>
                    </select>
                    <button
                      type="button"
                      disabled={Boolean(busyLabel)}
                      onClick={() => handleAddScene(sc.orderIndex)}
                      title="Bu sahnenin altına yeni sahne ekle"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] font-medium text-slate-300 hover:border-amber-400/50 hover:text-amber-300"
                    >
                      <Plus className="h-3 w-3" /> Araya Ekle
                    </button>
                    <button
                      type="button"
                      disabled={scenes.length <= 1 || Boolean(busyLabel)}
                      onClick={() => handleDeleteScene(sc.id)}
                      title="Sahneyi Sil"
                      className="rounded-lg border border-slate-800 bg-slate-950 p-1.5 text-slate-500 hover:border-rose-500/40 hover:text-rose-400 disabled:opacity-30"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Türkçe Sahne Önerisi */}
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-cyan-300">
                    Önerilen Sahne Planı (Türkçe)
                  </label>
                  <textarea
                    rows={2}
                    defaultValue={sc.sceneSummaryTr}
                    placeholder="Bu sahnede ekranda ne görüneceğini Türkçe yazabilir veya aşağıdan AI'a yeniletebilirsiniz..."
                    onBlur={(e) => {
                      if (e.target.value !== sc.sceneSummaryTr) {
                        patchScene(sc.id, { sceneSummaryTr: e.target.value });
                      }
                    }}
                    className="w-full rounded-lg border border-cyan-500/20 bg-slate-950/90 px-3 py-2 text-xs text-slate-100"
                  />
                </div>

                {/* Türkçe Anlatıcı Metni */}
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-400">
                    Türkçe Anlatıcı Metni (Seslendirilecek)
                  </label>
                  <textarea
                    rows={2}
                    defaultValue={sc.narrationText}
                    onBlur={(e) => {
                      if (e.target.value !== sc.narrationText) {
                        patchScene(sc.id, { narrationText: e.target.value });
                      }
                    }}
                    className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-white"
                  />
                </div>

                {/* Tek Sahneyi Beğenmedim -> AI ile Alternatif Öner */}
                <div className="flex flex-col gap-2 rounded-xl border border-slate-800/90 bg-slate-950/60 p-2.5 sm:flex-row sm:items-center">
                  <input
                    type="text"
                    value={sceneNotes[sc.id] ?? ""}
                    onChange={(e) =>
                      setSceneNotes((prev) => ({ ...prev, [sc.id]: e.target.value }))
                    }
                    placeholder="Beğenmedin mi? Nasıl olsun yaz (örn: yağmurlu sokak yerine eski kütüphane olsun) — boş bırakırsan AI yeni alternatif önerir"
                    className="flex-1 rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs text-white placeholder:text-slate-500"
                  />
                  <button
                    type="button"
                    disabled={Boolean(busyLabel)}
                    onClick={() => handleAiProposeScene(sc.id, sc.orderIndex)}
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-300 ring-1 ring-cyan-500/30 transition hover:bg-cyan-500/25 disabled:opacity-50"
                  >
                    <Wand2 className="h-3.5 w-3.5" />
                    Bu Sahneyi Değiştir (AI Öner)
                  </button>
                </div>

                {/* Gelişmiş İngilizce AI Promptları (Katlanabilir) */}
                <details className="rounded-xl border border-slate-800/70 bg-slate-950/40 px-3 py-2">
                  <summary className="cursor-pointer text-[11px] font-semibold text-slate-400 hover:text-slate-200">
                    Gelişmiş İngilizce AI Görsel / Video / SFX Promptlarını Göster & Düzenle
                  </summary>
                  <div className="mt-2.5 grid gap-3 md:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-400">
                        Keyframe Görsel Promptu (EN)
                      </label>
                      <textarea
                        rows={2}
                        defaultValue={sc.imagePrompt}
                        onBlur={(e) => {
                          if (e.target.value !== sc.imagePrompt) {
                            patchScene(sc.id, { imagePrompt: e.target.value });
                          }
                        }}
                        className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-300"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-400">
                        AI Video Hareket Promptu (EN)
                      </label>
                      <textarea
                        rows={2}
                        defaultValue={sc.videoMotionPrompt}
                        onBlur={(e) => {
                          if (e.target.value !== sc.videoMotionPrompt) {
                            patchScene(sc.id, { videoMotionPrompt: e.target.value });
                          }
                        }}
                        className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-300"
                      />
                    </div>
                  </div>
                </details>
              </div>
            ))}

            <button
              type="button"
              disabled={Boolean(busyLabel)}
              onClick={() => handleAddScene()}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-700 bg-slate-900/30 py-3 text-xs font-semibold text-slate-300 transition hover:border-amber-400/50 hover:text-amber-300"
            >
              <Plus className="h-4 w-4" />
              Sona Yeni Sahne Ekle
            </button>
          </div>

          {/* Durak 1 Revize & Onay Çubuğu */}
          <div className="flex flex-col gap-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-1 gap-2">
              <input
                type="text"
                value={revisionNotes}
                onChange={(e) => setRevisionNotes(e.target.value)}
                placeholder="Senaryoda değişiklik notu (örn: Daha gizemli ton, 6 sahne yap)..."
                className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              />
              <button
                type="button"
                disabled={Boolean(busyLabel)}
                onClick={handleGate1Revise}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Revize Et
              </button>
            </div>

            <button
              type="button"
              disabled={Boolean(busyLabel) || scenes.length === 0}
              onClick={handleRunGate2}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-bold text-slate-950 shadow-lg shadow-amber-500/20 hover:bg-amber-300 disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" />
              Durak 1&apos;i Onayla → Keyframe & Türkçe Ses Üret
            </button>
          </div>
        </div>
      ) : null}

      {/* ================================================================= */}
      {/* DURAK 2: KEYFRAME GÖRSELLERİ, HİBRİT KLİP & TÜRKÇE SES ONAYI       */}
      {/* ================================================================= */}
      {activeTab === 2 ? (
        <div className="space-y-6">
          {/* Türkçe Ses Oynatıcı */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
            <div className="space-y-1">
              <h2 className="flex items-center gap-2 text-sm font-bold text-white">
                <Mic className="h-4 w-4 text-amber-400" />
                Türkçe Anlatıcı Sesi & Kelime Zamanlaması
              </h2>
              <p className="text-xs text-slate-400">
                {project.narrationWords.length} kelime zaman damgası çıkarıldı · Toplam süre:{" "}
                <strong>{timeline?.meta.durationSec ?? project.targetDurationSec} sn</strong>
              </p>
            </div>
            {mediaUrls.narration ? (
              <audio controls src={mediaUrls.narration} className="h-10 max-w-md flex-1" />
            ) : (
              <span className="text-xs text-slate-500">Henüz ses üretilmedi</span>
            )}
          </div>

          {/* Karakter Referans Kartları */}
          {characters.length > 0 ? (
            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Karakter Referans Portreleri
              </h3>
              <div className="flex flex-wrap gap-3">
                {characters.map((ch) => (
                  <div
                    key={ch.id}
                    className="flex items-center gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-2.5"
                  >
                    {mediaUrls.characters[ch.id] ? (
                      <img
                        src={mediaUrls.characters[ch.id]}
                        alt={ch.name}
                        className="h-16 w-12 rounded-lg object-cover"
                      />
                    ) : (
                      <div className="flex h-16 w-12 items-center justify-center rounded-lg bg-slate-800 text-slate-500">
                        <ImageIcon className="h-4 w-4" />
                      </div>
                    )}
                    <div className="text-xs">
                      <div className="font-bold text-white">{ch.name}</div>
                      <div className="text-slate-400">{ch.role}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {/* 9:16 Sahne Keyframe Galerisi */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {scenes.map((sc) => {
              const urls = mediaUrls.scenes[sc.id];
              return (
                <div
                  key={sc.id}
                  className="flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/50"
                >
                  <div className="relative aspect-[9/16] max-h-80 w-full bg-slate-950">
                    {urls?.video && /\.(mp4|mov|webm)/i.test(urls.video) ? (
                      <video
                        src={urls.video}
                        controls
                        muted
                        className="h-full w-full object-cover"
                      />
                    ) : urls?.keyframe ? (
                      <img
                        src={urls.keyframe}
                        alt={`Sahne ${sc.orderIndex + 1}`}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-xs text-slate-500">
                        Görsel bekleniyor
                      </div>
                    )}
                    <span className="absolute left-2.5 top-2.5 rounded-lg bg-black/70 px-2 py-0.5 text-[11px] font-bold text-amber-300 backdrop-blur">
                      Sahne {sc.orderIndex + 1} · {sc.sourceType}
                    </span>
                  </div>

                  <div className="space-y-3 p-3.5">
                    <p className="line-clamp-2 text-xs text-slate-200">{sc.narrationText}</p>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        disabled={Boolean(busyLabel)}
                        onClick={() =>
                          patchScene(
                            sc.id,
                            { action: "regenerate_keyframe" },
                            `Sahne ${sc.orderIndex + 1} görseli yenileniyor...`
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
                      >
                        <RefreshCw className="h-3 w-3" /> Yenile
                      </button>

                      <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1.5 text-[11px] font-semibold text-cyan-300 hover:bg-slate-700">
                        <Upload className="h-3 w-3" /> Kendi Klibin
                        <input
                          type="file"
                          accept="video/mp4,video/quicktime,image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleUploadUserClip(sc.id, f);
                          }}
                        />
                      </label>

                      <button
                        type="button"
                        onClick={() => {
                          setStockSceneId(sc.id);
                          const q = sc.stockSearchQuery || project.topic;
                          setStockQuery(q);
                          handleSearchStock(q);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-300 hover:bg-slate-700"
                      >
                        <Search className="h-3 w-3" /> Stok B-Roll
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pexels Stok Seçici Paneli */}
          {stockSceneId ? (
            <div className="space-y-3 rounded-2xl border border-emerald-500/30 bg-slate-900/90 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-emerald-300">
                  Pexels 9:16 Dikey Stok Video Arama
                </h3>
                <button
                  type="button"
                  onClick={() => setStockSceneId(null)}
                  className="text-xs text-slate-400 hover:text-white"
                >
                  Kapat
                </button>
              </div>
              <div className="flex gap-2">
                <input
                  value={stockQuery}
                  onChange={(e) => setStockQuery(e.target.value)}
                  className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white"
                />
                <button
                  type="button"
                  onClick={() => handleSearchStock(stockQuery)}
                  className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950"
                >
                  Ara
                </button>
              </div>
              {!stockConfigured ? (
                <p className="text-xs text-amber-300">
                  Stok video aramak için <code>.env.local</code> dosyasına ücretsiz{" "}
                  <code>PEXELS_API_KEY</code> ekleyin.
                </p>
              ) : stockLoading ? (
                <p className="text-xs text-slate-400">Aranıyor...</p>
              ) : (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-6">
                  {stockItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={async () => {
                        await patchScene(
                          stockSceneId,
                          { action: "attach_stock_video", stockVideoUrl: item.url },
                          "Stok klip indiriliyor..."
                        );
                        setStockSceneId(null);
                      }}
                      className="overflow-hidden rounded-xl border border-slate-700 text-left hover:border-emerald-400"
                    >
                      <img
                        src={item.previewImage}
                        alt={item.author}
                        className="aspect-[9/16] w-full object-cover"
                      />
                      <div className="p-1.5 text-[10px] text-slate-300">
                        {item.durationSec}s · {item.author}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : null}

          {/* Durak 2 -> Durak 3 Maliyet Onaylı Geçiş Çubuğu */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-amber-500/30 bg-amber-500/5 p-5">
            <div className="space-y-1">
              <div className="text-sm font-bold text-white">
                Durak 3: Paralel Image-to-Video Tahmini Maliyet
              </div>
              <div className="text-xs text-slate-300">
                Üretilecek AI Video sahnesi:{" "}
                <strong>{videoCostEstimate.billableSceneCount}</strong> · Hazır/Hibrit/Önbellek:{" "}
                <strong>{videoCostEstimate.cachedOrNonAiCount}</strong> · Tahmini Tutar:{" "}
                <strong className="text-amber-300">
                  ~${videoCostEstimate.totalUsd.toFixed(2)}
                </strong>
              </div>
            </div>
            <button
              type="button"
              disabled={Boolean(busyLabel)}
              onClick={() => costDialogRef.current?.showModal()}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-bold text-slate-950 shadow-lg shadow-amber-500/20 hover:bg-amber-300 disabled:opacity-50"
            >
              <Video className="h-4 w-4" />
              Durak 2&apos;yi Onayla → AI Videoları Üret
            </button>
          </div>
        </div>
      ) : null}

      {/* ================================================================= */}
      {/* DURAK 3: CANLI @REMOTION/PLAYER ÖNİZLEME & TEK SAHNE YENİLEME      */}
      {/* ================================================================= */}
      {activeTab === 3 ? (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="flex flex-col items-center rounded-2xl border border-slate-800 bg-slate-900/50 p-5 lg:col-span-5">
            {timeline ? (
              <StudioPreviewPlayer
                timeline={timeline}
                captionStyle={project.captionStyle}
                onChangeCaptionStyle={handleCaptionStyleChange}
              />
            ) : (
              <p className="py-12 text-xs text-slate-400">
                Önizleme için önce Durak 2&apos;yi tamamlayın.
              </p>
            )}
          </div>

          <div className="space-y-4 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
              <div>
                <h2 className="text-sm font-bold text-white">
                  3 Katmanlı Sinematik Ses & Sahne Kontrolü
                </h2>
                <p className="text-xs text-slate-400">
                  Final renderda FFmpeg anlatıcıyı öne alır, AI ortam SFX&apos;ini dengeler ve fon
                  müziğini otomatik kısarak -14 LUFS master çıkarır.
                </p>
              </div>
              <button
                type="button"
                disabled={Boolean(busyLabel)}
                onClick={handleFinalRender}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-400 px-4 py-2.5 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/20 hover:bg-emerald-300 disabled:opacity-50"
              >
                <Clapperboard className="h-4 w-4" />
                Final 9:16 MP4 Render Al
              </button>
            </div>

            <div className="space-y-2.5">
              {scenes.map((sc) => (
                <div
                  key={sc.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/50 p-3.5"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center gap-2 text-xs font-bold text-white">
                      <span>Sahne {sc.orderIndex + 1}</span>
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-cyan-300">
                        {sc.videoModel}
                      </span>
                      <span className="text-[11px] font-normal text-slate-400">
                        {(sc.actualStartSec ?? 0).toFixed(1)}s –{" "}
                        {(sc.actualEndSec ?? sc.targetDurationSec).toFixed(1)}s
                      </span>
                    </div>
                    <p className="truncate text-xs text-slate-400">{sc.narrationText}</p>
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      value={sc.videoModel}
                      onChange={(e) =>
                        patchScene(
                          sc.id,
                          {
                            action: "regenerate_video",
                            videoModel: e.target.value as VideoModelId,
                          },
                          `Sahne ${sc.orderIndex + 1} yeni modelle yeniden üretiliyor...`
                        )
                      }
                      className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-slate-200"
                    >
                      <option value="kling_3">Kling 3.0</option>
                      <option value="veo_3_1">Veo 3.1</option>
                      <option value="seedance_2_5">Seedance 2.5</option>
                    </select>
                    <button
                      type="button"
                      disabled={Boolean(busyLabel)}
                      onClick={() =>
                        patchScene(
                          sc.id,
                          { action: "regenerate_video" },
                          `Sahne ${sc.orderIndex + 1} videosu yeniden üretiliyor...`
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-amber-300 hover:bg-slate-700"
                    >
                      <RefreshCw className="h-3 w-3" /> Yenile
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {/* ================================================================= */}
      {/* ADIM 4: FİNAL MP4, KAPAKLAR & TIKTOK / INSTAGRAM YAYINLAMA        */}
      {/* ================================================================= */}
      {activeTab === 4 ? (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Sol: Final Video & Kapak Önizleme */}
          <div className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/50 p-5 lg:col-span-5">
            <h2 className="flex items-center gap-2 text-sm font-bold text-white">
              <Film className="h-4 w-4 text-emerald-400" />
              Final 1080×1920 Çıktı
            </h2>

            {mediaUrls.finalVideo ? (
              <div className="space-y-3">
                <video
                  controls
                  src={mediaUrls.finalVideo}
                  className="mx-auto aspect-[9/16] max-h-[460px] rounded-2xl border border-slate-800 bg-black"
                />
                <a
                  href={mediaUrls.finalVideo}
                  download={`short_${project.id}.mp4`}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800 py-2 text-xs font-bold text-white hover:bg-slate-700"
                >
                  <Download className="h-3.5 w-3.5" /> Final MP4 İndir
                </a>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-800 p-8 text-center text-xs text-slate-400">
                Henüz final MP4 render alınmadı. Durak 3&apos;ten render başlatın.
              </div>
            )}

            {mediaUrls.cover3x4 ? (
              <div className="space-y-1.5 border-t border-slate-800 pt-3">
                <div className="text-xs font-semibold text-slate-300">
                  Instagram 3:4 Profil Izgarası Kapağı
                </div>
                <img
                  src={mediaUrls.cover3x4}
                  alt="3:4 Kapak"
                  className="aspect-[3/4] w-36 rounded-xl border border-slate-700 object-cover"
                />
              </div>
            ) : null}
          </div>

          {/* Sağ: Cloudflare R2 + TikTok & Instagram Yayınlama Paneli */}
          <div className="space-y-5 lg:col-span-7">
            <div className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/50 p-5">
              <h2 className="flex items-center gap-2 text-sm font-bold text-white">
                <Send className="h-4 w-4 text-cyan-400" />
                Cloudflare R2 + TikTok & Instagram Reels Yayınlama
              </h2>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="flex items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-xs font-semibold text-white">
                  <input
                    type="checkbox"
                    checked={pubTikTok}
                    onChange={(e) => setPubTikTok(e.target.checked)}
                    className="h-4 w-4 accent-amber-400"
                  />
                  TikTok Content Posting API
                </label>

                <label className="flex items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-xs font-semibold text-white">
                  <input
                    type="checkbox"
                    checked={pubInstagram}
                    onChange={(e) => setPubInstagram(e.target.checked)}
                    className="h-4 w-4 accent-amber-400"
                  />
                  Instagram Reels Graph API
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-400">
                    TikTok Gönderim Modu
                  </label>
                  <select
                    value={tiktokMode}
                    onChange={(e) => setTiktokMode(e.target.value as "draft" | "direct")}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                  >
                    <option value="draft">Draft / Inbox (Audit öncesi anında çalışır)</option>
                    <option value="direct">Direct Post (App Audit sonrası doğrudan yayın)</option>
                  </select>
                </div>

                <label className="flex items-center gap-2 self-end rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                  <input
                    type="checkbox"
                    checked={isAiGenerated}
                    onChange={(e) => setIsAiGenerated(e.target.checked)}
                    className="h-4 w-4 accent-amber-400"
                  />
                  AI İçerik Etiketi (is_aigc = true) — Önerilir
                </label>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-400">
                  Açıklama (Türkçe)
                </label>
                <textarea
                  rows={3}
                  value={pubCaption}
                  onChange={(e) => setPubCaption(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-400">Hashtagler</label>
                <input
                  value={pubHashtags}
                  onChange={(e) => setPubHashtags(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-cyan-300"
                />
              </div>

              <button
                type="button"
                disabled={Boolean(busyLabel) || !mediaUrls.finalVideo}
                onClick={handlePublish}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-400 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-cyan-500/20 hover:bg-cyan-300 disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                Cloudflare R2&apos;ye Yükle & Seçili Platformlara Gönder
              </button>
            </div>

            {/* Yayın Geçmişi */}
            <div className="space-y-2 rounded-2xl border border-slate-800 bg-slate-900/50 p-5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Yayın Geçmişi ({publications.length})
              </h3>
              {publications.length === 0 ? (
                <p className="text-xs text-slate-500">Henüz gönderim yapılmadı.</p>
              ) : (
                <div className="space-y-2">
                  {publications.map((pub) => (
                    <div
                      key={pub.id}
                      className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold uppercase text-white">
                          {pub.platform} ({pub.mode})
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            pub.status === "failed"
                              ? "bg-rose-500/20 text-rose-300"
                              : "bg-emerald-500/20 text-emerald-300"
                          }`}
                        >
                          {pub.status}
                        </span>
                      </div>
                      {pub.platformPostId ? (
                        <div className="mt-1 text-slate-400">Post ID: {pub.platformPostId}</div>
                      ) : null}
                      {pub.errorMessage ? (
                        <div className="mt-1 text-rose-300">{pub.errorMessage}</div>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {/* Native HTML <dialog>: Durak 2 -> Durak 3 AI Video Maliyet Onayı */}
      <dialog
        ref={costDialogRef}
        className="m-auto w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-6 text-slate-100 shadow-2xl"
      >
        <h3 className="text-base font-bold text-white">AI Video Üretimi Maliyet Onayı</h3>
        <p className="mt-1 text-xs text-slate-400">
          Onayladığınız keyframe görselleri paralel olarak fal.ai Image-to-Video modellerine
          gönderilecektir. Önbellekli ve kendi/stok klipleriniz tekrar faturalandırılmaz.
        </p>

        <div className="mt-4 space-y-2 rounded-xl border border-slate-800 bg-slate-950 p-3.5 text-xs">
          {videoCostEstimate.breakdown.map((b) => (
            <div key={b.model} className="flex justify-between">
              <span className="text-slate-300">
                {b.model === "non_ai_or_cached"
                  ? "Hibrit / Önbellekli Sahne"
                  : `${b.model} (${b.count} sahne)`}
              </span>
              <span className="font-semibold text-white">
                {b.model === "non_ai_or_cached" ? "$0.00" : `~$${b.subtotalUsd.toFixed(2)}`}
              </span>
            </div>
          ))}
          <div className="flex justify-between border-t border-slate-800 pt-2 text-sm font-bold">
            <span>Tahmini Toplam</span>
            <span className="text-amber-300">~${videoCostEstimate.totalUsd.toFixed(2)}</span>
          </div>
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => costDialogRef.current?.close()}
            className="rounded-xl border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800"
          >
            Vazgeç
          </button>
          <button
            type="button"
            onClick={handleConfirmGate3}
            className="rounded-xl bg-amber-400 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-300"
          >
            Onayla & AI Videoları Başlat
          </button>
        </div>
      </dialog>
    </div>
  );
}
