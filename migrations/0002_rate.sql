CREATE TABLE IF NOT EXISTS rate_limits (
 bucket TEXT PRIMARY KEY,
 window INTEGER NOT NULL,
 count INTEGER NOT NULL CHECK(count>=1)
);
CREATE INDEX IF NOT EXISTS rate_limits_window ON rate_limits(window);
