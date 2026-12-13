import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';

export function downloadText(content: string, filename: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob(['\ufeff', content], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function exportCsv(headers: string[], rows: (string | number)[][], filename: string): void {
  const escape = (value: string | number) => `"${String(value).replace(/"/g, '""')}"`;
  downloadText([headers.map(escape).join(','), ...rows.map(row => row.map(escape).join(','))].join('\n'), filename, 'text/csv;charset=utf-8');
}

export function printElement(elementId: string, title = 'الحمد برنت'): void {
  const element = document.getElementById(elementId);
  if (!element) return;
  const printWindow = window.open('', '_blank', 'width=1000,height=800');
  if (!printWindow) return;
  printWindow.document.write(`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${title}</title><style>body{font-family:Tajawal,Arial,sans-serif;padding:24px;color:#172b2a}table{width:100%;border-collapse:collapse}th,td{padding:9px;border:1px solid #dce5e3;text-align:right}th{background:#eef7f5}@media print{body{padding:0}}</style></head><body>${element.innerHTML}</body></html>`);
  printWindow.document.close();
  printWindow.focus();
  setTimeout(() => { printWindow.print(); printWindow.close(); }, 250);
}

export async function exportElementImage(elementId: string, filename: string, type: 'png' | 'jpeg' = 'png'): Promise<void> {
  const element = document.getElementById(elementId);
  if (!element) throw new Error('المستند غير مفتوح');
  const canvas = await html2canvas(element, { scale: 2, backgroundColor: '#ffffff', useCORS: true });
  const anchor = document.createElement('a');
  anchor.href = canvas.toDataURL(`image/${type}`, 0.95);
  anchor.download = `${filename}.${type === 'jpeg' ? 'jpg' : 'png'}`;
  anchor.click();
}

export async function exportElementPdf(elementId: string, filename: string): Promise<void> {
  const element = document.getElementById(elementId);
  if (!element) throw new Error('المستند غير مفتوح');
  const canvas = await html2canvas(element, { scale: 2, backgroundColor: '#ffffff', useCORS: true });
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = 210; const pageHeight = 297; const margin = 8;
  const width = pageWidth - margin * 2; const height = canvas.height * width / canvas.width;
  const image = canvas.toDataURL('image/jpeg', 0.96);
  if (height <= pageHeight - margin * 2) pdf.addImage(image, 'JPEG', margin, margin, width, height);
  else {
    let remaining = height; let position = 0;
    while (remaining > 0) {
      pdf.addImage(image, 'JPEG', margin, margin - position, width, height);
      remaining -= pageHeight - margin * 2; position += pageHeight - margin * 2;
      if (remaining > 0) pdf.addPage();
    }
  }
  pdf.save(`${filename}.pdf`);
}

export function normalizePhone(phone: string): string {
  let digits = phone.replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.startsWith('0')) digits = `20${digits.slice(1)}`;
  return digits;
}

export function whatsappUrl(phone: string, message: string): string {
  return `https://wa.me/${normalizePhone(phone)}?text=${encodeURIComponent(message)}`;
}
