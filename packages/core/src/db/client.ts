import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { INITIAL_SCHEMA_SQL } from "./schema.sql.ts";

let dbInstance: DatabaseSync | null = null;

export function resolveDataDir(): string {
  const configured = process.env.STUDIO_DATA_DIR;
  if (configured) {
    return path.isAbsolute(configured)
      ? configured
      : path.resolve(process.cwd(), configured);
  }
  // Workspace root data/ directory fallback when invoked from apps/studio
  const cwd = process.cwd();
  const rootCandidate = cwd.endsWith(path.join("apps", "studio"))
    ? path.resolve(cwd, "..", "..", "data")
    : path.resolve(cwd, "data");
  return rootCandidate;
}

export function ensureProjectDirs(projectId: string): {
  root: string;
  characters: string;
  keyframes: string;
  videos: string;
  audio: string;
  uploads: string;
  exports: string;
} {
  const base = path.join(resolveDataDir(), "projects", projectId);
  const dirs = {
    root: base,
    characters: path.join(base, "characters"),
    keyframes: path.join(base, "keyframes"),
    videos: path.join(base, "videos"),
    audio: path.join(base, "audio"),
    uploads: path.join(base, "uploads"),
    exports: path.join(base, "exports"),
  };
  for (const dir of Object.values(dirs)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dirs;
}

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;

  const dataDir = resolveDataDir();
  fs.mkdirSync(dataDir, { recursive: true });
  const dbPath = path.join(dataDir, "studio.sqlite");

  const db = new DatabaseSync(dbPath);
  db.exec(INITIAL_SCHEMA_SQL);
  runMigrations(db);
  seedDefaultPresets(db);

  dbInstance = db;
  return db;
}

function runMigrations(db: DatabaseSync): void {
  const cols = db.prepare("PRAGMA table_info(scenes)").all() as Array<{ name: string }>;
  const colNames = new Set(cols.map((c) => c.name));
  if (!colNames.has("scene_summary_tr")) {
    db.exec("ALTER TABLE scenes ADD COLUMN scene_summary_tr TEXT NOT NULL DEFAULT ''");
  }
}

function seedDefaultPresets(db: DatabaseSync): void {
  const row = db.prepare("SELECT COUNT(*) as count FROM brand_presets").get() as { count: number };
  if (row.count > 0) return;

  const now = new Date().toISOString();
  const insert = db.prepare(`
    INSERT INTO brand_presets (
      id, name, language, default_llm, default_video_model, default_image_model,
      voice_id, voice_name, caption_style, default_art_direction, default_hashtags_json,
      music_track, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insert.run(
    "preset_cinematic_tr",
    "Sinematik Karanlık Hikaye (TR)",
    "tr",
    "gemini",
    "kling_3",
    "flux_pro",
    process.env.ELEVENLABS_DEFAULT_VOICE_ID ?? "",
    "Derin Hikaye Anlatıcısı (TR)",
    "hormozi_tr_gold",
    "Cinematic dark realism, 35mm anamorphic lens, dramatic chiaroscuro teal and warm amber lighting, atmospheric volumetric fog, hyper-detailed film grain, vertical 9:16 framing",
    JSON.stringify(["#hikaye", "#gerçekhikaye", "#shorts", "#reels", "#tiktoktürkiye"]),
    null,
    now
  );

  insert.run(
    "preset_history_mystery_tr",
    "Tarih & Gizem Belgeseli (TR)",
    "tr",
    "gemini",
    "veo_3_1",
    "flux_pro",
    process.env.ELEVENLABS_DEFAULT_VOICE_ID ?? "",
    "Belgesel Anlatıcısı (TR)",
    "cinematic_tr_white",
    "Epic historical documentary cinematography, realistic oil-painting depth with photorealistic textures, golden hour dust particles, moody shadows, vertical 9:16 composition",
    JSON.stringify(["#tarih", "#gizem", "#belgesel", "#biliyormuydunuz", "#keşfet"]),
    null,
    now
  );

  insert.run(
    "preset_fast_viral_tr",
    "Hızlı Bilim & Psikoloji (TR)",
    "tr",
    "claude",
    "seedance_2_5",
    "flux_pro",
    process.env.ELEVENLABS_DEFAULT_VOICE_ID ?? "",
    "Dinamik Modern Anlatıcı (TR)",
    "neon_tr_cyan",
    "Sleek futuristic Neo-noir realism, high-contrast electric blue and warm tungsten highlights, sharp macro depth of field, vibrant editorial photography, vertical 9:16",
    JSON.stringify(["#psikoloji", "#bilim", "#kişiselgelişim", "#reels", "#tiktok"]),
    null,
    now
  );
}
