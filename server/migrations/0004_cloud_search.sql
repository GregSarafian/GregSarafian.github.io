CREATE TABLE cloud_search_runs (
 date TEXT PRIMARY KEY,
 instance_id TEXT NOT NULL,
 state TEXT NOT NULL,
 started_at TEXT NOT NULL,
 finished_at TEXT,
 report TEXT
);
