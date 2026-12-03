import { useEffect } from 'react';
import { ImageDown, X } from 'lucide-react';
import { formatCurrency } from '../data.js';

function getTicketItems(sale) {
  if (sale.items?.length) {
    return sale.items.map((item) => ({
      name: item.name,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      lineTotal: item.lineTotal ?? item.unitPrice * item.quantity,
    }));
  }
  return [{ name: sale.description, quantity: null, unitPrice: null, lineTotal: sale.amount }];
}

function drawWrappedText(context, value, x, y, maxWidth, lineHeight) {
  const words = String(value).split(/\s+/);
  let line = '';
  let lineCount = 0;

  words.forEach((word) => {
    const nextLine = line ? `${line} ${word}` : word;
    if (line && context.measureText(nextLine).width > maxWidth) {
      context.fillText(line, x, y + lineCount * lineHeight);
      line = word;
      lineCount += 1;
    } else {
      line = nextLine;
    }
  });

  if (line) {
    context.fillText(line, x, y + lineCount * lineHeight);
    lineCount += 1;
  }

  return lineCount * lineHeight;
}

function createTicketImage(sale, items, customer, payment) {
  const width = 720;
  const padding = 50;
  const estimatedItemsHeight = items.reduce((height, item) => (
    height + Math.max(1, Math.ceil(item.name.length / 54)) * 20 + (item.quantity ? 19 : 0) + 22
  ), 0);
  const extraCustomerHeight = Math.max(0, Math.ceil(customer.length / 65) - 1) * 20;
  const height = 430 + extraCustomerHeight + estimatedItemsHeight;
  const canvas = document.createElement('canvas');
  canvas.width = width * 2;
  canvas.height = height * 2;
  const context = canvas.getContext('2d');

  if (!context) throw new Error('No fue posible crear el lienzo para el ticket.');

  context.scale(2, 2);
  context.fillStyle = '#f7f6f0';
  context.fillRect(0, 0, width, height);

  const drawRule = (y) => {
    context.beginPath();
    context.setLineDash([6, 5]);
    context.strokeStyle = '#a8aca4';
    context.lineWidth = 1;
    context.moveTo(padding, y);
    context.lineTo(width - padding, y);
    context.stroke();
    context.setLineDash([]);
  };
  const drawText = (text, x, y, font, color, align = 'left') => {
    context.font = font;
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(String(text), x, y);
  };

  drawText('YOGURTMIND', width / 2, 54, '700 22px Arial, sans-serif', '#18804d', 'center');
  drawText('TICKET DE VENTA', width / 2, 82, '600 13px Arial, sans-serif', '#69716c', 'center');
  drawRule(105);
  drawText('REFERENCIA', padding, 135, '600 12px Arial, sans-serif', '#69716c');
  drawText(sale.id, width - padding, 135, '600 14px Arial, sans-serif', '#202620', 'right');
  drawText('FECHA', padding, 164, '600 12px Arial, sans-serif', '#69716c');
  drawText(sale.date, width - padding, 164, '500 14px Arial, sans-serif', '#202620', 'right');
  drawText('VENDIDO A', padding, 197, '600 12px Arial, sans-serif', '#69716c');
  context.font = '500 15px Arial, sans-serif';
  const customerHeight = drawWrappedText(context, customer, padding, 220, width - padding * 2, 20);
  const paymentY = 252 + Math.max(0, customerHeight - 20);
  drawText('PAGO', padding, paymentY, '600 12px Arial, sans-serif', '#69716c');
  drawText(payment, width - padding, paymentY, '600 14px Arial, sans-serif', '#202620', 'right');
  drawRule(paymentY + 21);
  drawText('PRODUCTO', padding, paymentY + 47, '600 12px Arial, sans-serif', '#69716c');
  drawText('IMPORTE', width - padding, paymentY + 47, '600 12px Arial, sans-serif', '#69716c', 'right');

  let y = paymentY + 76;
  items.forEach((item) => {
    context.font = '500 15px Arial, sans-serif';
    context.textAlign = 'left';
    context.fillStyle = '#202620';
    const nameHeight = drawWrappedText(context, item.name, padding, y, 440, 20);
    drawText(formatCurrency(item.lineTotal), width - padding, y, '600 14px Arial, sans-serif', '#202620', 'right');
    y += Math.max(20, nameHeight);
    if (item.quantity) {
      drawText(`${item.quantity} × ${formatCurrency(item.unitPrice)}`, padding, y + 1, '12px Arial, sans-serif', '#69716c');
      y += 19;
    }
    y += 12;
  });

  drawRule(y);
  drawText('TOTAL', padding, y + 34, '700 15px Arial, sans-serif', '#202620');
  drawText(formatCurrency(sale.amount), width - padding, y + 34, '700 21px Arial, sans-serif', '#18804d', 'right');
  drawText(sale.status, width / 2, height - 24, '500 12px Arial, sans-serif', '#69716c', 'center');

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      try {
        if (!blob) {
          reject(new Error('El navegador no pudo generar la imagen del ticket.'));
          return;
        }

        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `ticket-${sale.id}.png`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        resolve();
      } catch (error) {
        reject(error);
      }
    }, 'image/png');
  });
}

export default function SaleDetailsModal({ sale, onClose, notify }) {
  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  if (!sale) return null;
  const items = getTicketItems(sale);
  const customer = sale.customer || 'No especificado';
  const payment = sale.paid === 'credito'
    ? 'A crédito'
    : sale.paid === 'contado'
      ? 'Pagado al instante'
      : sale.status === 'Pendiente'
        ? 'Pendiente'
        : 'Pagado';

  async function handleExport() {
    try {
      await createTicketImage(sale, items, customer, payment);
      notify('Ticket exportado como imagen.', 'success');
    } catch (error) {
      console.error('No se pudo exportar el ticket como imagen:', error);
      notify('No se pudo exportar el ticket como imagen.', 'error');
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="modal panel sale-detail-modal" role="dialog" aria-modal="true" aria-labelledby="sale-detail-title">
        <header className="sale-detail-heading">
          <div>
            <h2 id="sale-detail-title">Detalle de venta</h2>
            <span>{sale.id}</span>
          </div>
          <div className="sale-detail-actions">
            <button className="icon-button" type="button" aria-label="Exportar ticket como imagen" title="Exportar como imagen" onClick={handleExport}>
              <ImageDown size={17} aria-hidden="true" />
            </button>
            <button className="icon-button" type="button" aria-label="Cerrar detalles" title="Cerrar" onClick={onClose}>
              <X size={17} aria-hidden="true" />
            </button>
          </div>
        </header>

        <div className="sale-detail-ticket">
          <div className="sale-detail-brand">YOGURTMIND</div>
          <div className="sale-detail-subtitle">TICKET DE VENTA</div>
          <div className="sale-detail-meta">
            <div><span>Fecha</span><strong>{sale.date}</strong></div>
            <div><span>Vendido a</span><strong>{customer}</strong></div>
            <div><span>Pago</span><strong>{payment}</strong></div>
            <div><span>Estado</span><strong>{sale.status}</strong></div>
          </div>
          <div className="sale-detail-items">
            {items.map((item, index) => (
              <div className="sale-detail-item" key={`${sale.id}-${index}`}>
                <div>
                  <strong>{item.name}</strong>
                  {item.quantity && <small>{item.quantity} × {formatCurrency(item.unitPrice)}</small>}
                </div>
                <strong>{formatCurrency(item.lineTotal)}</strong>
              </div>
            ))}
          </div>
          <div className="sale-detail-total">
            <span>Total</span>
            <strong>{formatCurrency(sale.amount)}</strong>
          </div>
        </div>
      </section>
    </div>
  );
}
