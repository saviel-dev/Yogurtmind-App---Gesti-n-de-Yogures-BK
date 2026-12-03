import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftRight, Building2, Download, FileSpreadsheet, ImagePlus, KeyRound, Mail, Save, ShoppingCart, Smartphone, Trash2, UserRound, Wallet } from 'lucide-react';
import { formatCurrency, getActiveCurrencySymbol, getMonthlySalesData } from '../data.js';
import ActivityTable, { PaginatedRecordTable, RecordTable } from './ActivityTable.jsx';
import InventoryPage from './InventoryPage.jsx';
import PasswordChangeModal from './PasswordChangeModal.jsx';
import SaleDetailsModal from './SaleDetailsModal.jsx';
import ReceivableDetailsModal from './ReceivableDetailsModal.jsx';
import WhatsAppMessageModal from './WhatsAppMessageModal.jsx';
import KpiCard from './StateCard.jsx';

const quickActions = [
  { id: 'venta', icon: '＋', title: 'Nueva venta', description: 'Registrar pedido de yogures', tone: 'success' },
  { id: 'cuenta', icon: '♙', title: 'Agregar cuenta', description: 'Nueva cuenta por cobrar', tone: 'warning' },
  { id: 'movimiento', icon: '↔', title: 'Hacer un movimiento', description: 'Entrada o salida de inventario', tone: 'info' },
  { id: 'reportes', icon: '▥', title: 'Reportes del mes', description: 'Resumen y exportación', tone: 'purple' },
];

const sectionTitles = {
  movimientos: ['Productos · Movimientos', 'Controla entradas y salidas de existencias por producto.'],
  ventas: ['Ventas', 'Controla las ventas de yogures, clientes y pagos del negocio.'],
  cuentas: ['Cuentas por cobrar', 'Da seguimiento a los pedidos de yogures pendientes de pago.'],
  reportes: ['Reportes del mes', 'Resumen general y exportación completa de datos en Excel.'],
  ajustes: ['Ajustes', 'Preferencias de cuenta y parámetros del sistema.'],
};

const sectionFilters = {
  movimientos: 'Movimiento',
  ventas: 'Venta',
  cuentas: 'Cuenta por cobrar',
};

const sectionActions = {
  movimientos: ['movimiento', 'Hacer un movimiento'],
  ventas: ['venta', 'Nueva venta'],
  cuentas: ['cuenta', 'Agregar cuenta'],
};

function PageHeading({ title, description, children }) {
  return (
    <div className="page-heading">
      <div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {children}
    </div>
  );
}

function Overview({ kpis, activities, onQuickAction }) {
  const collectedPercent = kpis.salesAmount > 0
    ? Math.min(100, (kpis.collectedAmount / kpis.salesAmount) * 100)
    : 0;
  const month = new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric' }).format(new Date());

  return (
    <div className="page-content">
      <PageHeading
        title="Resumen general"
        description="Indicadores clave del mes y control de actividad semanal."
      >
        <span className="period-chip"><span aria-hidden="true">▦</span>{month}</span>
      </PageHeading>

      <section className="kpi-grid" aria-label="Indicadores de estado">
        <KpiCard label="Ctas. por cobrar" value={formatCurrency(kpis.receivableAmount)} detail={`${kpis.receivableCount} pendientes · cartera activa`} tone="warning" icon="▤" />
        <KpiCard label="Ventas hechas en el mes" value={kpis.salesCount} detail={`${formatCurrency(kpis.salesAmount)} facturado`} tone="success" icon="▱" />
        <KpiCard label="Cobrado del mes" value={formatCurrency(kpis.collectedAmount)} detail={`${collectedPercent.toFixed(1)}% cobrado · efectivo`} tone="info" icon={getActiveCurrencySymbol()} />
        <KpiCard label="Bajo stock" value={`${kpis.lowStockCount} ítems`} detail="Requiere reposición" tone="danger" icon="△" />
      </section>

      <section className="quick-section">
        <div className="section-title-row">
          <div>
            <h2>Acceso rápido</h2>
            <p>Acciones frecuentes</p>
          </div>
        </div>
        <div className="quick-grid">
          {quickActions.map((action) => (
            <button key={action.id} className="panel quick-action" type="button" onClick={() => onQuickAction(action.id)}>
              <span className={`quick-icon quick-icon-${action.tone}`} aria-hidden="true">{action.icon}</span>
              <span className="quick-copy"><strong>{action.title}</strong><small>{action.description}</small></span>
              <span className="quick-arrow" aria-hidden="true">›</span>
            </button>
          ))}
        </div>
      </section>

      <ActivityTable activities={activities} />
    </div>
  );
}

function ReceivablesSummary({ kpis, activities }) {
  const creditSales = activities.filter(
    (item) => item.type === 'Venta' && item.paid === 'credito' && item.status !== 'Anulada',
  );
  const creditSaleIds = new Set(creditSales.map((sale) => sale.id));
  const creditSalesBalance = activities
    .filter((item) => item.type === 'Cuenta por cobrar' && creditSaleIds.has(item.saleId))
    .reduce((total, item) => total + item.amount, 0);
  const averageBalance = kpis.receivableCount > 0
    ? kpis.receivableAmount / kpis.receivableCount
    : 0;

  return (
    <section className="kpi-grid" aria-label="Resumen de cuentas por cobrar">
      <KpiCard
        label="Saldo pendiente"
        value={formatCurrency(kpis.receivableAmount)}
        detail="Cartera total por cobrar"
        tone="warning"
        icon={getActiveCurrencySymbol()}
      />
      <KpiCard
        label="Pendientes de pago"
        value={kpis.receivableCount}
        detail="Cuentas y ventas a crédito"
        tone="info"
        icon="◷"
      />
      <KpiCard
        label="Ventas a crédito"
        value={creditSales.length}
        detail={`${formatCurrency(creditSalesBalance)} por cobrar`}
        tone="danger"
        icon="▤"
      />
      <KpiCard
        label="Promedio pendiente"
        value={formatCurrency(averageBalance)}
        detail="Saldo medio por operación"
        tone="success"
        icon="≈"
      />
    </section>
  );
}

function ActivitySection({
  section,
  activities,
  movementRecords,
  inventoryLoading,
  inventoryError,
  movementLoading,
  movementError,
  commercialLoading,
  commercialError,
  receivablePayments,
  kpis,
  onQuickAction,
  onRegisterPayment,
  recentMovementId,
  recentSaleId,
  recentReceivableId,
  notify,
}) {
  const [selectedSale, setSelectedSale] = useState(null);
  const [selectedReceivable, setSelectedReceivable] = useState(null);
  const [selectedReceivableDetails, setSelectedReceivableDetails] = useState(null);
  const [action, label] = sectionActions[section];
  const isMovements = section === 'movimientos';
  const isSales = section === 'ventas';
  const isReceivables = section === 'cuentas';
  const filtered = useMemo(
    () => isMovements
      ? movementRecords
      : activities.filter((item) => item.type === sectionFilters[section]),
    [activities, isMovements, movementRecords, section],
  );

  return (
    <>
      <div className="page-content">
        <PageHeading title={sectionTitles[section][0]} description={sectionTitles[section][1]}>
          {isMovements ? (
            <button
              className="button movement-create-button"
              type="button"
              onClick={() => onQuickAction(action)}
              disabled={inventoryLoading || movementLoading || Boolean(movementError)}
            >
              <ArrowLeftRight size={16} aria-hidden="true" />
              Registrar movimiento
            </button>
          ) : isSales ? (
            <button
              className="button action-button action-button-create sales-create-button"
              type="button"
              onClick={() => onQuickAction(action)}
              disabled={inventoryLoading || Boolean(inventoryError) || commercialLoading || Boolean(commercialError)}
            >
              <ShoppingCart size={16} aria-hidden="true" />
              Registrar venta
            </button>
          ) : isReceivables ? (
            <button
              className="button action-button action-button-warning accounts-create-button"
              type="button"
              onClick={() => onQuickAction(action)}
              disabled={commercialLoading || Boolean(commercialError)}
            >
              <Wallet size={16} aria-hidden="true" />
              Agregar cuenta
            </button>
          ) : (
            <button className="button button-primary" type="button" onClick={() => onQuickAction(action)}>＋ {label}</button>
          )}
        </PageHeading>
        {isReceivables && !commercialLoading && !commercialError && (
          <ReceivablesSummary kpis={kpis} activities={activities} />
        )}
        <section className="panel table-panel">
          <div className="panel-heading">
            <h2>
              {isMovements ? 'Movimientos del negocio' : isSales ? 'Ventas del negocio' : isReceivables ? 'Cartera de clientes' : sectionTitles[section][0]}
            </h2>
            <p>
              {isMovements && movementLoading || !isMovements && commercialLoading
                ? 'Cargando…'
                : `${filtered.length} registros`}
            </p>
          </div>
          {isMovements && movementError ? (
            <p className="form-error" role="alert">{movementError}</p>
          ) : isMovements && movementLoading ? (
            <p className="empty-state">Cargando movimientos…</p>
          ) : !isMovements && commercialError ? (
            <p className="form-error" role="alert">{commercialError}</p>
          ) : !isMovements && commercialLoading ? (
            <p className="empty-state">Cargando ventas y cuentas…</p>
          ) : isMovements || isSales || isReceivables ? (
            <PaginatedRecordTable
              activities={filtered}
              pageSize={10}
              centered
              showMovementType={isMovements}
              hideReference={isReceivables}
              showCustomer={isReceivables}
              showWhatsApp={isReceivables}
              showReceivableActions={isReceivables}
              paginationLabel={
                isMovements ? 'Paginación de movimientos'
                  : isSales ? 'Paginación de ventas'
                    : 'Paginación de cuentas por cobrar'
              }
              animatedTypeId={isMovements ? recentMovementId : null}
              animatedRowId={isSales ? recentSaleId : isReceivables ? recentReceivableId : null}
              showSaleActions={isSales}
              onSendMessage={setSelectedReceivable}
              onViewDetails={setSelectedSale}
              onViewReceivableDetails={(account) => setSelectedReceivableDetails({
                ...account,
                payments: receivablePayments.filter((payment) => payment.receivable_id === account.id),
              })}
              onRegisterPayment={onRegisterPayment}
            />
          ) : (
            <RecordTable activities={filtered} />
          )}
        </section>
      </div>
      {selectedSale && (
        <SaleDetailsModal sale={selectedSale} onClose={() => setSelectedSale(null)} notify={notify} />
      )}
      {selectedReceivable && (
        <WhatsAppMessageModal
          account={selectedReceivable}
          onClose={() => setSelectedReceivable(null)}
        />
      )}
      {selectedReceivableDetails && (
        <ReceivableDetailsModal
          account={selectedReceivableDetails}
          onClose={() => setSelectedReceivableDetails(null)}
        />
      )}
    </>
  );
}

function MonthlySalesLineChart({ activities, today }) {
  const dailySales = getMonthlySalesData(activities, today);
  const monthTotal = dailySales.reduce((total, day) => total + day.amount, 0);
  const maxValue = Math.max(...dailySales.map((day) => day.amount), 0);
  const magnitude = maxValue > 0 ? 10 ** Math.floor(Math.log10(maxValue)) : 1000;
  const normalizedMax = maxValue / magnitude;
  const axisMax = maxValue > 0
    ? (normalizedMax <= 1 ? 1 : normalizedMax <= 2 ? 2 : normalizedMax <= 5 ? 5 : 10) * magnitude
    : 1000;
  const chart = { width: 900, height: 280, left: 82, right: 884, top: 20, bottom: 230 };
  const chartWidth = chart.right - chart.left;
  const chartHeight = chart.bottom - chart.top;
  const points = dailySales.map((value, index) => ({
    day: index + 1,
    value: value.amount,
    x: chart.left + (index / Math.max(dailySales.length - 1, 1)) * chartWidth,
    y: chart.bottom - (value.amount / axisMax) * chartHeight,
  }));
  const linePath = points.map((point, index) => (
    `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`
  )).join(' ');
  const areaPath = points.length
    ? `${linePath} L ${points[points.length - 1].x} ${chart.bottom} L ${points[0].x} ${chart.bottom} Z`
    : '';
  const labelInterval = Math.max(1, Math.ceil(dailySales.length / 7));
  const compactCurrency = new Intl.NumberFormat('es-VE', { notation: 'compact', maximumFractionDigits: 1 });
  const month = new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric' }).format(today);

  return (
    <section className="panel report-chart" aria-labelledby="monthly-sales-title">
      <header className="report-chart-header">
        <div>
          <h2 id="monthly-sales-title">Ventas diarias del mes</h2>
          <p>Facturación registrada en {month} según las transacciones disponibles.</p>
        </div>
        <div className="report-chart-total">
          <span>Total registrado</span>
          <strong>{formatCurrency(monthTotal)}</strong>
        </div>
      </header>
      <div className="report-chart-viewport">
        <svg
          className="report-line-chart"
          viewBox={`0 0 ${chart.width} ${chart.height}`}
          role="img"
          aria-label={`Ventas registradas por día durante ${month}. Total: ${formatCurrency(monthTotal)}.`}
        >
          <defs>
            <linearGradient id="sales-area-gradient" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="var(--brand)" stopOpacity=".22" />
              <stop offset="100%" stopColor="var(--brand)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0, 1, 2, 3, 4].map((step) => {
            const value = (axisMax / 4) * step;
            const y = chart.bottom - (value / axisMax) * chartHeight;
            return (
              <g key={step}>
                <line className="report-chart-gridline" x1={chart.left} x2={chart.right} y1={y} y2={y} />
                <text className="report-chart-axis-label" x={chart.left - 12} y={y + 4} textAnchor="end">
                  {getActiveCurrencySymbol()} {compactCurrency.format(value)}
                </text>
              </g>
            );
          })}
          <path className="report-chart-area" d={areaPath} />
          <path className="report-chart-line" d={linePath} />
          {points.map((point) => (
            <g key={point.day}>
              <circle className="report-chart-point" cx={point.x} cy={point.y} r="3.5">
                <title>{`Día ${point.day}: ${formatCurrency(point.value)}`}</title>
              </circle>
              {(point.day === 1 || point.day === dailySales.length || point.day % labelInterval === 0) && (
                <text className="report-chart-axis-label report-chart-day-label" x={point.x} y={chart.bottom + 24} textAnchor="middle">
                  {point.day}
                </text>
              )}
            </g>
          ))}
        </svg>
      </div>
    </section>
  );
}

function ReportsPage({ kpis, activities, onExport }) {
  const today = new Date();

  return (
    <div className="page-content">
      <PageHeading title={sectionTitles.reportes[0]} description={sectionTitles.reportes[1]}>
        <button className="button button-primary" type="button" onClick={onExport}>
          <FileSpreadsheet size={16} aria-hidden="true" />
          Exportar Excel
        </button>
      </PageHeading>
      <section className="report-grid">
        <KpiCard label={`Facturado total (${kpis.salesCount} ventas)`} value={formatCurrency(kpis.salesAmount)} tone="success" icon="▱" />
        <KpiCard label="Cobrado efectivo" value={formatCurrency(kpis.collectedAmount)} tone="info" icon={getActiveCurrencySymbol()} />
        <KpiCard label="Cuentas por cobrar" value={formatCurrency(kpis.receivableAmount)} tone="warning" icon="▤" />
        <KpiCard label="Alertas de inventario" value={`${kpis.lowStockCount} ítems`} tone="danger" icon="△" />
      </section>
      <MonthlySalesLineChart activities={activities} today={today} />
    </div>
  );
}

function SettingsPage({
  email,
  fullName,
  settings,
  onSaveSettings,
  canInstallApp,
  isAppInstalled,
  onInstallApp,
  notify,
}) {
  const [draft, setDraft] = useState(settings);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const logoInput = useRef(null);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  function updateDraft(key, value) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  function handleLogoSelection(event) {
    const [file] = event.target.files || [];
    event.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      notify('Selecciona un archivo de imagen válido.', 'error');
      return;
    }
    if (file.size > 1024 * 1024) {
      notify('El logo debe pesar 1 MB o menos.', 'error');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        notify('No se pudo leer el archivo del logo.', 'error');
        return;
      }
      updateDraft('logoData', reader.result);
    };
    reader.onerror = () => notify('No se pudo leer el archivo del logo.', 'error');
    reader.readAsDataURL(file);
  }

  function handleSubmit(event) {
    event.preventDefault();
    if (!draft.businessName.trim() || draft.businessDescription.length > 500) {
      notify('Escribe el nombre del negocio y revisa que la descripción no exceda 500 caracteres.', 'error');
      return;
    }
    onSaveSettings(draft);
  }

  return (
    <>
      <div className="page-content">
        <PageHeading title={sectionTitles.ajustes[0]} description={sectionTitles.ajustes[1]} />
        <section className="panel settings-card">
          <header className="settings-card-heading">
            <span className="settings-card-icon"><Building2 size={18} aria-hidden="true" /></span>
            <div>
              <h2>Identidad del negocio</h2>
              <p>Personaliza el logo, el nombre, la descripción y la moneda.</p>
            </div>
          </header>
          <form className="settings-business-form" onSubmit={handleSubmit}>
            <div className="settings-logo-row">
              <img
                className="settings-logo-preview"
                src={draft.logoData || '/images/logo.png'}
                alt={`Logo de ${draft.businessName || 'tu negocio'}`}
              />
              <div className="settings-logo-actions">
                <strong>Logo del negocio</strong>
                <small>Imagen JPG, PNG o WebP · máximo 1 MB</small>
                <div className="settings-inline-actions">
                  <button className="button button-secondary" type="button" onClick={() => logoInput.current?.click()}>
                    <ImagePlus size={15} aria-hidden="true" />
                    Cambiar logo
                  </button>
                  {draft.logoData && (
                    <button className="button button-secondary" type="button" onClick={() => updateDraft('logoData', '')}>
                      <Trash2 size={14} aria-hidden="true" />
                      Restaurar original
                    </button>
                  )}
                  <input
                    ref={logoInput}
                    className="settings-file-input"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleLogoSelection}
                  />
                </div>
              </div>
            </div>

            <div className="settings-fields-grid">
              <label className="field">
                <span>Nombre del negocio</span>
                <input
                  value={draft.businessName}
                  maxLength={80}
                  onChange={(event) => updateDraft('businessName', event.target.value)}
                />
              </label>
              <label className="field">
                <span>Simbología de moneda</span>
                <select
                  value={draft.currencySymbol}
                  onChange={(event) => updateDraft('currencySymbol', event.target.value)}
                >
                  <option value="Bs">Bs · Bolívares</option>
                  <option value="$">$ · Dólares</option>
                </select>
              </label>
            </div>

            <label className="field">
              <span>Descripción del negocio</span>
              <textarea
                value={draft.businessDescription}
                maxLength={500}
                onChange={(event) => updateDraft('businessDescription', event.target.value)}
              />
              <small className="settings-character-count">{draft.businessDescription.length}/500 caracteres</small>
            </label>

            <div className="settings-form-footer">
              <span className="muted">Los cambios se guardan en este navegador.</span>
              <button
                className="button button-primary"
                type="submit"
                disabled={!draft.businessName.trim() || draft.businessDescription.length > 500}
              >
                <Save size={15} aria-hidden="true" />
                Guardar cambios
              </button>
            </div>
          </form>
        </section>

        <section className="panel settings-card">
          <header className="settings-card-heading">
            <span className="settings-card-icon"><Smartphone size={18} aria-hidden="true" /></span>
            <div>
              <h2>Instalar como aplicación</h2>
              <p>Agrega Yogurtmind a tu dispositivo para abrirla desde la pantalla de inicio.</p>
            </div>
          </header>
          <div className="settings-form-footer">
            <span className="muted">
              {isAppInstalled
                ? 'La aplicación ya está instalada.'
                : canInstallApp
                  ? 'La instalación está disponible en este navegador.'
                  : 'También puedes instalarla desde el menú del navegador.'}
            </span>
            <button
              className="button button-primary"
              type="button"
              onClick={onInstallApp}
              disabled={isAppInstalled}
            >
              <Download size={15} aria-hidden="true" />
              {isAppInstalled ? 'Aplicación instalada' : canInstallApp ? 'Instalar aplicación' : 'Cómo instalar'}
            </button>
          </div>
        </section>

        <section className="panel settings-card">
          <header className="settings-card-heading">
            <span className="settings-card-icon"><UserRound size={18} aria-hidden="true" /></span>
            <div>
              <h2>Perfil actual</h2>
              <p>Información de la cuenta activa.</p>
            </div>
          </header>
          <div className="settings-profile-list">
            <div className="settings-profile-row">
              <span className="settings-profile-icon"><UserRound size={16} aria-hidden="true" /></span>
              <div><small>Nombre completo</small><strong>{fullName || 'Sin nombre configurado'}</strong></div>
            </div>
            <div className="settings-profile-row">
              <span className="settings-profile-icon"><Mail size={16} aria-hidden="true" /></span>
              <div><small>Correo electrónico</small><strong>{email}</strong></div>
            </div>
            <div className="settings-profile-row settings-password-row">
              <span className="settings-profile-icon"><KeyRound size={16} aria-hidden="true" /></span>
              <div><small>Clave</small><strong aria-label="Clave oculta">••••••••••••</strong></div>
              <button className="button button-secondary" type="button" onClick={() => setPasswordModalOpen(true)}>
                Cambiar clave
              </button>
            </div>
          </div>
        </section>
      </div>
      {passwordModalOpen && (
        <PasswordChangeModal
          onClose={() => setPasswordModalOpen(false)}
          notify={notify}
        />
      )}
    </>
  );
}

export default function Dashboard({
  section,
  email,
  fullName,
  businessSettings,
  onSaveBusinessSettings,
  canInstallApp,
  isAppInstalled,
  onInstallApp,
  kpis,
  activities,
  recentMovementId,
  recentSaleId,
  recentReceivableId,
  inventoryProducts,
  inventoryLoading,
  inventoryError,
  movementRecords,
  movementLoading,
  movementError,
  commercialLoading,
  commercialError,
  receivablePayments,
  onQuickAction,
  onRegisterPayment,
  notify,
  onExport,
  onCreateProduct,
  onUpdateProduct,
  onDeleteProducts,
}) {
  if (section === 'inicio') {
    return <Overview kpis={kpis} activities={activities} onQuickAction={onQuickAction} />;
  }
  if (section === 'inventario') {
    return (
      <InventoryPage
        products={inventoryProducts}
        loading={inventoryLoading}
        loadError={inventoryError}
        onCreate={onCreateProduct}
        onUpdate={onUpdateProduct}
        onDelete={onDeleteProducts}
      />
    );
  }
  if (sectionActions[section]) {
    return (
      <ActivitySection
        section={section}
        activities={activities}
        movementRecords={movementRecords}
        inventoryLoading={inventoryLoading}
        inventoryError={inventoryError}
        movementLoading={movementLoading}
        movementError={movementError}
        commercialLoading={commercialLoading}
        commercialError={commercialError}
        receivablePayments={receivablePayments}
        kpis={kpis}
        onQuickAction={onQuickAction}
        onRegisterPayment={onRegisterPayment}
        notify={notify}
        recentMovementId={recentMovementId}
        recentSaleId={recentSaleId}
        recentReceivableId={recentReceivableId}
      />
    );
  }
  if (section === 'reportes') return <ReportsPage kpis={kpis} activities={activities} onExport={onExport} />;
  return (
    <SettingsPage
      email={email}
      fullName={fullName}
      settings={businessSettings}
      onSaveSettings={onSaveBusinessSettings}
      canInstallApp={canInstallApp}
      isAppInstalled={isAppInstalled}
      onInstallApp={onInstallApp}
      notify={notify}
    />
  );
}
