-- Daimi müştəri (Loyalty), səbət, şirkət və admin sistemi.
-- Yerli SQLite-da bunu app/migrate.py avtomatik edir; bu fayl PostgreSQL və s. deploy üçündür.
-- Əvvəl 001 yox, bu faylı işlədin (001 başqa sxem təsvir edir).

ALTER TABLE users       ADD COLUMN address VARCHAR(255);
ALTER TABLE users       ADD COLUMN birth_date DATE;
ALTER TABLE users       ADD COLUMN loyalty_level VARCHAR(20) NOT NULL DEFAULT 'silver';
ALTER TABLE users       ADD COLUMN role VARCHAR(20) NOT NULL DEFAULT 'user';
ALTER TABLE orders      ADD COLUMN loyalty_level VARCHAR(20);
ALTER TABLE orders      ADD COLUMN discount_percent INTEGER NOT NULL DEFAULT 0;
ALTER TABLE order_items ADD COLUMN selected_color VARCHAR(20);
ALTER TABLE products    ADD COLUMN company_id INTEGER REFERENCES companies(id);  -- şirkət məhsulu (saytın öz güllərində boşdur)
UPDATE users SET role = 'admin' WHERE is_admin = TRUE;

CREATE TABLE IF NOT EXISTS loyalty_tiers (
  code VARCHAR(20) PRIMARY KEY,
  name VARCHAR(50) NOT NULL,
  min_spent FLOAT NOT NULL DEFAULT 0,
  discount_percent INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS ix_loyalty_tiers_min_spent ON loyalty_tiers(min_spent);

CREATE TABLE IF NOT EXISTS loyalty_events (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  previous_level VARCHAR(20),
  new_level VARCHAR(20) NOT NULL,
  reason VARCHAR(100) NOT NULL,
  created_at TIMESTAMP NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_loyalty_events_user_id ON loyalty_events(user_id);

INSERT INTO loyalty_tiers (code, name, min_spent, discount_percent) VALUES
  ('silver',   'SILVER',   0,    2),
  ('gold',     'GOLD',     300,  5),
  ('platinum', 'PLATINUM', 650,  10),
  ('diamond',  'DIAMOND',  1000, 15)
ON CONFLICT (code) DO NOTHING;

-- Səbət (rəngə görə ayrı sətir)
DROP TABLE IF EXISTS cart_items;
CREATE TABLE cart_items (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  product_id INTEGER NOT NULL REFERENCES products(id),
  selected_color VARCHAR(20) NOT NULL DEFAULT '',
  quantity INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL,
  updated_at TIMESTAMP NOT NULL,
  CONSTRAINT uq_cart_user_product_color UNIQUE (user_id, product_id, selected_color)
);
CREATE INDEX ix_cart_items_user_id ON cart_items(user_id);

-- Şirkətlər
CREATE TABLE IF NOT EXISTS companies (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL UNIQUE REFERENCES users(id),
  name VARCHAR(100) NOT NULL,
  phone VARCHAR(30) NOT NULL,
  address VARCHAR(255) NOT NULL,
  sector VARCHAR(20) NOT NULL,
  document_name VARCHAR(150) NOT NULL,
  document_path VARCHAR(300) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending',
  created_at TIMESTAMP NOT NULL,
  reviewed_at TIMESTAMP
);
CREATE INDEX IF NOT EXISTS ix_companies_status ON companies(status);

-- Şirkət məhsulları ayrıca cədvəldə deyil, "products" cədvəlindədir (company_id ilə).
-- Əvvəlki versiyadan company_products cədvəli qalıbsa, məlumatını köçürüb silin:
-- INSERT INTO products (name, description, price, category, stock, company_id)
--   SELECT cp.name, cp.description, cp.price, c.sector, 100, cp.company_id
--   FROM company_products cp JOIN companies c ON c.id = cp.company_id;
-- DROP TABLE company_products;

