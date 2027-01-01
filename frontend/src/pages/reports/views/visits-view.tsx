import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { reportVisitsApi } from '@/lib/api';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { ReportColumn, ReportKpiItem, ReportViewSharedProps } from '../report-types';
import {
  CHART_COLORS,
  exportReportTableToPdf,
  formatDisplayDate,
  formatNumber,
  formatPercent,
  printReportTable,
} from '../report-helpers';
import { ReportChartCard, ReportDataTable, ReportKpiStrip } from '../components/report-table';

const SUB_LABELS: Record<string, string> = {
  daily: 'Kunjungan Per Hari',
  'by-room': 'Kunjungan Per Unit',
  'by-doctor': 'Kunjungan Per Dokter',
  'payment-methods': 'Kunjungan Per Cara Bayar',
  'per-patient': 'Kunjungan Per Pasien',
  summary: 'Rekap Layanan',
  'service-mix': 'Mix Layanan',
  demographics: 'Demografi Pasien',
  regions: 'Sebaran Wilayah',
  'top-diagnoses': 'Top Diagnosa',
  'new-vs-old': 'Pasien Baru vs Lama',
  referrals: 'Rujukan Masuk',
};

export function VisitsReportView({
  activeSubTab,
  startDate,
  endDate,
  showChart,
  refreshTick,
  onExportHandlersChange,
}: ReportViewSharedProps) {
  const [loading, setLoading] = useState(false);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [rawData, setRawData] = useState<any[]>([]);
  const [regionLevel, setRegionLevel] = useState<string>('kecamatan');

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        let res;
        switch (activeSubTab) {
          case 'daily':
          case 'summary':
          case 'service-mix':
            res = await reportVisitsApi.daily(startDate, endDate);
            break;
          case 'per-patient':
            res = await reportVisitsApi.perPatient(startDate, endDate);
            break;
          case 'by-room':
            res = await reportVisitsApi.byRoom(startDate, endDate);
            break;
          case 'by-doctor':
            res = await reportVisitsApi.byDoctor(startDate, endDate);
            break;
          case 'demographics':
            res = await reportVisitsApi.demographics(startDate, endDate);
            break;
          case 'regions':
            res = await reportVisitsApi.regions(startDate, endDate, regionLevel);
            break;
          case 'top-diagnoses':
            res = await reportVisitsApi.topDiagnoses(startDate, endDate);
            break;
          case 'new-vs-old':
            res = await reportVisitsApi.newVsOld(startDate, endDate);
            break;
          case 'payment-methods':
            res = await reportVisitsApi.paymentMethods(startDate, endDate);
            break;
          case 'referrals':
            res = await reportVisitsApi.referrals(startDate, endDate);
            break;
        }
        if (active) setRawData(Array.isArray(res?.data?.data) ? res.data.data : []);
      } catch {
        if (active) setRawData([]);
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [activeSubTab, startDate, endDate, regionLevel, refreshTick]);

  const normalizedData = useMemo(
    () =>
      rawData.map((row) => ({
        ...row,
        service_type:
          row?.service_type === 'rawat_jalan'
            ? 'Rawat Jalan'
            : row?.service_type === 'rawat_inap'
              ? 'Rawat Inap'
              : row?.service_type === 'gawat_darurat'
                ? 'Gawat Darurat'
                : row?.service_type,
        nilai: row?.nilai === 'â‰¥ 65 tahun' ? '65+ tahun' : row?.nilai,
      })),
    [rawData],
  );

  const summaryRows = useMemo(() => {
    const rj = normalizedData.reduce((s, r) => s + Number(r?.rawat_jalan ?? 0), 0);
    const ri = normalizedData.reduce((s, r) => s + Number(r?.rawat_inap ?? 0), 0);
    const igd = normalizedData.reduce((s, r) => s + Number(r?.igd ?? 0), 0);
    const total = rj + ri + igd;
    return [
      { kategori: 'Rawat Jalan', jumlah: rj, persentase: total > 0 ? (rj / total) * 100 : 0 },
      { kategori: 'Rawat Inap', jumlah: ri, persentase: total > 0 ? (ri / total) * 100 : 0 },
      { kategori: 'IGD', jumlah: igd, persentase: total > 0 ? (igd / total) * 100 : 0 },
    ].filter((it) => it.jumlah > 0);
  }, [normalizedData]);

  const { columns, tableRows } = useMemo((): { columns: ReportColumn[]; tableRows: Record<string, unknown>[] } => {
    switch (activeSubTab) {
      case 'per-patient':
        return {
          columns: [
            { key: 'no_rm', label: 'No RM', width: '0.85fr' },
            { key: 'nama_pasien', label: 'Pasien', width: '1.4fr', wrap: true },
            { key: 'jenis_kelamin', label: 'JK', width: '0.6fr', align: 'center' },
            { key: 'total', label: 'Total', align: 'right', format: formatNumber, width: '0.7fr' },
            { key: 'rawat_jalan', label: 'Rajal', align: 'right', format: formatNumber, width: '0.7fr' },
            { key: 'rawat_inap', label: 'Ranap', align: 'right', format: formatNumber, width: '0.7fr' },
            { key: 'igd', label: 'IGD', align: 'right', format: formatNumber, width: '0.6fr' },
            { key: 'kunjungan_awal', label: 'Awal', width: '0.9fr' },
            { key: 'kunjungan_akhir', label: 'Akhir', width: '0.9fr' },
          ],
          tableRows: normalizedData,
        };
      case 'daily':
        return {
          columns: [
            { key: 'tanggal', label: 'Tanggal' },
            { key: 'rawat_jalan', label: 'Rawat Jalan', align: 'right', format: formatNumber },
            { key: 'rawat_inap', label: 'Rawat Inap', align: 'right', format: formatNumber },
            { key: 'igd', label: 'IGD', align: 'right', format: formatNumber },
            { key: 'total', label: 'Total', align: 'right', format: formatNumber },
          ],
          tableRows: normalizedData,
        };
      case 'summary':
      case 'service-mix':
        return {
          columns: [
            { key: 'kategori', label: 'Layanan' },
            { key: 'jumlah', label: 'Jumlah Kunjungan', align: 'right', format: formatNumber },
            { key: 'persentase', label: 'Proporsi', align: 'right', format: formatPercent, summary: 'none' },
          ],
          tableRows: summaryRows,
        };
      case 'by-room':
        return {
          columns: [
            { key: 'kode_ruangan', label: 'Kode' },
            { key: 'nama_ruangan', label: 'Unit / Ruangan', width: '1.3fr' },
            { key: 'service_type', label: 'Layanan' },
            { key: 'jumlah', label: 'Total', align: 'right', format: formatNumber },
            { key: 'laki', label: 'L', align: 'right', format: formatNumber },
            { key: 'perempuan', label: 'P', align: 'right', format: formatNumber },
            { key: 'baru', label: 'Baru', align: 'right', format: formatNumber },
            { key: 'lama', label: 'Lama', align: 'right', format: formatNumber },
          ],
          tableRows: normalizedData,
        };
      case 'by-doctor':
        return {
          columns: [
            { key: 'nama_dokter', label: 'Dokter', width: '1.5fr', wrap: true },
            { key: 'spesialisasi', label: 'Spesialisasi', width: '1.1fr' },
            { key: 'jumlah', label: 'Total', align: 'right', format: formatNumber },
            { key: 'rawat_jalan', label: 'Rajal', align: 'right', format: formatNumber },
            { key: 'rawat_inap', label: 'Ranap', align: 'right', format: formatNumber },
            { key: 'igd', label: 'IGD', align: 'right', format: formatNumber },
          ],
          tableRows: normalizedData,
        };
      case 'demographics':
        return {
          columns: [
            { key: 'kategori', label: 'Kategori' },
            { key: 'nilai', label: 'Kelompok / Nilai' },
            { key: 'jumlah', label: 'Jumlah', align: 'right', format: formatNumber },
          ],
          tableRows: normalizedData,
        };
      case 'regions':
        return {
          columns: [
            { key: 'provinsi', label: 'Provinsi', width: '1.2fr', wrap: true },
            { key: 'kabupaten', label: 'Kabupaten / Kota', width: '1.2fr', wrap: true },
            { key: 'kecamatan', label: 'Kecamatan', width: '1.2fr', wrap: true },
            { key: 'jumlah', label: 'Jumlah Pasien', align: 'right', format: formatNumber },
          ],
          tableRows: normalizedData,
        };
      case 'top-diagnoses':
        return {
          columns: [
            { key: 'kode_icd10', label: 'Kode ICD-10', width: '0.8fr' },
            { key: 'nama', label: 'Nama Penyakit', width: '1.8fr', wrap: true },
            { key: 'jumlah', label: 'Jumlah', align: 'right', format: formatNumber },
            { key: 'laki', label: 'L', align: 'right', format: formatNumber },
            { key: 'perempuan', label: 'P', align: 'right', format: formatNumber },
          ],
          tableRows: normalizedData,
        };
      case 'new-vs-old':
        return {
          columns: [
            { key: 'tanggal', label: 'Tanggal' },
            { key: 'pasien_baru', label: 'Pasien Baru', align: 'right', format: formatNumber },
            { key: 'pasien_lama', label: 'Pasien Lama', align: 'right', format: formatNumber },
            { key: 'total', label: 'Total', align: 'right', format: formatNumber },
          ],
          tableRows: normalizedData,
        };
      case 'payment-methods':
        return {
          columns: [
            { key: 'metode_bayar', label: 'Cara Bayar' },
            { key: 'jumlah', label: 'Jumlah', align: 'right', format: formatNumber },
            { key: 'persentase', label: 'Proporsi', align: 'right', format: formatPercent, summary: 'none' },
          ],
          tableRows: normalizedData,
        };
      case 'referrals':
        return {
          columns: [
            { key: 'asal_rujukan', label: 'Asal Rujukan', width: '1.1fr', wrap: true },
            { key: 'nama_rujukan', label: 'Nama Perujuk', width: '1.8fr', wrap: true },
            { key: 'jumlah', label: 'Jumlah', align: 'right', format: formatNumber },
          ],
          tableRows: normalizedData,
        };
      default:
        return { columns: [], tableRows: [] };
    }
  }, [activeSubTab, normalizedData, summaryRows]);

  const kpiItems = useMemo((): ReportKpiItem[] => {
    const sumKey = (k: string) => tableRows.reduce((acc, r) => acc + Number(r?.[k] ?? 0), 0);

    if (activeSubTab === 'daily') {
      const total = sumKey('total');
      const avg = tableRows.length > 0 ? Math.round(total / tableRows.length) : 0;
      return [
        { label: 'Total Kunjungan', value: formatNumber(total), hint: `${tableRows.length} hari` },
        { label: 'Rawat Jalan', value: formatNumber(sumKey('rawat_jalan')) },
        { label: 'Rawat Inap / IGD', value: `${formatNumber(sumKey('rawat_inap'))} / ${formatNumber(sumKey('igd'))}` },
        { label: 'Rata-rata / Hari', value: formatNumber(avg), hint: 'kunjungan/hari' },
      ];
    }
    if (activeSubTab === 'by-room') {
      return [
        { label: 'Total Kunjungan', value: formatNumber(sumKey('jumlah')), hint: `${tableRows.length} unit aktif` },
        { label: 'Pasien Laki-laki', value: formatNumber(sumKey('laki')) },
        { label: 'Pasien Perempuan', value: formatNumber(sumKey('perempuan')) },
        { label: 'Baru / Lama', value: `${formatNumber(sumKey('baru'))} / ${formatNumber(sumKey('lama'))}` },
      ];
    }
    if (activeSubTab === 'by-doctor') {
      return [
        { label: 'Total Kunjungan', value: formatNumber(sumKey('jumlah')), hint: `${tableRows.length} dokter` },
        { label: 'Rawat Jalan', value: formatNumber(sumKey('rawat_jalan')) },
        { label: 'Rawat Inap', value: formatNumber(sumKey('rawat_inap')) },
        { label: 'IGD', value: formatNumber(sumKey('igd')) },
      ];
    }
    if (activeSubTab === 'new-vs-old') {
      const baru = sumKey('pasien_baru');
      const lama = sumKey('pasien_lama');
      const total = baru + lama;
      return [
        { label: 'Total Kunjungan', value: formatNumber(total) },
        { label: 'Pasien Baru', value: formatNumber(baru), hint: total > 0 ? formatPercent((baru / total) * 100) : '' },
        { label: 'Pasien Lama', value: formatNumber(lama), hint: total > 0 ? formatPercent((lama / total) * 100) : '' },
      ];
    }
    if (activeSubTab === 'demographics') {
      const totalGender = normalizedData
        .filter((r) => r.kategori === 'Jenis Kelamin')
        .reduce((s, r) => s + Number(r.jumlah ?? 0), 0);
      return [
        { label: 'Total Pasien Terdata', value: formatNumber(totalGender) },
        { label: 'Kelompok Demografi', value: formatNumber(tableRows.length), hint: 'baris kategori' },
      ];
    }
    const primaryTotal = sumKey('total') || sumKey('jumlah');
    return [
      { label: 'Total Data', value: formatNumber(tableRows.length), hint: 'baris' },
      { label: 'Total Kunjungan', value: formatNumber(primaryTotal) },
    ];
  }, [activeSubTab, tableRows, normalizedData]);

  const subtitle = `Periode: ${formatDisplayDate(startDate)} s/d ${formatDisplayDate(endDate)}`;
  const reportTitle = `Laporan Kunjungan - ${SUB_LABELS[activeSubTab] || activeSubTab}`;

  useEffect(() => {
    const extraFilter =
      activeSubTab === 'regions' ? (
        <Select value={regionLevel} onValueChange={setRegionLevel}>
          <SelectTrigger className="h-8 w-[144px] text-[12px] rounded-[5px] bg-[var(--canvas)]">
            <SelectValue placeholder="Level wilayah" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="provinsi">Per Provinsi</SelectItem>
            <SelectItem value="kabupaten">Per Kabupaten</SelectItem>
            <SelectItem value="kecamatan">Per Kecamatan</SelectItem>
          </SelectContent>
        </Select>
      ) : undefined;

    onExportHandlersChange({
      loading,
      extraFilter,
      onExcel: () =>
        reportVisitsApi.exportExcel(
          activeSubTab === 'service-mix' || activeSubTab === 'summary' ? 'daily' : activeSubTab,
          startDate,
          endDate,
        ),
      onPdf: () =>
        exportReportTableToPdf({
          title: reportTitle,
          subtitle,
          columns,
          data: tableRows,
        }),
      onPrint: () =>
        printReportTable({
          title: reportTitle,
          subtitle,
          columns,
          data: tableRows,
        }),
    });
  }, [activeSubTab, startDate, endDate, regionLevel, loading, columns, tableRows, reportTitle, subtitle, onExportHandlersChange]);

  const demographicsGender = useMemo(
    () => normalizedData.filter((r) => r.kategori === 'Jenis Kelamin').map((r) => ({ name: r.nilai, value: Number(r.jumlah) || 0 })),
    [normalizedData],
  );
  const demographicsAge = useMemo(
    () => normalizedData.filter((r) => r.kategori === 'Kelompok Umur').map((r) => ({ name: r.nilai, value: Number(r.jumlah) || 0 })),
    [normalizedData],
  );
  const demographicsPayment = useMemo(
    () => normalizedData.filter((r) => r.kategori === 'Metode Pembayaran').map((r) => ({ name: r.nilai, value: Number(r.jumlah) || 0 })),
    [normalizedData],
  );

  return (
    <div>
      <ReportKpiStrip items={kpiItems} />

      {showChart && !loading && tableRows.length > 0 && (
        <>
          {activeSubTab === 'daily' && (
            <ReportChartCard title="Tren Kunjungan Harian">
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={tableRows}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                  <XAxis dataKey="tanggal" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <RechartsTooltip contentStyle={{ fontSize: 12 }} />
                  <Bar dataKey="rawat_jalan" fill="#2563eb" name="Rawat Jalan" />
                  <Bar dataKey="rawat_inap" fill="#0f766e" name="Rawat Inap" />
                  <Bar dataKey="igd" fill="#dc2626" name="IGD" />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                </BarChart>
              </ResponsiveContainer>
            </ReportChartCard>
          )}

          {activeSubTab === 'by-room' && (
            <ReportChartCard title="Kunjungan Per Unit (Top 12)">
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={tableRows.slice(0, 12)} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 11 }} />
                  <YAxis dataKey="nama_ruangan" type="category" width={150} tick={{ fontSize: 11 }} />
                  <RechartsTooltip contentStyle={{ fontSize: 12 }} />
                  <Bar dataKey="jumlah" fill="#2563eb" name="Total Kunjungan" />
                </BarChart>
              </ResponsiveContainer>
            </ReportChartCard>
          )}

          {activeSubTab === 'by-doctor' && (
            <ReportChartCard title="Kunjungan Per Dokter (Top 12)">
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={tableRows.slice(0, 12)} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 11 }} />
                  <YAxis dataKey="nama_dokter" type="category" width={160} tick={{ fontSize: 11 }} />
                  <RechartsTooltip contentStyle={{ fontSize: 12 }} />
                  <Bar dataKey="jumlah" fill="#2563eb" name="Total Kunjungan" />
                </BarChart>
              </ResponsiveContainer>
            </ReportChartCard>
          )}

          {activeSubTab === 'summary' && (
            <ReportChartCard title="Rekap Kunjungan Per Layanan">
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={summaryRows}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                  <XAxis dataKey="kategori" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <RechartsTooltip contentStyle={{ fontSize: 12 }} />
                  <Bar dataKey="jumlah" fill="#2563eb" name="Jumlah" />
                </BarChart>
              </ResponsiveContainer>
            </ReportChartCard>
          )}

          {activeSubTab === 'service-mix' && (
            <ReportChartCard title="Proporsi Mix Layanan">
              <ResponsiveContainer width="100%" height={240}>
                <PieChart>
                  <Pie data={summaryRows} cx="50%" cy="50%" outerRadius={85} dataKey="jumlah" nameKey="kategori" label={{ fontSize: 11 }}>
                    {summaryRows.map((_, i) => (
                      <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <RechartsTooltip contentStyle={{ fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            </ReportChartCard>
          )}

          {activeSubTab === 'payment-methods' && (
            <ReportChartCard title="Distribusi Cara Bayar">
              <ResponsiveContainer width="100%" height={240}>
                <PieChart>
                  <Pie data={tableRows} cx="50%" cy="50%" outerRadius={85} dataKey="jumlah" nameKey="metode_bayar" label={{ fontSize: 11 }}>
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

          {activeSubTab === 'demographics' && (
            <div className="grid grid-cols-1 md:grid-cols-3 border-b border-border/70 divide-y md:divide-y-0 md:divide-x divide-border/70">
              <ReportChartCard title="Jenis Kelamin" className="border-b-0">
                <ResponsiveContainer width="100%" height={200}>
                  <PieChart>
                    <Pie data={demographicsGender} cx="50%" cy="50%" outerRadius={68} dataKey="value" nameKey="name" label={{ fontSize: 11 }}>
                      {demographicsGender.map((_, i) => (
                        <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <RechartsTooltip contentStyle={{ fontSize: 12 }} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                  </PieChart>
                </ResponsiveContainer>
              </ReportChartCard>
              <ReportChartCard title="Kelompok Umur" className="border-b-0">
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={demographicsAge}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 10 }} />
                    <RechartsTooltip contentStyle={{ fontSize: 12 }} />
                    <Bar dataKey="value" fill="#2563eb" name="Jumlah" />
                  </BarChart>
                </ResponsiveContainer>
              </ReportChartCard>
              <ReportChartCard title="Metode Pembayaran" className="border-b-0">
                <ResponsiveContainer width="100%" height={200}>
                  <PieChart>
                    <Pie data={demographicsPayment} cx="50%" cy="50%" outerRadius={68} dataKey="value" nameKey="name" label={{ fontSize: 11 }}>
                      {demographicsPayment.map((_, i) => (
                        <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <RechartsTooltip contentStyle={{ fontSize: 12 }} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                  </PieChart>
                </ResponsiveContainer>
              </ReportChartCard>
            </div>
          )}

          {activeSubTab === 'top-diagnoses' && (
            <ReportChartCard title="15 Diagnosa Terbanyak">
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={tableRows.slice(0, 15)} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 11 }} />
                  <YAxis dataKey="kode_icd10" type="category" width={75} tick={{ fontSize: 11 }} />
                  <RechartsTooltip contentStyle={{ fontSize: 12 }} />
                  <Bar dataKey="jumlah" fill="#2563eb" name="Jumlah Kasus" />
                </BarChart>
              </ResponsiveContainer>
            </ReportChartCard>
          )}

          {activeSubTab === 'new-vs-old' && (
            <ReportChartCard title="Tren Pasien Baru vs Lama">
              <ResponsiveContainer width="100%" height={260}>
                <LineChart data={tableRows}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                  <XAxis dataKey="tanggal" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <RechartsTooltip contentStyle={{ fontSize: 12 }} />
                  <Line type="monotone" dataKey="pasien_baru" stroke="#2563eb" name="Pasien Baru" strokeWidth={2} />
                  <Line type="monotone" dataKey="pasien_lama" stroke="#0f766e" name="Pasien Lama" strokeWidth={2} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                </LineChart>
              </ResponsiveContainer>
            </ReportChartCard>
          )}
        </>
      )}

      <ReportDataTable columns={columns} data={tableRows} loading={loading} />
    </div>
  );
}
