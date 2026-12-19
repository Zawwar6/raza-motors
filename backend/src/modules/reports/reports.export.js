import * as XLSX from 'xlsx';
import { tablePdf, money } from '../../utils/pdf.js';

const cell = (c, v) => (v === null || v === undefined ? '' : (c.type === 'money' || c.type === 'number') ? Number(v) : v);

export const toXlsx = (report) => {
  const aoa = [report.columns.map((c) => c.label), ...report.rows.map((r) => report.columns.map((c) => cell(c, r[c.key])))];
  if (report.summary?.length) {
    aoa.push([], ...report.summary.map((s) => [s.label, s.value]));
  }
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = report.columns.map((c) => ({ wch: Math.max(12, c.label.length + 2) }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Report');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
};

export const toPdf = (report) => tablePdf({
  title: `Raza Motors - ${report.title}`,
  subtitle: report.filters?.from ? `Period: ${report.filters.from} to ${report.filters.to}` : undefined,
  columns: report.columns, rows: report.rows,
  summary: (report.summary || []).map((s) => ({ label: s.label, value: s.type === 'money' ? money(s.value) : s.value })),
});
