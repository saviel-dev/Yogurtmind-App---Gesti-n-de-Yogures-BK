import { useEffect, useState } from 'react';
import { ListChecks, ListX, Pencil, Plus, Save, Trash2, X } from 'lucide-react';
import { formatCurrency, getActiveCurrencySymbol } from '../data.js';
import Pagination from './Pagination.jsx';
import StateCard from './StateCard.jsx';

const PAGE_SIZE = 10;

function ProductForm({ product, onClose, onSave }) {
  const [values, setValues] = useState({
    name: product?.name ?? '',
    stock: product ? String(product.stock) : '',
    price: product ? String(product.price) : '',
  });
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const stock = Number(values.stock);
  const price = Number(values.price);
  const canSave = values.name.trim() !== ''
    && values.stock !== ''
    && Number.isInteger(stock)
    && stock >= 0
    && values.price !== ''
    && Number.isFinite(price)
    && price >= 0;

  async function handleSubmit(event) {
    event.preventDefault();
    if (!canSave) return;
    setSaving(true);
    setSaveError('');
    try {
      await onSave({
        name: values.name.trim(),
        stock,
        price,
      });
    } catch (error) {
      setSaveError(error.message || 'No se pudo guardar el producto.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="modal panel" role="dialog" aria-modal="true" aria-labelledby="product-modal-title">
        <header className="modal-heading">
          <div>
            <h2 id="product-modal-title">{product ? 'Editar producto' : 'Crear producto'}</h2>
            <p>{product ? `ID ${product.id} · Actualiza los datos del artículo.` : 'Completa los datos para agregar un artículo al inventario.'}</p>
          </div>
          <button className="icon-button" type="button" aria-label="Cerrar formulario" onClick={onClose}><X size={16} aria-hidden="true" /></button>
        </header>
        <form className="modal-content" onSubmit={handleSubmit}>
          {saveError && <p className="form-error" role="alert">{saveError}</p>}
          <label className="field">
            <span>Producto</span>
            <input
              name="name"
              placeholder="Nombre del producto"
              maxLength={100}
              value={values.name}
              onChange={(event) => setValues((current) => ({ ...current, name: event.target.value }))}
              autoFocus
            />
          </label>
          <label className="field">
            <span>Stock (unidades)</span>
            <input
              name="stock"
              type="number"
              min="0"
              step="1"
              placeholder="Cantidad de unidades"
              value={values.stock}
              onChange={(event) => setValues((current) => ({ ...current, stock: event.target.value }))}
              onWheel={(event) => event.currentTarget.blur()}
            />
          </label>
          <label className="field">
            <span>Precio (Bs)</span>
            <input
              name="price"
              type="number"
              min="0"
              step="0.01"
              placeholder="Precio unitario"
              value={values.price}
              onChange={(event) => setValues((current) => ({ ...current, price: event.target.value }))}
              onWheel={(event) => event.currentTarget.blur()}
            />
          </label>
          <div className="modal-actions">
            <button className="button action-button action-button-deselect" type="button" onClick={onClose}>
              <X size={15} aria-hidden="true" />
              Cancelar
            </button>
            <button className={`button action-button ${product ? 'action-button-edit' : 'action-button-create'}`} type="submit" disabled={!canSave || saving}>
              {product ? <Save size={15} aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}
              {saving ? 'Guardando…' : product ? 'Guardar cambios' : 'Crear producto'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

function DeleteConfirmation({ count, onClose, onConfirm }) {
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  async function handleConfirm() {
    setDeleting(true);
    setDeleteError('');
    try {
      await onConfirm();
    } catch (error) {
      setDeleteError(error.message || 'No se pudieron eliminar los productos.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="modal panel" role="dialog" aria-modal="true" aria-labelledby="delete-product-title">
        <header className="modal-heading">
          <div>
            <h2 id="delete-product-title">Eliminar artículos</h2>
            <p>Esta acción eliminará {count} {count === 1 ? 'artículo seleccionado' : 'artículos seleccionados'} del inventario.</p>
          </div>
          <button className="icon-button" type="button" aria-label="Cerrar confirmación" onClick={onClose}><X size={16} aria-hidden="true" /></button>
        </header>
        <div className="modal-content">
          {deleteError && <p className="form-error" role="alert">{deleteError}</p>}
          <div className="modal-actions">
            <button className="button action-button action-button-deselect" type="button" onClick={onClose} disabled={deleting}>
              <X size={15} aria-hidden="true" />
              Cancelar
            </button>
            <button className="button action-button action-button-delete" type="button" onClick={handleConfirm} disabled={deleting}>
              <Trash2 size={16} aria-hidden="true" />
              {deleting ? 'Eliminando…' : 'Eliminar'}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

export default function InventoryPage({ products, loading, loadError, onCreate, onUpdate, onDelete }) {
  const [selectedIds, setSelectedIds] = useState([]);
  const [page, setPage] = useState(1);
  const [formProduct, setFormProduct] = useState(undefined);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [recentlyCreatedId, setRecentlyCreatedId] = useState(null);

  const totalPages = Math.max(1, Math.ceil(products.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageProducts = products.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const selectedProducts = products.filter((product) => selectedIds.includes(product.id));
  const allSelected = products.length > 0 && selectedProducts.length === products.length;
  const totalUnits = products.reduce((sum, product) => sum + product.stock, 0);
  const lowStockCount = products.filter((product) => product.stock < 10).length;
  const totalValue = products.reduce((sum, product) => sum + product.stock * product.price, 0);
  const firstItem = products.length ? (currentPage - 1) * PAGE_SIZE + 1 : 0;
  const lastItem = Math.min(currentPage * PAGE_SIZE, products.length);

  useEffect(() => {
    setPage((current) => Math.min(current, totalPages));
  }, [totalPages]);

  useEffect(() => {
    if (!formProduct && !confirmDelete) return undefined;
    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setFormProduct(undefined);
        setConfirmDelete(false);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [formProduct, confirmDelete]);

  function toggleProduct(id) {
    setSelectedIds((current) => (
      current.includes(id) ? current.filter((selectedId) => selectedId !== id) : [...current, id]
    ));
  }

  function toggleAll() {
    setSelectedIds(allSelected ? [] : products.map((product) => product.id));
  }

  async function saveProduct(values) {
    if (formProduct) {
      await onUpdate(formProduct.id, values);
    } else {
      const createdProduct = await onCreate(values);
      setRecentlyCreatedId(createdProduct.id);
      setPage(1);
    }
    setFormProduct(undefined);
  }

  async function deleteSelected() {
    await onDelete(selectedProducts.map((product) => product.id));
    setSelectedIds([]);
    setConfirmDelete(false);
  }

  return (
    <div className="page-content inventory-content">
      {loadError && <p className="form-error" role="alert">{loadError}</p>}
      <div className="inventory-toolbar">
        <div className="inventory-actions">
          <button className="button action-button action-button-create" type="button" onClick={() => setFormProduct(null)} disabled={loading || Boolean(loadError)}>
            <Plus size={16} aria-hidden="true" />
            Crear
          </button>
          <button className="button action-button action-button-edit" type="button" disabled={loading || Boolean(loadError) || selectedProducts.length !== 1} onClick={() => setFormProduct(selectedProducts[0])}>
            <Pencil size={15} aria-hidden="true" />
            Editar
          </button>
          <button className="button action-button action-button-delete" type="button" disabled={loading || Boolean(loadError) || selectedProducts.length === 0} onClick={() => setConfirmDelete(true)}>
            <Trash2 size={16} aria-hidden="true" />
            Eliminar
          </button>
        </div>
        <button
          className={`button action-button ${allSelected ? 'action-button-deselect' : 'action-button-select'}`}
          type="button"
          disabled={products.length === 0}
          onClick={toggleAll}
        >
          {allSelected ? <ListX size={16} aria-hidden="true" /> : <ListChecks size={16} aria-hidden="true" />}
          {allSelected ? 'Desmarcar todos' : 'Marcar todos'}
        </button>
      </div>

      <section className="kpi-grid" aria-label="Estados del inventario">
        <StateCard label="Productos registrados" value={products.length} detail="Artículos en inventario" tone="success" icon="▦" />
        <StateCard label="Unidades disponibles" value={totalUnits} detail="Existencias totales" tone="info" icon="▤" />
        <StateCard label="Stock bajo" value={lowStockCount} detail="Menos de 10 unidades" tone="warning" icon="△" />
        <StateCard label="Valor del inventario" value={formatCurrency(totalValue)} detail="Stock × precio unitario" tone="danger" icon={getActiveCurrencySymbol()} />
      </section>

      <section className="panel table-panel">
        <div className="table-scroll">
          <table className="inventory-table">
            <thead>
              <tr>
                <th className="select-column">
                  <input
                    type="checkbox"
                    aria-label={allSelected ? 'Desmarcar todos los artículos' : 'Marcar todos los artículos'}
                    checked={allSelected}
                    onChange={toggleAll}
                    disabled={products.length === 0}
                  />
                </th>
                <th>ID</th>
                <th>Producto</th>
                <th>Stock</th>
                <th className="align-right">Precio</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td className="empty-table-cell" colSpan="5">Cargando inventario…</td></tr>
              ) : pageProducts.length ? pageProducts.map((product) => (
                <tr
                  key={product.id}
                  className={recentlyCreatedId === product.id ? 'inventory-row-pop' : undefined}
                  onAnimationEnd={() => {
                    if (recentlyCreatedId === product.id) setRecentlyCreatedId(null);
                  }}
                >
                  <td className="select-column">
                    <input
                      type="checkbox"
                      aria-label={`Seleccionar ${product.name}`}
                      checked={selectedIds.includes(product.id)}
                      onChange={() => toggleProduct(product.id)}
                    />
                  </td>
                  <td className="mono muted">{product.id}</td>
                  <td>{product.name}</td>
                  <td><span className={`badge ${product.stock < 10 ? 'badge-danger' : 'badge-success'}`}>{product.stock} u.</span></td>
                  <td className="align-right amount">{formatCurrency(product.price)}</td>
                </tr>
              )) : (
                <tr><td className="empty-table-cell" colSpan="5">{loadError || 'No hay artículos. Usa «Crear» para agregar el primero.'}</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="table-footer">
          <p>Mostrando <strong>{firstItem}–{lastItem}</strong> de <strong>{products.length}</strong> productos</p>
          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            onPageChange={setPage}
            label="Paginación del inventario"
          />
        </div>
      </section>

      {formProduct !== undefined && (
        <ProductForm
          product={formProduct}
          onClose={() => setFormProduct(undefined)}
          onSave={saveProduct}
        />
      )}
      {confirmDelete && (
        <DeleteConfirmation
          count={selectedProducts.length}
          onClose={() => setConfirmDelete(false)}
          onConfirm={deleteSelected}
        />
      )}
    </div>
  );
}
