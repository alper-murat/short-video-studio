-- ============================================================================
-- Short Video Studio — Exact Baseline Migration v1 (DDL + user_version ONLY)
-- ============================================================================
-- KURAL: Bağlantı PRAGMA'ları (journal_mode=WAL, foreign_keys=ON,
-- busy_timeout=5000) bu dosyada YER ALMAZ; getDb() içinde HER bağlantı
-- açılışında çalıştırılır. Bu DDL tek bir BEGIN IMMEDIATE transaction içinde
-- uygulanır.
--
-- CHECK KURALI: SQLite ALTER TABLE ile CHECK değiştirilemediği için CHECK
-- kısıtları YALNIZCA kararlı domain enum'larında (state, last_safe_state,
-- status, scope, source_kind, entry_kind, platform, boolean 0/1, sayısal
-- aralıklar ve scope/scene_id tutarlılığı) tutulur. Değişken kataloglar
-- (video/image modelleri, llm sağlayıcıları, altyazı stilleri, asset kind,
-- job_type, transition vb.) Zod katmanında doğrulanır.
-- ============================================================================

-- 1. Marka Şablonları
CREATE TABLE IF NOT EXISTS brand_presets (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  language TEXT NOT NULL DEFAULT 'tr',
  default_llm TEXT NOT NULL DEFAULT 'gemini',
  default_video_model TEXT NOT NULL DEFAULT 'kling_3',
  default_image_model TEXT NOT NULL DEFAULT 'flux_pro',
  voice_id TEXT NOT NULL DEFAULT '',
  voice_name TEXT NOT NULL DEFAULT 'Varsayılan Türkçe Anlatıcı',
  voice_settings_json TEXT NOT NULL DEFAULT '{}',
  caption_style TEXT NOT NULL DEFAULT 'hormozi_tr_gold',
  default_art_direction TEXT NOT NULL,
  default_hashtags_json TEXT NOT NULL DEFAULT '[]',
  music_track TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- 2. Projeler
CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  source_kind TEXT NOT NULL DEFAULT 'story'
    CHECK(source_kind IN ('story', 'clipper')),
  title TEXT NOT NULL,
  topic TEXT NOT NULL,
  target_duration_sec INTEGER NOT NULL DEFAULT 40
    CHECK(target_duration_sec BETWEEN 10 AND 180),
  language TEXT NOT NULL DEFAULT 'tr',
  brand_preset_id TEXT REFERENCES brand_presets(id) ON DELETE SET NULL,
  llm_provider TEXT NOT NULL DEFAULT 'gemini',
  image_model TEXT NOT NULL DEFAULT 'flux_pro',
  default_video_model TEXT NOT NULL DEFAULT 'kling_3',
  state TEXT NOT NULL DEFAULT 'DRAFT'
    CHECK(state IN (
      'DRAFT',
      'SCRIPT_GENERATING',
      'GATE_1_SCRIPT',
      'KEYFRAMES_AUDIO_GEN',
      'GATE_2_KEYFRAMES_AUDIO',
      'VIDEOS_GENERATING',
      'GATE_3_TIMELINE',
      'RENDERING',
      'READY',
      'PUBLISHING',
      'PUBLISHED',
      'ERROR'
    )),
  last_safe_state TEXT NOT NULL DEFAULT 'DRAFT'
    CHECK(last_safe_state IN (
      'DRAFT',
      'GATE_1_SCRIPT',
      'GATE_2_KEYFRAMES_AUDIO',
      'GATE_3_TIMELINE',
      'READY',
      'PUBLISHED'
    )),
  error_message TEXT,
  hook_text TEXT,
  loop_bridge_note TEXT,
  style_bible_json TEXT,
  social_copy_json TEXT,
  narration_audio_path TEXT,
  narration_audio_sha256 TEXT,
  narration_words_json TEXT NOT NULL DEFAULT '[]',
  caption_edits_json TEXT NOT NULL DEFAULT '[]',
  audio_stale INTEGER NOT NULL DEFAULT 0 CHECK(audio_stale IN (0, 1)),
  music_track_path TEXT,
  caption_style TEXT NOT NULL DEFAULT 'hormozi_tr_gold',
  caption_bottom_pct INTEGER NOT NULL DEFAULT 38
    CHECK(caption_bottom_pct BETWEEN 38 AND 48),
  timeline_json TEXT,
  final_video_path TEXT,
  final_video_sha256 TEXT,
  final_video_stale INTEGER NOT NULL DEFAULT 0 CHECK(final_video_stale IN (0, 1)),
  cover_image_path TEXT,
  cover_3x4_path TEXT,
  is_ai_generated INTEGER NOT NULL DEFAULT 1 CHECK(is_ai_generated IN (0, 1)),
  cost_usd REAL NOT NULL DEFAULT 0 CHECK(cost_usd >= 0),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- 3. Karakter Tutarlılık İncili
CREATE TABLE IF NOT EXISTS characters (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  visual_description TEXT NOT NULL,
  wardrobe TEXT NOT NULL,
  consistency_tokens TEXT NOT NULL,
  ref_image_path TEXT,
  ref_image_sha256 TEXT,
  -- Crash-safe harici ID (referans portre üretimi): submit döner dönmez yazılır
  pending_external_provider TEXT,
  pending_external_endpoint TEXT,
  pending_external_request_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- 4. Sahneler
CREATE TABLE IF NOT EXISTS scenes (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  order_index INTEGER NOT NULL CHECK(order_index >= 0),
  scene_summary_tr TEXT NOT NULL DEFAULT '',
  narration_text TEXT NOT NULL,
  emphasis_words_json TEXT NOT NULL DEFAULT '[]',
  target_duration_sec REAL NOT NULL DEFAULT 4.0 CHECK(target_duration_sec > 0),
  actual_start_sec REAL,
  actual_end_sec REAL,
  shot_type TEXT NOT NULL DEFAULT 'medium close-up',
  camera_movement TEXT NOT NULL DEFAULT 'slow cinematic push-in',
  image_prompt TEXT NOT NULL,
  video_motion_prompt TEXT NOT NULL,
  ambient_sfx_prompt TEXT NOT NULL DEFAULT 'subtle atmospheric ambience, ambient sound effects only, strictly no speech, no dialogue, no music',
  character_names_json TEXT NOT NULL DEFAULT '[]',
  source_type TEXT NOT NULL DEFAULT 'ai_video',
  video_model TEXT NOT NULL DEFAULT 'kling_3',
  requested_clip_sec REAL,
  chain_from_prev_frame INTEGER NOT NULL DEFAULT 0 CHECK(chain_from_prev_frame IN (0, 1)),
  transition_in TEXT NOT NULL DEFAULT 'cut',
  camera_motion TEXT NOT NULL DEFAULT 'none',
  clip_trim_start_sec REAL NOT NULL DEFAULT 0 CHECK(clip_trim_start_sec >= 0),
  clip_playback_rate REAL NOT NULL DEFAULT 1.0 CHECK(clip_playback_rate BETWEEN 0.8 AND 1.0),
  clip_freeze_tail_sec REAL NOT NULL DEFAULT 0 CHECK(clip_freeze_tail_sec BETWEEN 0 AND 0.5),
  clip_fit_policy TEXT NOT NULL DEFAULT 'trim',
  clip_fit_warning TEXT,
  stock_search_query TEXT,
  keyframe_path TEXT,
  keyframe_sha256 TEXT,
  keyframe_stale INTEGER NOT NULL DEFAULT 0 CHECK(keyframe_stale IN (0, 1)),
  video_path TEXT,
  video_sha256 TEXT,
  video_stale INTEGER NOT NULL DEFAULT 0 CHECK(video_stale IN (0, 1)),
  pending_external_provider TEXT,
  pending_external_endpoint TEXT,
  pending_external_request_id TEXT,
  sfx_path TEXT,
  has_native_sfx INTEGER NOT NULL DEFAULT 1 CHECK(has_native_sfx IN (0, 1)),
  sfx_gain_db REAL NOT NULL DEFAULT -18 CHECK(sfx_gain_db BETWEEN -40 AND 0),
  status TEXT NOT NULL DEFAULT 'script_ready'
    CHECK(status IN ('pending', 'script_ready', 'keyframe_ready', 'video_ready', 'error')),
  error_message TEXT,
  cost_usd REAL NOT NULL DEFAULT 0 CHECK(cost_usd >= 0),
  updated_at TEXT NOT NULL
);

-- 5. Ortak İçerik-Hash AI Asset Önbelleği (20 GB Tavanı Yalnızca data/assets/)
CREATE TABLE IF NOT EXISTS assets (
  id TEXT PRIMARY KEY,
  prompt_hash TEXT NOT NULL,
  content_sha256 TEXT NOT NULL,
  kind TEXT NOT NULL,
  provider TEXT NOT NULL,
  model TEXT NOT NULL,
  local_path TEXT NOT NULL,
  size_bytes INTEGER NOT NULL DEFAULT 0 CHECK(size_bytes >= 0),
  cost_usd REAL NOT NULL DEFAULT 0 CHECK(cost_usd >= 0),
  metadata_json TEXT,
  created_at TEXT NOT NULL,
  last_used_at TEXT NOT NULL
);

-- 6. Dayanıklı İş Kuyruğu (ADR-006: bootId Lease, cancelling ara durumu, scope/scene_id CHECK)
CREATE TABLE IF NOT EXISTS jobs (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  scene_id TEXT REFERENCES scenes(id) ON DELETE CASCADE,
  scope TEXT NOT NULL DEFAULT 'project'
    CHECK(scope IN ('project', 'scene')),
  job_type TEXT NOT NULL,
  idempotency_key TEXT,
  status TEXT NOT NULL DEFAULT 'queued'
    CHECK(status IN ('queued', 'running', 'cancelling', 'succeeded', 'failed', 'interrupted', 'cancelled')),
  -- İşi oluşturan sürecin bootId'si: açılışta önceki oturumdan kalan 'queued' işler otomatik başlamaz
  created_boot_id TEXT NOT NULL,
  lease_owner TEXT,
  external_provider TEXT,
  external_endpoint TEXT,
  external_request_id TEXT,
  payload_json TEXT NOT NULL DEFAULT '{}',
  progress_pct INTEGER NOT NULL DEFAULT 0 CHECK(progress_pct BETWEEN 0 AND 100),
  message TEXT,
  error_log TEXT,
  attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts >= 0),
  started_at TEXT,
  finished_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK((scope = 'scene') = (scene_id IS NOT NULL))
);

-- 7. Maliyet Defteri (Karar C: estimate -> submitted -> actual mutabakatı)
CREATE TABLE IF NOT EXISTS cost_ledger (
  id TEXT PRIMARY KEY,
  project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
  job_id TEXT,
  scene_id TEXT,
  external_request_id TEXT,
  provider TEXT NOT NULL,
  model TEXT NOT NULL,
  entry_kind TEXT NOT NULL CHECK(entry_kind IN ('estimate', 'submitted', 'actual')),
  amount_usd REAL NOT NULL CHECK(amount_usd >= 0),
  units_json TEXT,
  billing_month TEXT NOT NULL, -- 'YYYY-MM'
  created_at TEXT NOT NULL
);

-- 8. Sosyal Medya Yayın Kayıtları (init anında status='processing' + external ID kaydedilir)
CREATE TABLE IF NOT EXISTS publications (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  platform TEXT NOT NULL CHECK(platform IN ('tiktok', 'instagram')),
  mode TEXT NOT NULL DEFAULT 'draft',
  upload_method TEXT NOT NULL DEFAULT 'file_upload',
  r2_video_url TEXT,
  r2_cover_url TEXT,
  caption TEXT NOT NULL,
  hashtags_json TEXT NOT NULL DEFAULT '[]',
  is_ai_generated INTEGER NOT NULL DEFAULT 1 CHECK(is_ai_generated IN (0, 1)),
  external_init_id TEXT,
  platform_post_id TEXT,
  status TEXT NOT NULL DEFAULT 'processing'
    CHECK(status IN ('processing', 'sent_to_inbox', 'published', 'failed')),
  response_json TEXT,
  error_message TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- 9. Dönen OAuth Token'ları (data/ 0700 içinde, /api/media erişimsiz)
CREATE TABLE IF NOT EXISTS oauth_tokens (
  provider TEXT PRIMARY KEY CHECK(provider IN ('tiktok', 'instagram')),
  account_id TEXT,
  account_handle TEXT,
  access_token TEXT NOT NULL,
  refresh_token TEXT,
  scopes TEXT NOT NULL DEFAULT '',
  expires_at TEXT NOT NULL,
  refresh_expires_at TEXT,
  updated_at TEXT NOT NULL
);

-- 10. Uygulama Ayarları (Yumuşak bütçe eşikleri vb.)
CREATE TABLE IF NOT EXISTS studio_settings (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- ============================================================================
-- İNDEKSLER (Aktif İş Kilitleme & Partial Unique Kısıtları Dahil)
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_scenes_project_order
  ON scenes(project_id, order_index);

CREATE INDEX IF NOT EXISTS idx_assets_prompt_created
  ON assets(prompt_hash, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_assets_content_sha
  ON assets(content_sha256);

CREATE INDEX IF NOT EXISTS idx_assets_kind_last_used
  ON assets(kind, last_used_at ASC);

-- Proje başına en fazla 1 aktif (queued/running/cancelling) proje-düzeyi iş
CREATE UNIQUE INDEX IF NOT EXISTS idx_jobs_active_project
  ON jobs(project_id)
  WHERE scope = 'project' AND status IN ('queued', 'running', 'cancelling');

-- Sahne başına en fazla 1 aktif (queued/running/cancelling) sahne-düzeyi iş
CREATE UNIQUE INDEX IF NOT EXISTS idx_jobs_active_scene
  ON jobs(scene_id)
  WHERE scope = 'scene' AND status IN ('queued', 'running', 'cancelling');

-- Aktif idempotency_key tekilliği (terminal durumlardan sonra retry serbest)
CREATE UNIQUE INDEX IF NOT EXISTS idx_jobs_active_idempotency
  ON jobs(idempotency_key)
  WHERE idempotency_key IS NOT NULL AND status IN ('queued', 'running', 'cancelling');

CREATE INDEX IF NOT EXISTS idx_jobs_project_created
  ON jobs(project_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_jobs_status_type
  ON jobs(status, job_type, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_cost_ledger_month_kind
  ON cost_ledger(billing_month, entry_kind);

CREATE INDEX IF NOT EXISTS idx_cost_ledger_project
  ON cost_ledger(project_id, entry_kind);

CREATE INDEX IF NOT EXISTS idx_cost_ledger_ext_req
  ON cost_ledger(external_request_id)
  WHERE external_request_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_publications_project
  ON publications(project_id, created_at DESC);

PRAGMA user_version = 1;
