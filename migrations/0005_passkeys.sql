CREATE TABLE IF NOT EXISTS passkey_challenge (
 id TEXT PRIMARY KEY,
 ceremony TEXT NOT NULL CHECK(ceremony IN ('register','login')),
 email TEXT NOT NULL,
 options_challenge TEXT NOT NULL,
 profile_json TEXT,
 expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS passkey_expiry ON passkey_challenge(expires);
