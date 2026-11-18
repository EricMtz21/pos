import { icon, hydrateIcons } from '../icons.js'
import { register, kbd } from '../shortcuts/index.js'
import { onScan } from '../scanner.js'
import { toast } from '../components/toast.js'
import { confirmModal } from '../components/modal.js'
import { openProductForm, openStockForm } from './product-form.js'
import { openProductChooser } from './product-chooser.js'
import { showProductHistory } from './audit-modal.js'
import { allowed } from '../session.js'
import { barcodeSvg } from '../components/barcode.js'
import { formatMoney, margin } from '../../shared/money.js'

const escape = (s) => String(s ?? '').replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c])

const FILTERS_DATA = [
  { id: 'all', label: 'Todos los productos', shortLabel: 'Todos' },
  { id: 'no_price', label: 'Sin precio ($0.00)', shortLabel: 'Sin precio', tag: 'warn' },
  { id: 'no_cost', label: 'Sin costo de compra', shortLabel: 'Sin costo', tag: 'muted' },
  { id: 'low_stock', label: 'Stock bajo', shortLabel: 'Stock bajo', tag: 'orange' },
  { id: 'out_of_stock', label: 'Agotados (stock 0)', shortLabel: 'Agotados', tag: 'danger' },
  { id: 'has_stock', label: 'Con existencias (> 0)', shortLabel: 'Con existencias', tag: 'success' },
  { id: 'duplicate_code', label: 'Código compartido', shortLabel: 'Código compartido', tag: 'purple' },
  { id: 'no_code', label: 'Sin código de barras', shortLabel: 'Sin código', tag: 'muted' },
  { id: 'inactive', label: 'Desactivados', shortLabel: 'Desactivados', tag: 'muted' }
]

const ORDER_DATA = [
  { id: 'name_asc', label: 'Nombre (A - Z)' },
  { id: 'name_desc', label: 'Nombre (Z - A)' },
  { id: 'price_asc', label: 'Precio: menor a mayor' },
  { id: 'price_desc', label: 'Precio: mayor a menor' },
  { id: 'stock_asc', label: 'Stock: menor a mayor' },
  { id: 'stock_desc', label: 'Stock: mayor a menor' },
  { id: 'recent', label: 'Más recientes' },
  { id: 'oldest', label: 'Más antiguos' }
]

function rowHtml(p) {
  const m = margin(p.price_net, p.cost)
  const isInactive = !p.active
  const hasNoPrice = p.price_gross === 0

  return `<tr data-id="${p.id}" class="${isInactive ? 'is-inactive' : ''}">
    <td class="muted font-mono">${escape(p.code) || '—'}</td>
    <td class="recorta" title="${escape(p.name)}">
      ${escape(p.name)}
      ${isInactive ? '<span class="badge muted" style="margin-left:6px">Inactivo</span>' : ''}
    </td>
    <td class="num">
      ${hasNoPrice ? '<span class="badge warn" title="Pendiente de asignar precio">Sin precio</span>' : formatMoney(p.price_gross)}
    </td>
    <td class="num muted">${hasNoPrice ? '—' : formatMoney(p.price_net)}</td>
    <td class="num muted">${p.cost === 0 ? '<span title="Sin costo de compra registrado">—</span>' : m === null ? '—' : `${m.toFixed(0)} %`}</td>
    <td class="num">
      ${p.low_stock ? `<span class="badge warn">${icon('triangle-alert')}${p.stock}</span>` : p.stock}
    </td>
    <td>
      <div class="row-actions">
        <button class="btn ghost icon-only" data-act="history" title="Historial">${icon('info')}</button>
        ${
          allowed('products:update')
            ? `
               ${!isInactive ? `<button class="btn ghost icon-only" data-act="stock" title="Ajustar stock">${icon('package')}</button>` : ''}
               <button class="btn ghost icon-only" data-act="edit" title="Editar">${icon('pencil')}</button>
               <button class="btn ghost icon-only ${isInactive ? '' : 'danger'}" data-act="${isInactive ? 'reactivate' : 'remove'}" title="${isInactive ? 'Reactivar' : 'Desactivar'}">${icon(isInactive ? 'refresh-cw' : 'trash-2')}</button>`
            : ''
        }
      </div>
    </td>
  </tr>`
}

/**
 * Pantalla sin filas según el filtro seleccionado.
 */
function emptyHtml(filtros) {
  let titulo = 'Sin coincidencias'
  let subtitulo = 'No se encontraron productos con los criterios seleccionados.'

  if (filtros.filter === 'no_price') {
    titulo = 'Todos los productos tienen precio'
    subtitulo = 'No hay ningún producto pendiente de asignar precio al público.'
  } else if (filtros.filter === 'no_cost') {
    titulo = 'Todos tienen costo registrado'
    subtitulo = 'No hay ningún producto sin costo de compra.'
  } else if (filtros.filter === 'low_stock' || filtros.lowStockOnly) {
    titulo = 'Nada por reponer'
    subtitulo = 'Ningún producto activo está por debajo de su mínimo.'
  } else if (filtros.filter === 'out_of_stock') {
    titulo = 'Sin productos agotados'
    subtitulo = 'Todos los productos activos cuentan con existencias disponibles.'
  } else if (filtros.filter === 'has_stock') {
    titulo = 'Sin inventario con existencias'
    subtitulo = 'Todos los productos están actualmente en stock 0 o negativo.'
  } else if (filtros.filter === 'no_code') {
    titulo = 'Todos tienen código de barras'
    subtitulo = 'No hay productos sin código de barras asignado.'
  } else if (filtros.filter === 'duplicate_code') {
    titulo = 'Sin códigos duplicados'
    subtitulo = 'Ningún producto comparte código de barras con otro actualmente.'
  } else if (filtros.filter === 'inactive') {
    titulo = 'Sin productos desactivados'
    subtitulo = 'No hay productos dados de baja en el catálogo.'
  } else if (filtros.text) {
    titulo = 'Sin coincidencias'
    subtitulo = `Ningún producto con «${escape(filtros.text)}» en el nombre o el código.`
  } else if (filtros.filter === 'all' || !filtros.filter) {
    titulo = 'El inventario está vacío'
    subtitulo = 'Escanea un producto con el lector para darlo de alta, o usa «Nuevo producto».'
  }

  return `<tr><td colspan="7">
    <div class="inv-empty">
      <div class="box-stack" aria-hidden="true">
        <span class="box box-back"></span>
        <span class="box box-front">
          <span class="box-label">${barcodeSvg(12)}</span>
        </span>
        <span class="box-shelf"></span>
      </div>
      <p class="inv-empty-title">${titulo}</p>
      <p class="hint">${subtitulo}</p>
    </div>
  </td></tr>`
}

export async function renderInventory(container) {
  const settings = await window.api.settings.get()
  const filters = { text: '', filter: 'all', orderBy: 'name_asc', limit: 1000 }

  container.innerHTML = `
    <div class="inv-header">
      <!-- Fila 1: Búsqueda, contador y botón nuevo -->
      <div class="inv-topbar">
        <div class="search inv-search">
          ${icon('search')}
          <input id="inv-search" type="search" placeholder="Buscar por nombre o código…" autocomplete="off" aria-label="Buscar productos" />
          <kbd class="search-kbd">F3</kbd>
        </div>
        <div class="inv-topbar-actions">
          <span class="inv-count-badge" id="inv-count">0 productos</span>
          ${
            allowed('products:create')
              ? `<button class="btn primary" id="inv-new" type="button">${icon('plus')}Nuevo producto ${kbd('Ctrl+N')}</button>`
              : ''
          }
        </div>
      </div>

      <!-- Fila 2: Filtros acomodados en una sola fila fija -->
      <div class="inv-filters-bar">
        <label class="filter-pill-select" id="pill-filter-select">
          <span class="pill-label">Filtro:</span>
          <select id="inv-filter" class="pill-select" aria-label="Filtrar inventario">
            ${FILTERS_DATA.map((f) => `<option value="${f.id}">${f.label}</option>`).join('')}
          </select>
          <span class="pill-caret">▾</span>
        </label>

        <label class="filter-pill-select" id="pill-order-select">
          <span class="pill-label">Ordenar:</span>
          <select id="inv-order" class="pill-select" aria-label="Ordenar productos">
            ${ORDER_DATA.map((o) => `<option value="${o.id}">${o.label}</option>`).join('')}
          </select>
          <span class="pill-caret">▾</span>
        </label>

        <div class="active-filter-container" id="active-filter-container" style="display:none;">
          <div class="inv-divider"></div>
          <span class="active-filter-pill" id="active-filter-pill">
            <span id="active-filter-text"></span>
            <button type="button" class="btn-remove-pill" id="btn-remove-filter" title="Quitar filtro" aria-label="Quitar filtro">
              ${icon('x')}
            </button>
          </span>
        </div>

        <button type="button" class="btn ghost btn-clear-all" id="btn-clear-filters" style="display:none;">
          Limpiar
        </button>
      </div>
    </div>

    <div class="table-wrap">
      <table class="table-fija">
        <colgroup>
          <col style="width:152px" /><col /><col style="width:114px" /><col style="width:100px" />
          <col style="width:76px" /><col style="width:78px" /><col style="width:156px" />
        </colgroup>
        <thead>
          <tr>
            <th>Código</th><th>Producto</th>
            <th class="num">Precio</th><th class="num">Sin IVA</th><th class="num">Margen</th>
            <th class="num">Stock</th><th></th>
          </tr>
        </thead>
        <tbody id="inv-rows"></tbody>
      </table>
    </div>`
  hydrateIcons(container)

  const search = container.querySelector('#inv-search')
  const countBadge = container.querySelector('#inv-count')
  const tbody = container.querySelector('#inv-rows')

  const selectFilter = container.querySelector('#inv-filter')
  const selectOrder = container.querySelector('#inv-order')
  const pillFilterSelect = container.querySelector('#pill-filter-select')

  const activeContainer = container.querySelector('#active-filter-container')
  const activeFilterPill = container.querySelector('#active-filter-pill')
  const activeFilterText = container.querySelector('#active-filter-text')
  const btnRemoveFilter = container.querySelector('#btn-remove-filter')
  const btnClearAll = container.querySelector('#btn-clear-filters')

  function syncFilterUI() {
    selectFilter.value = filters.filter
    selectOrder.value = filters.orderBy

    const isFiltered = filters.filter !== 'all'
    pillFilterSelect.classList.toggle('is-active', isFiltered)

    if (isFiltered) {
      const current = FILTERS_DATA.find((f) => f.id === filters.filter) || FILTERS_DATA[0]
      activeFilterText.textContent = current.shortLabel || current.label
      activeFilterPill.className = `active-filter-pill ${current.tag || ''}`
      activeContainer.style.display = 'inline-flex'
    } else {
      activeContainer.style.display = 'none'
    }

    btnClearAll.style.display = isFiltered || filters.text ? 'inline-flex' : 'none'
  }

  function syncOrderUI() {
    selectOrder.value = filters.orderBy
  }

  async function refresh() {
    syncFilterUI()
    syncOrderUI()
    const products = await window.api.products.search(filters)
    tbody.innerHTML = products.length
      ? products.map(rowHtml).join('')
      : emptyHtml(filters)
    hydrateIcons(tbody)
    if (countBadge) {
      countBadge.textContent = `${products.length} producto${products.length === 1 ? '' : 's'}`
    }
  }

  selectFilter.addEventListener('change', () => {
    filters.filter = selectFilter.value
    refresh()
  })

  selectOrder.addEventListener('change', () => {
    filters.orderBy = selectOrder.value
    refresh()
  })

  btnRemoveFilter.addEventListener('click', () => {
    filters.filter = 'all'
    refresh()
  })

  btnClearAll.addEventListener('click', () => {
    filters.filter = 'all'
    filters.text = ''
    search.value = ''
    refresh()
  })

  async function create() {
    const data = await openProductForm({ product: null, lowStockThreshold: settings.lowStockThreshold })
    if (!data) return
    try {
      const saved = await window.api.products.create(data)
      toast(`Producto creado: ${saved.name}`)
      await refresh()
    } catch (err) {
      toast(err.message, 'error')
    }
  }

  async function edit(product) {
    const data = await openProductForm({ product, lowStockThreshold: settings.lowStockThreshold })
    if (!data) return
    try {
      await window.api.products.update(product.id, data)
      toast('Producto actualizado')
      await refresh()
    } catch (err) {
      toast(err.message, 'error')
    }
  }

  async function reactivate(product) {
    try {
      await window.api.products.update(product.id, { active: 1 })
      toast(`Producto reactivado: ${product.name}`)
      await refresh()
    } catch (err) {
      toast(err.message, 'error')
    }
  }

  async function adjust(product) {
    const move = await openStockForm(product)
    if (!move) return
    try {
      const after = await window.api.products.adjustStock({ productId: product.id, ...move })
      toast(`Stock de ${after.name}: ${after.stock}`)
      await refresh()
    } catch (err) {
      toast(err.message, 'error')
    }
  }

  async function remove(product) {
    const ok = await confirmModal({
      title: 'Desactivar producto',
      message: `«${product.name}» dejará de aparecer en ventas e inventario activo. Las ventas anteriores lo conservan y puedes reactivarlo en cualquier momento.`,
      confirmLabel: 'Desactivar',
      danger: true
    })
    if (!ok) return
    try {
      await window.api.products.deactivate(product.id)
      toast('Producto desactivado')
      await refresh()
    } catch (err) {
      toast(err.message, 'error')
    }
  }

  // Búsqueda con debounce corto: escribir no dispara una consulta por tecla.
  let timer
  search.addEventListener('input', () => {
    clearTimeout(timer)
    filters.text = search.value
    syncFilterUI()
    timer = setTimeout(refresh, 120)
  })

  container.querySelector('#inv-new')?.addEventListener('click', create)

  tbody.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-act]')
    if (!btn) return
    const id = Number(btn.closest('tr').dataset.id)
    const product = (await window.api.products.search({ ...filters, limit: 1000 })).find((p) => p.id === id)
    if (!product) return
    ;({ stock: adjust, edit, remove, reactivate, history: showProductHistory }[btn.dataset.act])(product)
  })

  await refresh()

  // Atajos de esta vista; se sueltan al salir de ella.
  const disposers = [
    onScan(async (code) => {
      const matches = await window.api.products.findAllByCode(code)
      if (matches.length === 1) {
        if (allowed('products:update')) return edit(matches[0])
        search.value = code
        filters.text = code
        return refresh()
      }
      if (matches.length > 1) {
        const chosen = await openProductChooser({
          code,
          products: matches,
          title: 'Productos con este código',
          subtitle: `Hay ${matches.length} productos con el código ${code}. Selecciona cuál deseas ver o editar:`,
          actionLabel: 'Ver / Editar'
        })
        if (chosen) {
          if (allowed('products:update')) return edit(chosen)
        }
        search.value = code
        filters.text = code
        return refresh()
      }
      if (!allowed('products:create')) return toast(`Sin producto con el código ${code}`, 'error')
      const data = await openProductForm({ product: { code }, lowStockThreshold: settings.lowStockThreshold })
      if (!data) return
      try {
        const saved = await window.api.products.create(data)
        toast(`Producto creado: ${saved.name}`)
        await refresh()
      } catch (err) {
        toast(err.message, 'error')
      }
    }),
    register('F3', () => search.select(), 'Buscar producto'),
    ...(allowed('products:create') ? [register('Ctrl+N', create, 'Nuevo producto')] : [])
  ]
  return () => disposers.forEach((off) => off())
}
