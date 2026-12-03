import { useEffect, useMemo, useState } from 'react';
import { CircleDollarSign, Eye, MessageCircle } from 'lucide-react';
import {
  ITEMS_PER_PAGE,
  formatCurrency,
  normalizeCustomerName,
  VENEZUELA_WHATSAPP_PATTERN,
} from '../data.js';
import Pagination from './Pagination.jsx';

const filters = ['Todos', 'Venta', 'Cuenta por cobrar', 'Movimiento'];
const customerDescriptionSeparator = /\s+[—–-]\s+/u;

function getCustomerOrderDescription(item) {
  const [descriptionCustomer, ...details] = String(item.description || '').split(customerDescriptionSeparator);
  if (
    details.length
    && normalizeCustomerName(descriptionCustomer) === normalizeCustomerName(item.customer)
  ) {
    return details.join(' — ');
  }
  return item.description || '—';
}

function TypeBadge({ type }) {
  const modifier = type === 'Venta' ? 'success' : type === 'Movimiento' ? 'info' : 'warning';
  return <span className={`badge badge-${modifier}`}>{type}</span>;
}

function MovementKindBadge({ item, animated }) {
  const kind = item.quantityChange > 0 ? 'Entrada' : 'Salida';
  const modifier = kind === 'Entrada' ? 'success' : 'danger';
  return (
    <span className={`badge badge-${modifier} ${animated ? 'movement-type-pop' : ''}`}>
      {kind}
    </span>
  );
}

function Status({ status }) {
  const modifier = {
    Completado: 'success',
    Anulada: 'danger',
    Verificado: 'info',
    Pendiente: 'warning',
    Parcial: 'warning',
    Pagada: 'success',
    Registrado: 'success',
    Egreso: 'danger',
    Alerta: 'danger',
  }[status] || 'muted';
  return <span className={`status status-${modifier}`}><i />{status}</span>;
}

function Amount({ item }) {
  const tone = item.sign === '+' ? 'amount-positive' : item.sign === '-' ? 'amount-negative' : '';
  if (item.type === 'Movimiento') {
    return <span className={`amount ${tone}`}>{item.sign}{item.quantity} u.</span>;
  }
  return <span className={`amount ${tone}`}>{item.amount === 0 ? '—' : `${item.sign}${formatCurrency(item.amount)}`}</span>;
}

export function RecordTable({
  activities,
  showType = false,
  showMovementType = false,
  hideReference = false,
  showCustomer = false,
  animatedTypeId = null,
  animatedRowId = null,
  centered = false,
  showWhatsApp = false,
  showSaleActions = false,
  showReceivableActions = false,
  onViewDetails,
  onViewReceivableDetails,
  onSendMessage,
  onRegisterPayment,
}) {
  if (!activities.length) return <p className="empty-state">No hay registros para mostrar.</p>;
  return (
    <div className="table-scroll">
      <table className={centered ? 'centered-table' : undefined}>
        <thead>
          <tr>
            {!hideReference && <th>Referencia</th>}
            {showType && <th>Tipo</th>}
            {showMovementType && <th>Tipo</th>}
            {showCustomer && <th>Cliente</th>}
            <th>{showMovementType ? 'Producto / Motivo' : showCustomer ? 'Pedido / detalle' : 'Descripción / Cliente'}</th>
            {showWhatsApp && <th>WhatsApp</th>}
            <th>Fecha</th>
            <th>Estado</th>
            <th className="align-right">{showMovementType ? 'Cantidad' : 'Monto'}</th>
            {(showSaleActions || showReceivableActions) && <th>Acción</th>}
          </tr>
        </thead>
        <tbody>
          {activities.map((item) => (
            <tr key={item.id} className={item.id === animatedRowId ? 'activity-row-pop' : undefined}>
              {!hideReference && <td className="mono muted nowrap">{item.id}</td>}
              {showType && <td className="nowrap"><TypeBadge type={item.type} /></td>}
              {showMovementType && (
                <td className="nowrap">
                  <MovementKindBadge item={item} animated={item.id === animatedTypeId} />
                </td>
              )}
              {showCustomer && <td>{item.customer || '—'}</td>}
              <td>{showCustomer ? getCustomerOrderDescription(item) : item.description}</td>
              {showWhatsApp && <td className="mono nowrap">{item.whatsapp || '—'}</td>}
              <td className="muted nowrap">{item.date}</td>
              <td><Status status={item.status} /></td>
              <td className="align-right"><Amount item={item} /></td>
              {(showSaleActions || showReceivableActions) && (
                <td>
                  {showSaleActions && (
                    <button
                      className="table-action-icon"
                      type="button"
                      aria-label={`Ver detalles de la venta ${item.id}`}
                      title="Ver detalles"
                      onClick={() => onViewDetails(item)}
                    >
                      <Eye size={16} aria-hidden="true" />
                    </button>
                  )}
                  {showReceivableActions && (
                    <>
                      <button
                        className="table-action-icon"
                        type="button"
                        aria-label={`Ver detalles de la cuenta ${item.id}`}
                        title="Ver detalles"
                        onClick={() => onViewReceivableDetails(item)}
                      >
                        <Eye size={16} aria-hidden="true" />
                      </button>
                      <button
                        className="table-action-icon"
                        type="button"
                        aria-label={`Registrar abono a la cuenta ${item.id}`}
                        title={item.amount > 0 ? 'Registrar abono' : 'La cuenta está saldada'}
                        disabled={item.amount <= 0}
                        onClick={() => onRegisterPayment(item)}
                      >
                        <CircleDollarSign size={16} aria-hidden="true" />
                      </button>
                      <button
                        className="table-action-icon"
                        type="button"
                        aria-label={`Redactar mensaje por WhatsApp a ${item.whatsapp || 'cliente sin número'}`}
                        title={item.whatsapp ? 'Redactar mensaje por WhatsApp' : 'Agrega un WhatsApp para enviar mensajes'}
                        disabled={!VENEZUELA_WHATSAPP_PATTERN.test(item.whatsapp || '')}
                        onClick={() => onSendMessage(item)}
                      >
                        <MessageCircle size={16} aria-hidden="true" />
                      </button>
                    </>
                  )}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function PaginatedRecordTable({
  activities,
  pageSize = 10,
  centered = false,
  showMovementType = false,
  hideReference = false,
  showCustomer = false,
  animatedTypeId = null,
  animatedRowId = null,
  showWhatsApp = false,
  showSaleActions = false,
  showReceivableActions = false,
  paginationLabel = 'Paginación de registros',
  onViewDetails,
  onViewReceivableDetails,
  onSendMessage,
  onRegisterPayment,
}) {
  const [page, setPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(activities.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageItems = activities.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const firstItem = activities.length ? (currentPage - 1) * pageSize + 1 : 0;
  const lastItem = Math.min(currentPage * pageSize, activities.length);

  useEffect(() => {
    setPage(1);
  }, [activities.length]);

  useEffect(() => {
    setPage((current) => Math.min(current, totalPages));
  }, [totalPages]);

  return (
    <>
      <RecordTable
        activities={pageItems}
        centered={centered}
        showMovementType={showMovementType}
        hideReference={hideReference}
        showCustomer={showCustomer}
        animatedTypeId={animatedTypeId}
        animatedRowId={animatedRowId}
        showWhatsApp={showWhatsApp}
        showSaleActions={showSaleActions}
        showReceivableActions={showReceivableActions}
        onViewDetails={onViewDetails}
        onViewReceivableDetails={onViewReceivableDetails}
        onSendMessage={onSendMessage}
        onRegisterPayment={onRegisterPayment}
      />
      <div className="table-footer">
        <p>Mostrando <strong>{firstItem}–{lastItem}</strong> de <strong>{activities.length}</strong> registros</p>
        <Pagination
          currentPage={currentPage}
          totalPages={totalPages}
          onPageChange={setPage}
          label={paginationLabel}
        />
      </div>
    </>
  );
}

export default function ActivityTable({ activities }) {
  const [filter, setFilter] = useState('Todos');
  const [page, setPage] = useState(1);
  const filtered = useMemo(
    () => filter === 'Todos' ? activities : activities.filter((item) => item.type === filter),
    [activities, filter],
  );
  const totalPages = Math.max(1, Math.ceil(filtered.length / ITEMS_PER_PAGE));
  const currentPage = Math.min(page, totalPages);
  const pageItems = filtered.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE);
  const firstItem = filtered.length ? (currentPage - 1) * ITEMS_PER_PAGE + 1 : 0;
  const lastItem = Math.min(currentPage * ITEMS_PER_PAGE, filtered.length);

  function changeFilter(nextFilter) {
    setFilter(nextFilter);
    setPage(1);
  }

  return (
    <section className="panel table-panel">
      <div className="panel-heading table-heading">
        <div>
          <h2>Actividad reciente de la semana</h2>
          <p>Registro cronológico de ventas, cuentas por cobrar y movimientos.</p>
        </div>
        <div className="filter-list" role="group" aria-label="Filtrar por tipo">
          {filters.map((item) => (
            <button
              key={item}
              type="button"
              className={`filter-button ${filter === item ? 'filter-active' : ''}`}
              aria-pressed={filter === item}
              onClick={() => changeFilter(item)}
            >
              {item === 'Todos' ? item : item === 'Venta' ? 'Ventas' : item === 'Movimiento' ? 'Movimientos' : 'Ctas. por cobrar'}
            </button>
          ))}
        </div>
      </div>
      <RecordTable activities={pageItems} showType />
      <div className="table-footer">
        <p>Mostrando <strong>{firstItem}–{lastItem}</strong> de <strong>{filtered.length}</strong> registros</p>
        <Pagination
          currentPage={currentPage}
          totalPages={totalPages}
          onPageChange={setPage}
          label="Paginación de actividad"
        />
      </div>
    </section>
  );
}
