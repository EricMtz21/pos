import { openModal } from '../components/modal.js'
import { icon } from '../icons.js'
import { formatMoney } from '../../shared/money.js'

const escape = (s) =>
  String(s ?? '').replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c])

/**
 * Diálogo elegante para elegir entre múltiples productos cuando se escanea
 * o ingresa un código de barras compartido.
 *
 * Devuelve el producto seleccionado o null si el usuario canceló.
 */
export function openProductChooser({
  code,
  products = [],
  title = 'Seleccionar producto',
  subtitle = 'Varios productos comparten este código de barras. Elige cuál deseas agregar a la venta:',
  actionLabel = 'Seleccionar'
}) {
  if (!products.length) return Promise.resolve(null)
  if (products.length === 1) return Promise.resolve(products[0])

  let selectedIndex = 0

  const itemsHtml = products
    .map((p, i) => {
      const isSelected = i === selectedIndex
      const keyHint = i < 9 ? `<kbd>${i + 1}</kbd>` : ''
      const hasNoPrice = p.price_gross === 0
      const priceText = hasNoPrice ? '<span class="badge warn">Sin precio</span>' : formatMoney(p.price_gross)
      const stockClass = p.low_stock ? 'warn' : ''
      const stockIcon = p.low_stock ? icon('triangle-alert') : icon('package')

      return `
        <button type="button" class="product-chooser-item ${isSelected ? 'active' : ''}" data-idx="${i}" role="option" aria-selected="${isSelected}">
          <div class="chooser-item-key">${keyHint}</div>
          <div class="chooser-item-details">
            <div class="chooser-item-name" title="${escape(p.name)}">${escape(p.name)}</div>
            <div class="chooser-item-meta">
              <span class="chooser-item-stock ${stockClass}">${stockIcon} ${p.stock} en stock</span>
              ${p.code ? `<span class="muted font-mono">${escape(p.code)}</span>` : ''}
            </div>
          </div>
          <div class="chooser-item-price">${priceText}</div>
        </button>`
    })
    .join('')

  return openModal({
    title,
    body: `
      <div class="product-chooser-wrapper">
        <div class="chooser-header-info">
          ${code ? `<span class="barcode-badge">${icon('scan-barcode')} ${escape(code)}</span>` : ''}
          <p class="hint">${subtitle}</p>
        </div>
        <div class="product-chooser-list" role="listbox" id="chooser-list">
          ${itemsHtml}
        </div>
        <div class="chooser-hint">
          <span class="hint">Navega con <kbd>↑</kbd> <kbd>↓</kbd> y presiona <kbd>Enter</kbd>, o presiona el número de opción (<kbd>1</kbd>–<kbd>${Math.min(9, products.length)}</kbd>).</span>
        </div>
      </div>`,
    footer: `
      <button class="btn" type="button" data-close>Cancelar</button>
      <button class="btn primary" type="button" id="btn-chooser-confirm">${actionLabel}</button>`,
    onMount: ({ dialog, close }) => {
      const list = dialog.querySelector('#chooser-list')
      const confirmBtn = dialog.querySelector('#btn-chooser-confirm')

      function updateActive() {
        const buttons = list.querySelectorAll('.product-chooser-item')
        buttons.forEach((btn, idx) => {
          const isSel = idx === selectedIndex
          btn.classList.toggle('active', isSel)
          btn.setAttribute('aria-selected', isSel)
          if (isSel) {
            btn.scrollIntoView({ block: 'nearest' })
          }
        })
      }

      function choose(idx) {
        if (products[idx]) close(products[idx])
      }

      list.addEventListener('click', (e) => {
        const item = e.target.closest('.product-chooser-item')
        if (item) {
          choose(Number(item.dataset.idx))
        }
      })

      confirmBtn.addEventListener('click', () => {
        choose(selectedIndex)
      })

      const onKeyDown = (e) => {
        if (e.key === 'ArrowDown') {
          e.preventDefault()
          selectedIndex = (selectedIndex + 1) % products.length
          updateActive()
          return
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault()
          selectedIndex = (selectedIndex - 1 + products.length) % products.length
          updateActive()
          return
        }
        if (e.key === 'Enter') {
          e.preventDefault()
          choose(selectedIndex)
          return
        }
        // Atajos directos 1-9
        if (e.key >= '1' && e.key <= '9') {
          const idx = Number(e.key) - 1
          if (idx < products.length) {
            e.preventDefault()
            choose(idx)
          }
        }
      }

      dialog.addEventListener('keydown', onKeyDown)
      // Enfocar la lista para recibir eventos de teclado de inmediato
      const firstBtn = list.querySelector('.product-chooser-item')
      firstBtn?.focus()
    }
  })
}
