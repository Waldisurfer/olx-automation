ALTER TABLE item_folders ADD COLUMN IF NOT EXISTS sale_price NUMERIC;
ALTER TABLE item_folders ADD COLUMN IF NOT EXISTS sold_at TIMESTAMPTZ;
ALTER TABLE item_folders ADD COLUMN IF NOT EXISTS marketplace TEXT;

CREATE TABLE IF NOT EXISTS item_sales (
  id           TEXT PRIMARY KEY,
  item_id      TEXT NOT NULL,
  title        TEXT NOT NULL,
  sale_price   NUMERIC NOT NULL,
  sold_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  marketplace  TEXT,
  session_id   TEXT,
  user_id      INTEGER REFERENCES users(id),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_item_sales_item_id ON item_sales(item_id);
CREATE INDEX IF NOT EXISTS idx_item_sales_session_id ON item_sales(session_id);
CREATE INDEX IF NOT EXISTS idx_item_sales_user_id ON item_sales(user_id);
CREATE INDEX IF NOT EXISTS idx_item_sales_sold_at ON item_sales(sold_at);
