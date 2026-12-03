import { getSupabaseClient } from '../lib/supabase.js';

const LOGO_BUCKET = 'business-logos';
const MAX_LOGO_BYTES = 1024 * 1024;
const LOGO_TYPES = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

function mapBusinessSettings(row) {
  return {
    businessName: row.name,
    businessDescription: row.description,
    logoData: row.logo_url || '',
    currencySymbol: row.currency_symbol,
  };
}

function validateSettings(values) {
  const businessName = typeof values?.businessName === 'string' ? values.businessName.trim() : '';
  const businessDescription = typeof values?.businessDescription === 'string'
    ? values.businessDescription.trim()
    : '';
  const logoData = typeof values?.logoData === 'string' ? values.logoData : '';
  const currencySymbol = values?.currencySymbol;

  if (!businessName || businessName.length > 80) {
    throw new Error('El nombre del negocio es obligatorio y no puede superar 80 caracteres.');
  }
  if (businessDescription.length > 500) {
    throw new Error('La descripción no puede superar 500 caracteres.');
  }
  if (!['Bs', '$'].includes(currencySymbol)) {
    throw new Error('Selecciona una moneda válida.');
  }

  return { businessName, businessDescription, logoData, currencySymbol };
}

function decodeLogoData(logoData) {
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(logoData);
  if (!match) {
    throw new Error('El logo debe ser una imagen JPG, PNG o WebP válida.');
  }

  let decoded;
  try {
    decoded = atob(match[2]);
  } catch {
    throw new Error('No se pudo interpretar el archivo del logo.');
  }
  if (decoded.length > MAX_LOGO_BYTES) {
    throw new Error('El logo debe pesar 1 MB o menos.');
  }

  const bytes = Uint8Array.from(decoded, (character) => character.charCodeAt(0));
  return {
    blob: new Blob([bytes], { type: match[1] }),
    extension: LOGO_TYPES[match[1]],
    contentType: match[1],
  };
}

function getLogoStoragePath(logoUrl, businessId) {
  if (!logoUrl) return null;

  try {
    const url = new URL(logoUrl);
    const prefix = `/storage/v1/object/public/${LOGO_BUCKET}/`;
    const prefixIndex = url.pathname.indexOf(prefix);
    if (prefixIndex < 0) return null;

    const path = decodeURIComponent(url.pathname.slice(prefixIndex + prefix.length));
    return path.startsWith(`${businessId}/`) ? path : null;
  } catch {
    return null;
  }
}

async function removeLogo(supabase, path) {
  if (!path) return;
  const { error } = await supabase.storage.from(LOGO_BUCKET).remove([path]);
  if (error) throw new Error(error.message || 'No se pudo eliminar el logo anterior.');
}

export async function getBusinessSettings(businessId) {
  if (!businessId) throw new Error('No se pudo identificar el negocio.');

  const { data, error } = await getSupabaseClient()
    .from('businesses')
    .select('name, description, logo_url, currency_symbol')
    .eq('id', businessId)
    .maybeSingle();

  if (error) throw new Error(error.message || 'No se pudieron cargar los ajustes del negocio.');
  if (!data) throw new Error('El negocio no existe o no tienes permiso para consultarlo.');
  return mapBusinessSettings(data);
}

export async function saveBusinessSettings(businessId, values) {
  if (!businessId) throw new Error('No se pudo identificar el negocio.');
  const settings = validateSettings(values);
  const supabase = getSupabaseClient();
  const currentSettings = await getBusinessSettings(businessId);
  const logoChanged = settings.logoData !== currentSettings.logoData;
  const oldLogoPath = getLogoStoragePath(currentSettings.logoData, businessId);
  let newLogoPath = null;
  let logoUrl = currentSettings.logoData || null;

  if (logoChanged && settings.logoData) {
    const logo = decodeLogoData(settings.logoData);
    newLogoPath = `${businessId}/logo-${crypto.randomUUID()}.${logo.extension}`;
    const { error: uploadError } = await supabase.storage
      .from(LOGO_BUCKET)
      .upload(newLogoPath, logo.blob, {
        contentType: logo.contentType,
        upsert: false,
      });

    if (uploadError) {
      throw new Error(uploadError.message || 'No se pudo subir el logo del negocio.');
    }

    logoUrl = supabase.storage.from(LOGO_BUCKET).getPublicUrl(newLogoPath).data.publicUrl;
  } else if (logoChanged) {
    logoUrl = null;
  }

  const update = {
    name: settings.businessName,
    description: settings.businessDescription,
    currency_symbol: settings.currencySymbol,
  };
  if (logoChanged) update.logo_url = logoUrl;

  const { data, error } = await supabase
    .from('businesses')
    .update(update)
    .eq('id', businessId)
    .select('name, description, logo_url, currency_symbol')
    .maybeSingle();

  if (error || !data) {
    if (newLogoPath) {
      try {
        await removeLogo(supabase, newLogoPath);
      } catch (cleanupError) {
        throw new Error(
          `${error?.message || 'No se pudieron guardar los ajustes.'} También falló la limpieza del logo nuevo: ${cleanupError.message}`,
        );
      }
    }
    if (error) throw new Error(error.message || 'No se pudieron guardar los ajustes del negocio.');
    throw new Error('El negocio no existe o no tienes permiso para modificarlo.');
  }

  if (logoChanged && oldLogoPath && oldLogoPath !== newLogoPath) {
    await removeLogo(supabase, oldLogoPath);
  }

  return mapBusinessSettings(data);
}
