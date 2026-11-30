ALTER TABLE cloud_search_runs ADD COLUMN city TEXT NOT NULL DEFAULT 'San Diego';
CREATE INDEX cloud_search_city_started ON cloud_search_runs(city,started_at);
