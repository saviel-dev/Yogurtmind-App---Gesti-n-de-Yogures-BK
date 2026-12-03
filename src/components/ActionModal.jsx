import { useEffect, useRef, useState } from 'react';
import { ArrowLeftRight, Check, ChevronLeft, ChevronRight, Download, Minus, Plus, Search, ShoppingCart, Trash2, Wallet, X } from 'lucide-react';
import { formatCurrency, VENEZUELA_WHATSAPP_PATTERN } from '../data.js';

const SALE_SEARCH_PAGE_SIZE = 4;

const actionCopy = {
  venta: ['Registrar venta', 'Registra los yogures vendidos, el cliente y la forma de pago.'],
  cuenta: ['Agregar cuenta por cobrar', 'Registra el saldo pendiente de un pedido de yogures.'],
  movimiento: ['Registrar movimiento', 'Registra ventas de yogures, cobros o gastos de insumos.'],
  reportes: ['Reportes del mes', 'Balance consolidado del período actual.'],
};

function SaleTicket({ products, onClose, onSubmit, notify }) {
  const [search, setSearch] = useState('');
  const [customer, setCustomer] = useState('');
  const [paid, setPaid] = useState('contado');
  const [saleItems, setSaleItems] = useState([]);
  const [productPage, setProductPage] = useState(1);
  const [priceChange, setPriceChange] = useState(null);
  const selectedQuantities = new Map(saleItems.map((item) => [item.productId, item.quantity]));
  const cartItems = saleItems
    .map((item) => {
      const product = products.find((candidate) => candidate.id === item.productId);
      return product ? { ...item, product } : null;
    })
    .filter(Boolean);
  const total = cartItems.reduce((sum, item) => sum + item.product.price * item.quantity, 0);
  const previousTotal = useRef(total);
  const priceChangeSequence = useRef(0);
  const searchTerm = search.trim().toLocaleLowerCase();
  const matchingProducts = searchTerm
    ? products
      .filter((product) => product.stock > 0 && product.name.toLocaleLowerCase().includes(searchTerm))
    : [];
  const totalProductPages = Math.ceil(matchingProducts.length / SALE_SEARCH_PAGE_SIZE);
  const visibleProducts = matchingProducts.slice(
    (productPage - 1) * SALE_SEARCH_PAGE_SIZE,
    productPage * SALE_SEARCH_PAGE_SIZE,
  );
  const [title, subtitle] = actionCopy.venta;

  useEffect(() => {
    const difference = Math.round((total - previousTotal.current) * 100) / 100;
    previousTotal.current = total;
    if (difference) {
      priceChangeSequence.current += 1;
      setPriceChange({ id: priceChangeSequence.current, amount: difference });
    }
  }, [total]);

  function addProduct(product) {
    setSaleItems((current) => {
      const currentItem = current.find((item) => item.productId === product.id);
      if (currentItem?.quantity >= product.stock) return current;
      if (currentItem) {
        return current.map((item) => (
          item.productId === product.id ? { ...item, quantity: item.quantity + 1 } : item
        ));
      }
      return [...current, { productId: product.id, quantity: 1 }];
    });
    setSearch('');
  }

  function updateQuantity(product, difference) {
    setSaleItems((current) => current.flatMap((item) => {
      if (item.productId !== product.id) return [item];
      const quantity = item.quantity + difference;
      return quantity > 0 && quantity <= product.stock ? [{ ...item, quantity }] : quantity <= 0 ? [] : [item];
    }));
  }

  function handleSubmit(event) {
    event.preventDefault();
    if (!customer.trim() || !cartItems.length || !Number.isFinite(total) || total <= 0) {
      notify('Agrega al menos un producto y el nombre del cliente.', 'error');
      return;
    }
    onSubmit('venta', {
      customer: customer.trim(),
      items: saleItems,
      paid,
      amount: total,
    });
  }

  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="modal panel sale-ticket-modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <header className="modal-heading">
          <div>
            <h2 id="modal-title">{title}</h2>
            <p>{subtitle}</p>
          </div>
          <button className="icon-button" type="button" aria-label="Cerrar modal" onClick={onClose}><X size={16} aria-hidden="true" /></button>
        </header>

        <form className="sale-ticket-form" onSubmit={handleSubmit}>
          <div className="sale-ticket">
            <div className="sale-ticket-brand">
              <strong>YOGURTMIND</strong>
              <span>DETALLE DE VENTA</span>
            </div>

            <label className="field sale-product-search">
              <span>Agregar productos</span>
              <span className="sale-search-input">
                <Search size={16} aria-hidden="true" />
                <input
                  type="search"
                  placeholder="Busca un yogurt por nombre..."
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value);
                    setProductPage(1);
                  }}
                  autoFocus
                />
              </span>
            </label>

            {searchTerm && (
              <div className="sale-product-results" aria-label="Productos disponibles">
                {matchingProducts.length ? (
                  <>
                    {visibleProducts.map((product) => (
                      <button
                        className="sale-product-option"
                        key={product.id}
                        type="button"
                        aria-label={`Agregar ${product.name}, ${formatCurrency(product.price)}`}
                        onClick={() => addProduct(product)}
                      >
                        <span className="sale-product-option-copy">
                          <strong>{product.name}</strong>
                          <small>{product.stock - (selectedQuantities.get(product.id) || 0)} disponibles</small>
                        </span>
                        <span className="sale-product-option-price">{formatCurrency(product.price)}</span>
                        <Plus size={16} aria-hidden="true" />
                      </button>
                    ))}
                    {totalProductPages > 1 && (
                      <div className="sale-product-pagination" aria-label="Paginación de productos">
                        <button
                          type="button"
                          aria-label="Productos anteriores"
                          disabled={productPage === 1}
                          onClick={() => setProductPage((current) => current - 1)}
                        >
                          <ChevronLeft size={14} aria-hidden="true" />
                          Anterior
                        </button>
                        <span>{productPage} / {totalProductPages}</span>
                        <button
                          type="button"
                          aria-label="Productos siguientes"
                          disabled={productPage === totalProductPages}
                          onClick={() => setProductPage((current) => current + 1)}
                        >
                          Siguiente
                          <ChevronRight size={14} aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </>
                ) : (
                  <p className="sale-empty-search">No hay yogures disponibles con ese nombre.</p>
                )}
              </div>
            )}

            <div className="sale-ticket-rule" />
            <div className="sale-ticket-lines" aria-label="Productos agregados al ticket">
              {cartItems.length ? cartItems.map((item) => (
                <div className="sale-ticket-line" key={item.product.id}>
                  <div className="sale-ticket-line-info">
                    <strong>{item.product.name}</strong>
                    <small>{formatCurrency(item.product.price)} c/u</small>
                  </div>
                  <div className="sale-quantity-controls">
                    <button
                      className="sale-quantity-button"
                      type="button"
                      aria-label={`Reducir cantidad de ${item.product.name}`}
                      onClick={() => updateQuantity(item.product, -1)}
                    >
                      <Minus size={13} aria-hidden="true" />
                    </button>
                    <span>{item.quantity}</span>
                    <button
                      className="sale-quantity-button"
                      type="button"
                      aria-label={`Aumentar cantidad de ${item.product.name}`}
                      disabled={item.quantity >= item.product.stock}
                      onClick={() => updateQuantity(item.product, 1)}
                    >
                      <Plus size={13} aria-hidden="true" />
                    </button>
                    <button
                      className="sale-remove-button"
                      type="button"
                      aria-label={`Quitar ${item.product.name} del ticket`}
                      onClick={() => setSaleItems((current) => current.filter((entry) => entry.productId !== item.product.id))}
                    >
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  </div>
                  <strong className="sale-ticket-line-total">{formatCurrency(item.product.price * item.quantity)}</strong>
                </div>
              )) : (
                <p className="sale-ticket-empty">Busca y agrega los yogures para armar el ticket.</p>
              )}
            </div>

            <div className="sale-ticket-rule" />
            <div className="sale-ticket-details">
              <label className="field">
                <span>Vendido a</span>
                <input
                  name="customer"
                  placeholder="Nombre del cliente"
                  value={customer}
                  onChange={(event) => setCustomer(event.target.value)}
                  maxLength={100}
                />
              </label>
              <label className="field">
                <span>Condición de pago</span>
                <select value={paid} onChange={(event) => setPaid(event.target.value)}>
                  <option value="contado">Pagado al instante</option>
                  <option value="credito">A crédito</option>
                </select>
              </label>
            </div>

            <div className="sale-ticket-total">
              <span>Total</span>
              <strong key={`total-${priceChange?.id || 0}`} className={priceChange ? 'sale-total-value sale-total-pop' : 'sale-total-value'}>
                {formatCurrency(total)}
              </strong>
              {priceChange && (
                <span
                  key={`delta-${priceChange.id}`}
                  className={`sale-price-delta ${priceChange.amount > 0 ? 'sale-price-increase' : 'sale-price-decrease'}`}
                  onAnimationEnd={() => setPriceChange(null)}
                >
                  {priceChange.amount > 0 ? '+' : '−'}{formatCurrency(Math.abs(priceChange.amount))}
                </span>
              )}
            </div>
          </div>

          <div className="modal-actions">
            <button className="button action-button action-button-deselect" type="button" onClick={onClose}>
              <X size={15} aria-hidden="true" />
              Cancelar
            </button>
            <button className="button action-button action-button-create" type="submit" disabled={!customer.trim() || !cartItems.length || total <= 0}>
              <ShoppingCart size={15} aria-hidden="true" />
              Registrar venta
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

export default function ActionModal({ action, kpis, products, onClose, onSubmit, onExport, notify }) {
  const [formValid, setFormValid] = useState(false);

  useEffect(() => {
    setFormValid(false);
    if (!action) return undefined;
    function handleKeyDown(event) {
      if (event.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [action, onClose]);

  if (!action) return null;
  if (action === 'venta') {
    return <SaleTicket products={products} onClose={onClose} onSubmit={onSubmit} notify={notify} />;
  }
  const [title, subtitle] = actionCopy[action];

  function handleFormChange(event) {
    const form = event.currentTarget.form;
    if (!form) return;
    const values = new FormData(form);
    const description = String(values.get('description') || '').trim();
    const rawAmount = String(values.get('amount') || '').trim();
    const amount = Number(rawAmount);
    const whatsapp = String(values.get('whatsapp') || '').trim();
    const validWhatsapp = action !== 'cuenta' || !whatsapp || VENEZUELA_WHATSAPP_PATTERN.test(whatsapp);
    setFormValid(Boolean(description) && Boolean(rawAmount) && Number.isFinite(amount) && amount > 0 && validWhatsapp);
  }

  function handleSubmit(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget).entries());
    const description = String(values.description || '').trim();
    const rawAmount = String(values.amount || '').trim();
    const amount = Number(rawAmount);
    const whatsapp = String(values.whatsapp || '').trim();
    if (!description || !rawAmount || !Number.isFinite(amount) || amount <= 0) {
      notify('Completa la descripción y un monto válido para continuar.', 'error');
      return;
    }
    if (action === 'cuenta' && whatsapp && !VENEZUELA_WHATSAPP_PATTERN.test(whatsapp)) {
      notify('Escribe el WhatsApp con el formato +584xxxxxxxxx.', 'error');
      return;
    }
    onSubmit(action, {
      description,
      amount,
      kind: values.kind,
      paid: values.paid,
      ...(action === 'cuenta' && { whatsapp }),
    });
  }

  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="modal panel" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <header className="modal-heading">
          <div>
            <h2 id="modal-title">{title}</h2>
            <p>{subtitle}</p>
          </div>
          <button className="icon-button" type="button" aria-label="Cerrar modal" onClick={onClose}><X size={16} aria-hidden="true" /></button>
        </header>

        {action === 'reportes' ? (
          <div className="modal-content">
            <div className="report-list">
              <div><span>Total facturado ({kpis.salesCount} ventas)</span><strong>{formatCurrency(kpis.salesAmount)}</strong></div>
              <div><span>Cobrado efectivo del mes</span><strong className="text-success">{formatCurrency(kpis.collectedAmount)}</strong></div>
              <div><span>Saldo en cuentas por cobrar</span><strong className="text-warning">{formatCurrency(kpis.receivableAmount)}</strong></div>
              <div><span>Productos con bajo stock</span><strong className="text-danger">{kpis.lowStockCount} ítems</strong></div>
            </div>
            <div className="modal-actions">
              <button className="button action-button action-button-deselect" type="button" onClick={onClose}>
                <X size={15} aria-hidden="true" />
                Cerrar
              </button>
              <button className="button action-button action-button-create" type="button" onClick={onExport}>
                <Download size={15} aria-hidden="true" />
                Descargar Excel
              </button>
            </div>
          </div>
        ) : (
          <form className="modal-content" onSubmit={handleSubmit}>
            <label className="field">
              <span>
                {action === 'movimiento'
                  ? 'Concepto del movimiento'
                  : action === 'cuenta'
                    ? 'Cliente y pedido'
                    : 'Cliente o detalle'}
              </span>
              <input
                name="description"
                placeholder={action === 'movimiento'
                  ? 'Ej. Venta de 2 yogures de fresa'
                  : action === 'cuenta'
                    ? 'Ej. Ana Pérez — Pedido de yogures a crédito'
                    : 'Ej. Distribuidora Sur — Factura #905'}
                autoFocus
                onChange={handleFormChange}
              />
            </label>
            {action === 'cuenta' && (
              <label className="field">
                <span>WhatsApp (opcional)</span>
                <input
                  name="whatsapp"
                  type="tel"
                  inputMode="tel"
                  placeholder="+584xxxxxxxxx"
                  pattern="\+584[0-9]{9}"
                  maxLength={13}
                  aria-describedby="account-whatsapp-hint"
                  onChange={handleFormChange}
                />
                <span id="account-whatsapp-hint" className="muted">Formato: +584xxxxxxxxx</span>
              </label>
            )}
            {action === 'movimiento' && (
              <label className="field">
                <span>Tipo</span>
                <select name="kind" defaultValue="ingreso" onChange={handleFormChange}>
                  <option value="ingreso">Venta / ingreso (+)</option>
                  <option value="egreso">Compra de insumos / egreso (-)</option>
                </select>
              </label>
            )}
            <label className="field">
              <span>{action === 'cuenta' ? 'Monto pendiente (Bs)' : 'Monto (Bs)'}</span>
              <input
                name="amount"
                type="number"
                step="0.01"
                min="0.01"
                placeholder="250.00"
                onWheel={(event) => event.currentTarget.blur()}
                onChange={handleFormChange}
              />
            </label>
            <div className="modal-actions">
              <button className="button action-button action-button-deselect" type="button" onClick={onClose}>
                <X size={15} aria-hidden="true" />
                Cancelar
              </button>
              <button className={`button action-button ${action === 'movimiento' ? 'action-button-info' : action === 'cuenta' ? 'action-button-warning' : 'action-button-create'}`} type="submit" disabled={!formValid}>
                {action === 'movimiento'
                  ? <ArrowLeftRight size={15} aria-hidden="true" />
                  : action === 'cuenta'
                    ? <Wallet size={15} aria-hidden="true" />
                  : <Check size={15} aria-hidden="true" />}
                {action === 'cuenta' ? 'Guardar cuenta' : action === 'movimiento' ? 'Registrar movimiento' : 'Registrar'}
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
