import { MOVE_TYPES } from '../../../shared/constants.js'

// Este negocio no usa categorías ni unidades: las columnas siguen en el esquema con su
// valor por defecto, pero ya no se escriben ni se leen.
const FIELDS = ['code', 'name', 'price_gross', 'price_net', 'cost', 'stock', 'min_stock', 'tax_rate', 'active']

const SELECT = `
  SELECT p.*, (p.stock <= COALESCE(p.min_stock, @threshold)) AS low_stock
  FROM products p`

function validate(data, { partial }) {
  const isInt = (v) => Number.isInteger(v) && v >= 0
  if ((!partial || 'name' in data) && !String(data.name ?? '').trim()) throw new Error('El nombre es obligatorio')
  for (const f of ['price_gross', 'price_net', 'cost']) {
    if (f in data && !isInt(data[f])) throw new Error(`${f} debe ser un entero en centavos (>= 0)`)
  }
  if ('tax_rate' in data && !(data.tax_rate >= 0 && data.tax_rate <= 1)) throw new Error('tax_rate debe estar entre 0 y 1')
}

// Normaliza: recorta textos y convierte '' en NULL para el código (evita chocar con UNIQUE).
function normalize(data) {
  const out = {}
  for (const f of FIELDS) if (f in data) out[f] = data[f]
  if ('name' in out) out.name = out.name.trim()
  if ('code' in out) out.code = String(out.code ?? '').trim() || null
  if ('active' in out) out.active = out.active ? 1 : 0
  return out
}

export function createProductsRepo(db, { settings, audit }) {
  const threshold = () => settings.get('lowStockThreshold')

  const get = (id) => db.prepare(`${SELECT} WHERE p.id = @id`).get({ id, threshold: threshold() }) ?? null

  function translateError(err) {
    if (err.code === 'SQLITE_CONSTRAINT_UNIQUE' && /products\.code/.test(err.message)) {
      throw new Error('Ya existe un producto con ese código')
    }
    throw err
  }

  return {
    get,

    // Búsqueda del escáner: todos los productos activos con coincidencia exacta por código.
    findAllByCode(code) {
      const c = String(code ?? '').trim()
      if (!c) return []
      return db
        .prepare(`${SELECT} WHERE p.code = @code AND p.active = 1 ORDER BY p.name COLLATE NOCASE ASC`)
        .all({ code: c, threshold: threshold() })
    },

    // Devuelve el primer producto activo con ese código, o null si no existe.
    findByCode(code) {
      const all = this.findAllByCode(code)
      return all[0] ?? null
    },

    search({
      text = '',
      filter = 'all',
      orderBy = 'name_asc',
      lowStockOnly = false,
      includeInactive = false,
      limit = 500
    } = {}) {
      const activeFilter = lowStockOnly ? 'low_stock' : filter
      const conditions = []
      const params = {
        threshold: threshold(),
        limit
      }

      if (activeFilter === 'inactive') {
        conditions.push('p.active = 0')
      } else if (!includeInactive) {
        conditions.push('p.active = 1')
      }

      const trimmedText = text.trim()
      if (trimmedText) {
        conditions.push('(p.name LIKE @like OR p.code LIKE @like)')
        params.like = `%${trimmedText}%`
      }

      switch (activeFilter) {
        case 'no_price':
          conditions.push('p.price_gross = 0')
          break
        case 'no_cost':
          conditions.push('p.cost = 0')
          break
        case 'low_stock':
          conditions.push('p.stock <= COALESCE(p.min_stock, @threshold)')
          break
        case 'out_of_stock':
          conditions.push('p.stock <= 0')
          break
        case 'has_stock':
          conditions.push('p.stock > 0')
          break
        case 'no_code':
          conditions.push("(p.code IS NULL OR TRIM(p.code) = '')")
          break
        case 'duplicate_code':
          conditions.push(
            "p.code IS NOT NULL AND TRIM(p.code) != '' AND p.code IN (SELECT code FROM products WHERE code IS NOT NULL AND TRIM(code) != '' AND active = 1 GROUP BY code HAVING COUNT(*) > 1)"
          )
          break
        default:
          break
      }

      const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''

      const orderMap = {
        name_asc: 'p.name COLLATE NOCASE ASC',
        name_desc: 'p.name COLLATE NOCASE DESC',
        price_asc: 'p.price_gross ASC, p.name COLLATE NOCASE ASC',
        price_desc: 'p.price_gross DESC, p.name COLLATE NOCASE ASC',
        stock_asc: 'p.stock ASC, p.name COLLATE NOCASE ASC',
        stock_desc: 'p.stock DESC, p.name COLLATE NOCASE ASC',
        recent: 'p.created_at DESC, p.id DESC',
        oldest: 'p.created_at ASC, p.id ASC'
      }
      const orderSql = orderMap[orderBy] || orderMap.name_asc

      return db
        .prepare(`${SELECT} ${whereClause} ORDER BY ${orderSql} LIMIT @limit`)
        .all(params)
    },

    lowStock() {
      return this.search({ lowStockOnly: true, limit: 1000 })
    },

    create(data, { userId = null } = {}) {
      validate(data, { partial: false })
      const row = normalize(data)
      const cols = Object.keys(row)
      try {
        const { lastInsertRowid } = db
          .prepare(`INSERT INTO products (${cols.join(', ')}) VALUES (${cols.map((c) => '@' + c).join(', ')})`)
          .run(row)
        const created = get(Number(lastInsertRowid))
        audit.log({ entity: 'product', entityId: created.id, action: 'create', after: created, userId })
        return created
      } catch (err) {
        translateError(err)
      }
    },

    update(id, data, { userId = null } = {}) {
      validate(data, { partial: true })
      const before = get(id)
      if (!before) throw new Error('Producto no encontrado')
      const row = normalize(data)
      const cols = Object.keys(row)
      if (cols.length === 0) return before
      try {
        db.prepare(
          `UPDATE products SET ${cols.map((c) => `${c} = @${c}`).join(', ')}, updated_at = datetime('now', 'localtime') WHERE id = @id`
        ).run({ ...row, id })
      } catch (err) {
        translateError(err)
      }
      const after = get(id)
      audit.log({ entity: 'product', entityId: id, action: 'update', before, after, userId })
      return after
    },

    // Baja lógica: las ventas históricas conservan el producto.
    deactivate(id, { userId = null } = {}) {
      return this.update(id, { active: false }, { userId })
    },

    /**
     * Cambia el stock y deja registro en inventory_moves. `delta` con signo (+ entra, - sale).
     * Atómico: si algo falla no queda stock modificado sin movimiento.
     */
    adjustStock({ productId, delta, type = 'adjust', reason = null, userId = null }) {
      if (!MOVE_TYPES.includes(type)) throw new Error(`Tipo de movimiento inválido: ${type}`)
      if (!Number.isFinite(delta) || delta === 0) throw new Error('La cantidad debe ser distinta de cero')
      return db.transaction(() => {
        const before = get(productId)
        if (!before) throw new Error('Producto no encontrado')
        db.prepare('UPDATE products SET stock = stock + ?, updated_at = datetime(\'now\', \'localtime\') WHERE id = ?').run(delta, productId)
        db.prepare('INSERT INTO inventory_moves (product_id, type, qty, reason, user_id) VALUES (?, ?, ?, ?, ?)').run(
          productId, type, delta, reason, userId
        )
        const after = get(productId)
        audit.log({ entity: 'product', entityId: productId, action: 'stock', before: { stock: before.stock }, after: { stock: after.stock }, userId })
        return after
      })()
    },

    moves(productId, limit = 100) {
      return db.prepare('SELECT * FROM inventory_moves WHERE product_id = ? ORDER BY id DESC LIMIT ?').all(productId, limit)
    }
  }
}
