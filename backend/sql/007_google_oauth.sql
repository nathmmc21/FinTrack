-- FinTrack Google OAuth / Google Identity Services Schema Extension

ALTER TABLE users
  ALTER COLUMN password_hash DROP NOT NULL;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS google_sub VARCHAR(64) UNIQUE;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS auth_provider VARCHAR(20) NOT NULL DEFAULT 'local'
  CHECK (auth_provider IN ('local', 'google', 'hybrid'));

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS avatar_url TEXT;

ALTER TABLE users
  DROP CONSTRAINT IF EXISTS chk_users_local_password;

ALTER TABLE users
  ADD CONSTRAINT chk_users_local_password
  CHECK (auth_provider <> 'local' OR password_hash IS NOT NULL);

CREATE INDEX IF NOT EXISTS idx_users_google_sub
  ON users (google_sub)
  WHERE google_sub IS NOT NULL;
