ALTER TABLE item_folders ADD COLUMN IF NOT EXISTS olx_advert_id TEXT;
ALTER TABLE item_folders ADD COLUMN IF NOT EXISTS olx_advert_url TEXT;
ALTER TABLE item_folders ADD COLUMN IF NOT EXISTS olx_publish_status TEXT;
ALTER TABLE item_folders ADD COLUMN IF NOT EXISTS olx_publish_error TEXT;
ALTER TABLE item_folders ADD COLUMN IF NOT EXISTS olx_price_update_error TEXT;
ALTER TABLE item_folders ADD COLUMN IF NOT EXISTS allegro_offer_id TEXT;
ALTER TABLE item_folders ADD COLUMN IF NOT EXISTS allegro_offer_url TEXT;
ALTER TABLE item_folders ADD COLUMN IF NOT EXISTS allegro_publish_status TEXT;
ALTER TABLE item_folders ADD COLUMN IF NOT EXISTS allegro_publish_error TEXT;
ALTER TABLE item_folders ADD COLUMN IF NOT EXISTS allegro_price_update_error TEXT;

CREATE TABLE IF NOT EXISTS allegro_tokens (
  id            INTEGER PRIMARY KEY DEFAULT 1,
  access_token  TEXT NOT NULL,
  refresh_token TEXT NOT NULL,
  expires_at    BIGINT NOT NULL
);
