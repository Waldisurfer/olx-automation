ALTER TABLE item_folders ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active';
ALTER TABLE item_folders ADD COLUMN IF NOT EXISTS shipping_advice TEXT;
ALTER TABLE item_folders ADD COLUMN IF NOT EXISTS shipping_reason TEXT;
ALTER TABLE item_folders ADD COLUMN IF NOT EXISTS shipping_choice TEXT;
ALTER TABLE item_folders ADD COLUMN IF NOT EXISTS shipping_overridden BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE item_folders ADD COLUMN IF NOT EXISTS needs_decision BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE item_folders ADD COLUMN IF NOT EXISTS decision_note TEXT;
ALTER TABLE item_folders ADD COLUMN IF NOT EXISTS suggested_price NUMERIC;
ALTER TABLE item_folders ADD COLUMN IF NOT EXISTS suggested_action TEXT;
ALTER TABLE item_folders ADD COLUMN IF NOT EXISTS price_drop_history TEXT NOT NULL DEFAULT '[]';

CREATE INDEX IF NOT EXISTS idx_item_folders_next_price_drop ON item_folders(next_price_drop_at);
CREATE INDEX IF NOT EXISTS idx_item_folders_status ON item_folders(status);
