export const INITIAL_SCHEMA_SQL = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS brand_presets (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  language TEXT NOT NULL DEFAULT 'tr',
  default_llm TEXT NOT NULL DEFAULT 'gemini',
  default_video_model TEXT NOT NULL DEFAULT 'kling_3',
  default_image_model TEXT NOT NULL DEFAULT 'flux_pro',
  voice_id TEXT NOT NULL DEFAULT '',
  voice_name TEXT NOT NULL DEFAULT 'Varsayılan Türkçe Anlatıcı',
  caption_style TEXT NOT NULL DEFAULT 'hormozi_tr_gold',
  default_art_direction TEXT NOT NULL,
  default_hashtags_json TEXT NOT NULL DEFAULT '[]',
  music_track TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  topic TEXT NOT NULL,
  target_duration_sec INTEGER NOT NULL DEFAULT 40,
  language TEXT NOT NULL DEFAULT 'tr',
  brand_preset_id TEXT REFERENCES brand_presets(id) ON DELETE SET NULL,
  llm_provider TEXT NOT NULL DEFAULT 'gemini',
  image_model TEXT NOT NULL DEFAULT 'flux_pro',
  default_video_model TEXT NOT NULL DEFAULT 'kling_3',
  state TEXT NOT NULL DEFAULT 'DRAFT',
  error_message TEXT,
  hook_text TEXT,
  loop_bridge_note TEXT,
  style_bible_json TEXT,
  social_copy_json TEXT,
  narration_audio_path TEXT,
  narration_words_json TEXT,
  music_track_path TEXT,
  caption_style TEXT NOT NULL DEFAULT 'hormozi_tr_gold',
  timeline_json TEXT,
  final_video_path TEXT,
  cover_image_path TEXT,
  cover_3x4_path TEXT,
  is_ai_generated INTEGER NOT NULL DEFAULT 1,
  cost_usd REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS characters (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  visual_description TEXT NOT NULL,
  wardrobe TEXT NOT NULL,
  consistency_tokens TEXT NOT NULL,
  ref_image_path TEXT,
  ref_image_url TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS scenes (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  order_index INTEGER NOT NULL,
  scene_summary_tr TEXT NOT NULL DEFAULT '',
  narration_text TEXT NOT NULL,
  emphasis_words_json TEXT NOT NULL DEFAULT '[]',
  target_duration_sec REAL NOT NULL DEFAULT 4.0,
  actual_start_sec REAL,
  actual_end_sec REAL,
  shot_type TEXT NOT NULL DEFAULT 'medium close-up',
  camera_movement TEXT NOT NULL DEFAULT 'slow push-in',
  image_prompt TEXT NOT NULL,
  video_motion_prompt TEXT NOT NULL,
  ambient_sfx_prompt TEXT NOT NULL DEFAULT 'subtle atmospheric ambience, no speech, no music',
  character_names_json TEXT NOT NULL DEFAULT '[]',
  source_type TEXT NOT NULL DEFAULT 'ai_video',
  video_model TEXT NOT NULL DEFAULT 'kling_3',
  transition_in TEXT NOT NULL DEFAULT 'cut',
  stock_search_query TEXT,
  keyframe_path TEXT,
  keyframe_url TEXT,
  video_path TEXT,
  video_url TEXT,
  sfx_path TEXT,
  has_native_sfx INTEGER NOT NULL DEFAULT 1,
  sfx_gain_db REAL NOT NULL DEFAULT -18,
  status TEXT NOT NULL DEFAULT 'pending',
  error_message TEXT,
  cost_usd REAL NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS assets (
  id TEXT PRIMARY KEY,
  prompt_hash TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL,
  provider TEXT NOT NULL,
  model TEXT NOT NULL,
  local_path TEXT NOT NULL,
  remote_url TEXT,
  cost_usd REAL NOT NULL DEFAULT 0,
  metadata_json TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS jobs (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  scene_id TEXT,
  job_type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued',
  progress_pct INTEGER NOT NULL DEFAULT 0,
  message TEXT,
  error_log TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS publications (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  platform TEXT NOT NULL,
  mode TEXT NOT NULL DEFAULT 'draft',
  r2_video_url TEXT,
  r2_cover_url TEXT,
  caption TEXT NOT NULL,
  hashtags_json TEXT NOT NULL DEFAULT '[]',
  is_ai_generated INTEGER NOT NULL DEFAULT 1,
  scheduled_at TEXT,
  platform_post_id TEXT,
  status TEXT NOT NULL DEFAULT 'queued',
  response_json TEXT,
  error_message TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_scenes_project_order ON scenes(project_id, order_index);
CREATE INDEX IF NOT EXISTS idx_jobs_project ON jobs(project_id, created_at);
CREATE INDEX IF NOT EXISTS idx_publications_project ON publications(project_id, created_at);
`;
