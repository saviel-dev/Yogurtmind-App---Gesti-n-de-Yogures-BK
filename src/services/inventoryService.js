import { getSupabaseClient } from '../lib/supabase.js';

function throwDatabaseError(error, fallbackMessage) {
  if (error?.code === '23505' && error.message?.includes('products_business_name_normalized_idx')) {
    throw new Error('Ya existe un producto con ese nombre en este negocio.');
  }
  if (error?.code === '23505' && error.message?.includes('products_business_sku_idx')) {
    throw new Error('Ya existe un producto con ese código.');
  }
  if (error?.code === '23503') {
    throw new Error('No se puede eliminar un producto que tiene ventas asociadas.');
  }
  throw new Error(error?.message || fallbackMessage);
}

function mapProduct(row) {
  return {
    id: row.id,
    name: row.name,
    stock: Number(row.stock),
    price: Number(row.unit_price),
  };
}

function validateProductValues(values) {
  const name = typeof values?.name === 'string' ? values.name.trim() : '';
  if (values?.stock === null || values?.stock === undefined
    || (typeof values.stock === 'string' && !values.stock.trim())) {
    throw new Error('El stock es obligatorio.');
  }
  if (values?.price === null || values?.price === undefined
    || (typeof values.price === 'string' && !values.price.trim())) {
    throw new Error('El precio es obligatorio.');
  }
  const stock = Number(values?.stock);
  const price = Number(values?.price);

  if (!name || name.length > 100) {
    throw new Error('El nombre del producto es obligatorio y no puede superar 100 caracteres.');
  }
  if (!Number.isInteger(stock) || stock < 0) {
    throw new Error('El stock debe ser un número entero igual o mayor que cero.');
  }
  if (!Number.isFinite(price) || price < 0) {
    throw new Error('El precio debe ser un número válido igual o mayor que cero.');
  }
  return { name, stock, price };
}

export async function getCurrentBusinessId(userId) {
  if (!userId) throw new Error('No se pudo identificar al usuario autenticado.');
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('business_members')
    .select('business_id')
    .eq('user_id', userId)
    .order('created_at', { ascending: true })
    .limit(2);

  if (error) throwDatabaseError(error, 'No se pudo consultar el negocio del usuario.');
  if (!data?.length) {
    throw new Error('Tu usuario todavía no está asociado a un negocio en Supabase.');
  }
  if (data.length > 1) {
    throw new Error('Tu usuario pertenece a varios negocios; selecciona uno antes de usar Inventario.');
  }
  return data[0].business_id;
}

export async function listProducts(businessId) {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('products')
    .select('id, name, stock, unit_price')
    .eq('business_id', businessId)
    .eq('is_active', true)
    .order('created_at', { ascending: false });

  if (error) throwDatabaseError(error, 'No se pudo cargar el inventario.');
  return data.map(mapProduct);
}

export async function assertProductNameAvailable(businessId, name, excludeProductId = null) {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('is_product_name_available', {
    p_business_id: businessId,
    p_name: name.trim(),
    p_exclude_id: excludeProductId,
  });

  if (error) throwDatabaseError(error, 'No se pudo validar el nombre del producto en la base de datos.');
  if (data !== true) {
    throw new Error('Ya existe un producto con ese nombre en este negocio.');
  }
}

export async function createProduct(businessId, userId, values) {
  const supabase = getSupabaseClient();
  const product = validateProductValues(values);
  if (!businessId || !userId) throw new Error('No se pudo identificar la sesión o el negocio.');
  await assertProductNameAvailable(businessId, product.name);

  const { data, error } = await supabase
    .from('products')
    .insert({
      business_id: businessId,
      created_by: userId,
      name: product.name,
      stock: product.stock,
      unit_price: product.price,
    })
    .select('id, name, stock, unit_price')
    .single();

  if (error) throwDatabaseError(error, 'No se pudo crear el producto.');
  return mapProduct(data);
}

export async function updateProduct(businessId, productId, values) {
  const supabase = getSupabaseClient();
  const product = validateProductValues(values);
  if (!businessId || !productId) throw new Error('No se pudo identificar el negocio o el producto.');
  await assertProductNameAvailable(businessId, product.name, productId);

  const { data, error } = await supabase
    .from('products')
    .update({
      name: product.name,
      stock: product.stock,
      unit_price: product.price,
    })
    .eq('business_id', businessId)
    .eq('id', productId)
    .select('id, name, stock, unit_price')
    .maybeSingle();

  if (error) throwDatabaseError(error, 'No se pudo actualizar el producto.');
  if (!data) throw new Error('El producto ya no existe o no tienes permiso para modificarlo.');
  return mapProduct(data);
}

export async function deleteProducts(businessId, productIds) {
  if (!businessId || !Array.isArray(productIds) || productIds.length === 0) {
    throw new Error('Selecciona al menos un producto para eliminar.');
  }
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('products')
    .update({ is_active: false })
    .eq('business_id', businessId)
    .in('id', productIds)
    .select('id');

  if (error) throwDatabaseError(error, 'No se pudieron eliminar los productos.');
  if (data.length !== productIds.length) {
    throw new Error('Algunos productos no existen o no tienes permiso para darlos de baja.');
  }
  return data.length;
}
