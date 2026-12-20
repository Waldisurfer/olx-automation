ALTER TABLE item_folders ADD COLUMN IF NOT EXISTS vinted_listing_id TEXT;
ALTER TABLE item_folders ADD COLUMN IF NOT EXISTS vinted_listing_url TEXT;
ALTER TABLE item_folders ADD COLUMN IF NOT EXISTS vinted_publish_status TEXT;
ALTER TABLE item_folders ADD COLUMN IF NOT EXISTS vinted_publish_error TEXT;
ALTER TABLE item_folders ADD COLUMN IF NOT EXISTS vinted_price_update_error TEXT;
