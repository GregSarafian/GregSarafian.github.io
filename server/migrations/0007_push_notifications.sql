CREATE TABLE push_subscriptions (
 endpoint TEXT PRIMARY KEY,
 user_name TEXT NOT NULL,
 subscription TEXT NOT NULL,
 created_at TEXT NOT NULL
);
CREATE TABLE push_deliveries (
 run_id TEXT NOT NULL,
 endpoint TEXT NOT NULL,
 sent_at TEXT NOT NULL,
 PRIMARY KEY(run_id,endpoint)
);
