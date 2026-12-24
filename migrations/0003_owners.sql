CREATE TABLE IF NOT EXISTS owner_state (
 owner_id TEXT PRIMARY KEY,
 account_email TEXT UNIQUE,
 revision INTEGER NOT NULL,
 commit_id TEXT NOT NULL,
 guest_expires INTEGER,
 payload TEXT NOT NULL,
 CHECK((account_email IS NULL AND guest_expires IS NOT NULL) OR (account_email IS NOT NULL AND guest_expires IS NULL))
);
CREATE INDEX IF NOT EXISTS owner_guest_expiry ON owner_state(guest_expires);
CREATE TABLE IF NOT EXISTS token_index (
 token_hash TEXT PRIMARY KEY,
 owner_id TEXT NOT NULL REFERENCES owner_state(owner_id) ON DELETE CASCADE,
 expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS token_owner ON token_index(owner_id);
CREATE INDEX IF NOT EXISTS token_expiry ON token_index(expires);
