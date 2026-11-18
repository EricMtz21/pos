// Datos de prueba para desarrollo y demostración.
const SAMPLE = [
  // ── Productos básicos ──
  { code: '7501055300013', name: 'Agua purificada 1L', gross: 1200, net: 1034, cost: 700, stock: 48, tax: 0.16 },
  { code: '7501000111111', name: 'Galletas surtidas 300g', gross: 3200, net: 2759, cost: 2000, stock: 20, tax: 0.16 },
  { code: '7501000222222', name: 'Arroz 1kg', gross: 2800, net: 2800, cost: 2100, stock: 3, tax: 0 },
  { code: '7501000333333', name: 'Frijol negro 900g', gross: 3500, net: 3500, cost: 2600, stock: 15, tax: 0 },
  { code: '7501000444444', name: 'Detergente líquido 1L', gross: 5500, net: 4741, cost: 3800, stock: 12, tax: 0.16 },
  { code: '7501000555555', name: 'Cloro 1L', gross: 2200, net: 1897, cost: 1400, stock: 2, tax: 0.16 },
  { code: '7501000666666', name: 'Papel higiénico 4 rollos', gross: 4200, net: 3621, cost: 2900, stock: 25, tax: 0.16 },

  // ── Grupo 1: Mismo código de barras (Refrescos sabor/variante) ──
  { code: '7501055300020', name: 'Refresco Cola Regular 600ml', gross: 1800, net: 1552, cost: 1100, stock: 36, tax: 0.16 },
  { code: '7501055300020', name: 'Refresco Cola Light 600ml', gross: 1800, net: 1552, cost: 1100, stock: 14, tax: 0.16 },
  { code: '7501055300020', name: 'Refresco Cola Sin Azúcar 600ml', gross: 1800, net: 1552, cost: 1100, stock: 8, tax: 0.16 },

  // ── Grupo 2: Mismo código de barras (Tallas de playera) ──
  { code: '7501000888888', name: 'Playera Lisa Algodón Talla CH', gross: 14900, net: 12845, cost: 8000, stock: 10, tax: 0.16 },
  { code: '7501000888888', name: 'Playera Lisa Algodón Talla M', gross: 14900, net: 12845, cost: 8000, stock: 15, tax: 0.16 },
  { code: '7501000888888', name: 'Playera Lisa Algodón Talla G', gross: 16900, net: 14569, cost: 9000, stock: 6, tax: 0.16 },

  // ── Productos sin precio ($0.00) para probar el filtro «Sin precio» ──
  { code: '750999000001', name: 'Snack importado nuevo (Pendiente de precio)', gross: 0, net: 0, cost: 2500, stock: 24, tax: 0.16 },
  { code: '750999000002', name: 'Bebida artesanal de temporada (Sin precio)', gross: 0, net: 0, cost: 1800, stock: 12, tax: 0.16 },

  // ── Producto sin costo de compra para probar filtro «Sin costo» ──
  { code: '750999000003', name: 'Bolsa ecológica reutilizable', gross: 2500, net: 2155, cost: 0, stock: 50, tax: 0.16 },

  // ── Producto agotado (stock 0) ──
  { code: '750999000004', name: 'Café gourmet 500g (Agotado)', gross: 12000, net: 10345, cost: 8500, stock: 0, tax: 0.16 },

  // ── Producto a granel sin código de barras ──
  { code: null, name: 'Bolsa hielo a granel 5kg (Sin código)', gross: 3500, net: 3017, cost: 1800, stock: 10, tax: 0.16 }
]

export function seedSampleData(repos) {
  if (repos.products.search({ includeInactive: true, limit: 1 }).length > 0) return false
  for (const p of SAMPLE) {
    repos.products.create({
      code: p.code,
      name: p.name,
      price_gross: p.gross,
      price_net: p.net,
      cost: p.cost,
      stock: p.stock,
      tax_rate: p.tax
    })
  }
  return true
}
