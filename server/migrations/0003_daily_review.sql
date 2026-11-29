CREATE TABLE search_runs (id TEXT PRIMARY KEY, data TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE review_candidates (
 id TEXT PRIMARY KEY, source_url TEXT NOT NULL UNIQUE, data TEXT NOT NULL,
 state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','accepted','dismissed')),
 run_id TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE INDEX review_pending ON review_candidates(state,created_at);
