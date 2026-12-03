import ExcelJS from 'exceljs';
import { getActivityDate, getCustomerName, getMonthlySalesData } from './data.js';

const COLORS = {
  title: 'FF10251D',
  header: 'FF176B45',
  text: 'FF1F2937',
  muted: 'FF64748B',
  border: 'FFE2E8F0',
  stripe: 'FFF3F7F5',
  total: 'FFE7F5EC',
  success: 'FF15803D',
  warning: 'FFB45309',
  danger: 'FFB91C1C',
};

function currencyFormat(symbol) {
  const escapedSymbol = symbol.replace(/"/g, '""');
  return `"${escapedSymbol}" #,##0.00;[Red]-"${escapedSymbol}" #,##0.00`;
}
const DATE_FORMAT = 'dd/mm/yyyy hh:mm';

function activityDate(activity, today) {
  const date = getActivityDate(activity, today);
  if (!date) return activity.date || 'Sin fecha';

  const time = String(activity.date || '').match(/(?:,\s*|\s)(\d{1,2}):(\d{2})/);
  if (time && !activity.createdAt) {
    date.setHours(Number(time[1]), Number(time[2]), 0, 0);
  }
  return date;
}

function activityDetails(description) {
  return String(description || '').split(/\s+[—–-]\s+/u).slice(1).join(' — ').trim();
}

function createSheet(workbook, {
  name,
  title,
  subtitle,
  columns,
  rows,
  totals,
  tabColor,
  currencySymbol,
}) {
  const worksheet = workbook.addWorksheet(name, {
    properties: { tabColor: { argb: tabColor } },
  });
  worksheet.properties.defaultRowHeight = 21;
  columns.forEach((column, index) => {
    worksheet.getColumn(index + 1).width = column.width;
  });
  worksheet.mergeCells(1, 1, 1, columns.length);
  worksheet.mergeCells(2, 1, 2, columns.length);
  worksheet.getCell(1, 1).value = title;
  worksheet.getCell(2, 1).value = subtitle;
  worksheet.getRow(1).height = 32;
  worksheet.getRow(2).height = 24;
  for (let column = 1; column <= columns.length; column += 1) {
    const titleCell = worksheet.getCell(1, column);
    titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.title } };
    titleCell.font = { name: 'Aptos Display', size: 16, bold: true, color: { argb: 'FFFFFFFF' } };
    titleCell.alignment = { vertical: 'middle' };
    const subtitleCell = worksheet.getCell(2, column);
    subtitleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F3' } };
    subtitleCell.font = { name: 'Aptos', size: 10, color: { argb: COLORS.muted }, italic: true };
    subtitleCell.alignment = { vertical: 'middle' };
  }
  worksheet.addRow([]);

  const headerRow = worksheet.addRow(columns.map((column) => column.header));
  headerRow.height = 27;
  headerRow.eachCell({ includeEmpty: true }, (cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.header } };
    cell.font = { name: 'Aptos', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.alignment = { vertical: 'middle', wrapText: true };
    cell.border = { bottom: { style: 'medium', color: { argb: COLORS.title } } };
  });

  rows.forEach((record, rowIndex) => {
    const row = worksheet.addRow(columns.map((column) => record[column.key] ?? null));
    row.height = 23;
    row.eachCell({ includeEmpty: true }, (cell, columnIndex) => {
      const column = columns[columnIndex - 1];
      cell.font = { name: 'Aptos', size: 10, color: { argb: COLORS.text } };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: rowIndex % 2 === 0 ? 'FFFFFFFF' : COLORS.stripe },
      };
      cell.alignment = {
        vertical: 'middle',
        horizontal: column.format === 'currency' || column.format === 'number' ? 'right' : 'left',
        wrapText: column.wrap === true,
      };
      cell.border = { bottom: { style: 'hair', color: { argb: COLORS.border } } };
      if (column.format === 'currency') cell.numFmt = currencyFormat(currencySymbol);
      if (column.format === 'number') cell.numFmt = '#,##0.##';
      if (column.format === 'date') cell.numFmt = DATE_FORMAT;

      if (column.key === 'status') {
        const status = String(cell.value || '').toLocaleLowerCase('es');
        const color = status.includes('pendiente') || status.includes('alerta')
          ? COLORS.warning
          : status.includes('egreso')
            ? COLORS.danger
            : status.includes('completado') || status.includes('verificado')
              ? COLORS.success
              : null;
        if (color) cell.font = { name: 'Aptos', size: 10, bold: true, color: { argb: color } };
      }
    });
  });

  if (totals) {
    const totalRow = worksheet.addRow(columns.map((column) => totals[column.key] ?? null));
    totalRow.height = 25;
    totalRow.eachCell({ includeEmpty: true }, (cell, columnIndex) => {
      const column = columns[columnIndex - 1];
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.total } };
      cell.font = { name: 'Aptos', size: 10, bold: true, color: { argb: COLORS.success } };
      cell.alignment = {
        vertical: 'middle',
        horizontal: column.format === 'currency' || column.format === 'number' ? 'right' : 'left',
      };
      cell.border = { top: { style: 'thin', color: { argb: 'FF86C99E' } } };
      if (column.format === 'currency') cell.numFmt = currencyFormat(currencySymbol);
      if (column.format === 'number') cell.numFmt = '#,##0.##';
    });
  }

  worksheet.autoFilter = {
    from: { row: 4, column: 1 },
    to: { row: Math.max(4, rows.length + 4), column: columns.length },
  };
  worksheet.views = [{ state: 'frozen', ySplit: 4, showGridLines: false }];
  worksheet.pageSetup = {
    orientation: 'landscape',
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    paperSize: 9,
  };
  return worksheet;
}

export async function createReportWorkbook({
  kpis,
  activities,
  inventoryProducts,
  email,
  remember30Days,
  businessName = 'Yogurtmind',
  businessDescription = '',
  currencySymbol = 'Bs',
}) {
  const workbook = new ExcelJS.Workbook();
  const today = new Date();
  const month = new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric' }).format(today);
  const generatedAt = new Intl.DateTimeFormat('es-VE', { dateStyle: 'long', timeStyle: 'short' }).format(today);
  const monthlySales = getMonthlySalesData(activities, today);
  const monthlySalesTotal = monthlySales.reduce((total, day) => total + day.amount, 0);

  workbook.creator = businessName;
  workbook.subject = `Reporte de gestión de ${month}`;
  workbook.title = `${businessName} — Reporte de ${month}`;
  workbook.created = today;
  workbook.modified = today;
  workbook.company = businessName;

  createSheet(workbook, {
    name: 'Resumen',
    title: `${businessName} | Resumen de gestión`,
    subtitle: `Periodo: ${month} · Generado el ${generatedAt}`,
    tabColor: 'FF176B45',
    currencySymbol,
    columns: [
      { key: 'metric', header: 'Indicador', width: 32, wrap: true },
      { key: 'amount', header: `Monto (${currencySymbol})`, width: 20, format: 'currency' },
      { key: 'quantity', header: 'Cantidad', width: 15, format: 'number' },
      { key: 'detail', header: 'Detalle', width: 32, wrap: true },
    ],
    rows: [
      { metric: 'Facturado total', amount: kpis.salesAmount, quantity: kpis.salesCount, detail: 'Ventas registradas' },
      { metric: 'Cobrado efectivo', amount: kpis.collectedAmount, detail: 'Total cobrado' },
      { metric: 'Cuentas por cobrar', amount: kpis.receivableAmount, quantity: kpis.receivableCount, detail: 'Pendientes de pago' },
      { metric: 'Alertas de inventario', quantity: kpis.lowStockCount, detail: 'Productos con bajo stock' },
      { metric: 'Productos en inventario', quantity: inventoryProducts.length, detail: 'Productos registrados' },
      { metric: 'Ventas del registro mensual', amount: monthlySalesTotal, detail: 'Suma de ventas disponibles en la hoja Reporte mensual' },
    ],
  });

  const inventoryRows = inventoryProducts.map((product) => ({
    id: product.id,
    name: product.name,
    stock: product.stock,
    price: product.price,
    stockValue: product.stock * product.price,
  }));
  createSheet(workbook, {
    name: 'Inventario',
    title: `${businessName} | Inventario`,
    subtitle: `${inventoryRows.length} productos registrados · Generado el ${generatedAt}`,
    tabColor: 'FF0EA5E9',
    currencySymbol,
    columns: [
      { key: 'id', header: 'Código', width: 16 },
      { key: 'name', header: 'Producto', width: 38, wrap: true },
      { key: 'stock', header: 'Existencias (unid.)', width: 20, format: 'number' },
      { key: 'price', header: `Precio unitario (${currencySymbol})`, width: 22, format: 'currency' },
      { key: 'stockValue', header: `Valor en inventario (${currencySymbol})`, width: 25, format: 'currency' },
    ],
    rows: inventoryRows,
    totals: {
      id: '',
      name: 'Total',
      stock: inventoryRows.reduce((total, product) => total + product.stock, 0),
      stockValue: inventoryRows.reduce((total, product) => total + product.stockValue, 0),
    },
  });

  const sales = activities.filter((activity) => activity.type === 'Venta');
  const activeSales = sales.filter((sale) => sale.status !== 'Anulada');
  const saleRows = sales.map((sale) => ({
    reference: sale.id,
    date: activityDate(sale, today),
    customer: sale.customer || 'No especificado',
    description: sale.description,
    payment: sale.paid === 'contado' ? 'Pagado al instante' : sale.paid === 'credito' ? 'A crédito' : 'No especificado',
    status: sale.status,
    amount: sale.amount,
  }));
  createSheet(workbook, {
    name: 'Ventas',
    title: `${businessName} | Registro de ventas`,
    subtitle: `${saleRows.length} ventas · Generado el ${generatedAt}`,
    tabColor: 'FF16A34A',
    currencySymbol,
    columns: [
      { key: 'reference', header: 'Referencia', width: 16 },
      { key: 'date', header: 'Fecha', width: 21, format: 'date' },
      { key: 'customer', header: 'Cliente', width: 24, wrap: true },
      { key: 'description', header: 'Descripción / pedido', width: 48, wrap: true },
      { key: 'payment', header: 'Forma de pago', width: 22 },
      { key: 'status', header: 'Estado', width: 18 },
      { key: 'amount', header: `Monto (${currencySymbol})`, width: 20, format: 'currency' },
    ],
    rows: saleRows,
    totals: {
      reference: '',
      description: 'Total facturado',
      amount: activeSales.reduce((total, sale) => total + sale.amount, 0),
    },
  });

  const saleDetailRows = activeSales.flatMap((sale) => {
    const date = activityDate(sale, today);
    if (!Array.isArray(sale.items) || !sale.items.length) {
      return [{
        reference: sale.id,
        date,
        customer: sale.customer || 'No especificado',
        productId: '',
        product: 'Detalle no disponible en el registro',
        quantity: null,
        unitPrice: null,
        lineTotal: sale.amount,
      }];
    }
    return sale.items.map((item) => ({
      reference: sale.id,
      date,
      customer: sale.customer || 'No especificado',
      productId: item.productId,
      product: item.name,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      lineTotal: item.lineTotal,
    }));
  });
  createSheet(workbook, {
    name: 'Detalle de ventas',
    title: `${businessName} | Detalle de productos vendidos`,
    subtitle: `${saleDetailRows.length} líneas de venta · Generado el ${generatedAt}`,
    tabColor: 'FF22C55E',
    currencySymbol,
    columns: [
      { key: 'reference', header: 'Venta', width: 16 },
      { key: 'date', header: 'Fecha', width: 21, format: 'date' },
      { key: 'customer', header: 'Cliente', width: 24, wrap: true },
      { key: 'productId', header: 'Código producto', width: 19 },
      { key: 'product', header: 'Producto / detalle', width: 42, wrap: true },
      { key: 'quantity', header: 'Cantidad', width: 14, format: 'number' },
      { key: 'unitPrice', header: `Precio unitario (${currencySymbol})`, width: 22, format: 'currency' },
      { key: 'lineTotal', header: `Subtotal (${currencySymbol})`, width: 20, format: 'currency' },
    ],
    rows: saleDetailRows,
    totals: {
      product: 'Total detallado',
      lineTotal: saleDetailRows.reduce((total, item) => total + item.lineTotal, 0),
    },
  });

  const receivables = activities.filter((activity) => activity.type === 'Cuenta por cobrar');
  const receivableRows = receivables.map((account) => ({
    reference: account.id,
    customer: getCustomerName(account.description),
    whatsapp: account.whatsapp || '',
    detail: activityDetails(account.description),
    date: activityDate(account, today),
    status: account.status,
    amount: account.amount,
  }));
  createSheet(workbook, {
    name: 'Cuentas por cobrar',
    title: `${businessName} | Cuentas por cobrar`,
    subtitle: `${receivableRows.length} cuentas registradas · Generado el ${generatedAt}`,
    tabColor: 'FFF59E0B',
    currencySymbol,
    columns: [
      { key: 'reference', header: 'Referencia', width: 18 },
      { key: 'customer', header: 'Cliente', width: 26, wrap: true },
      { key: 'whatsapp', header: 'WhatsApp', width: 22 },
      { key: 'detail', header: 'Pedido / detalle', width: 42, wrap: true },
      { key: 'date', header: 'Fecha', width: 21, format: 'date' },
      { key: 'status', header: 'Estado', width: 18 },
      { key: 'amount', header: `Saldo pendiente (${currencySymbol})`, width: 24, format: 'currency' },
    ],
    rows: receivableRows,
    totals: {
      reference: '',
      customer: 'Total pendiente',
      amount: receivables.reduce((total, account) => total + account.amount, 0),
    },
  });

  const movements = activities.filter((activity) => activity.type === 'Movimiento');
  const movementRows = movements.map((movement) => ({
    reference: movement.id,
    date: activityDate(movement, today),
    description: movement.description,
    direction: movement.sign === '+' ? 'Ingreso' : movement.sign === '-' ? 'Egreso' : 'Ajuste',
    status: movement.status,
    amount: movement.sign === '-' ? -movement.amount : movement.amount,
  }));
  createSheet(workbook, {
    name: 'Movimientos',
    title: `${businessName} | Movimientos del negocio`,
    subtitle: `${movementRows.length} movimientos registrados · Generado el ${generatedAt}`,
    tabColor: 'FF0EA5E9',
    currencySymbol,
    columns: [
      { key: 'reference', header: 'Referencia', width: 18 },
      { key: 'date', header: 'Fecha', width: 21, format: 'date' },
      { key: 'description', header: 'Concepto', width: 48, wrap: true },
      { key: 'direction', header: 'Tipo', width: 16 },
      { key: 'status', header: 'Estado', width: 18 },
      { key: 'amount', header: `Monto neto (${currencySymbol})`, width: 22, format: 'currency' },
    ],
    rows: movementRows,
    totals: {
      reference: '',
      description: 'Balance neto',
      amount: movementRows.reduce((total, movement) => total + movement.amount, 0),
    },
  });

  const monthlyRows = monthlySales.map((day, index) => ({
    date: new Date(today.getFullYear(), today.getMonth(), index + 1),
    sales: day.amount,
    transactions: day.count,
  }));
  createSheet(workbook, {
    name: 'Reporte mensual',
    title: `${businessName} | Ventas diarias de ${month}`,
    subtitle: `Ventas disponibles del 1 al ${today.getDate()} · Este detalle alimenta el gráfico mensual de la aplicación`,
    tabColor: 'FF8B5CF6',
    currencySymbol,
    columns: [
      { key: 'date', header: 'Fecha', width: 20, format: 'date' },
      { key: 'sales', header: `Ventas facturadas (${currencySymbol})`, width: 26, format: 'currency' },
      { key: 'transactions', header: 'Cantidad de ventas', width: 22, format: 'number' },
    ],
    rows: monthlyRows,
    totals: {
      date: 'Total registrado',
      sales: monthlySalesTotal,
      transactions: monthlySales.reduce((total, day) => total + day.count, 0),
    },
  });

  createSheet(workbook, {
    name: 'Ajustes',
    title: `${businessName} | Preferencias de la aplicación`,
    subtitle: `Información de configuración incluida en la exportación · ${generatedAt}`,
    tabColor: 'FF64748B',
    currencySymbol,
    columns: [
      { key: 'setting', header: 'Preferencia', width: 32 },
      { key: 'value', header: 'Valor', width: 42, wrap: true },
    ],
    rows: [
      { setting: 'Cuenta activa', value: email || 'No disponible' },
      { setting: 'Tema visual', value: 'Oscuro' },
      { setting: 'Persistencia de sesión', value: remember30Days ? '30 días' : 'Sesión temporal' },
      { setting: 'Nombre del negocio', value: businessName },
      { setting: 'Descripción del negocio', value: businessDescription || 'Sin descripción' },
      { setting: 'Simbología de moneda', value: currencySymbol },
    ],
  });

  return workbook.xlsx.writeBuffer();
}
