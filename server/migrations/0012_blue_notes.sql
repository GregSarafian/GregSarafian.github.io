CREATE TABLE note_colors_expanded (
  user_name TEXT PRIMARY KEY,
  color TEXT NOT NULL CHECK(color IN ('yellow','pink','orange','green','blue'))
);
INSERT INTO note_colors_expanded SELECT user_name, color FROM note_colors;
DROP TABLE note_colors;
ALTER TABLE note_colors_expanded RENAME TO note_colors;
