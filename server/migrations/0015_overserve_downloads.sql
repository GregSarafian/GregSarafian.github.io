CREATE TABLE download_counts (
  page TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 0
);

INSERT INTO download_counts (page) VALUES ('overserve');
