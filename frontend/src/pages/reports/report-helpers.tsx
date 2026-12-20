import { jsPDF } from 'jspdf';
import { Badge } from '@/components/ui/badge';
import type { DatePresetId, ReportColumn } from './report-types';

export const CHART_COLORS = [
  '#2563eb',
  '#0f766e',
  '#d97706',
  '#dc2626',
  '#7c3aed',
  '#db2777',
  '#0891b2',
  '#ea580c',
];

export const formatCurrency = (v: unknown): string => {
  if (v == null || v === '' || Number.isNaN(Number(v))) return '-';
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
  }).format(Number(v));
};

export const formatNumber = (v: unknown): string => {
  if (v == null || v === '' || Number.isNaN(Number(v))) return '-';
  return new Intl.NumberFormat('id-ID').format(Number(v));
};

export const formatPercent = (v: unknown): string => {
  if (v == null || v === '' || Number.isNaN(Number(v))) return '-';
  return `${Number(v).toFixed(1)}%`;
};

export const formatDecimal = (v: unknown): string => {
  if (v == null || v === '' || Number.isNaN(Number(v))) return '-';
  return Number(v).toFixed(2);
};

function toISODate(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getDateRangeForPreset(preset: Exclude<DatePresetId, 'custom'>): {
  startDate: string;
  endDate: string;
} {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  switch (preset) {
    case 'today':
      return { startDate: toISODate(today), endDate: toISODate(today) };
    case 'yesterday': {
      const y = new Date(today);
      y.setDate(y.getDate() - 1);
      return { startDate: toISODate(y), endDate: toISODate(y) };
    }
    case '7d': {
      const s = new Date(today);
      s.setDate(s.getDate() - 6);
      return { startDate: toISODate(s), endDate: toISODate(today) };
    }
    case 'this_month': {
      const s = new Date(today.getFullYear(), today.getMonth(), 1);
      return { startDate: toISODate(s), endDate: toISODate(today) };
    }
    case 'last_month': {
      const s = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      const e = new Date(today.getFullYear(), today.getMonth(), 0);
      return { startDate: toISODate(s), endDate: toISODate(e) };
    }
    case 'this_year': {
      const s = new Date(today.getFullYear(), 0, 1);
      return { startDate: toISODate(s), endDate: toISODate(today) };
    }
  }
}

export function formatDisplayDate(iso: string): string {
  if (!iso) return '-';
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function aggregateByKey<T extends Record<string, any>>(
  rows: T[],
  key: keyof T,
  metricKeys: string[],
  labelKey = 'label',
) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const map = new Map<string, Record<string, any>>();
  rows.forEach((row) => {
    const label = String(row[key] ?? '-');
    if (!map.has(label)) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const initial: Record<string, any> = { [labelKey]: label };
      metricKeys.forEach((metric) => {
        initial[metric] = 0;
      });
      map.set(label, initial);
    }
    const target = map.get(label)!;
    metricKeys.forEach((metric) => {
      target[metric] += Number(row[metric] ?? 0);
    });
  });
  return Array.from(map.values());
}

/**
 * Determine summary mode for a column when not explicitly specified.
 */
export function resolveColumnSummaryMode(col: ReportColumn): 'sum' | 'avg' | 'none' {
  if (col.summary) return col.summary;
  if (col.align !== 'right') return 'none';
  const k = col.key.toLowerCase();
  if (
    k === 'ranking' ||
    k === 'umur_hari' ||
    k === 'sisa_hari' ||
    k === 'harga_satuan' ||
    k === 'stok_min' ||
    k === 'stok_max'
  ) {
    return 'none';
  }
  if (k.includes('persen') || k === 'bor' || k.includes('avg') || k.includes('rata_rata') || k.includes('min_tat') || k.includes('max_tat')) {
    return 'avg';
  }
  return 'sum';
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function computeColumnSummary(col: ReportColumn, rows: any[]): string | null {
  if (!rows.length) return null;
  const mode = resolveColumnSummaryMode(col);
  if (mode === 'none') return null;

  let sum = 0;
  let count = 0;
  for (const row of rows) {
    const raw = row?.[col.key];
    const num = Number(raw);
    if (raw != null && raw !== '' && !Number.isNaN(num)) {
      sum += num;
      count += 1;
    }
  }
  if (count === 0) return null;
  const val = mode === 'avg' ? sum / count : sum;
  const formatter = col.summaryFormat || col.format || formatNumber;
  return mode === 'avg' ? `Ø ${formatter(val)}` : formatter(val);
}

export function renderReportBadge(value: string | number | null | undefined, key: string) {
  const text = value == null ? '-' : String(value);
  const normalized = text.toLowerCase();
  const titleized = text
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());

  if (key === 'status' || key === 'state') {
    if (normalized.includes('paid') || normalized.includes('completed') || normalized.includes('selesai')) {
      return <Badge className="rounded-sm bg-emerald-600 hover:bg-emerald-600 text-[11px] font-medium">Selesai</Badge>;
    }
    if (normalized.includes('ideal') || normalized.includes('active') || normalized.includes('aktif') || normalized.includes('success') || normalized.includes('final')) {
      return <Badge className="rounded-sm bg-emerald-600 hover:bg-emerald-600 text-[11px] font-medium">{titleized}</Badge>;
    }
    if (normalized.includes('partial') || normalized.includes('pending') || normalized.includes('draft')) {
      return <Badge variant="secondary" className="rounded-sm text-[11px] font-medium">{titleized}</Badge>;
    }
    if (normalized.includes('warning') || normalized.includes('low') || normalized.includes('minimum') || normalized.includes('segera')) {
      return <Badge variant="secondary" className="rounded-sm border border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-50 text-[11px] font-medium">{titleized}</Badge>;
    }
    if (normalized.includes('expired') || normalized.includes('critical') || normalized.includes('kritis') || normalized.includes('habis')) {
      return <Badge variant="destructive" className="rounded-sm text-[11px] font-medium">{titleized}</Badge>;
    }
    if (normalized.includes('cancel') || normalized.includes('batal')) {
      return <Badge variant="destructive" className="rounded-sm text-[11px] font-medium">Batal</Badge>;
    }
    return <Badge variant="outline" className="rounded-sm text-[11px] font-medium">{titleized}</Badge>;
  }

  if (key === 'metode_bayar' || key === 'payment_method') {
    if (normalized.includes('bpjs')) {
      return <Badge variant="secondary" className="rounded-sm border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-50 text-[11px] font-medium">BPJS</Badge>;
    }
    if (normalized.includes('cash') || normalized.includes('umum') || normalized.includes('tunai')) {
      return <Badge variant="secondary" className="rounded-sm text-[11px] font-medium">{titleized}</Badge>;
    }
    if (normalized.includes('asuransi') || normalized.includes('insurance')) {
      return <Badge variant="secondary" className="rounded-sm border border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-50 text-[11px] font-medium">Asuransi</Badge>;
    }
  }

  if (key === 'jenis_kelamin' || key === 'jk') {
    if (normalized === 'l' || normalized.includes('laki')) {
      return <Badge variant="secondary" className="rounded-sm border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-50 text-[11px] font-medium">L</Badge>;
    }
    if (normalized === 'p' || normalized.includes('perempuan') || normalized.includes('wanita')) {
      return <Badge variant="secondary" className="rounded-sm border border-pink-200 bg-pink-50 text-pink-700 hover:bg-pink-50 text-[11px] font-medium">P</Badge>;
    }
  }

  if (key === 'service_type') {
    return <Badge variant="outline" className="rounded-sm text-[11px] font-normal">{titleized}</Badge>;
  }

  if (key === 'order_type') {
    if (normalized.includes('lab')) {
      return <Badge variant="secondary" className="rounded-sm border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-50 text-[11px] font-medium">Laboratorium</Badge>;
    }
    if (normalized.includes('rad')) {
      return <Badge variant="secondary" className="rounded-sm border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-50 text-[11px] font-medium">Radiologi</Badge>;
    }
    if (normalized.includes('consult')) {
      return <Badge variant="secondary" className="rounded-sm border border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-50 text-[11px] font-medium">Konsultasi</Badge>;
    }
    if (normalized.includes('surg') || normalized.includes('oper')) {
      return <Badge variant="destructive" className="rounded-sm text-[11px] font-medium">Operasi</Badge>;
    }
    return <Badge variant="outline" className="rounded-sm text-[11px] font-normal">{titleized}</Badge>;
  }

  return null;
}

export function exportReportTableToPdf({
  title,
  subtitle,
  columns,
  data,
}: {
  title: string;
  subtitle?: string;
  columns: ReportColumn[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: any[];
}) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 10;
  const usableWidth = pageWidth - marginX * 2;

  const parseWeight = (w?: string) => {
    if (!w) return 1;
    const n = parseFloat(w);
    return Number.isFinite(n) && n > 0 ? n : 1;
  };
  const totalWeight = columns.reduce((acc, c) => acc + parseWeight(c.width), 0) || 1;
  const colWidths = columns.map((c) => (parseWeight(c.width) / totalWeight) * usableWidth);

  const drawDocHeader = () => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(17, 24, 39);
    doc.text(title, marginX, 13);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(75, 85, 99);
    const meta = [subtitle, `Total baris: ${formatNumber(data.length)}`, `Dicetak: ${new Date().toLocaleString('id-ID')}`]
      .filter(Boolean)
      .join('  |  ');
    doc.text(meta, marginX, 18.5);
  };

  const drawTableHeader = (y: number) => {
    const headerH = 7.5;
    let x = marginX;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setDrawColor(180, 180, 180);
    columns.forEach((col, idx) => {
      const w = colWidths[idx];
      doc.setFillColor(243, 244, 246);
      doc.rect(x, y, w, headerH, 'FD');
      doc.setTextColor(17, 24, 39);
      const textX = col.align === 'right' ? x + w - 1.5 : x + 1.5;
      doc.text(col.label, textX, y + 5, {
        align: col.align === 'right' ? 'right' : 'left',
        maxWidth: w - 3,
      });
      x += w;
    });
    return y + headerH;
  };

  drawDocHeader();
  let y = drawTableHeader(22);
  const lineH = 4;

  if (data.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setDrawColor(210, 210, 210);
    doc.setTextColor(107, 114, 128);
    doc.rect(marginX, y, usableWidth, 8, 'D');
    doc.text('Tidak ada data untuk ditampilkan.', pageWidth / 2, y + 5.2, { align: 'center' });
  } else {
    for (const row of data) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      const cellLines = columns.map((col, idx) => {
        const raw = row?.[col.key];
        const formatted = col.format ? col.format(raw, row) : raw != null && raw !== '' ? String(raw) : '-';
        return doc.splitTextToSize(formatted, Math.max(8, colWidths[idx] - 3)) as string[];
      });
      const maxLines = Math.max(1, ...cellLines.map((l) => l.length));
      const rowH = Math.max(6.2, maxLines * lineH + 2.2);

      if (y + rowH > pageHeight - 14) {
        doc.addPage();
        drawDocHeader();
        y = drawTableHeader(22);
      }

      let x = marginX;
      doc.setDrawColor(220, 220, 220);
      doc.setTextColor(17, 24, 39);
      columns.forEach((col, idx) => {
        const w = colWidths[idx];
        doc.rect(x, y, w, rowH, 'D');
        const textX = col.align === 'right' ? x + w - 1.5 : x + 1.5;
        cellLines[idx].forEach((line, lIdx) => {
          doc.text(line, textX, y + 4.2 + lIdx * lineH, {
            align: col.align === 'right' ? 'right' : 'left',
          });
        });
        x += w;
      });
      y += rowH;
    }

    // Total footer row if at least one column has a summary
    const summaries = columns.map((col) => computeColumnSummary(col, data));
    if (summaries.some((s) => s !== null)) {
      const footerH = 7.5;
      if (y + footerH > pageHeight - 10) {
        doc.addPage();
        drawDocHeader();
        y = drawTableHeader(22);
      }
      let x = marginX;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setDrawColor(180, 180, 180);
      columns.forEach((col, idx) => {
        const w = colWidths[idx];
        doc.setFillColor(243, 244, 246);
        doc.rect(x, y, w, footerH, 'FD');
        doc.setTextColor(17, 24, 39);
        const txt = idx === 0 && !summaries[idx] ? 'TOTAL' : summaries[idx] || '';
        const textX = col.align === 'right' ? x + w - 1.5 : x + 1.5;
        if (txt) {
          doc.text(txt, textX, y + 5, {
            align: col.align === 'right' ? 'right' : 'left',
            maxWidth: w - 3,
          });
        }
        x += w;
      });
    }
  }

  const safeName = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  doc.save(`${safeName || 'laporan'}.pdf`);
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function printReportTable({
  title,
  subtitle,
  columns,
  data,
}: {
  title: string;
  subtitle?: string;
  columns: ReportColumn[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: any[];
}) {
  const summaries = columns.map((col) => computeColumnSummary(col, data));
  const hasSummary = summaries.some((s) => s !== null);

  const thead = columns
    .map(
      (c) =>
        `<th style="text-align:${c.align || 'left'}">${escapeHtml(c.label)}</th>`,
    )
    .join('');

  const tbody =
    data.length === 0
      ? `<tr><td colspan="${columns.length}" style="text-align:center;padding:18px;color:#6b7280">Tidak ada data untuk ditampilkan.</td></tr>`
      : data
          .map((row) => {
            const tds = columns
              .map((col) => {
                const raw = row?.[col.key];
                const formatted = col.format ? col.format(raw, row) : raw != null && raw !== '' ? String(raw) : '-';
                return `<td style="text-align:${col.align || 'left'}">${escapeHtml(formatted)}</td>`;
              })
              .join('');
            return `<tr>${tds}</tr>`;
          })
          .join('');

  const tfoot = hasSummary
    ? `<tfoot><tr>${columns
        .map((col, idx) => {
          const val = idx === 0 && !summaries[idx] ? 'TOTAL' : summaries[idx] || '';
          return `<td style="text-align:${col.align || 'left'}">${escapeHtml(val)}</td>`;
        })
        .join('')}</tr></tfoot>`
    : '';

  const html = `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(title)}</title>
<style>
  @page { size: A4 landscape; margin: 12mm; }
  body { font-family: "Inter", "Segoe UI", Arial, sans-serif; color: #111827; font-size: 11px; margin: 0; }
  .header { border-bottom: 2px solid #111827; padding-bottom: 8px; margin-bottom: 12px; display: flex; justify-content: space-between; align-items: flex-end; }
  .header h1 { font-size: 15px; margin: 0 0 3px 0; }
  .meta { font-size: 10px; color: #4b5563; }
  table { width: 100%; border-collapse: collapse; font-size: 10.5px; }
  th, td { border: 1px solid #d1d5db; padding: 5px 7px; }
  thead th { background: #f3f4f6; font-weight: 700; text-transform: uppercase; font-size: 9.5px; }
  tfoot td { background: #f3f4f6; font-weight: 700; }
  tbody tr:nth-child(even) { background: #fafafa; }
</style>
</head>
<body>
  <div class="header">
    <div>
      <h1>${escapeHtml(title)}</h1>
      <div class="meta">${escapeHtml([subtitle, `Total baris: ${formatNumber(data.length)}`].filter(Boolean).join(' • '))}</div>
    </div>
    <div class="meta">Dicetak: ${escapeHtml(new Date().toLocaleString('id-ID'))}</div>
  </div>
  <table>
    <thead><tr>${thead}</tr></thead>
    <tbody>${tbody}</tbody>
    ${tfoot}
  </table>
  <script>window.onload = function(){ window.print(); };</script>
</body>
</html>`;

  const w = window.open('', '_blank', 'width=1100,height=750');
  if (!w) return;
  w.document.open();
  w.document.write(html);
  w.document.close();
}
