"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Clock,
  DollarSign,
  Film,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { BrandPreset, LlmProviderId, ProjectRecord, VideoModelId } from "@studio/core/client";
import { STATE_LABELS_TR } from "@studio/core/client";

export default function DashboardPage() {
  const router = useRouter();
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [presets, setPresets] = useState<BrandPreset[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [topic, setTopic] = useState("");
  const [targetDurationSec, setTargetDurationSec] = useState(40);
  const [brandPresetId, setBrandPresetId] = useState("preset_cinematic_tr");
  const [llmProvider, setLlmProvider] = useState<LlmProviderId>("gemini");
  const [defaultVideoModel, setDefaultVideoModel] = useState<VideoModelId>("kling_3");

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/projects");
      const data = await res.json();
      setProjects(data.projects ?? []);
      setPresets(data.presets ?? []);
      if (data.presets?.[0]?.id && !brandPresetId) {
        setBrandPresetId(data.presets[0].id);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim()) return;
    setCreating(true);
    setError(null);
    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic,
          targetDurationSec,
          brandPresetId,
          llmProvider,
          defaultVideoModel,
          autoGenerateScript: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Proje oluşturulamadı");
      router.push(`/projects/${data.project.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Beklenmeyen hata");
      setCreating(false);
    }
  };

  const handleDelete = async (id: string) => {
    await fetch(`/api/projects/${id}`, { method: "DELETE" });
    setProjects((prev) => prev.filter((p) => p.id !== id));
  };

  const totalCost = projects.reduce((acc, p) => acc + (p.costUsd || 0), 0);

  return (
    <div className="space-y-8">
      {/* Üst Özet + Yeni Hikaye Formu */}
      <section className="grid gap-6 lg:grid-cols-12">
        <form
          onSubmit={handleCreate}
          className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/60 p-6 lg:col-span-8"
        >
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-xl font-bold text-white">Ana Hikayeni Yaz, Sahneleri Stüdyo Önersin</h1>
              <p className="mt-0.5 text-sm text-slate-400">
                Ana hikayenizi (veya kısa bir fikri) girin → sistem otomatik sahnelere bölsün; beğenmediğiniz sahneleri tek tek değiştirin, silin veya yenisini ekleyin.
              </p>
            </div>
            <span className="rounded-full bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-300 ring-1 ring-amber-500/30">
              3 Duraklı Onay Akışı
            </span>
          </div>

          <div>
            <label htmlFor="topic" className="mb-1.5 block text-xs font-medium text-slate-300">
              Ana Hikaye Metni veya Fikir (Türkçe)
            </label>
            <textarea
              id="topic"
              rows={5}
              required
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Ana hikayenizi buraya yazın veya yapıştırın... Sistem hikayenizi otomatik 3–5 saniyelik sahnelere bölüp her sahne için görsel/kamera önerisi sunacak; beğenmediklerinizi Durak 1'de istediğiniz gibi değiştirebileceksiniz."
              className="w-full rounded-xl border border-slate-700/80 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-400">Marka Şablonu</label>
              <select
                value={brandPresetId}
                onChange={(e) => setBrandPresetId(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-slate-100"
              >
                {presets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-400">
                Hedef Süre ({targetDurationSec} sn)
              </label>
              <select
                value={targetDurationSec}
                onChange={(e) => setTargetDurationSec(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-slate-100"
              >
                <option value={25}>25 sn (Çok Hızlı Viral)</option>
                <option value={40}>40 sn (İdeal Hikaye)</option>
                <option value={55}>55 sn (Derin Anlatım)</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-400">Senaryo LLM</label>
              <select
                value={llmProvider}
                onChange={(e) => setLlmProvider(e.target.value as LlmProviderId)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-slate-100"
              >
                <option value="gemini">Google Gemini</option>
                <option value="claude">Anthropic Claude</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-400">
                Varsayılan AI Video
              </label>
              <select
                value={defaultVideoModel}
                onChange={(e) => setDefaultVideoModel(e.target.value as VideoModelId)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-slate-100"
              >
                <option value="kling_3">Kling 3.0 (İnsan & Yakın Plan)</option>
                <option value="veo_3_1">Google Veo 3.1 (Sinematik + SFX)</option>
                <option value="seedance_2_5">Seedance 2.5 (Hızlı & Ekonomik)</option>
              </select>
            </div>
          </div>

          {error ? (
            <p className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </p>
          ) : null}

          <div className="flex items-center justify-between pt-1">
            <span className="text-xs text-slate-400">
              API anahtarı eklenmediyse otomatik <strong>Demo Modu</strong> ile test edebilirsiniz.
            </span>
            <button
              type="submit"
              disabled={creating || !topic.trim()}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-bold text-slate-950 shadow-lg shadow-amber-500/20 transition hover:bg-amber-300 disabled:opacity-50"
            >
              {creating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Storyboard Hazırlanıyor...
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4" />
                  Durak 1&apos;i Başlat
                </>
              )}
            </button>
          </div>
        </form>

        {/* Sağ Metrik Özeti */}
        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900/40 p-6 lg:col-span-4">
          <div className="space-y-4">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-200">
              <Sparkles className="h-4 w-4 text-cyan-400" />
              Stüdyo Özeti
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
                <div className="text-xs text-slate-400">Toplam Proje</div>
                <div className="mt-1 text-2xl font-bold text-white">{projects.length}</div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
                <div className="text-xs text-slate-400">Toplam API Maliyeti</div>
                <div className="mt-1 text-2xl font-bold text-emerald-400">
                  ${totalCost.toFixed(2)}
                </div>
              </div>
            </div>
            <div className="rounded-xl border border-slate-800/80 bg-slate-950/50 p-3.5 text-xs leading-relaxed text-slate-400">
              <strong className="text-slate-200">Faz 2 Hazır Mimari:</strong> Uzun videolardan
              (YouTube/Podcast) otomatik klip kesen Python Worker da aynı{" "}
              <code className="text-cyan-300">TimelineSpec</code> sözleşmesine bağlanır.
            </div>
          </div>

          <Link
            href="/settings"
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-semibold text-slate-200 transition hover:border-cyan-400/50 hover:text-white"
          >
            API Anahtarlarını & FFmpeg Durumunu Kontrol Et
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </section>

      {/* Proje Listesi */}
      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-base font-bold text-white">
          <Film className="h-4 w-4 text-amber-400" />
          Projelerim
        </h2>

        {loading ? (
          <div className="flex items-center gap-2 py-12 text-sm text-slate-400">
            <Loader2 className="h-4 w-4 animate-spin" />
            Projeler yükleniyor...
          </div>
        ) : projects.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-800 p-10 text-center text-sm text-slate-400">
            Henüz proje yok. Yukarıdan bir hikaye fikri girip ilk 9:16 videonuzu başlatın.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {projects.map((p) => {
              const info = STATE_LABELS_TR[p.state];
              return (
                <div
                  key={p.id}
                  className="group flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/50 p-5 transition hover:border-amber-400/40"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
                        {info?.label ?? p.state}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDelete(p.id)}
                        title="Projeyi Sil"
                        className="rounded-lg p-1 text-slate-500 opacity-0 transition hover:bg-rose-500/10 hover:text-rose-400 group-hover:opacity-100"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <Link
                      href={`/projects/${p.id}`}
                      className="block text-base font-bold text-white hover:text-amber-300"
                    >
                      {p.title}
                    </Link>
                    <p className="line-clamp-2 text-xs text-slate-400">{p.topic}</p>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-slate-800/80 pt-3 text-xs text-slate-400">
                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" />
                        {p.targetDurationSec}s
                      </span>
                      <span className="inline-flex items-center gap-1 text-emerald-400">
                        <DollarSign className="h-3.5 w-3.5" />
                        {p.costUsd.toFixed(2)}
                      </span>
                    </div>
                    <Link
                      href={`/projects/${p.id}`}
                      className="inline-flex items-center gap-1 font-semibold text-amber-400 hover:text-amber-300"
                    >
                      Stüdyoyu Aç
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
