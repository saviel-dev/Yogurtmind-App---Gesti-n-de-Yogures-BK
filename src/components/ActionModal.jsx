import { useEffect, useRef, useState } from 'react';
import { ArrowLeftRight, Check, ChevronLeft, ChevronRight, Download, Minus, Plus, Search, ShoppingCart, Trash2, Wallet, X } from 'lucide-react';
import { formatCurrency, VENEZUELA_WHATSAPP_PATTERN } from '../data.js';

const SALE_SEARCH_PAGE_SIZE = 4;

const actionCopy = {
  venta: ['Registrar venta', 'Registra los yogures vendidos, el cliente y la forma de pago.'],
  cuenta: ['Agregar cuenta por cobrar', 'Registra el saldo pendiente de un pedido de yogures.'],
  abono: ['Registrar abono', 'Registra un pago y actualiza el saldo de la cuenta seleccionada.'],
  movimiento: ['Registrar movimiento', 'Registra entradas y salidas de existencias del inventario.'],
  reportes: ['Reportes del mes', 'Balance consolidado del período actual.'],
};

function SaleTicket({ products, onClose, onSubmit, notify }) {
  const [search, setSearch] = useState('');
  const [customer, setCustomer] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [paid, setPaid] = useState('contado');
  const [saleItems, setSaleItems] = useState([]);
  const [productPage, setProductPage] = useState(1);
  const [priceChange, setPriceChange] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const submittingRef = useRef(false);
  const selectedQuantities = new Map(saleItems.map((item) => [item.productId, item.quantity]));
  const cartItems = saleItems
    .map((item) => {
      const product = products.find((candidate) => candidate.id === item.productId);
      return product ? { ...item, product } : null;
    })
    .filter(Boolean);
  const total = cartItems.reduce((sum, item) => sum + item.product.price * item.quantity, 0);
  const validWhatsapp = paid !== 'credito'
    || !whatsapp.trim()
    || VENEZUELA_WHATSAPP_PATTERN.test(whatsapp.trim());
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

  async function handleSubmit(event) {
    event.preventDefault();
    if (submittingRef.current) return;
    if (!customer.trim() || !cartItems.length || !Number.isFinite(total) || total <= 0) {
      notify('Agrega al menos un producto y el nombre del cliente.', 'error');
      return;
    }
    if (!validWhatsapp) {
      notify('Escribe el WhatsApp con el formato +584xxxxxxxxx.', 'error');
      return;
    }
    submittingRef.current = true;
    setSubmitting(true);
    setSubmitError('');
    try {
      await onSubmit('venta', {
        customer: customer.trim(),
        whatsapp: whatsapp.trim(),
        items: saleItems,
        paid,
        amount: total,
      });
    } catch (error) {
      setSubmitError(error.message || 'No se pudo registrar la venta.');
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !submitting) onClose(); }}>
      <section className="modal panel sale-ticket-modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <header className="modal-heading">
          <div>
            <h2 id="modal-title">{title}</h2>
            <p>{subtitle}</p>
          </div>
          <button className="icon-button" type="button" aria-label="Cerrar modal" onClick={onClose} disabled={submitting}><X size={16} aria-hidden="true" /></button>
        </header>

        <form className="sale-ticket-form" onSubmit={handleSubmit}>
          {submitError && <p className="form-error" role="alert">{submitError}</p>}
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
                  maxLength={120}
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
            {paid === 'credito' && (
              <label className="field">
                <span>WhatsApp para seguimiento (opcional)</span>
                <input
                  type="tel"
                  inputMode="tel"
                  placeholder="+584xxxxxxxxx"
                  value={whatsapp}
                  maxLength={13}
                  onChange={(event) => setWhatsapp(event.target.value)}
                />
              </label>
            )}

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
            <button className="button action-button action-button-deselect" type="button" onClick={onClose} disabled={submitting}>
              <X size={15} aria-hidden="true" />
              Cancelar
            </button>
            <button className="button action-button action-button-create" type="submit" disabled={submitting || !customer.trim() || !cartItems.length || total <= 0 || !validWhatsapp}>
              {submitting ? <Check size={15} aria-hidden="true" /> : <ShoppingCart size={15} aria-hidden="true" />}
              {submitting ? 'Guardando…' : 'Registrar venta'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

export default function ActionModal({
  action,
  kpis,
  products,
  receivableAccount,
  onClose,
  onSubmit,
  onExport,
  notify,
}) {
  const [formValid, setFormValid] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const submittingRef = useRef(false);

  useEffect(() => {
    setFormValid(false);
    setSubmitting(false);
    setSubmitError('');
    submittingRef.current = false;
    if (!action) return undefined;
    function handleKeyDown(event) {
      if (event.key === 'Escape' && !submittingRef.current) onClose();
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
    setSubmitError('');
    const form = event.currentTarget.form;
    if (!form) return;
    const values = new FormData(form);
    if (action === 'movimiento') {
      const productId = String(values.get('productId') || '');
      const direction = String(values.get('direction') || '');
      const rawQuantity = String(values.get('quantity') || '').trim();
      const quantity = Number(rawQuantity);
      const reason = String(values.get('reason') || '').trim();
      const product = products.find((item) => item.id === productId);
      const validQuantity = Boolean(rawQuantity) && Number.isInteger(quantity) && quantity > 0;
      const enoughStock = direction !== 'exit' || Boolean(product && quantity <= product.stock);
      setFormValid(Boolean(product) && validQuantity && enoughStock && Boolean(reason) && reason.length <= 300);
      return;
    }

    if (action === 'abono') {
      const rawAmount = String(values.get('amount') || '').trim();
      const amount = Number(rawAmount);
      const paymentMethod = String(values.get('paymentMethod') || '');
      const notes = String(values.get('notes') || '').trim();
      setFormValid(
        Boolean(receivableAccount?.id)
        && Boolean(rawAmount)
        && Number.isFinite(amount)
        && amount > 0
        && amount <= receivableAccount.amount
        && ['cash', 'transfer', 'mobile_payment', 'other'].includes(paymentMethod)
        && notes.length <= 300,
      );
      return;
    }

    const description = String(values.get('description') || '').trim();
    const rawAmount = String(values.get('amount') || '').trim();
    const amount = Number(rawAmount);
    const whatsapp = String(values.get('whatsapp') || '').trim();
    const validWhatsapp = action !== 'cuenta' || !whatsapp || VENEZUELA_WHATSAPP_PATTERN.test(whatsapp);
    setFormValid(Boolean(description) && Boolean(rawAmount) && Number.isFinite(amount) && amount > 0 && validWhatsapp);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget).entries());
    let payload;

    if (action === 'movimiento') {
      const productId = String(values.productId || '');
      const direction = String(values.direction || '');
      const rawQuantity = String(values.quantity || '').trim();
      const quantity = Number(rawQuantity);
      const reason = String(values.reason || '').trim();
      const product = products.find((item) => item.id === productId);

      if (!product || !['entry', 'exit'].includes(direction)
        || !rawQuantity || !Number.isInteger(quantity) || quantity <= 0
        || !reason || reason.length > 300) {
        notify('Selecciona el producto, tipo, cantidad y motivo válidos.', 'error');
        return;
      }
      if (direction === 'exit' && quantity > product.stock) {
        notify(`Stock insuficiente. Solo hay ${product.stock} unidades disponibles.`, 'error');
        return;
      }
      payload = { productId, direction, quantity, reason };
    } else if (action === 'abono') {
      const rawAmount = String(values.amount || '').trim();
      const amount = Number(rawAmount);
      const paymentMethod = String(values.paymentMethod || '');
      const notes = String(values.notes || '').trim();
      if (!receivableAccount?.id || !rawAmount || !Number.isFinite(amount) || amount <= 0
        || amount > receivableAccount.amount
        || !['cash', 'transfer', 'mobile_payment', 'other'].includes(paymentMethod)
        || notes.length > 300) {
        notify('Completa un monto de abono válido y una forma de pago.', 'error');
        return;
      }
      payload = {
        amount,
        paymentMethod,
        notes,
      };
    } else {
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
      payload = {
        description,
        amount,
        kind: values.kind,
        paid: values.paid,
        ...(action === 'cuenta' && { whatsapp }),
      };
    }

    setSubmitting(true);
    submittingRef.current = true;
    setSubmitError('');
    try {
      await onSubmit(action, payload);
    } catch (error) {
      setSubmitError(error.message || 'No se pudo guardar la operación.');
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !submitting) onClose(); }}>
      <section className="modal panel" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <header className="modal-heading">
          <div>
            <h2 id="modal-title">{title}</h2>
            <p>{subtitle}</p>
          </div>
          <button className="icon-button" type="button" aria-label="Cerrar modal" onClick={onClose} disabled={submitting}><X size={16} aria-hidden="true" /></button>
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
            {submitError && <p className="form-error" role="alert">{submitError}</p>}
            {action === 'abono' ? (
              <>
                <div className="receivable-confirm-summary">
                  <span>Cliente</span>
                  <strong>{receivableAccount?.customer || 'Cuenta no disponible'}</strong>
                  <span>Saldo pendiente</span>
                  <strong>{formatCurrency(receivableAccount?.amount || 0)}</strong>
                </div>
                <label className="field">
                  <span>Monto del abono (Bs)</span>
                  <input
                    name="amount"
                    type="number"
                    step="0.01"
                    min="0.01"
                    max={receivableAccount?.amount || 0}
                    placeholder="Monto"
                    onWheel={(event) => event.currentTarget.blur()}
                    onChange={handleFormChange}
                  />
                </label>
                <label className="field">
                  <span>Forma de pago</span>
                  <select name="paymentMethod" defaultValue="" onChange={handleFormChange}>
                    <option value="" disabled>Selecciona una forma de pago</option>
                    <option value="cash">Efectivo</option>
                    <option value="transfer">Transferencia</option>
                    <option value="mobile_payment">Pago móvil</option>
                    <option value="other">Otro</option>
                  </select>
                </label>
                <label className="field">
                  <span>Nota (opcional)</span>
                  <input
                    name="notes"
                    maxLength={300}
                    placeholder="Referencia del pago"
                    onChange={handleFormChange}
                  />
                </label>
              </>
            ) : action === 'movimiento' ? (
              <>
                <label className="field">
                  <span>Producto</span>
                  <select name="productId" defaultValue="" onChange={handleFormChange}>
                    <option value="" disabled>Selecciona un producto</option>
                    {products.map((product) => (
                      <option key={product.id} value={product.id}>
                        {product.name} · {product.stock} disponibles
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>Tipo de movimiento</span>
                  <select name="direction" defaultValue="" onChange={handleFormChange}>
                    <option value="" disabled>Selecciona entrada o salida</option>
                    <option value="entry">Entrada de inventario</option>
                    <option value="exit">Salida de inventario</option>
                  </select>
                </label>
                <label className="field">
                  <span>Cantidad (unidades)</span>
                  <input
                    name="quantity"
                    type="number"
                    min="1"
                    step="1"
                    placeholder="Cantidad de unidades"
                    onWheel={(event) => event.currentTarget.blur()}
                    onChange={handleFormChange}
                  />
                </label>
                <label className="field">
                  <span>Motivo</span>
                  <input
                    name="reason"
                    placeholder="Motivo del ajuste"
                    maxLength={300}
                    onChange={handleFormChange}
                  />
                </label>
              </>
            ) : (
              <>
                <label className="field">
                  <span>{action === 'cuenta' ? 'Cliente y pedido' : 'Cliente o detalle'}</span>
                  <input
                    name="description"
                    placeholder={action === 'cuenta'
                      ? 'Nombre del cliente y detalle de la cuenta'
                      : 'Nombre del cliente o detalle de la venta'}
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
                <label className="field">
                  <span>Monto pendiente (Bs)</span>
                  <input
                    name="amount"
                    type="number"
                    step="0.01"
                    min="0.01"
                    placeholder="Monto"
                    onWheel={(event) => event.currentTarget.blur()}
                    onChange={handleFormChange}
                  />
                </label>
              </>
            )}
            <div className="modal-actions">
              <button className="button action-button action-button-deselect" type="button" onClick={onClose} disabled={submitting}>
                <X size={15} aria-hidden="true" />
                Cancelar
              </button>
              <button className={`button action-button ${action === 'movimiento' ? 'action-button-info' : action === 'cuenta' || action === 'abono' ? 'action-button-warning' : 'action-button-create'}`} type="submit" disabled={!formValid || submitting}>
                {action === 'movimiento'
                  ? <ArrowLeftRight size={15} aria-hidden="true" />
                  : action === 'cuenta' || action === 'abono'
                    ? <Wallet size={15} aria-hidden="true" />
                  : <Check size={15} aria-hidden="true" />}
                {submitting
                  ? 'Guardando…'
                  : action === 'cuenta'
                    ? 'Guardar cuenta'
                    : action === 'abono'
                      ? 'Registrar abono'
                      : action === 'movimiento'
                        ? 'Registrar movimiento'
                        : 'Registrar'}
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
