import { useCallback, useEffect, useMemo, useState } from 'react';
import ActionModal from './components/ActionModal.jsx';
import Dashboard from './components/Dashboard.jsx';
import DateTime from './components/DateTime.jsx';
import LoginPage from './components/LoginPage.jsx';
import Sidebar from './components/Sidebar.jsx';
import ToastContainer from './components/ToastContainer.jsx';
import { getSupabaseClient, isSupabaseConfigured, setAuthSessionPersistence } from './lib/supabase.js';
import { createReportWorkbook } from './reportExport.js';
import {
  createProduct,
  deleteProducts,
  getCurrentBusinessId,
  listProducts,
  updateProduct,
} from './services/inventoryService.js';
import {
  createInventoryAdjustment,
  listInventoryAdjustments,
} from './services/inventoryAdjustmentService.js';
import {
  emptyKpis,
  formatCurrency,
  readBusinessSettings,
  saveBusinessSettings,
  setActiveCurrencySymbol,
} from './data.js';
import {
  createReceivable,
  createReceivablePayment,
  listReceivablePayments,
  listReceivables,
  undoReceivableCreation,
} from './services/receivablesService.js';
import { createSale, listSales, undoSaleCreation } from './services/salesService.js';

function calculateCommercialKpis(activities, payments) {
  const now = new Date();
  const inCurrentMonth = (value) => {
    const date = new Date(value);
    return !Number.isNaN(date.getTime())
      && date.getFullYear() === now.getFullYear()
      && date.getMonth() === now.getMonth();
  };
  const salesThisMonth = activities.filter(
    (item) => item.type === 'Venta' && item.status !== 'Anulada' && inCurrentMonth(item.createdAt),
  );
  const cashSales = salesThisMonth
    .filter((sale) => sale.paid === 'contado')
    .reduce((total, sale) => total + sale.amount, 0);
  const paymentsThisMonth = payments
    .filter((payment) => inCurrentMonth(payment.paid_at))
    .reduce((total, payment) => total + payment.amount, 0);
  const openReceivables = activities.filter((item) => (
    item.type === 'Cuenta por cobrar' && item.amount > 0
  ));

  return {
    ...emptyKpis,
    salesCount: salesThisMonth.length,
    salesAmount: salesThisMonth.reduce((total, sale) => total + sale.amount, 0),
    collectedAmount: cashSales + paymentsThisMonth,
    receivableCount: openReceivables.length,
    receivableAmount: openReceivables.reduce((total, account) => total + account.amount, 0),
  };
}

function syncSalesWithReceivables(sales, receivables) {
  const accountBySaleId = new Map(
    receivables.filter((account) => account.saleId).map((account) => [account.saleId, account]),
  );
  return sales.map((sale) => {
    if (sale.paid !== 'credito' || sale.status === 'Anulada') return sale;
    const account = accountBySaleId.get(sale.id);
    return {
      ...sale,
      status: account?.status === 'Pagada'
        ? 'Completado'
        : account?.status === 'Parcial'
          ? 'Parcial'
          : 'Pendiente',
    };
  });
}

export default function App() {
  const [session, setSession] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState('');
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState(null);
  const [isAppInstalled, setIsAppInstalled] = useState(() => (
    typeof window !== 'undefined'
    && (
      window.matchMedia('(display-mode: standalone)').matches
      || window.navigator.standalone === true
    )
  ));
  const [businessSettings, setBusinessSettings] = useState(() => {
    const savedSettings = readBusinessSettings();
    setActiveCurrencySymbol(savedSettings.currencySymbol);
    return savedSettings;
  });
  const [section, setSection] = useState('inicio');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [modalAction, setModalAction] = useState(null);
  const [paymentAccount, setPaymentAccount] = useState(null);
  const [activities, setActivities] = useState([]);
  const [receivablePayments, setReceivablePayments] = useState([]);
  const [commercialLoading, setCommercialLoading] = useState(false);
  const [commercialError, setCommercialError] = useState('');
  const [recentMovementId, setRecentMovementId] = useState(null);
  const [recentSaleId, setRecentSaleId] = useState(null);
  const [recentReceivableId, setRecentReceivableId] = useState(null);
  const [inventoryProducts, setInventoryProducts] = useState([]);
  const [inventoryBusinessId, setInventoryBusinessId] = useState(null);
  const [inventoryLoading, setInventoryLoading] = useState(false);
  const [inventoryError, setInventoryError] = useState('');
  const [movementRecords, setMovementRecords] = useState([]);
  const [movementLoading, setMovementLoading] = useState(false);
  const [movementError, setMovementError] = useState('');
  const [toasts, setToasts] = useState([]);
  const kpis = useMemo(
    () => calculateCommercialKpis(activities, receivablePayments),
    [activities, receivablePayments],
  );
  const currentKpis = {
    ...kpis,
    lowStockCount: inventoryProducts.filter((product) => product.stock < 10).length,
  };

  useEffect(() => {
    document.title = `${businessSettings.businessName} — Gestión comercial`;
  }, [businessSettings.businessName]);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setAuthError('Configura VITE_PROJECT_URL y VITE_PROJECT_ANON_KEY para conectar Supabase.');
      setAuthReady(true);
      return undefined;
    }

    let active = true;
    const supabase = getSupabaseClient();
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      Promise.resolve().then(() => {
        if (!active) return;
        setSession(nextSession);
        setAuthReady(true);
      });
    });

    supabase.auth.getSession()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          setAuthError('No se pudo restaurar la sesión de Supabase.');
          console.error('No se pudo restaurar la sesión de Supabase:', error);
        } else {
          setSession(data.session);
          setAuthError('');
        }
        setAuthReady(true);
      })
      .catch((error) => {
        if (!active) return;
        console.error('No se pudo restaurar la sesión de Supabase:', error);
        setAuthError('No se pudo restaurar la sesión de Supabase.');
        setAuthReady(true);
      });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    setActivities([]);
    setReceivablePayments([]);
    setRecentMovementId(null);
    setRecentSaleId(null);
    setRecentReceivableId(null);
    setModalAction(null);
    setPaymentAccount(null);
    setMovementRecords([]);
    setCommercialError('');
  }, [session?.user?.id]);

  useEffect(() => {
    const userId = session?.user?.id;
    if (!userId) {
      setInventoryBusinessId(null);
      setInventoryProducts([]);
      setInventoryError('');
      setInventoryLoading(false);
      return undefined;
    }

    let active = true;
    setInventoryLoading(true);
    setInventoryError('');

    async function loadInventory() {
      try {
        const businessId = await getCurrentBusinessId(userId);
        const products = await listProducts(businessId);
        if (!active) return;
        setInventoryBusinessId(businessId);
        setInventoryProducts(products);
      } catch (error) {
        if (!active) return;
        console.error('No se pudo cargar el inventario:', error);
        setInventoryBusinessId(null);
        setInventoryProducts([]);
        setInventoryError(error.message || 'No se pudo cargar el inventario.');
      } finally {
        if (active) setInventoryLoading(false);
      }
    }

    loadInventory();
    return () => {
      active = false;
    };
  }, [session?.user?.id]);

  useEffect(() => {
    const userId = session?.user?.id;
    if (!userId) {
      setActivities([]);
      setReceivablePayments([]);
      setCommercialError('');
      setCommercialLoading(false);
      return undefined;
    }

    let active = true;
    setCommercialLoading(true);
    setCommercialError('');

    async function loadCommercialRecords() {
      try {
        const businessId = await getCurrentBusinessId(userId);
        const [sales, receivables, payments] = await Promise.all([
          listSales(businessId),
          listReceivables(businessId),
          listReceivablePayments(businessId),
        ]);
        if (!active) return;
        const syncedSales = syncSalesWithReceivables(sales, receivables);
        const records = [...syncedSales, ...receivables].sort(
          (left, right) => new Date(right.createdAt) - new Date(left.createdAt),
        );
        setActivities(records);
        setReceivablePayments(payments);
      } catch (error) {
        if (!active) return;
        console.error('No se pudieron cargar las ventas y cuentas por cobrar:', error);
        setActivities([]);
        setReceivablePayments([]);
        setCommercialError(error.message || 'No se pudieron cargar las ventas y cuentas por cobrar.');
      } finally {
        if (active) setCommercialLoading(false);
      }
    }

    loadCommercialRecords();
    return () => {
      active = false;
    };
  }, [session?.user?.id]);

  useEffect(() => {
    const userId = session?.user?.id;
    if (!userId) {
      setMovementRecords([]);
      setMovementError('');
      setMovementLoading(false);
      return undefined;
    }

    let active = true;
    setMovementLoading(true);
    setMovementError('');

    async function loadMovements() {
      try {
        const businessId = await getCurrentBusinessId(userId);
        const records = await listInventoryAdjustments(businessId);
        if (active) setMovementRecords(records);
      } catch (error) {
        if (!active) return;
        console.error('No se pudieron cargar los movimientos:', error);
        setMovementRecords([]);
        setMovementError(error.message || 'No se pudieron cargar los movimientos.');
      } finally {
        if (active) setMovementLoading(false);
      }
    }

    loadMovements();
    return () => {
      active = false;
    };
  }, [session?.user?.id]);

  const dismissToast = useCallback((id) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);
  const closeModal = useCallback(() => {
    setModalAction(null);
    setPaymentAccount(null);
  }, []);
  const closeSidebar = useCallback(() => setSidebarOpen(false), []);

  const notify = useCallback((message, type = 'success', options = {}) => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((current) => [...current, { id, message, type, ...options }]);
  }, []);

  useEffect(() => {
    function handleBeforeInstallPrompt(event) {
      event.preventDefault();
      setDeferredInstallPrompt(event);
    }

    function handleAppInstalled() {
      setIsAppInstalled(true);
      setDeferredInstallPrompt(null);
      notify('Yogurtmind quedó instalada en este dispositivo.', 'success');
    }

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, [notify]);

  async function handleInstallApp() {
    if (isAppInstalled) {
      notify('Yogurtmind ya está instalada en este dispositivo.', 'info');
      return;
    }

    if (!deferredInstallPrompt) {
      const isAppleMobile = /iPhone|iPad|iPod/i.test(window.navigator.userAgent)
        || (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);
      notify(
        isAppleMobile
          ? 'Para instalarla en iPhone o iPad, abre Yogurtmind en Safari, toca Compartir y elige “Añadir a pantalla de inicio”.'
          : 'Para instalarla, abre el menú del navegador y selecciona “Instalar aplicación” o “Añadir a pantalla principal”.',
        'info',
      );
      return;
    }

    const installPrompt = deferredInstallPrompt;
    setDeferredInstallPrompt(null);
    try {
      await installPrompt.prompt();
      const { outcome } = await installPrompt.userChoice;
      if (outcome === 'accepted') {
        notify('Se aceptó la instalación de Yogurtmind.', 'success');
      } else {
        notify('La instalación fue cancelada.', 'info');
      }
    } catch (error) {
      console.error('No se pudo iniciar la instalación de Yogurtmind:', error);
      notify(error.message || 'No se pudo iniciar la instalación.', 'error');
    }
  }

  async function handleLogin(email, password, remember30Days) {
    if (!String(email || '').trim() || !String(password || '').trim()) {
      const message = 'Ingresa el correo y la clave para continuar.';
      setAuthError(message);
      throw new Error(message);
    }
    setAuthError('');
    setAuthSessionPersistence(remember30Days);
    const { data, error } = await getSupabaseClient().auth.signInWithPassword({ email, password });
    if (error) {
      setAuthError('No se pudo iniciar sesión. Revisa el correo y la clave de Supabase Auth.');
      throw new Error('No se pudo iniciar sesión. Revisa el correo y la clave de Supabase Auth.');
    }

    setSession(data.session);
    setSection('inicio');
    notify(remember30Days ? 'Sesión iniciada. Se recordará por 30 días.' : 'Sesión iniciada en esta pestaña.');
  }

  async function handleLogout() {
    try {
      const { error } = await getSupabaseClient().auth.signOut();
      if (error) throw error;
    } catch (error) {
      console.error('No se pudo cerrar la sesión de Supabase:', error);
      notify('No se pudo cerrar la sesión. Inténtalo nuevamente.', 'error');
      return;
    }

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

  async function handleCreateProduct(values) {
    if (!inventoryBusinessId || !session?.user?.id) {
      throw new Error('La sesión no está asociada a un negocio para guardar productos.');
    }
    const newProduct = await createProduct(inventoryBusinessId, session.user.id, values);
    setInventoryProducts((current) => [newProduct, ...current]);
    notify('Producto creado correctamente.');
    return newProduct;
  }

  async function handleUpdateProduct(id, values) {
    if (!inventoryBusinessId) {
      throw new Error('La sesión no está asociada a un negocio para actualizar productos.');
    }
    const updatedProduct = await updateProduct(inventoryBusinessId, id, values);
    setInventoryProducts((current) => current.map((product) => (
      product.id === id ? updatedProduct : product
    )));
    notify('Producto actualizado correctamente.');
    return updatedProduct;
  }

  async function handleDeleteProducts(ids) {
    if (!inventoryBusinessId) {
      throw new Error('La sesión no está asociada a un negocio para eliminar productos.');
    }
    const deletedCount = await deleteProducts(inventoryBusinessId, ids);
    setInventoryProducts((current) => current.filter((product) => !ids.includes(product.id)));
    notify(`${deletedCount} ${deletedCount === 1 ? 'producto eliminado' : 'productos eliminados'}.`, 'info');
    return deletedCount;
  }

  async function handleCreateMovement(values) {
    const userId = session?.user?.id;
    if (!userId) throw new Error('Inicia sesión para registrar un movimiento.');
    const businessId = inventoryBusinessId || await getCurrentBusinessId(userId);
    const movement = await createInventoryAdjustment(businessId, values);

    setMovementRecords((current) => [movement, ...current]);
    setInventoryProducts((current) => current.map((product) => (
      product.id === movement.productId
        ? { ...product, stock: movement.stockAfter }
        : product
    )));
    setRecentMovementId(movement.id);
    setModalAction(null);
    notify(`${values.direction === 'entry' ? 'Entrada' : 'Salida'} de inventario registrada.`);
    return movement;
  }

  async function handleCreateSale(values) {
    const userId = session?.user?.id;
    if (!userId) throw new Error('Inicia sesión para registrar una venta.');
    const businessId = inventoryBusinessId || await getCurrentBusinessId(userId);
    const result = await createSale(businessId, userId, values);
    const stockByProductId = new Map(
      result.productStocks.map((item) => [item.id, Number(item.stock)]),
    );

    const sale = syncSalesWithReceivables(
      [result.sale],
      result.receivable ? [result.receivable] : [],
    )[0];
    setActivities((current) => [
      sale,
      ...(result.receivable ? [result.receivable] : []),
      ...current,
    ]);
    setInventoryProducts((current) => current.map((product) => (
      stockByProductId.has(product.id)
        ? { ...product, stock: stockByProductId.get(product.id) }
        : product
    )));
    setMovementRecords((current) => [...result.movements, ...current]);
    setRecentSaleId(result.sale.id);
    setRecentReceivableId(result.receivable?.id || null);
    setRecentMovementId(result.movements[0]?.id || null);
    setModalAction(null);
    setPaymentAccount(null);
    const undoExpiresAt = new Date(result.sale.createdAt).getTime() + 30_000;
    const undoDuration = Math.max(0, undoExpiresAt - Date.now());
    const undoAction = Number.isFinite(undoExpiresAt) && undoDuration > 0
      ? {
          duration: undoDuration,
          action: {
            label: 'Deshacer venta',
            onClick: async () => {
              try {
                const undoResult = await undoSaleCreation(businessId, userId, result.sale);
                const restoredStock = new Map(
                  undoResult.productStocks.map((item) => [item.id, Number(item.stock)]),
                );
                setActivities((current) => current.flatMap((item) => (
                  item.id === undoResult.saleId
                    ? [{ ...item, status: 'Anulada', sign: '-' }]
                    : item.id === undoResult.receivableId
                      ? []
                      : [item]
                )));
                setInventoryProducts((current) => current.map((product) => (
                  restoredStock.has(product.id)
                    ? { ...product, stock: restoredStock.get(product.id) }
                    : product
                )));
                setMovementRecords((current) => [...undoResult.movements, ...current]);
                setRecentSaleId(null);
                setRecentReceivableId(null);
                setRecentMovementId(undoResult.movements[0]?.id || null);
                notify('Venta anulada y stock restituido.', 'info');
              } catch (error) {
                console.error('No se pudo deshacer la venta:', error);
                notify(error.message || 'No se pudo deshacer la venta.', 'error');
              }
            },
          },
        }
      : {};
    notify(
      `Venta por ${formatCurrency(result.sale.amount)} registrada${result.receivable ? ' y agregada a Cuentas por cobrar' : ''}.`,
      'success',
      undoAction,
    );
    return result;
  }

  async function handleCreateReceivable(values) {
    const userId = session?.user?.id;
    if (!userId) throw new Error('Inicia sesión para agregar una cuenta por cobrar.');
    const businessId = inventoryBusinessId || await getCurrentBusinessId(userId);
    const account = await createReceivable(businessId, userId, values);
    setActivities((current) => [account, ...current]);
    setRecentReceivableId(account.id);
    setModalAction(null);
    const undoExpiresAt = new Date(account.createdAt).getTime() + 15_000;
    const undoDuration = Math.max(0, undoExpiresAt - Date.now());
    const undoAction = Number.isFinite(undoExpiresAt) && undoDuration > 0
      ? {
          duration: undoDuration,
          action: {
            label: 'Deshacer',
            onClick: async () => {
              try {
                await undoReceivableCreation(businessId, userId, account);
                setActivities((current) => current.filter((item) => item.id !== account.id));
                setRecentReceivableId((current) => current === account.id ? null : current);
                notify('Creación de cuenta deshecha.', 'info');
              } catch (error) {
                console.error('No se pudo deshacer la creación de la cuenta:', error);
                notify(error.message || 'No se pudo deshacer la cuenta por cobrar.', 'error');
              }
            },
          },
        }
      : {};
    notify(`Cuenta por cobrar de ${formatCurrency(account.amount)} agregada.`, 'success', undoAction);
    return account;
  }

  async function handleRegisterReceivablePayment(values) {
    const userId = session?.user?.id;
    if (!userId) throw new Error('Inicia sesión para registrar un abono.');
    if (!paymentAccount) throw new Error('Selecciona una cuenta por cobrar.');
    const businessId = inventoryBusinessId || await getCurrentBusinessId(userId);
    let result;
    try {
      result = await createReceivablePayment(businessId, userId, paymentAccount, values);
    } catch (error) {
      try {
        const [receivables, payments] = await Promise.all([
          listReceivables(businessId),
          listReceivablePayments(businessId),
        ]);
        const updatedAccount = receivables.find((account) => account.id === paymentAccount.id);
        if (updatedAccount) {
          setPaymentAccount(updatedAccount);
          setActivities((current) => current.map((item) => (
            item.id === updatedAccount.id
              ? updatedAccount
              : item.id === updatedAccount.saleId
                ? {
                    ...item,
                    status: updatedAccount.status === 'Pagada'
                      ? 'Completado'
                      : updatedAccount.status === 'Parcial'
                        ? 'Parcial'
                        : 'Pendiente',
                  }
                : item
          )));
        }
        setReceivablePayments(payments);
      } catch (refreshError) {
        console.error('No se pudo actualizar el saldo tras fallar el abono:', refreshError);
        throw new Error(
          `${error.message || 'No se pudo registrar el abono.'} No se pudo actualizar el saldo; recarga la página antes de reintentar.`,
        );
      }
      throw error;
    }
    setActivities((current) => current.map((item) => (
      item.id === result.receivable.id
        ? result.receivable
        : item.id === result.receivable.saleId
          ? {
              ...item,
              status: result.receivable.status === 'Pagada'
                ? 'Completado'
                : result.receivable.status === 'Parcial'
                  ? 'Parcial'
                  : 'Pendiente',
            }
          : item
    )));
    setReceivablePayments((current) => [result.payment, ...current]);
    setRecentReceivableId(result.receivable.id);
    setModalAction(null);
    setPaymentAccount(null);
    notify(result.receivable.amount > 0
      ? `Abono de ${formatCurrency(result.payment.amount)} registrado.`
      : 'Cuenta saldada correctamente.');
    return result;
  }

  function handleModalSubmit(action, values) {
    if (action === 'movimiento') return handleCreateMovement(values);
    if (action === 'venta') return handleCreateSale(values);
    if (action === 'cuenta') return handleCreateReceivable(values);
    if (action === 'abono') return handleRegisterReceivablePayment(values);
    throw new Error('La operación solicitada no está disponible.');
  }

  async function exportReport() {
    try {
      const workbookContent = await createReportWorkbook({
        kpis: currentKpis,
        activities,
        inventoryProducts,
        email: session?.user?.email,
        remember30Days: true,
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
      {!authReady ? (
        <main className="login-page"><p className="muted">Conectando con Supabase…</p></main>
      ) : !session ? (
        <LoginPage
          onLogin={handleLogin}
          notify={notify}
          initialError={authError}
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
                <span className="user-chip"><i className="online-dot" />{session.user.email}</span>
                <button className="button button-logout" type="button" onClick={handleLogout}>Cerrar Sesión</button>
              </div>
            </header>
            <main className="main-content">
              <Dashboard
                section={section}
                email={session.user.email}
                fullName={session.user.user_metadata?.full_name || ''}
                businessSettings={businessSettings}
                onSaveBusinessSettings={handleSaveBusinessSettings}
                canInstallApp={Boolean(deferredInstallPrompt)}
                isAppInstalled={isAppInstalled}
                onInstallApp={handleInstallApp}
                kpis={currentKpis}
                activities={activities}
                recentMovementId={recentMovementId}
                recentSaleId={recentSaleId}
                recentReceivableId={recentReceivableId}
                inventoryProducts={inventoryProducts}
                inventoryLoading={inventoryLoading}
                inventoryError={inventoryError}
                movementRecords={movementRecords}
                movementLoading={movementLoading}
                movementError={movementError}
                commercialLoading={commercialLoading}
                commercialError={commercialError}
                receivablePayments={receivablePayments}
                onQuickAction={setModalAction}
                onRegisterPayment={(account) => {
                  setPaymentAccount(account);
                  setModalAction('abono');
                }}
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
        receivableAccount={paymentAccount}
        onClose={closeModal}
        onSubmit={handleModalSubmit}
        onExport={exportReport}
        notify={notify}
      />
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}
