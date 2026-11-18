// Inyecta productos de ejemplo para probar:
//  - Múltiples productos con el mismo código de barras
//  - Productos sin precio ($0.00)
//  - Productos sin costo de compra
//  - Productos con stock bajo y agotados
//  - Productos sin código de barras
//
// Uso:
//   node scripts/seed-data.js [ruta-a-pos.sqlite]
// Si no se pasa ruta, busca automáticamente en AppData o en la carpeta local.

import { join } from 'node:path'
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { openDatabase } from '../src/main/db/connection.js'
import { createRepos } from '../src/main/db/repos/index.js'

const PRODUCTOS_EJEMPLO = [
  // ── Grupo 1: Mismo código de barras (Refrescos de 600ml) ──
  {
    code: '7501055300020',
    name: 'Refresco Cola Regular 600ml',
    gross: 1800,
    cost: 1100,
    stock: 24,
    tax: 0.16
  },
  {
    code: '7501055300020',
    name: 'Refresco Cola Light 600ml',
    gross: 1800,
    cost: 1100,
    stock: 12,
    tax: 0.16
  },
  {
    code: '7501055300020',
    name: 'Refresco Cola Sin Azúcar 600ml',
    gross: 1800,
    cost: 1100,
    stock: 8,
    tax: 0.16
  },

  // ── Grupo 2: Mismo código de barras (Playeras por talla) ──
  {
    code: '7501000888888',
    name: 'Playera Lisa Algodón Talla CH',
    gross: 14900,
    cost: 8000,
    stock: 10,
    tax: 0.16
  },
  {
    code: '7501000888888',
    name: 'Playera Lisa Algodón Talla M',
    gross: 14900,
    cost: 8000,
    stock: 15,
    tax: 0.16
  },
  {
    code: '7501000888888',
    name: 'Playera Lisa Algodón Talla G',
    gross: 16900,
    cost: 9000,
    stock: 6,
    tax: 0.16
  },

  // ── Grupo 3: Mismo código de barras (Bebidas Ramune sabores) ──
  {
    code: '7501000999015',
    name: 'Bebida Ramune Sabor Original 200ml',
    gross: 5500,
    cost: 3200,
    stock: 20,
    tax: 0.16
  },
  {
    code: '7501000999015',
    name: 'Bebida Ramune Sabor Fresa 200ml',
    gross: 5500,
    cost: 3200,
    stock: 16,
    tax: 0.16
  },
  {
    code: '7501000999015',
    name: 'Bebida Ramune Sabor Melón 200ml',
    gross: 5500,
    cost: 3200,
    stock: 14,
    tax: 0.16
  },

  // ── Productos sin precio ($0.00) para probar el filtro «Sin precio» ──
  {
    code: '750999000001',
    name: 'Snack importado nuevo (Pendiente de precio)',
    gross: 0,
    cost: 2500,
    stock: 30,
    tax: 0.16
  },
  {
    code: '750999000002',
    name: 'Bebida artesanal de temporada (Sin precio)',
    gross: 0,
    cost: 1800,
    stock: 18,
    tax: 0.16
  },

  // ── Producto sin costo para probar filtro «Sin costo» ──
  {
    code: '750999000003',
    name: 'Bolsa ecológica reutilizable (Sin costo)',
    gross: 2500,
    cost: 0,
    stock: 50,
    tax: 0.16
  },

  // ── Producto agotado (stock 0) para probar filtro «Agotados» ──
  {
    code: '750999000004',
    name: 'Café gourmet tostado 500g (Agotado)',
    gross: 12000,
    cost: 8500,
    stock: 0,
    tax: 0.16
  },

  // ── Producto a granel sin código de barras ──
  {
    code: null,
    name: 'Bolsa hielo a granel 5kg (Sin código)',
    gross: 3500,
    cost: 1800,
    stock: 15,
    tax: 0.16
  }
]

function buscarRutaBase() {
  const argumento = process.argv[2]
  if (argumento && existsSync(argumento)) return argumento

  const posibles = [
    join(process.cwd(), '.demo-data', 'pos.sqlite'),
    join(homedir(), 'AppData', 'Roaming', 'pos-offline', 'pos.sqlite'),
    join(homedir(), 'AppData', 'Roaming', 'Electron', 'pos.sqlite'),
    join(process.cwd(), 'pos.sqlite')
  ]

  for (const r of posibles) {
    if (existsSync(r)) return r
  }

  // Si no existe ninguna, usar la ruta estándar de la app instalada
  return join(homedir(), 'AppData', 'Roaming', 'pos-offline', 'pos.sqlite')
}

const ruta = buscarRutaBase()
console.log(`Abriendo base de datos en: ${ruta}`)

const db = openDatabase(ruta)
const repos = createRepos(db)

let agregados = 0
for (const p of PRODUCTOS_EJEMPLO) {
  // Verificamos si ya existe por nombre exacto para no duplicar en reejecuciones
  const yaExiste = db.prepare('SELECT id FROM products WHERE name = ?').get(p.name)
  if (yaExiste) {
    console.log(`- Ya existe: ${p.name}`)
    continue
  }

  const tax = p.tax ?? 0.16
  repos.products.create({
    code: p.code,
    name: p.name,
    price_gross: p.gross,
    price_net: Math.round(p.gross / (1 + tax)),
    cost: p.cost,
    stock: p.stock,
    tax_rate: tax
  })
  console.log(`+ Agregado: ${p.name} (código: ${p.code ?? 'sin código'})`)
  agregados++
}

console.log(`\n¡Listo! Se agregaron ${agregados} productos de prueba.`)
db.close()
