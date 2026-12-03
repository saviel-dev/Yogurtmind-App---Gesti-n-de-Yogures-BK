import { getSupabaseClient } from '../lib/supabase.js';

export function mapInventoryAdjustment(row) {
  const isEntry = row.quantity_change > 0;
  const quantity = Math.abs(Number(row.quantity_change));
  const occurredAt = new Date(row.occurred_at);
  const productName = row.product_name || 'Producto';

  return {
    id: row.id,
    type: 'Movimiento',
    productId: row.product_id,
    productName,
    quantity,
    quantityChange: Number(row.quantity_change),
    stockAfter: row.stock_after == null ? null : Number(row.stock_after),
    reason: row.reason,
    description: `${productName} — ${row.reason}`,
    status: 'Registrado',
    sign: isEntry ? '+' : '-',
    amount: quantity,
    date: Number.isNaN(occurredAt.getTime())
      ? 'Fecha no disponible'
      : new Intl.DateTimeFormat('es-VE', {
          dateStyle: 'short',
          timeStyle: 'short',
        }).format(occurredAt),
    createdAt: row.created_at,
  };
}

function validateAdjustment(businessId, values) {
  const productId = typeof values?.productId === 'string' ? values.productId.trim() : '';
  const direction = values?.direction;
  const reason = typeof values?.reason === 'string' ? values.reason.trim() : '';
  const rawQuantity = String(values?.quantity ?? '').trim();
  const quantity = Number(rawQuantity);

  if (!businessId) throw new Error('No se pudo identificar el negocio.');
  if (!productId) throw new Error('Selecciona un producto.');
  if (direction !== 'entry' && direction !== 'exit') {
    throw new Error('Selecciona si es una entrada o una salida.');
  }
  if (!rawQuantity || !Number.isInteger(quantity) || quantity <= 0) {
    throw new Error('La cantidad debe ser un número entero mayor que cero.');
  }
  if (!reason || reason.length > 300) {
    throw new Error('El motivo es obligatorio y no puede superar 300 caracteres.');
  }

  return { productId, direction, quantity, reason };
}

export async function listInventoryAdjustments(businessId) {
  if (!businessId) throw new Error('No se pudo identificar el negocio para cargar sus movimientos.');

  const supabase = getSupabaseClient();
  const [adjustmentsResult, productsResult] = await Promise.all([
    supabase
      .from('inventory_adjustments')
      .select('id, product_id, quantity_change, reason, occurred_at, created_at')
      .eq('business_id', businessId)
      .order('occurred_at', { ascending: false }),
    supabase
      .from('products')
      .select('id, name')
      .eq('business_id', businessId),
  ]);

  if (adjustmentsResult.error) {
    throw new Error(adjustmentsResult.error.message || 'No se pudieron cargar los movimientos.');
  }
  if (productsResult.error) {
    throw new Error(productsResult.error.message || 'No se pudieron consultar los nombres de productos.');
  }

  const productNames = new Map(productsResult.data.map((product) => [product.id, product.name]));
  return adjustmentsResult.data.map((row) => mapInventoryAdjustment({
    ...row,
    product_name: productNames.get(row.product_id),
    stock_after: null,
  }));
}

export async function createInventoryAdjustment(businessId, values) {
  const adjustment = validateAdjustment(businessId, values);
  const { data, error } = await getSupabaseClient().rpc('create_inventory_adjustment', {
    p_business_id: businessId,
    p_product_id: adjustment.productId,
    p_direction: adjustment.direction,
    p_quantity: adjustment.quantity,
    p_reason: adjustment.reason,
  });

  if (error) {
    throw new Error(error.message || 'No se pudo registrar el movimiento de inventario.');
  }

  const row = Array.isArray(data) ? data[0] : data;
  if (!row) throw new Error('Supabase no devolvió el movimiento registrado.');
  return mapInventoryAdjustment(row);
}
