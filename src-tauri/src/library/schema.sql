CREATE TABLE IF NOT EXISTS profiles(
  profile TEXT PRIMARY KEY CHECK(profile IN ('en','ja')),
  revision INTEGER NOT NULL CHECK(revision >= 1),
  familiar TEXT NOT NULL DEFAULT '[]'
);
CREATE TABLE IF NOT EXISTS files(
  token TEXT PRIMARY KEY,
  bytes INTEGER NOT NULL CHECK(bytes > 0),
  received INTEGER NOT NULL DEFAULT 0 CHECK(received BETWEEN 0 AND bytes),
  published INTEGER NOT NULL DEFAULT 0 CHECK(published IN (0,1)),
  staged_at INTEGER NOT NULL DEFAULT(unixepoch())
);
CREATE TABLE IF NOT EXISTS chunks(
  token TEXT NOT NULL REFERENCES files(token) ON DELETE CASCADE,
  offset INTEGER NOT NULL CHECK(offset >= 0),
  data BLOB NOT NULL,
  PRIMARY KEY(token, offset)
);
CREATE TABLE IF NOT EXISTS books(
  profile TEXT NOT NULL REFERENCES profiles(profile) ON DELETE CASCADE,
  id TEXT NOT NULL,
  position INTEGER NOT NULL CHECK(position >= 0),
  metadata TEXT NOT NULL,
  cover TEXT,
  token TEXT UNIQUE REFERENCES files(token),
  PRIMARY KEY(profile,id)
);
CREATE TRIGGER IF NOT EXISTS free_removed_book
AFTER DELETE ON books WHEN OLD.token IS NOT NULL
BEGIN
  DELETE FROM files WHERE token=OLD.token;
END;
CREATE TABLE IF NOT EXISTS reading_positions(
  profile TEXT NOT NULL,
  book_id TEXT NOT NULL,
  progress REAL NOT NULL CHECK(progress BETWEEN 0 AND 1),
  cfi TEXT NOT NULL,
  last_opened_at INTEGER CHECK(last_opened_at IS NULL OR last_opened_at >= 0),
  PRIMARY KEY(profile,book_id),
  FOREIGN KEY(profile,book_id) REFERENCES books(profile,id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS bookmarks(
  profile TEXT NOT NULL,
  book_id TEXT NOT NULL,
  marks TEXT NOT NULL,
  PRIMARY KEY(profile,book_id),
  FOREIGN KEY(profile,book_id) REFERENCES books(profile,id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS study_units(
  profile TEXT NOT NULL REFERENCES profiles(profile) ON DELETE CASCADE,
  id TEXT NOT NULL,
  position INTEGER NOT NULL CHECK(position >= 0),
  record TEXT NOT NULL,
  PRIMARY KEY(profile,id)
);
