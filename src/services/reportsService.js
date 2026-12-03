import { getSupabaseClient } from '../lib/supabase.js';
import { listInventoryAdjustments } from './inventoryAdjustmentService.js';
import { listProducts } from './inventoryService.js';
import { listReceivablePayments, listReceivables } from './receivablesService.js';
import { listSales } from './salesService.js';
import { getBusinessSettings } from './businessSettingsService.js';

function dateInCaracas(value) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Caracas',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(value);
  const fields = Object.fromEntries(parts.map(({ type, value: part }) => [type, part]));
  return `${fields.year}-${fields.month}-${fields.day}`;
}

function defaultReportPeriod() {
  const today = new Date();
  const endDate = dateInCaracas(today);
  return { startDate: `${endDate.slice(0, 7)}-01`, endDate };
}

function validateReportPeriod(period) {
  const defaults = defaultReportPeriod();
  const startDate = period?.startDate || defaults.startDate;
  const endDate = period?.endDate || defaults.endDate;
  const isValidDate = (value) => {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
  };

  if (!isValidDate(startDate) || !isValidDate(endDate) || endDate < startDate) {
    throw new Error('Selecciona un período de reporte válido.');
  }
  return { startDate, endDate };
}

function mapFinancialMovement(row) {
  const occurredAt = new Date(row.occurred_at);
  return {
    id: row.id,
    type: 'Movimiento',
    description: row.description,
    sign: row.movement_type === 'income' ? '+' : '-',
    amount: Number(row.amount),
    status: 'Registrado',
    date: Number.isNaN(occurredAt.getTime())
      ? 'Fecha no disponible'
      : new Intl.DateTimeFormat('es-VE', {
          dateStyle: 'short',
          timeStyle: 'short',
        }).format(occurredAt),
    createdAt: row.occurred_at,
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

function validateSummary(summary) {
  const numericFields = [
    'salesCount',
    'salesAmount',
    'collectedAmount',
    'receivableCount',
    'receivableAmount',
    'lowStockCount',
    'productCount',
  ];
  if (!summary || !Array.isArray(summary.dailySales)) {
    throw new Error('Supabase no devolvió el resumen del reporte.');
  }

  for (const field of numericFields) {
    if (!Number.isFinite(Number(summary[field]))) {
      throw new Error(`Supabase devolvió un valor inválido para ${field}.`);
    }
  }

  return {
    ...summary,
    ...Object.fromEntries(numericFields.map((field) => [field, Number(summary[field])])),
    dailySales: summary.dailySales.map((row) => ({
      ...row,
      amount: Number(row.amount),
      count: Number(row.count),
    })),
  };
}

export async function getBusinessReportData(businessId, period) {
  if (!businessId) throw new Error('No se pudo identificar el negocio para generar el reporte.');
  const selectedPeriod = validateReportPeriod(period);
  const supabase = getSupabaseClient();
  const [
    summaryResult,
    sales,
    receivables,
    receivablePayments,
    inventoryProducts,
    inventoryAdjustments,
    businessSettings,
    movementsResult,
  ] = await Promise.all([
    supabase.rpc('get_business_report_summary', {
      p_business_id: businessId,
      p_period_start: selectedPeriod.startDate,
      p_period_end: selectedPeriod.endDate,
    }),
    listSales(businessId),
    listReceivables(businessId),
    listReceivablePayments(businessId),
    listProducts(businessId),
    listInventoryAdjustments(businessId),
    getBusinessSettings(businessId),
    supabase
      .from('movements')
      .select('id, movement_type, description, amount, occurred_at')
      .eq('business_id', businessId)
      .order('occurred_at', { ascending: false }),
  ]);

  if (summaryResult.error) {
    throw new Error(summaryResult.error.message || 'No se pudo generar el resumen del reporte.');
  }
  if (movementsResult.error) {
    throw new Error(movementsResult.error.message || 'No se pudieron cargar los movimientos financieros.');
  }

  const summary = validateSummary(summaryResult.data);
  const activities = [
    ...syncSalesWithReceivables(sales, receivables),
    ...receivables,
    ...movementsResult.data.map(mapFinancialMovement),
  ].sort((left, right) => new Date(right.createdAt) - new Date(left.createdAt));

  return {
    period: selectedPeriod,
    summary,
    activities,
    inventoryProducts,
    inventoryAdjustments,
    receivablePayments,
    businessSettings,
  };
}
