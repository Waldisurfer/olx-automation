CREATE TABLE IF NOT EXISTS item_folders (
  id                       TEXT PRIMARY KEY,
  name                     TEXT NOT NULL,
  item_type                TEXT NOT NULL DEFAULT '',
  condition                TEXT,
  description              TEXT NOT NULL DEFAULT '',
  listing_price            NUMERIC,
  floor_price              NUMERIC,
  next_price_drop_at       TIMESTAMPTZ,
  photo_ids                TEXT NOT NULL DEFAULT '[]',
  recommended_photo_count  INTEGER NOT NULL DEFAULT 6,
  shot_list                TEXT NOT NULL DEFAULT '[]',
  covered_shots            TEXT NOT NULL DEFAULT '[]',
  missing_shots            TEXT NOT NULL DEFAULT '[]',
  photo_quality            TEXT NOT NULL DEFAULT '{}',
  grouping_source          TEXT NOT NULL DEFAULT 'manual',
  session_id               TEXT,
  user_id                  INTEGER REFERENCES users(id),
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS intake_batches (
  id                    TEXT PRIMARY KEY,
  photo_ids             TEXT NOT NULL DEFAULT '[]',
  ungrouped_photo_ids   TEXT NOT NULL DEFAULT '[]',
  photo_quality         TEXT NOT NULL DEFAULT '{}',
  grouping_status       TEXT NOT NULL DEFAULT 'ungrouped',
  grouping_error        TEXT,
  session_id            TEXT,
  user_id               INTEGER REFERENCES users(id),
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_item_folders_session_id ON item_folders(session_id);
CREATE INDEX IF NOT EXISTS idx_item_folders_user_id ON item_folders(user_id);
CREATE INDEX IF NOT EXISTS idx_intake_batches_session_id ON intake_batches(session_id);
CREATE INDEX IF NOT EXISTS idx_intake_batches_user_id ON intake_batches(user_id);
