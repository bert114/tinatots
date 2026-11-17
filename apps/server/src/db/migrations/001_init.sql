-- apps/server/src/db/migrations/001_init.sql

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  phone_number TEXT UNIQUE NOT NULL, -- E.164 format e.g. +639171234567
  is_phone_verified BOOLEAN NOT NULL DEFAULT FALSE,
  two_factor_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  storage_used_bytes BIGINT NOT NULL DEFAULT 0, -- Originals + edited outputs + trashed items; excludes thumbnails
  storage_quota_bytes BIGINT NOT NULL DEFAULT 5368709120, -- 5 GB default
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS otp_challenges (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose TEXT NOT NULL, -- 'enroll' | 'login' | 'phone_change'
  phone_number TEXT NOT NULL,
  code_hash TEXT NOT NULL, -- HMAC-SHA256(code, OTP_SECRET)
  attempt_count INTEGER NOT NULL DEFAULT 0,
  resend_count INTEGER NOT NULL DEFAULT 1,
  last_sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL, -- +5 minutes
  locked_until TIMESTAMPTZ, -- +15 minutes after 5 failed attempts
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_otp_challenges_user_purpose
  ON otp_challenges(user_id, purpose, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_otp_challenges_phone
  ON otp_challenges(phone_number, created_at DESC);

CREATE TABLE IF NOT EXISTS backup_codes (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_backup_codes_user_unused
  ON backup_codes(user_id, used_at);

CREATE TABLE IF NOT EXISTS trusted_devices (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT UNIQUE NOT NULL,
  user_agent TEXT,
  expires_at TIMESTAMPTZ NOT NULL, -- +30 days
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_trusted_devices_user_expiry
  ON trusted_devices(user_id, expires_at);

CREATE TABLE IF NOT EXISTS albums (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  custom_date TIMESTAMPTZ, -- Event/custom date independent of upload date
  cover_photo_id TEXT,
  sort_preference TEXT NOT NULL DEFAULT 'date_taken_desc',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_albums_user_date
  ON albums(user_id, custom_date DESC);

CREATE TABLE IF NOT EXISTS photos (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending', -- 'pending' | 'ready'
  original_key TEXT NOT NULL,
  edited_key TEXT,
  thumbnail_key TEXT, -- Excluded from storage_used_bytes quota
  filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL, -- Original file size in bytes (max 20 MB = 20,971,520)
  edited_bytes INTEGER NOT NULL DEFAULT 0, -- Overwritten/edited output bytes
  width INTEGER NOT NULL DEFAULT 0,
  height INTEGER NOT NULL DEFAULT 0,
  captured_at TIMESTAMPTZ,
  exif_json JSONB,
  tags TEXT[] NOT NULL DEFAULT '{}',
  caption TEXT,
  is_trashed BOOLEAN NOT NULL DEFAULT FALSE,
  trashed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_photos_user_trashed_created
  ON photos(user_id, is_trashed, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_photos_user_trashed_captured
  ON photos(user_id, is_trashed, captured_at DESC);
CREATE INDEX IF NOT EXISTS idx_photos_user_mime_size
  ON photos(user_id, mime_type, size_bytes);
CREATE INDEX IF NOT EXISTS idx_photos_pending_cleanup
  ON photos(status, created_at) WHERE status = 'pending';

CREATE TABLE IF NOT EXISTS album_photos (
  album_id TEXT NOT NULL REFERENCES albums(id) ON DELETE CASCADE,
  photo_id TEXT NOT NULL REFERENCES photos(id) ON DELETE CASCADE,
  position INTEGER NOT NULL DEFAULT 0,
  added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (album_id, photo_id)
);

CREATE INDEX IF NOT EXISTS idx_album_photos_position
  ON album_photos(album_id, position ASC);

CREATE TABLE IF NOT EXISTS edit_projects (
  id TEXT PRIMARY KEY,
  photo_id TEXT UNIQUE NOT NULL REFERENCES photos(id) ON DELETE CASCADE,
  adjustments_json JSONB NOT NULL,
  layers_json JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS share_links (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL, -- 'photo' | 'album'
  target_id TEXT NOT NULL,
  token TEXT UNIQUE NOT NULL,
  password_hash TEXT,
  allow_download BOOLEAN NOT NULL DEFAULT TRUE,
  strip_exif BOOLEAN NOT NULL DEFAULT TRUE,
  expires_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_share_links_user_target
  ON share_links(user_id, target_type, target_id);
