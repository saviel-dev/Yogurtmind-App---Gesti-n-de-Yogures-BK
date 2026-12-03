export const DEMO_EMAIL = 'correo@gmail.com';
export const DEMO_PASSWORD = 'clave1234';
export const DEMO_FULL_NAME = 'Julian Herrera';
export const SESSION_KEY = 'supagestor_session_v1';
export const BUSINESS_SETTINGS_KEY = 'yogurtmind_business_settings_v1';
export const ITEMS_PER_PAGE = 6;
export const VENEZUELA_WHATSAPP_PATTERN = /^\+584\d{9}$/;

export const defaultBusinessSettings = {
  businessName: 'Yogurtmind',
  businessDescription: 'Gestión comercial de tu negocio de yogures.',
  logoData: '',
  currencySymbol: 'Bs',
};

let activeCurrencySymbol = defaultBusinessSettings.currencySymbol;

export function readBusinessSettings() {
  try {
    const raw = localStorage.getItem(BUSINESS_SETTINGS_KEY);
    if (!raw) return { ...defaultBusinessSettings };
    const saved = JSON.parse(raw);
    return {
      businessName: typeof saved.businessName === 'string' ? saved.businessName : defaultBusinessSettings.businessName,
      businessDescription: typeof saved.businessDescription === 'string' ? saved.businessDescription : defaultBusinessSettings.businessDescription,
      logoData: typeof saved.logoData === 'string' ? saved.logoData : defaultBusinessSettings.logoData,
      currencySymbol: saved.currencySymbol === '$' ? '$' : 'Bs',
    };
  } catch (error) {
    console.warn('No se pudieron cargar los ajustes del negocio:', error);
    return { ...defaultBusinessSettings };
  }
}

export function saveBusinessSettings(settings) {
  localStorage.setItem(BUSINESS_SETTINGS_KEY, JSON.stringify(settings));
}

export function setActiveCurrencySymbol(symbol) {
  activeCurrencySymbol = symbol === '$' ? '$' : 'Bs';
}

export const getActiveCurrencySymbol = () => activeCurrencySymbol;

export const initialKpis = {
  receivableAmount: 4850,
  receivableCount: 12,
  salesCount: 148,
  salesAmount: 18420,
  collectedAmount: 13570,
  lowStockCount: 7,
};

export const initialActivities = [
  { id: 'VNT-1048', type: 'Venta', description: 'Pedido mayorista de yogures surtidos — Ana Pérez', date: 'Hoy, 19:20', status: 'Completado', amount: 640, sign: '+' },
  { id: 'CXC-0312', type: 'Cuenta por cobrar', description: 'Ana Pérez — Pedido de yogures a 15 días', date: 'Hoy, 17:45', status: 'Pendiente', amount: 1120, sign: '' },
  { id: 'MOV-0891', type: 'Movimiento', description: 'Abono por venta de yogures vía transferencia', date: 'Hoy, 15:10', status: 'Verificado', amount: 480, sign: '+' },
  { id: 'VNT-1047', type: 'Venta', description: 'Venta en mostrador — yogures de fresa y durazno', date: 'Hoy, 12:30', status: 'Completado', amount: 215.5, sign: '+' },
  { id: 'MOV-0890', type: 'Movimiento', description: 'Compra de envases y etiquetas para yogur', date: 'Hoy, 10:05', status: 'Egreso', amount: 65, sign: '-' },
  { id: 'CXC-0311', type: 'Cuenta por cobrar', description: 'Bodega San Rafael — Crédito semanal de yogures', date: 'Ayer, 18:40', status: 'Pendiente', amount: 790, sign: '' },
  { id: 'VNT-1046', type: 'Venta', description: 'Pedido de yogures naturales para cafetería', date: 'Ayer, 16:15', status: 'Completado', amount: 1340, sign: '+' },
  { id: 'MOV-0889', type: 'Movimiento', description: 'Cobro de pedido de yogur a crédito', date: 'Ayer, 14:22', status: 'Verificado', amount: 350, sign: '+' },
  { id: 'VNT-1045', type: 'Venta', description: 'Venta al detal — 3 yogures artesanales', date: 'Ayer, 11:08', status: 'Completado', amount: 94, sign: '+' },
  { id: 'CXC-0310', type: 'Cuenta por cobrar', description: 'Restaurante El Sabor — Lote de yogures artesanales', date: 'Dom, 17:50', status: 'Pendiente', amount: 430, sign: '' },
  { id: 'MOV-0888', type: 'Movimiento', description: 'Compra de leche y fermentos para producción', date: 'Dom, 13:30', status: 'Egreso', amount: 220, sign: '-' },
  { id: 'VNT-1044', type: 'Venta', description: 'Pedido mixto — yogures naturales y frutales', date: 'Sáb, 18:05', status: 'Completado', amount: 525, sign: '+' },
  { id: 'MOV-0887', type: 'Movimiento', description: 'Ajuste de stock de yogures de fresa', date: 'Sáb, 15:40', status: 'Alerta', amount: 0, sign: '' },
  { id: 'VNT-1043', type: 'Venta', description: 'Entrega de yogur natural a Panadería La Espiga', date: 'Sáb, 10:15', status: 'Completado', amount: 310, sign: '+' },
  { id: 'CXC-0309', type: 'Cuenta por cobrar', description: 'Panadería La Espiga — Pedido de yogur natural', date: 'Vie, 16:55', status: 'Pendiente', amount: 610, sign: '' },
  { id: 'MOV-0886', type: 'Movimiento', description: 'Ingreso por ventas de yogur en feria local', date: 'Vie, 14:00', status: 'Verificado', amount: 890.5, sign: '+' },
  { id: 'VNT-1042', type: 'Venta', description: 'Pedido corporativo de yogures individuales', date: 'Vie, 11:25', status: 'Completado', amount: 745, sign: '+' },
  { id: 'MOV-0885', type: 'Movimiento', description: 'Pago de transporte para entregas de yogur', date: 'Jue, 17:10', status: 'Egreso', amount: 115, sign: '-' },
];

export const inventory = [
  { id: '583104', name: 'Yogur de fresa (vaso 200 g)', stock: 30, price: 1000 },
  { id: '716928', name: 'Yogur de arequipe (vaso 200 g)', stock: 24, price: 1000 },
  { id: '204673', name: 'Yogur de durazno (vaso 200 g)', stock: 18, price: 1000 },
  { id: '938451', name: 'Yogur natural (vaso 200 g)', stock: 22, price: 1000 },
  { id: '450287', name: 'Yogur de mora (vaso 200 g)', stock: 15, price: 1000 },
  { id: '671539', name: 'Yogur de piña (vaso 200 g)', stock: 12, price: 1000 },
];

export const formatCurrency = (amount, symbol = activeCurrencySymbol) =>
  `${symbol} ${new Intl.NumberFormat('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount)}`;

const customerDescriptionSeparator = /\s+[—–-]\s+/u;

export function getCustomerName(description) {
  return String(description || '').split(customerDescriptionSeparator, 1)[0].trim();
}

export function normalizeCustomerName(name) {
  return String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLocaleLowerCase('es');
}

export function mergeReceivableDescription(existingDescription, incomingDescription) {
  const existingDetails = String(existingDescription || '').split(customerDescriptionSeparator).slice(1).join(' — ').trim();
  const incomingDetails = String(incomingDescription || '').split(customerDescriptionSeparator).slice(1).join(' — ').trim();
  const customerName = getCustomerName(existingDescription);

  if (!incomingDetails || normalizeCustomerName(existingDetails) === normalizeCustomerName(incomingDetails)) {
    return existingDescription;
  }

  const details = [existingDetails, incomingDetails].filter(Boolean);
  return details.length ? `${customerName} — ${details.join('; ')}` : customerName;
}

const weekdayNumbers = {
  domingo: 0,
  dom: 0,
  lunes: 1,
  lun: 1,
  martes: 2,
  mar: 2,
  miercoles: 3,
  mie: 3,
  jueves: 4,
  jue: 4,
  viernes: 5,
  vie: 5,
  sabado: 6,
  sab: 6,
};

export function getActivityDate(activity, today) {
  if (activity.createdAt) {
    const date = new Date(activity.createdAt);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  const label = String(activity.date || '')
    .split(',')[0]
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLocaleLowerCase('es');
  const date = new Date(today.getFullYear(), today.getMonth(), today.getDate());

  if (label === 'hoy' || label === 'justo ahora') return date;
  if (label === 'ayer') {
    date.setDate(date.getDate() - 1);
    return date;
  }

  const weekday = weekdayNumbers[label];
  if (weekday === undefined) return null;
  date.setDate(date.getDate() - ((date.getDay() - weekday + 7) % 7));
  return date;
}

export function getMonthlySalesData(activities, today) {
  const dailySales = Array.from({ length: today.getDate() }, () => ({ amount: 0, count: 0 }));
  activities.forEach((activity) => {
    if (activity.type !== 'Venta') return;
    const date = getActivityDate(activity, today);
    const amount = Number(activity.amount);
    if (
      !date
      || date.getFullYear() !== today.getFullYear()
      || date.getMonth() !== today.getMonth()
      || !Number.isFinite(amount)
      || amount <= 0
    ) return;
    dailySales[date.getDate() - 1].amount += amount;
    dailySales[date.getDate() - 1].count += 1;
  });
  return dailySales;
}

export function readSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY) || sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;

    const session = JSON.parse(raw);
    if (session?.email && session.expiresAt > Date.now()) return session;

    clearSession();
  } catch (error) {
    console.warn('No se pudo restaurar la sesión:', error);
    clearSession();
  }
  return null;
}

export function saveSession(email, remember30Days) {
  const session = {
    email,
    remember30Days,
    expiresAt: Date.now() + (remember30Days ? 30 * 24 : 2) * 60 * 60 * 1000,
  };

  try {
    const storage = remember30Days ? localStorage : sessionStorage;
    const otherStorage = remember30Days ? sessionStorage : localStorage;
    storage.setItem(SESSION_KEY, JSON.stringify(session));
    otherStorage.removeItem(SESSION_KEY);
    return session;
  } catch (error) {
    console.warn('No se pudo persistir la sesión:', error);
    return { email, remember30Days };
  }
}

export function clearSession() {
  try {
    localStorage.removeItem(SESSION_KEY);
    sessionStorage.removeItem(SESSION_KEY);
  } catch (error) {
    console.warn('No se pudo limpiar la sesión:', error);
  }
}
