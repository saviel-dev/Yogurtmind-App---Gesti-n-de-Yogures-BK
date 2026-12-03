import { getCustomerName, VENEZUELA_WHATSAPP_PATTERN } from '../data.js';
import { getSupabaseClient } from '../lib/supabase.js';

function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Fecha no disponible'
    : new Intl.DateTimeFormat('es-VE', { dateStyle: 'short', timeStyle: 'short' }).format(date);
}

export function mapReceivable(row) {
  const customerName = row.customer_name || getCustomerName(row.description);
  const detail = row.description || '';
  const description = row.sale_id && detail
    ? `${customerName} — ${detail}`
    : detail || customerName;
  const balance = Number(row.balance ?? row.original_amount);
  const status = {
    pending: 'Pendiente',
    partial: 'Parcial',
    paid: 'Pagada',
  }[row.status] || 'Pendiente';

  return {
    id: row.id,
    type: 'Cuenta por cobrar',
    customer: customerName,
    description,
    whatsapp: row.whatsapp || '',
    status,
    sign: '',
    amount: balance,
    originalAmount: Number(row.original_amount),
    paidAmount: Number(row.paid_amount || 0),
    saleId: row.sale_id || null,
    date: formatDate(row.created_at),
    createdAt: row.created_at,
  };
}

function validateReceivable(businessId, userId, values) {
  const description = typeof values?.description === 'string' ? values.description.trim() : '';
  const customerName = getCustomerName(description);
  const rawAmount = String(values?.amount ?? '').trim();
  const amount = Number(rawAmount);
  const whatsapp = typeof values?.whatsapp === 'string' ? values.whatsapp.trim() : '';

  if (!businessId || !userId) throw new Error('No se pudo identificar la sesión o el negocio.');
  if (!description || !customerName || customerName.length > 120) {
    throw new Error('El nombre del cliente y el detalle de la cuenta son obligatorios.');
  }
  if (!rawAmount || !Number.isFinite(amount) || amount <= 0) {
    throw new Error('El monto pendiente debe ser mayor que cero.');
  }
  if (whatsapp && !VENEZUELA_WHATSAPP_PATTERN.test(whatsapp)) {
    throw new Error('Escribe el WhatsApp con el formato +584xxxxxxxxx.');
  }

  return { description, customerName, amount, whatsapp };
}

export async function listReceivables(businessId) {
  if (!businessId) throw new Error('No se pudo identificar el negocio para cargar sus cuentas.');

  const { data, error } = await getSupabaseClient()
    .from('receivable_balances')
    .select('id, business_id, customer_id, sale_id, customer_name, whatsapp, description, original_amount, paid_amount, balance, status, created_at')
    .eq('business_id', businessId)
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message || 'No se pudieron cargar las cuentas por cobrar.');
  return data.map(mapReceivable);
}

export async function listReceivablePayments(businessId) {
  if (!businessId) throw new Error('No se pudo identificar el negocio para cargar sus abonos.');

  const { data, error } = await getSupabaseClient()
    .from('receivable_payments')
    .select('id, receivable_id, amount, payment_method, paid_at, notes, created_at')
    .eq('business_id', businessId)
    .order('paid_at', { ascending: false });

  if (error) throw new Error(error.message || 'No se pudieron cargar los abonos.');
  return data.map((row) => ({
    ...row,
    amount: Number(row.amount),
    createdAt: row.paid_at,
  }));
}

export async function createReceivable(businessId, userId, values) {
  const account = validateReceivable(businessId, userId, values);
  const { data, error } = await getSupabaseClient()
    .from('receivables')
    .insert({
      business_id: businessId,
      customer_name: account.customerName,
      description: account.description,
      original_amount: account.amount,
      whatsapp: account.whatsapp || null,
      created_by: userId,
    })
    .select('id, business_id, sale_id, customer_name, whatsapp, description, original_amount, created_at')
    .single();

  if (error) throw new Error(error.message || 'No se pudo agregar la cuenta por cobrar.');
  return mapReceivable({
    ...data,
    balance: data.original_amount,
    paid_amount: 0,
    status: 'pending',
  });
}

export async function undoReceivableCreation(businessId, userId, account) {
  if (!businessId || !userId || !account?.id || !account.createdAt) {
    throw new Error('No se pudo identificar la cuenta, la sesión o el negocio.');
  }
  if (account.saleId) {
    throw new Error('Las cuentas vinculadas a ventas no se pueden deshacer por separado.');
  }
  if (Date.now() >= new Date(account.createdAt).getTime() + 15_000) {
    throw new Error('El tiempo para deshacer la cuenta ya expiró.');
  }

  const { data, error } = await getSupabaseClient().rpc('undo_receivable_creation', {
    p_business_id: businessId,
    p_receivable_id: account.id,
  });

  if (error) throw new Error(error.message || 'No se pudo deshacer la cuenta por cobrar.');
  if (data !== true) throw new Error('Supabase no confirmó que la cuenta se haya deshecho.');
}

export async function createReceivablePayment(businessId, userId, account, values) {
  const rawAmount = String(values?.amount ?? '').trim();
  const amount = Number(rawAmount);
  const paymentMethod = values?.paymentMethod;
  const notes = typeof values?.notes === 'string' ? values.notes.trim() : '';
  const validMethods = ['cash', 'transfer', 'mobile_payment', 'other'];

  if (!businessId || !userId || !account?.id) {
    throw new Error('No se pudo identificar la cuenta, la sesión o el negocio.');
  }
  if (!rawAmount || !Number.isFinite(amount) || amount <= 0) {
    throw new Error('El monto del abono debe ser mayor que cero.');
  }
  if (amount > account.amount) {
    throw new Error('El abono no puede superar el saldo pendiente.');
  }
  if (!validMethods.includes(paymentMethod)) {
    throw new Error('Selecciona una forma de pago válida.');
  }
  if (notes.length > 300) throw new Error('La nota no puede superar 300 caracteres.');

  const { data, error } = await getSupabaseClient().rpc('create_receivable_payment', {
    p_business_id: businessId,
    p_receivable_id: account.id,
    p_amount: amount,
    p_payment_method: paymentMethod,
    p_notes: notes,
  });

  if (error) throw new Error(error.message || 'No se pudo registrar el abono.');
  if (!data?.payment || !data?.receivable) {
    throw new Error('Supabase no devolvió los datos del abono y la cuenta actualizada.');
  }
  return {
    payment: {
      ...data.payment,
      amount: Number(data.payment.amount),
      createdAt: data.payment.paid_at,
    },
    receivable: mapReceivable(data.receivable),
  };
}
