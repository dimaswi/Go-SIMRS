import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { reportPenunjangApi } from '@/lib/api';
import type { ReportColumn, ReportKpiItem, ReportViewSharedProps } from '../report-types';
import {
  CHART_COLORS,
  exportReportTableToPdf,
  formatDecimal,
  formatDisplayDate,
  formatNumber,
  printReportTable,
} from '../report-helpers';
import { ReportChartCard, ReportDataTable, ReportKpiStrip } from '../components/report-table';

const SUB_LABELS: Record<string, string> = {
  daily: 'Order Penunjang Harian',
  'mix-order': 'Mix Order Penunjang',
  'top-lab': 'Pemeriksaan Lab Terbanyak',
  'top-radiology': 'Pemeriksaan Radiologi Terbanyak',
  'critical-results': 'Hasil Kritis',
  tat: 'TAT Penunjang',
};

export function PenunjangReportView({
  activeSubTab,
  startDate,
  endDate,
  showChart,
  refreshTick,
  onExportHandlersChange,
}: ReportViewSharedProps) {
  const [loading, setLoading] = useState(false);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [rows, setRows] = useState<any[]>([]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        let res;
        switch (activeSubTab) {
          case 'daily':
          case 'mix-order':
            res = await reportPenunjangApi.daily(startDate, endDate);
            break;
          case 'top-lab':
            res = await reportPenunjangApi.topLab(startDate, endDate);
            break;
          case 'top-radiology':
            res = await reportPenunjangApi.topRadiology(startDate, endDate);
            break;
          case 'critical-results':
            res = await reportPenunjangApi.criticalResults(startDate, endDate);
            break;
          case 'tat':
            res = await reportPenunjangApi.tat(startDate, endDate);
            break;
        }
        if (active) setRows(Array.isArray(res?.data?.data) ? res.data.data : []);
      } catch {
        if (active) setRows([]);
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [activeSubTab, startDate, endDate, refreshTick]);

  const mixRows = useMemo(
    () =>
      [
        { kategori: 'Laboratorium', jumlah: rows.reduce((s, r) => s + Number(r?.laboratorium ?? 0), 0) },
        { kategori: 'Radiologi', jumlah: rows.reduce((s, r) => s + Number(r?.radiologi ?? 0), 0) },
        { kategori: 'Konsultasi', jumlah: rows.reduce((s, r) => s + Number(r?.konsultasi ?? 0), 0) },
        { kategori: 'Operasi', jumlah: rows.reduce((s, r) => s + Number(r?.operasi ?? 0), 0) },
      ].filter((it) => it.jumlah > 0),
    [rows],
  );

  const { columns, tableRows } = useMemo((): { columns: ReportColumn[]; tableRows: Record<string, unknown>[] } => {
    switch (activeSubTab) {
      case 'daily':
        return {
          columns: [
            { key: 'tanggal', label: 'Tanggal' },
            { key: 'total_order', label: 'Total Order', align: 'right', format: formatNumber },
            { key: 'laboratorium', label: 'Lab', align: 'right', format: formatNumber },
            { key: 'radiologi', label: 'Radiologi', align: 'right', format: formatNumber },
            { key: 'konsultasi', label: 'Konsultasi', align: 'right', format: formatNumber },
            { key: 'operasi', label: 'Operasi', align: 'right', format: formatNumber },
            { key: 'completed', label: 'Selesai', align: 'right', format: formatNumber },
            { key: 'pending', label: 'Pending', align: 'right', format: formatNumber },
          ],
          tableRows: rows,
        };
      case 'mix-order':
        return {
          columns: [
            { key: 'kategori', label: 'Kategori Order' },
            { key: 'jumlah', label: 'Jumlah Order', align: 'right', format: formatNumber },
          ],
          tableRows: mixRows,
        };
      case 'top-lab':
      case 'top-radiology':
        return {
          columns: [
            { key: 'nama_pemeriksaan', label: 'Nama Pemeriksaan', width: '1.8fr', wrap: true },
            { key: 'jumlah', label: 'Total Order', align: 'right', format: formatNumber },
            { key: 'completed', label: 'Selesai', align: 'right', format: formatNumber },
          ],
          tableRows: rows,
        };
      case 'critical-results':
        return {
          columns: [
            { key: 'tanggal', label: 'Tanggal' },
            { key: 'nama_pasien', label: 'Pasien', wrap: true },
            { key: 'nama_pemeriksaan', label: 'Pemeriksaan', wrap: true },
            { key: 'hasil', label: 'Hasil', wrap: true },
            { key: 'order_type', label: 'Tipe' },
            { key: 'nama_ruangan', label: 'Ruangan' },
            { key: 'nama_dokter', label: 'Dokter', wrap: true },
          ],
          tableRows: rows,
        };
      case 'tat':
        return {
          columns: [
            { key: 'order_type', label: 'Tipe Order' },
            { key: 'nama_ruangan', label: 'Ruangan' },
            { key: 'avg_tat_menit', label: 'Rata-rata (mnt)', align: 'right', format: formatDecimal, summary: 'avg' },
            { key: 'min_tat_menit', label: 'Min (mnt)', align: 'right', format: formatDecimal, summary: 'none' },
            { key: 'max_tat_menit', label: 'Max (mnt)', align: 'right', format: formatDecimal, summary: 'none' },
            { key: 'jumlah_order', label: 'Jumlah Order', align: 'right', format: formatNumber },
          ],
          tableRows: rows,
        };
      default:
        return { columns: [], tableRows: [] };
    }
  }, [activeSubTab, rows, mixRows]);

  const kpiItems = useMemo((): ReportKpiItem[] => {
    const sumKey = (k: string) => tableRows.reduce((s, r) => s + Number(r?.[k] ?? 0), 0);
    if (activeSubTab === 'daily') {
      return [
        { label: 'Total Order', value: formatNumber(sumKey('total_order')) },
        { label: 'Lab / Radiologi', value: `${formatNumber(sumKey('laboratorium'))} / ${formatNumber(sumKey('radiologi'))}` },
        { label: 'Selesai', value: formatNumber(sumKey('completed')), tone: 'good' },
        { label: 'Pending', value: formatNumber(sumKey('pending')), tone: sumKey('pending') > 0 ? 'warning' : 'default' },
      ];
    }
    if (activeSubTab === 'critical-results') {
      return [
        { label: 'Total Hasil Kritis', value: formatNumber(tableRows.length), tone: tableRows.length > 0 ? 'danger' : 'good' },
      ];
    }
    if (activeSubTab === 'tat') {
      const avg = tableRows.length > 0 ? sumKey('avg_tat_menit') / tableRows.length : 0;
      return [
        { label: 'Rata-rata TAT', value: `${formatDecimal(avg)} mnt` },
        { label: 'Total Order Diukur', value: formatNumber(sumKey('jumlah_order')) },
      ];
    }
    return [
      { label: 'Total Item', value: formatNumber(tableRows.length) },
      { label: 'Total Order', value: formatNumber(sumKey('jumlah')) },
    ];
  }, [activeSubTab, tableRows]);

  const subtitle = `Periode: ${formatDisplayDate(startDate)} s/d ${formatDisplayDate(endDate)}`;
  const reportTitle = `Laporan Penunjang - ${SUB_LABELS[activeSubTab] || activeSubTab}`;

  useEffect(() => {
    onExportHandlersChange({
      loading,
      onExcel: () =>
        reportPenunjangApi.exportExcel(
          activeSubTab === 'mix-order' ? 'daily' : activeSubTab,
          startDate,
          endDate,
        ),
      onPdf: () => exportReportTableToPdf({ title: reportTitle, subtitle, columns, data: tableRows }),
      onPrint: () => printReportTable({ title: reportTitle, subtitle, columns, data: tableRows }),
    });
  }, [activeSubTab, startDate, endDate, loading, columns, tableRows, reportTitle, subtitle, onExportHandlersChange]);

  return (
    <div>
      <ReportKpiStrip items={kpiItems} />

      {showChart && !loading && tableRows.length > 0 && (
        <>
          {activeSubTab === 'daily' && (
            <ReportChartCard title="Tren Order Penunjang Harian">
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={tableRows}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                  <XAxis dataKey="tanggal" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <RechartsTooltip contentStyle={{ fontSize: 12 }} />
                  <Bar dataKey="laboratorium" fill="#2563eb" name="Lab" />
                  <Bar dataKey="radiologi" fill="#0f766e" name="Radiologi" />
                  <Bar dataKey="operasi" fill="#dc2626" name="Operasi" />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </BarChart>
              </ResponsiveContainer>
            </ReportChartCard>
          )}

          {activeSubTab === 'mix-order' && (
            <ReportChartCard title="Komposisi Order Penunjang">
              <ResponsiveContainer width="100%" height={240}>
                <PieChart>
                  <Pie data={tableRows} cx="50%" cy="50%" outerRadius={84} dataKey="jumlah" nameKey="kategori" label={{ fontSize: 11 }}>
                    {tableRows.map((_, i) => (
                      <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <RechartsTooltip contentStyle={{ fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            </ReportChartCard>
          )}

          {(activeSubTab === 'top-lab' || activeSubTab === 'top-radiology') && (
            <ReportChartCard title={`Top 15 ${SUB_LABELS[activeSubTab]}`}>
              <ResponsiveContainer width="100%" height={270}>
                <BarChart data={tableRows.slice(0, 15)} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 11 }} />
                  <YAxis dataKey="nama_pemeriksaan" type="category" width={180} tick={{ fontSize: 10 }} />
                  <RechartsTooltip contentStyle={{ fontSize: 12 }} />
                  <Bar dataKey="jumlah" fill="#2563eb" name="Jumlah Order" />
                </BarChart>
              </ResponsiveContainer>
            </ReportChartCard>
          )}
        </>
      )}

      <ReportDataTable columns={columns} data={tableRows} loading={loading} />
    </div>
  );
}
