// Permite que varios productos compartan el mismo código de barras (ej. presentaciones
// distintas del mismo proveedor, variantes, o códigos genéricos).
//
// Al retirar la restricción UNIQUE de products.code, se recrea la tabla en SQLite y se
// añade un índice normal sobre `code` para que las búsquedas por escáner sigan siendo
// inmediatas sin importar el volumen del catálogo.
export default {
  version: 6,
  name: 'allow_duplicate_barcode',
  up(db) {
    db.exec(`
      CREATE TABLE products_new (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        code        TEXT,
        name        TEXT NOT NULL,
        price_gross INTEGER NOT NULL DEFAULT 0 CHECK (price_gross >= 0),
        price_net   INTEGER NOT NULL DEFAULT 0 CHECK (price_net >= 0),
        cost        INTEGER NOT NULL DEFAULT 0 CHECK (cost >= 0),
        stock       REAL    NOT NULL DEFAULT 0,
        min_stock   REAL,
        unit        TEXT    NOT NULL DEFAULT 'pza',
        category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
        tax_rate    REAL    NOT NULL DEFAULT 0,
        active      INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
        created_at  TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
        updated_at  TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
      );

      INSERT INTO products_new (id, code, name, price_gross, price_net, cost, stock, min_stock, unit, category_id, tax_rate, active, created_at, updated_at)
        SELECT id, code, name, price_gross, price_net, cost, stock, min_stock, unit, category_id, tax_rate, active, created_at, updated_at
        FROM products;

      DROP TABLE products;

      ALTER TABLE products_new RENAME TO products;

      CREATE INDEX idx_products_name ON products(name);
      CREATE INDEX idx_products_category ON products(category_id);
      CREATE INDEX idx_products_code ON products(code);
    `)
  }
}
