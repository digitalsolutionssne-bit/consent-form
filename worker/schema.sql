-- School WhatsApp Consent Form Platform — Cloudflare D1 SQLite Schema
-- Hot transactional system-of-record for conversations, roster, forms, and live dashboard.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'teacher')),
  department TEXT DEFAULT '',
  assigned_groups_json TEXT DEFAULT '[]',
  password_hash TEXT DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS students (
  id TEXT PRIMARY KEY,
  student_code TEXT DEFAULT '',
  full_name TEXT NOT NULL,
  class_name TEXT NOT NULL,
  grade TEXT DEFAULT '',
  academic_year TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'graduated', 'archived')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_students_class ON students(class_name, status);

CREATE TABLE IF NOT EXISTS caregivers (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  phone_e164 TEXT NOT NULL UNIQUE,
  email TEXT DEFAULT '',
  preferred_lang TEXT NOT NULL DEFAULT 'en',
  opt_in_status TEXT NOT NULL DEFAULT 'opted_in' CHECK (opt_in_status IN ('opted_in', 'opted_out', 'pending')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_caregivers_phone ON caregivers(phone_e164);

CREATE TABLE IF NOT EXISTS student_caregivers (
  student_id TEXT NOT NULL,
  caregiver_id TEXT NOT NULL,
  relationship TEXT DEFAULT 'Parent/Guardian',
  is_primary INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (student_id, caregiver_id),
  FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
  FOREIGN KEY (caregiver_id) REFERENCES caregivers(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_sc_caregiver ON student_caregivers(caregiver_id);

CREATE TABLE IF NOT EXISTS groups (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'custom' CHECK (type IN ('class', 'cca', 'custom')),
  owner_user_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS group_members (
  group_id TEXT NOT NULL,
  student_id TEXT NOT NULL,
  PRIMARY KEY (group_id, student_id),
  FOREIGN KEY (group_id) REFERENCES groups(id) ON DELETE CASCADE,
  FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS forms (
  id TEXT PRIMARY KEY,
  short_code TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  sender_label TEXT NOT NULL,
  created_by TEXT NOT NULL,
  deadline_at INTEGER,
  dual_caregiver_mode TEXT NOT NULL DEFAULT 'either' CHECK (dual_caregiver_mode IN ('either', 'both')),
  dispatch_mode TEXT NOT NULL DEFAULT 'caregiver_link' CHECK (dispatch_mode IN ('template_push', 'caregiver_link')),
  drive_file_id TEXT DEFAULT '',
  drive_file_url TEXT DEFAULT '',
  drive_file_name TEXT DEFAULT '',
  drive_file_mime TEXT DEFAULT '',
  file_sha256 TEXT DEFAULT '',
  wa_media_id TEXT DEFAULT '',
  wa_media_uploaded_at INTEGER DEFAULT 0,
  questions_json TEXT NOT NULL,
  target_summary TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'closed', 'archived')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_forms_created_by ON forms(created_by, status);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  form_id TEXT NOT NULL,
  student_id TEXT NOT NULL,
  caregiver_id TEXT NOT NULL,
  caregiver_phone TEXT NOT NULL,
  fallback_token TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN (
    'queued', 'sent', 'delivered', 'read', 'in_progress',
    'awaiting_confirmation', 'completed', 'declined', 'superseded', 'failed'
  )),
  queue_rank INTEGER NOT NULL DEFAULT 0,
  current_q_idx INTEGER NOT NULL DEFAULT 0,
  answers_json TEXT NOT NULL DEFAULT '{}',
  consent_outcome TEXT DEFAULT '' CHECK (consent_outcome IN ('', 'consented', 'declined', 'submitted')),
  has_alert_flag INTEGER NOT NULL DEFAULT 0,
  alert_summary TEXT DEFAULT '',
  window_expires_at INTEGER DEFAULT 0,
  last_wamid TEXT DEFAULT '',
  error_code TEXT DEFAULT '',
  error_message TEXT DEFAULT '',
  last_reminded_at INTEGER DEFAULT 0,
  confirmed_at INTEGER DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE(form_id, student_id, caregiver_id),
  FOREIGN KEY (form_id) REFERENCES forms(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_sessions_phone_status ON sessions(caregiver_phone, status, queue_rank);
CREATE INDEX IF NOT EXISTS idx_sessions_form ON sessions(form_id, status);
CREATE INDEX IF NOT EXISTS idx_sessions_student ON sessions(form_id, student_id);

CREATE TABLE IF NOT EXISTS dispatch_queue (
  id TEXT PRIMARY KEY,
  form_id TEXT NOT NULL,
  session_id TEXT NOT NULL,
  to_phone TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'invite' CHECK (kind IN ('invite', 'reminder', 'resume', 'interactive', 'text')),
  payload_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sending', 'sent', 'failed')),
  attempts INTEGER NOT NULL DEFAULT 0,
  claimed_at INTEGER DEFAULT 0,
  wamid TEXT DEFAULT '',
  error_code TEXT DEFAULT '',
  error_message TEXT DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_dispatch_status ON dispatch_queue(status, created_at);
CREATE INDEX IF NOT EXISTS idx_dispatch_wamid ON dispatch_queue(wamid);

CREATE TABLE IF NOT EXISTS processed_wamids (
  wamid TEXT PRIMARY KEY,
  event_kind TEXT NOT NULL DEFAULT 'message',
  received_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_wamids_received ON processed_wamids(received_at);

CREATE TABLE IF NOT EXISTS audit_events (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  id TEXT NOT NULL UNIQUE,
  event_ts INTEGER NOT NULL,
  wamid TEXT DEFAULT '',
  caregiver_phone TEXT DEFAULT '',
  student_id TEXT DEFAULT '',
  form_id TEXT DEFAULT '',
  session_id TEXT DEFAULT '',
  action TEXT NOT NULL,
  question_id TEXT DEFAULT '',
  value_text TEXT DEFAULT '',
  file_sha256 TEXT DEFAULT '',
  prev_hash TEXT NOT NULL DEFAULT '',
  entry_hash TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_form ON audit_events(form_id, event_ts);

CREATE TABLE IF NOT EXISTS sync_outbox (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  table_name TEXT NOT NULL,
  op TEXT NOT NULL DEFAULT 'upsert',
  row_id TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'synced', 'dead_letter')),
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sync_status ON sync_outbox(status, id);
