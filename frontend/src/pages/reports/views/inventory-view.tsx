import { useEffect, useMemo, useState } from 'react';
import { reportInventoryApi } from '@/lib/api';
import type { ReportColumn, ReportKpiItem, ReportViewSharedProps } from '../report-types';
import {
  exportReportTableToPdf,
  formatCurrency,
  formatDisplayDate,
  formatNumber,
  printReportTable,
} from '../report-helpers';
import { ReportDataTable, ReportKpiStrip } from '../components/report-table';

const SUB_LABELS: Record<string, string> = {
  'medicine-stock': 'Stok Obat',
  'expired-medicines': 'Obat Kadaluarsa',
  stock: 'Stok Inventaris',
  mutations: 'Mutasi Stok',
};

export function InventoryReportView({
  activeSubTab,
  startDate,
  endDate,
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
          case 'medicine-stock':
            res = await reportInventoryApi.medicineStock();
            break;
          case 'expired-medicines':
            res = await reportInventoryApi.expiredMedicines();
            break;
          case 'stock':
            res = await reportInventoryApi.stock();
            break;
          case 'mutations':
            res = await reportInventoryApi.mutations(startDate, endDate);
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

  const columns = useMemo((): ReportColumn[] => {
    switch (activeSubTab) {
      case 'medicine-stock':
        return [
          { key: 'nama_depo', label: 'Depo' },
          { key: 'kode_obat', label: 'Kode Obat' },
          { key: 'nama_obat', label: 'Nama Obat', width: '1.5fr', wrap: true },
          { key: 'satuan', label: 'Satuan' },
          { key: 'stok_saat_ini', label: 'Stok', align: 'right', format: formatNumber },
          { key: 'stok_min', label: 'Min', align: 'right', format: formatNumber, summary: 'none' },
          { key: 'stok_max', label: 'Max', align: 'right', format: formatNumber, summary: 'none' },
          { key: 'harga_satuan', label: 'Harga', align: 'right', format: formatCurrency, summary: 'none' },
          { key: 'nilai_stok', label: 'Nilai Stok', align: 'right', format: formatCurrency },
          { key: 'status', label: 'Status' },
        ];
      case 'expired-medicines':
        return [
          { key: 'kode_obat', label: 'Kode Obat' },
          { key: 'nama_obat', label: 'Nama Obat', width: '1.5fr', wrap: true },
          { key: 'no_batch', label: 'No Batch' },
          { key: 'tgl_kadaluarsa', label: 'Kadaluarsa' },
          { key: 'sisa', label: 'Sisa Stok', align: 'right', format: formatNumber },
          { key: 'nama_depo', label: 'Depo' },
        ];
      case 'stock':
        return [
          { key: 'nama_ruangan', label: 'Ruangan' },
          { key: 'kode_barang', label: 'Kode Barang' },
          { key: 'nama_barang', label: 'Nama Barang', width: '1.5fr', wrap: true },
          { key: 'kategori', label: 'Kategori' },
          { key: 'stok_saat_ini', label: 'Stok', align: 'right', format: formatNumber },
          { key: 'kondisi', label: 'Kondisi' },
        ];
      case 'mutations':
        return [
          { key: 'tanggal', label: 'Tanggal' },
          { key: 'kode_obat', label: 'Kode Obat' },
          { key: 'nama_obat', label: 'Nama Obat', width: '1.4fr', wrap: true },
          { key: 'tipe', label: 'Tipe' },
          { key: 'jumlah', label: 'Jumlah', align: 'right', format: formatNumber },
          { key: 'nama_depo', label: 'Depo' },
          { key: 'keterangan', label: 'Keterangan', width: '1.5fr', wrap: true },
        ];
      default:
        return [];
    }
  }, [activeSubTab]);

  const kpiItems = useMemo((): ReportKpiItem[] => {
    const sumKey = (k: string) => rows.reduce((s, r) => s + Number(r?.[k] ?? 0), 0);
    if (activeSubTab === 'medicine-stock') {
      const lowCount = rows.filter((r) => {
        const st = String(r?.status ?? '').toLowerCase();
        return st.includes('low') || st.includes('minimum') || st.includes('habis') || st.includes('kritis');
      }).length;
      return [
        { label: 'Total Item Obat', value: formatNumber(rows.length) },
        { label: 'Total Qty Stok', value: formatNumber(sumKey('stok_saat_ini')) },
        { label: 'Total Nilai Aset Obat', value: formatCurrency(sumKey('nilai_stok')), tone: 'good' },
        { label: 'Stok Menipis / Habis', value: formatNumber(lowCount), tone: lowCount > 0 ? 'danger' : 'good' },
      ];
    }
    if (activeSubTab === 'expired-medicines') {
      return [
        { label: 'Batch Kadaluarsa / Dekat ED', value: formatNumber(rows.length), tone: rows.length > 0 ? 'danger' : 'good' },
        { label: 'Total Qty Terdampak', value: formatNumber(sumKey('sisa')), tone: rows.length > 0 ? 'warning' : 'default' },
      ];
    }
    if (activeSubTab === 'stock') {
      return [
        { label: 'Total Item Inventaris', value: formatNumber(rows.length) },
        { label: 'Total Unit Barang', value: formatNumber(sumKey('stok_saat_ini')) },
      ];
    }
    return [
      { label: 'Total Mutasi', value: formatNumber(rows.length) },
      { label: 'Total Qty Mutasi', value: formatNumber(sumKey('jumlah')) },
    ];
  }, [activeSubTab, rows]);

  const subtitle =
    activeSubTab === 'mutations'
      ? `Periode: ${formatDisplayDate(startDate)} s/d ${formatDisplayDate(endDate)}`
      : 'Snapshot stok saat ini';
  const reportTitle = `Laporan Inventaris - ${SUB_LABELS[activeSubTab] || activeSubTab}`;

  useEffect(() => {
    onExportHandlersChange({
      loading,
      onExcel: () => reportInventoryApi.exportExcel(activeSubTab, startDate, endDate),
      onPdf: () => exportReportTableToPdf({ title: reportTitle, subtitle, columns, data: rows }),
      onPrint: () => printReportTable({ title: reportTitle, subtitle, columns, data: rows }),
    });
  }, [activeSubTab, startDate, endDate, loading, columns, rows, reportTitle, subtitle, onExportHandlersChange]);

  return (
    <div>
      <ReportKpiStrip items={kpiItems} />
      <ReportDataTable columns={columns} data={rows} loading={loading} />
    </div>
  );
}
