CREATE TABLE note_colors (user_name TEXT PRIMARY KEY, color TEXT NOT NULL CHECK(color IN ('yellow','pink','orange','green')));
