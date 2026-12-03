import { getSupabaseClient } from '../lib/supabase.js';
import { VENEZUELA_WHATSAPP_PATTERN } from '../data.js';
import { mapInventoryAdjustment } from './inventoryAdjustmentService.js';
import { mapReceivable } from './receivablesService.js';

function mapSale(row) {
  const soldAt = new Date(row.sold_at);
  const paymentCondition = row.payment_condition === 'credit' ? 'credito' : 'contado';
  const total = Number(row.total_amount);
  const items = (row.items || []).map((item) => ({
    productId: item.productId || item.product_id,
    name: item.name || item.product_name,
    quantity: Number(item.quantity),
    unitPrice: Number(item.unitPrice ?? item.unit_price),
    lineTotal: Number(item.lineTotal ?? item.line_total),
  }));
  const formattedDate = Number.isNaN(soldAt.getTime())
    ? 'Fecha no disponible'
    : new Intl.DateTimeFormat('es-VE', { dateStyle: 'short', timeStyle: 'short' }).format(soldAt);

  return {
    id: row.id,
    type: 'Venta',
    customer: row.customer_name,
    paid: paymentCondition,
    paymentCondition,
    description: `${items.map((item) => `${item.quantity} × ${item.name}`).join(', ')} — ${row.customer_name}`,
    status: row.status === 'cancelled'
      ? 'Anulada'
      : paymentCondition === 'credito'
        ? 'Pendiente'
        : 'Completado',
    sign: row.status === 'cancelled' ? '-' : '+',
    amount: total,
    items,
    date: formattedDate,
    createdAt: row.created_at || row.sold_at,
  };
}

function validateSale(businessId, userId, values) {
  const customerName = typeof values?.customer === 'string' ? values.customer.trim() : '';
  const paymentCondition = values?.paid === 'credito' ? 'credit' : values?.paid === 'contado' ? 'cash' : '';
  const whatsapp = typeof values?.whatsapp === 'string' ? values.whatsapp.trim() : '';
  const items = Array.isArray(values?.items) ? values.items : [];
  const seenProductIds = new Set();

  if (!businessId || !userId) throw new Error('No se pudo identificar la sesión o el negocio.');
  if (!customerName || customerName.length > 120) {
    throw new Error('El nombre del cliente es obligatorio y no puede superar 120 caracteres.');
  }
  if (!paymentCondition) throw new Error('Selecciona una condición de pago válida.');
  if (whatsapp && !VENEZUELA_WHATSAPP_PATTERN.test(whatsapp)) {
    throw new Error('Escribe el WhatsApp con el formato +584xxxxxxxxx.');
  }
  if (!items.length) throw new Error('Agrega al menos un producto a la venta.');

  const normalizedItems = items.map((item) => {
    const productId = typeof item?.productId === 'string' ? item.productId.trim() : '';
    const quantity = Number(item?.quantity);
    if (!productId || !Number.isInteger(quantity) || quantity <= 0) {
      throw new Error('Cada producto debe tener una cantidad entera mayor que cero.');
    }
    if (seenProductIds.has(productId)) throw new Error('No repitas productos en la venta.');
    seenProductIds.add(productId);
    return { productId, quantity };
  });

  return { customerName, paymentCondition, whatsapp, items: normalizedItems };
}

export async function listSales(businessId) {
  if (!businessId) throw new Error('No se pudo identificar el negocio para cargar sus ventas.');

  const { data, error } = await getSupabaseClient()
    .from('sales')
    .select('id, business_id, customer_name, payment_condition, status, total_amount, sold_at, created_at, sale_items(product_id, product_name, quantity, unit_price, line_total)')
    .eq('business_id', businessId)
    .order('sold_at', { ascending: false });

  if (error) throw new Error(error.message || 'No se pudieron cargar las ventas.');
  return data.map((row) => mapSale({
    ...row,
    items: row.sale_items,
  }));
}

export async function createSale(businessId, userId, values) {
  const sale = validateSale(businessId, userId, values);
  const { data, error } = await getSupabaseClient().rpc('create_sale_with_receivable', {
    p_business_id: businessId,
    p_customer_name: sale.customerName,
    p_payment_condition: sale.paymentCondition,
    p_whatsapp: sale.whatsapp,
    p_items: sale.items,
  });

  if (error) throw new Error(error.message || 'No se pudo registrar la venta.');
  if (!data?.id || !Array.isArray(data.items)) {
    throw new Error('Supabase no devolvió los datos de la venta registrada.');
  }

  return {
    sale: mapSale(data),
    receivable: data.receivable ? mapReceivable(data.receivable) : null,
    movements: (data.movements || []).map(mapInventoryAdjustment),
    productStocks: data.product_stocks || [],
  };
}

export async function undoSaleCreation(businessId, userId, sale) {
  if (!businessId || !userId || !sale?.id || !sale.createdAt) {
    throw new Error('No se pudo identificar la venta, la sesión o el negocio.');
  }
  if (sale.status === 'Anulada') throw new Error('La venta ya fue anulada.');
  if (Date.now() >= new Date(sale.createdAt).getTime() + 30_000) {
    throw new Error('El tiempo para deshacer la venta ya expiró.');
  }

  const { data, error } = await getSupabaseClient().rpc('undo_sale_creation', {
    p_business_id: businessId,
    p_sale_id: sale.id,
  });

  if (error) throw new Error(error.message || 'No se pudo deshacer la venta.');
  if (!data?.sale_id || !Array.isArray(data.product_stocks) || !Array.isArray(data.movements)) {
    throw new Error('Supabase no devolvió el resultado completo de la anulación.');
  }

  return {
    saleId: data.sale_id,
    receivableId: data.receivable_id,
    productStocks: data.product_stocks,
    movements: data.movements.map(mapInventoryAdjustment),
  };
}
