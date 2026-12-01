CREATE TABLE IF NOT EXISTS import_jobs (
 id TEXT PRIMARY KEY, user_name TEXT NOT NULL, city TEXT NOT NULL, url TEXT NOT NULL,
 state TEXT NOT NULL DEFAULT 'processing', result TEXT, error TEXT,
 created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS import_jobs_user ON import_jobs(user_name,created_at);
