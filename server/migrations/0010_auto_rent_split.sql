ALTER TABLE settings ADD COLUMN rent_split TEXT NOT NULL DEFAULT 'auto' CHECK(rent_split IN ('auto','manual'));
