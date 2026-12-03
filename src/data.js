export const DEMO_EMAIL = 'correo@gmail.com';
export const DEMO_PASSWORD = 'clave1234';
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

export const emptyKpis = {
  receivableAmount: 0,
  receivableCount: 0,
  salesCount: 0,
  salesAmount: 0,
  collectedAmount: 0,
  lowStockCount: 0,
};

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
    if (activity.type !== 'Venta' || activity.status === 'Anulada') return;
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
