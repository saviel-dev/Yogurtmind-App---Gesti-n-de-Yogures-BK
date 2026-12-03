import { useCallback, useEffect, useState } from 'react';
import ActionModal from './components/ActionModal.jsx';
import Dashboard from './components/Dashboard.jsx';
import DateTime from './components/DateTime.jsx';
import LoginPage from './components/LoginPage.jsx';
import Sidebar from './components/Sidebar.jsx';
import ToastContainer from './components/ToastContainer.jsx';
import { createReportWorkbook } from './reportExport.js';
import {
  clearSession,
  emptyKpis,
  formatCurrency,
  getCustomerName,
  mergeReceivableDescription,
  normalizeCustomerName,
  readSession,
  readBusinessSettings,
  saveSession,
  saveBusinessSettings,
  setActiveCurrencySymbol,
  VENEZUELA_WHATSAPP_PATTERN,
} from './data.js';

function createActivityId(type, activities) {
  const prefix = type === 'Venta' ? 'VNT' : type === 'Movimiento' ? 'MOV' : 'CXC';
  const highest = activities.reduce((max, item) => {
    if (!item.id.startsWith(`${prefix}-`)) return max;
    return Math.max(max, Number(item.id.slice(prefix.length + 1)) || 0);
  }, 0);
  return `${prefix}-${String(highest + 1).padStart(4, '0')}`;
}

function ReceivableConfirmationModal({ pending, onCancel, onConfirm }) {
  if (!pending) return null;

  return (
    <div className="modal-backdrop receivable-confirm-backdrop">
      <section className="modal panel receivable-confirm-modal" role="alertdialog" aria-modal="true" aria-labelledby="receivable-confirm-title">
        <header className="modal-heading">
          <div>
            <h2 id="receivable-confirm-title">Cuenta existente</h2>
            <p>{pending.customerName}</p>
          </div>
        </header>
        <div className="modal-content receivable-confirm-content">
          <p>Esta persona ya existe. ¿Deseas abonar a su cuenta?</p>
          <div className="receivable-confirm-summary">
            <span>Saldo actual</span>
            <strong>{formatCurrency(pending.currentAmount)}</strong>
            <span>Saldo después de agregar</span>
            <strong>{formatCurrency(pending.currentAmount + pending.amount)}</strong>
          </div>
          <div className="modal-actions">
            <button className="button action-button action-button-deselect" type="button" onClick={onCancel} autoFocus>
              No, cancelar
            </button>
            <button className="button action-button action-button-warning" type="button" onClick={onConfirm}>
              Sí, agregar saldo
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

export default function App() {
  const [session, setSession] = useState(readSession);
  const [businessSettings, setBusinessSettings] = useState(() => {
    const savedSettings = readBusinessSettings();
    setActiveCurrencySymbol(savedSettings.currencySymbol);
    return savedSettings;
  });
  const [section, setSection] = useState('inicio');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [modalAction, setModalAction] = useState(null);
  const [pendingReceivable, setPendingReceivable] = useState(null);
  const [kpis, setKpis] = useState(emptyKpis);
  const [activities, setActivities] = useState([]);
  const [recentMovementId, setRecentMovementId] = useState(null);
  const [recentSaleId, setRecentSaleId] = useState(null);
  const [recentReceivableId, setRecentReceivableId] = useState(null);
  const [inventoryProducts, setInventoryProducts] = useState([]);
  const [toasts, setToasts] = useState([]);
  const currentKpis = {
    ...kpis,
    lowStockCount: inventoryProducts.filter((product) => product.stock < 10).length,
  };

  useEffect(() => {
    document.title = `${businessSettings.businessName} — Gestión comercial`;
  }, [businessSettings.businessName]);

  const dismissToast = useCallback((id) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);
  const closeModal = useCallback(() => {
    setModalAction(null);
    setPendingReceivable(null);
  }, []);
  const closeSidebar = useCallback(() => setSidebarOpen(false), []);

  const notify = useCallback((message, type = 'success') => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((current) => [...current, { id, message, type }]);
  }, []);

  function handleLogin(email, remember30Days) {
    setSession(saveSession(email, remember30Days));
    setSection('inicio');
    notify(remember30Days ? 'Bienvenido. Sesión recordada por 30 días.' : 'Bienvenido al panel principal.');
  }

  function handleLogout() {
    clearSession();
    setSession(null);
    setSection('inicio');
    setRecentMovementId(null);
    setRecentSaleId(null);
    setRecentReceivableId(null);
    notify('Sesión cerrada correctamente.', 'info');
  }

  function handleSaveBusinessSettings(nextSettings) {
    const sanitizedSettings = {
      businessName: nextSettings.businessName.trim(),
      businessDescription: nextSettings.businessDescription.trim(),
      logoData: nextSettings.logoData,
      currencySymbol: nextSettings.currencySymbol === '$' ? '$' : 'Bs',
    };
    try {
      saveBusinessSettings(sanitizedSettings);
      setActiveCurrencySymbol(sanitizedSettings.currencySymbol);
      setBusinessSettings(sanitizedSettings);
      notify('Ajustes del negocio guardados correctamente.');
      return true;
    } catch (error) {
      console.error('No se pudieron guardar los ajustes del negocio:', error);
      notify('No se pudieron guardar los ajustes. Verifica el espacio disponible en el navegador.', 'error');
      return false;
    }
  }

  function handleNavigate(nextSection) {
    setSection(nextSection);
    setSidebarOpen(false);
    if (nextSection !== 'movimientos') setRecentMovementId(null);
    if (nextSection !== 'ventas') setRecentSaleId(null);
    if (section === 'cuentas' && nextSection !== 'cuentas') setRecentReceivableId(null);
  }

  function handleCreateProduct(values) {
    const existingIds = new Set(inventoryProducts.map((product) => product.id));
    let id;
    for (let attempt = 0; attempt < 100; attempt += 1) {
      id = String(100000 + Math.floor(Math.random() * 900000));
      if (!existingIds.has(id)) break;
      id = undefined;
    }

    if (!id) {
      notify('No se pudo generar un ID único para el producto.', 'error');
      return;
    }

    const newProduct = { ...values, id };
    setInventoryProducts((current) => [newProduct, ...current]);
    notify('Producto creado correctamente.');
    return newProduct;
  }

  function handleUpdateProduct(id, values) {
    setInventoryProducts((current) => current.map((product) => (
      product.id === id ? { ...product, ...values } : product
    )));
    notify('Producto actualizado correctamente.');
  }

  function handleDeleteProducts(ids) {
    const deletedCount = ids.length;
    setInventoryProducts((current) => current.filter((product) => !ids.includes(product.id)));
    notify(`${deletedCount} ${deletedCount === 1 ? 'producto eliminado' : 'productos eliminados'}.`, 'info');
  }

  function handleModalSubmit(action, values) {
    let description = String(values.description || '').trim();
    let amount = Number(values.amount);
    const whatsapp = String(values.whatsapp || '').trim();
    let soldItems = [];
    let saleCustomer = '';
    let existingReceivable = null;

    if (action === 'venta') {
      const customer = String(values.customer || '').trim();
      if (!customer || !Array.isArray(values.items) || !values.items.length) {
        notify('Agrega al menos un producto y el nombre del cliente.', 'error');
        return;
      }

      saleCustomer = customer;
      for (const item of values.items) {
        const product = inventoryProducts.find((candidate) => candidate.id === item.productId);
        if (!product || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > product.stock) {
          notify('Revisa los productos y cantidades: no hay stock suficiente para completar la venta.', 'error');
          return;
        }
        soldItems.push({ ...product, quantity: item.quantity });
      }

      amount = Math.round(soldItems.reduce((sum, item) => sum + item.price * item.quantity, 0) * 100) / 100;
      description = `${soldItems.map((item) => `${item.quantity} × ${item.name}`).join(', ')} — ${customer}`;
    }

    if (!description || !Number.isFinite(amount) || amount <= 0) {
      notify('Completa los datos de la operación con un monto válido.', 'error');
      return;
    }

    if (action === 'cuenta') {
      if (whatsapp && !VENEZUELA_WHATSAPP_PATTERN.test(whatsapp)) {
        notify('Escribe el WhatsApp con el formato +584xxxxxxxxx.', 'error');
        return;
      }

      const customerName = getCustomerName(description);
      const normalizedName = normalizeCustomerName(customerName);
      if (!normalizedName) {
        notify('Escribe el nombre del cliente para registrar la cuenta.', 'error');
        return;
      }

      const matchingReceivable = activities.find((item) => (
        item.type === 'Cuenta por cobrar'
        && normalizeCustomerName(item.customer || getCustomerName(item.description)) === normalizedName
      ));

      if (values.existingAccountId) {
        existingReceivable = activities.find((item) => (
          item.id === values.existingAccountId
          && item.type === 'Cuenta por cobrar'
          && normalizeCustomerName(item.customer || getCustomerName(item.description)) === normalizedName
        ));
        if (!existingReceivable) {
          notify('No se pudo encontrar la cuenta existente para actualizar.', 'error');
          return;
        }
      } else if (matchingReceivable) {
        setPendingReceivable({
          description,
          amount,
          existingAccountId: matchingReceivable.id,
          customerName,
          currentAmount: matchingReceivable.amount,
          whatsapp,
        });
        return;
      }
    }

    const isCashSale = action === 'venta' && values.paid === 'contado';
    const isIncome = action === 'movimiento' && values.kind === 'ingreso';
    const activity = action === 'venta'
      ? {
          type: 'Venta',
          description,
          status: isCashSale ? 'Completado' : 'Pendiente',
          sign: '+',
          amount,
        }
      : action === 'cuenta'
        ? { type: 'Cuenta por cobrar', description, status: 'Pendiente', sign: '', amount }
        : {
            type: 'Movimiento',
            description,
            status: isIncome ? 'Verificado' : 'Egreso',
            sign: isIncome ? '+' : '-',
            amount,
          };

    setKpis((current) => {
      const updated = { ...current };
      if (action === 'venta') {
        updated.salesCount += 1;
        updated.salesAmount += amount;
        if (isCashSale) updated.collectedAmount += amount;
        else {
          updated.receivableAmount += amount;
          updated.receivableCount += 1;
        }
      } else if (action === 'cuenta') {
        updated.receivableAmount += amount;
        if (!existingReceivable) updated.receivableCount += 1;
      } else {
        if (isIncome) {
          updated.collectedAmount += amount;
          updated.receivableAmount = Math.max(0, updated.receivableAmount - amount);
        }
      }
      return updated;
    });

    let activityId;
    if (existingReceivable) {
      activityId = existingReceivable.id;
      const updatedReceivable = {
        ...existingReceivable,
        description: mergeReceivableDescription(existingReceivable.description, description),
        amount: Math.round((existingReceivable.amount + amount) * 100) / 100,
        status: 'Pendiente',
        date: 'Justo ahora',
        ...(whatsapp && { whatsapp }),
      };
      setActivities((current) => [
        updatedReceivable,
        ...current.filter((item) => item.id !== existingReceivable.id),
      ]);
    } else {
      const newActivity = {
        ...activity,
        ...(action === 'venta' && {
          customer: saleCustomer,
          paid: values.paid,
          items: soldItems.map((item) => ({
            productId: item.id,
            name: item.name,
            quantity: item.quantity,
            unitPrice: item.price,
            lineTotal: item.price * item.quantity,
          })),
        }),
        ...(action === 'cuenta' && whatsapp && { whatsapp }),
        id: createActivityId(activity.type, activities),
        date: 'Justo ahora',
        createdAt: new Date().toISOString(),
      };
      activityId = newActivity.id;
      setActivities((current) => [newActivity, ...current]);
    }
    if (action === 'venta') {
      const soldQuantities = new Map(soldItems.map((item) => [item.id, item.quantity]));
      setInventoryProducts((current) => current.map((product) => {
        const quantity = soldQuantities.get(product.id) || 0;
        return quantity ? { ...product, stock: product.stock - quantity } : product;
      }));
    }
    setRecentMovementId(action === 'movimiento' ? activityId : null);
    setRecentSaleId(action === 'venta' ? activityId : null);
    setRecentReceivableId(action === 'cuenta' ? activityId : null);
    setModalAction(null);
    setPendingReceivable(null);
    notify(action === 'venta'
      ? `Venta por ${formatCurrency(amount)} registrada.`
      : action === 'cuenta'
        ? existingReceivable
          ? `Se agregaron ${formatCurrency(amount)} al saldo de ${getCustomerName(existingReceivable.description)}.`
          : `Cuenta por cobrar de ${formatCurrency(amount)} agregada.`
        : 'Movimiento registrado en la actividad semanal.');
  }

  function confirmReceivableAddition() {
    if (!pendingReceivable) return;
    const confirmedReceivable = pendingReceivable;
    setPendingReceivable(null);
    handleModalSubmit('cuenta', confirmedReceivable);
  }

  async function exportReport() {
    try {
      const workbookContent = await createReportWorkbook({
        kpis: currentKpis,
        activities,
        inventoryProducts,
        email: session?.email,
        remember30Days: session?.remember30Days,
        businessName: businessSettings.businessName,
        businessDescription: businessSettings.businessDescription,
        currencySymbol: businessSettings.currencySymbol,
      });
      const blob = new Blob([workbookContent], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const date = new Date();
      const dateStamp = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
      link.download = `yogurtmind_reporte_${dateStamp}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setModalAction(null);
      notify('Reporte Excel exportado correctamente.');
    } catch (error) {
      console.error('No se pudo exportar el archivo Excel:', error);
      notify('No se pudo descargar el reporte de Excel.', 'error');
    }
  }

  return (
    <>
      {!session ? (
        <LoginPage
          onLogin={handleLogin}
          notify={notify}
          businessName={businessSettings.businessName}
          businessDescription={businessSettings.businessDescription}
          logoData={businessSettings.logoData}
        />
      ) : (
        <div className="app-shell">
          <Sidebar
            activeSection={section}
            onNavigate={handleNavigate}
            open={sidebarOpen}
            onClose={closeSidebar}
            businessName={businessSettings.businessName}
            logoData={businessSettings.logoData}
          />
          <div className="workspace">
            <header className="topbar">
              <div className="topbar-left">
                <button className="icon-button mobile-menu" type="button" aria-label="Abrir menú de navegación" onClick={() => setSidebarOpen(true)}>☰</button>
                <DateTime />
              </div>
              <div className="topbar-right">
                <span className="user-chip"><i className="online-dot" />{session.email}</span>
                <button className="button button-logout" type="button" onClick={handleLogout}>Cerrar Sesión</button>
              </div>
            </header>
            <main className="main-content">
              <Dashboard
                section={section}
                email={session.email}
                fullName={session.fullName || ''}
                businessSettings={businessSettings}
                onSaveBusinessSettings={handleSaveBusinessSettings}
                kpis={currentKpis}
                activities={activities}
                recentMovementId={recentMovementId}
                recentSaleId={recentSaleId}
                recentReceivableId={recentReceivableId}
                inventoryProducts={inventoryProducts}
                onQuickAction={setModalAction}
                notify={notify}
                onExport={exportReport}
                onCreateProduct={handleCreateProduct}
                onUpdateProduct={handleUpdateProduct}
                onDeleteProducts={handleDeleteProducts}
              />
            </main>
          </div>
        </div>
      )}
      <ActionModal
        action={modalAction}
        kpis={currentKpis}
        products={inventoryProducts}
        onClose={closeModal}
        onSubmit={handleModalSubmit}
        onExport={exportReport}
        notify={notify}
      />
      <ReceivableConfirmationModal
        pending={pendingReceivable}
        onCancel={() => setPendingReceivable(null)}
        onConfirm={confirmReceivableAddition}
      />
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}
