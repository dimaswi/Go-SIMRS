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
import { reportPharmacyApi } from '@/lib/api';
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
  daily: 'Resep Harian',
  'mix-resep': 'Komposisi Resep',
  'top-medicines': 'Obat Terbanyak',
  'by-doctor': 'Resep Per Dokter',
  'by-depo': 'Resep Per Depo',
  tat: 'Waktu Tunggu Farmasi (TAT)',
};

export function PharmacyReportView({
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
          case 'mix-resep':
            res = await reportPharmacyApi.daily(startDate, endDate);
            break;
          case 'top-medicines':
            res = await reportPharmacyApi.topMedicines(startDate, endDate);
            break;
          case 'by-doctor':
            res = await reportPharmacyApi.byDoctor(startDate, endDate);
            break;
          case 'by-depo':
            res = await reportPharmacyApi.byDepo(startDate, endDate);
            break;
          case 'tat':
            res = await reportPharmacyApi.tat(startDate, endDate);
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
        { kategori: 'Racikan', jumlah: rows.reduce((s, r) => s + Number(r?.racikan ?? 0), 0) },
        { kategori: 'Non Racikan', jumlah: rows.reduce((s, r) => s + Number(r?.non_racikan ?? 0), 0) },
        { kategori: 'Pending', jumlah: rows.reduce((s, r) => s + Number(r?.pending ?? 0), 0) },
        { kategori: 'Diserahkan', jumlah: rows.reduce((s, r) => s + Number(r?.diserahkan ?? 0), 0) },
      ].filter((it) => it.jumlah > 0),
    [rows],
  );

  const { columns, tableRows } = useMemo((): { columns: ReportColumn[]; tableRows: Record<string, unknown>[] } => {
    switch (activeSubTab) {
      case 'daily':
        return {
          columns: [
            { key: 'tanggal', label: 'Tanggal' },
            { key: 'total_resep', label: 'Total', align: 'right', format: formatNumber },
            { key: 'pending', label: 'Pending', align: 'right', format: formatNumber },
            { key: 'disiapkan', label: 'Disiapkan', align: 'right', format: formatNumber },
            { key: 'diserahkan', label: 'Diserahkan', align: 'right', format: formatNumber },
            { key: 'dibatalkan', label: 'Batal', align: 'right', format: formatNumber },
            { key: 'racikan', label: 'Racikan', align: 'right', format: formatNumber },
            { key: 'non_racikan', label: 'Non-Racikan', align: 'right', format: formatNumber },
          ],
          tableRows: rows,
        };
      case 'mix-resep':
        return {
          columns: [
            { key: 'kategori', label: 'Kategori Resep' },
            { key: 'jumlah', label: 'Jumlah', align: 'right', format: formatNumber },
          ],
          tableRows: mixRows,
        };
      case 'top-medicines':
        return {
          columns: [
            { key: 'kode_obat', label: 'Kode Obat' },
            { key: 'nama_obat', label: 'Nama Obat', width: '1.6fr', wrap: true },
            { key: 'satuan', label: 'Satuan' },
            { key: 'jumlah_qty', label: 'Total Qty', align: 'right', format: formatNumber },
            { key: 'jumlah_rx', label: 'Jumlah Resep', align: 'right', format: formatNumber },
          ],
          tableRows: rows,
        };
      case 'by-doctor':
        return {
          columns: [
            { key: 'nama_dokter', label: 'Dokter', wrap: true },
            { key: 'spesialisasi', label: 'Spesialisasi' },
            { key: 'jumlah_resep', label: 'Jumlah Resep', align: 'right', format: formatNumber },
            { key: 'jumlah_item', label: 'Jumlah Item', align: 'right', format: formatNumber },
          ],
          tableRows: rows,
        };
      case 'by-depo':
        return {
          columns: [
            { key: 'nama_depo', label: 'Depo Farmasi' },
            { key: 'jumlah_resep', label: 'Total Resep', align: 'right', format: formatNumber },
            { key: 'delivered', label: 'Diserahkan', align: 'right', format: formatNumber },
            { key: 'pending', label: 'Pending', align: 'right', format: formatNumber },
          ],
          tableRows: rows,
        };
      case 'tat':
        return {
          columns: [
            { key: 'nama_depo', label: 'Depo Farmasi' },
            { key: 'avg_tat_menit', label: 'Rata-rata (mnt)', align: 'right', format: formatDecimal, summary: 'avg' },
            { key: 'min_tat_menit', label: 'Min (mnt)', align: 'right', format: formatDecimal, summary: 'none' },
            { key: 'max_tat_menit', label: 'Max (mnt)', align: 'right', format: formatDecimal, summary: 'none' },
            { key: 'jumlah_resep', label: 'Jumlah Resep', align: 'right', format: formatNumber },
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
        { label: 'Total Resep', value: formatNumber(sumKey('total_resep')) },
        { label: 'Diserahkan', value: formatNumber(sumKey('diserahkan')), tone: 'good' },
        { label: 'Pending', value: formatNumber(sumKey('pending')), tone: sumKey('pending') > 0 ? 'warning' : 'default' },
        { label: 'Racikan / Non', value: `${formatNumber(sumKey('racikan'))} / ${formatNumber(sumKey('non_racikan'))}` },
      ];
    }
    if (activeSubTab === 'top-medicines') {
      return [
        { label: 'Jenis Obat', value: formatNumber(tableRows.length) },
        { label: 'Total Qty Keluar', value: formatNumber(sumKey('jumlah_qty')) },
        { label: 'Total Resep', value: formatNumber(sumKey('jumlah_rx')) },
      ];
    }
    if (activeSubTab === 'tat') {
      const avg = tableRows.length > 0 ? sumKey('avg_tat_menit') / tableRows.length : 0;
      return [
        { label: 'Rata-rata Waktu Tunggu', value: `${formatDecimal(avg)} mnt` },
        { label: 'Total Resep Diukur', value: formatNumber(sumKey('jumlah_resep')) },
      ];
    }
    return [
      { label: 'Total Baris', value: formatNumber(tableRows.length) },
      { label: 'Total Resep', value: formatNumber(sumKey('jumlah_resep') || sumKey('jumlah')) },
    ];
  }, [activeSubTab, tableRows]);

  const subtitle = `Periode: ${formatDisplayDate(startDate)} s/d ${formatDisplayDate(endDate)}`;
  const reportTitle = `Laporan Farmasi - ${SUB_LABELS[activeSubTab] || activeSubTab}`;

  useEffect(() => {
    onExportHandlersChange({
      loading,
      onExcel: () =>
        reportPharmacyApi.exportExcel(
          activeSubTab === 'mix-resep' ? 'daily' : activeSubTab,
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
            <ReportChartCard title="Tren Resep Harian">
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={tableRows}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                  <XAxis dataKey="tanggal" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <RechartsTooltip contentStyle={{ fontSize: 12 }} />
                  <Bar dataKey="diserahkan" fill="#0f766e" name="Diserahkan" />
                  <Bar dataKey="disiapkan" fill="#2563eb" name="Disiapkan" />
                  <Bar dataKey="pending" fill="#d97706" name="Pending" />
                  <Bar dataKey="dibatalkan" fill="#dc2626" name="Batal" />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </BarChart>
              </ResponsiveContainer>
            </ReportChartCard>
          )}

          {activeSubTab === 'mix-resep' && (
            <ReportChartCard title="Komposisi Resep">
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

          {activeSubTab === 'top-medicines' && (
            <ReportChartCard title="15 Obat Terbanyak">
              <ResponsiveContainer width="100%" height={270}>
                <BarChart data={tableRows.slice(0, 15)} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 11 }} />
                  <YAxis dataKey="nama_obat" type="category" width={170} tick={{ fontSize: 10 }} />
                  <RechartsTooltip contentStyle={{ fontSize: 12 }} />
                  <Bar dataKey="jumlah_qty" fill="#2563eb" name="Total Qty" />
                </BarChart>
              </ResponsiveContainer>
            </ReportChartCard>
          )}

          {activeSubTab === 'by-depo' && (
            <ReportChartCard title="Resep Per Depo Farmasi">
              <ResponsiveContainer width="100%" height={230}>
                <BarChart data={tableRows}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                  <XAxis dataKey="nama_depo" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <RechartsTooltip contentStyle={{ fontSize: 12 }} />
                  <Bar dataKey="delivered" fill="#0f766e" name="Diserahkan" />
                  <Bar dataKey="pending" fill="#d97706" name="Pending" />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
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
