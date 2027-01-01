import type { LucideIcon } from 'lucide-react';
import {
  TrendingUp,
  Building2,
  DollarSign,
  BedDouble,
  Pill,
  FlaskConical,
  Stethoscope,
  Boxes,
  UserCheck,
  Landmark,
} from 'lucide-react';

export type ReportCategoryId =
  | 'visits'
  | 'bpjs'
  | 'billing'
  | 'inpatient'
  | 'pharmacy'
  | 'penunjang'
  | 'services'
  | 'inventory'
  | 'hr'
  | 'kemenkes';

export type DatePresetId =
  | 'today'
  | 'yesterday'
  | '7d'
  | '30d'
  | 'this_month'
  | 'last_month'
  | 'this_quarter'
  | 'this_year'
  | 'custom';

export interface ReportSubItem {
  id: string;
  label: string;
  description?: string;
  /** False for real-time snapshot reports (e.g., stok saat ini, sensus, daftar dokter) */
  usesDateRange?: boolean;
  hasChart?: boolean;
}

export interface ReportCategoryConfig {
  id: ReportCategoryId;
  label: string;
  shortLabel: string;
  description: string;
  icon: LucideIcon;
  items: ReportSubItem[];
}

export interface ReportColumn {
  key: string;
  label: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  format?: (value: any, row?: any) => string;
  align?: 'left' | 'right' | 'center';
  width?: string;
  wrap?: boolean;
  /** How to summarize this column in the table footer row */
  summary?: 'sum' | 'avg' | 'none';
  /** Format function specifically for the summary cell (defaults to `format`) */
  summaryFormat?: (value: number) => string;
}

export interface ReportKpiItem {
  label: string;
  value: string;
  hint?: string;
  tone?: 'default' | 'good' | 'warning' | 'danger';
}

export interface ReportViewSharedProps {
  activeSubTab: string;
  startDate: string;
  endDate: string;
  showChart: boolean;
  refreshTick: number;
  onExportHandlersChange: (handlers: {
    onExcel?: () => void | Promise<void>;
    onPdf?: () => void;
    onPrint?: () => void;
    loading?: boolean;
    hasChart?: boolean;
    extraFilter?: React.ReactNode;
  }) => void;
}

export const REPORT_CATEGORIES: ReportCategoryConfig[] = [
  {
    id: 'visits',
    label: 'Kunjungan & Pasien',
    shortLabel: 'Kunjungan',
    description: 'Kunjungan harian, per unit, per dokter, cara bayar, demografi, wilayah, diagnosa, dan rujukan',
    icon: TrendingUp,
    items: [
      { id: 'daily', label: 'Kunjungan Per Hari', usesDateRange: true, hasChart: true },
      { id: 'by-room', label: 'Kunjungan Per Unit', usesDateRange: true, hasChart: true },
      { id: 'by-doctor', label: 'Kunjungan Per Dokter', usesDateRange: true, hasChart: true },
      { id: 'payment-methods', label: 'Per Cara Bayar', usesDateRange: true, hasChart: true },
      { id: 'per-patient', label: 'Per Pasien', usesDateRange: true, hasChart: false },
      { id: 'summary', label: 'Rekap Layanan', usesDateRange: true, hasChart: true },
      { id: 'service-mix', label: 'Mix Layanan', usesDateRange: true, hasChart: true },
      { id: 'demographics', label: 'Demografi Pasien', usesDateRange: true, hasChart: true },
      { id: 'regions', label: 'Sebaran Wilayah', usesDateRange: true, hasChart: false },
      { id: 'top-diagnoses', label: 'Top Diagnosa', usesDateRange: true, hasChart: true },
      { id: 'new-vs-old', label: 'Pasien Baru vs Lama', usesDateRange: true, hasChart: true },
      { id: 'referrals', label: 'Rujukan Masuk', usesDateRange: true, hasChart: false },
    ],
  },
  {
    id: 'bpjs',
    label: 'BPJS Kesehatan',
    shortLabel: 'BPJS',
    description: 'Kunjungan BPJS, SEP, Surat Kontrol, Antrean Mobile JKN, E-Klaim, dan per poli',
    icon: Building2,
    items: [
      { id: 'daily', label: 'Kunjungan Harian', usesDateRange: true, hasChart: true },
      { id: 'sep', label: 'Data SEP', usesDateRange: true, hasChart: false },
      { id: 'surat-kontrol', label: 'Surat Kontrol', usesDateRange: true, hasChart: false },
      { id: 'antrean', label: 'Antrean JKN', usesDateRange: true, hasChart: true },
      { id: 'eklaim', label: 'E-Klaim', usesDateRange: true, hasChart: false },
      { id: 'by-poli', label: 'BPJS Per Poli', usesDateRange: true, hasChart: true },
    ],
  },
  {
    id: 'billing',
    label: 'Keuangan & Kasir',
    shortLabel: 'Keuangan',
    description: 'Pendapatan harian, cara bayar, ruangan, dokter, piutang, aging, tipe item, dan setoran kasir',
    icon: DollarSign,
    items: [
      { id: 'daily-revenue', label: 'Pendapatan Harian', usesDateRange: true, hasChart: true },
      { id: 'by-payment', label: 'Per Cara Bayar', usesDateRange: true, hasChart: true },
      { id: 'by-room', label: 'Per Ruangan', usesDateRange: true, hasChart: true },
      { id: 'by-doctor', label: 'Per Dokter', usesDateRange: true, hasChart: true },
      { id: 'receivables', label: 'Piutang Pasien', usesDateRange: false, hasChart: false },
      { id: 'aging-receivables', label: 'Aging Piutang', usesDateRange: false, hasChart: true },
      { id: 'by-item-type', label: 'Per Tipe Item', usesDateRange: true, hasChart: true },
      { id: 'by-shift', label: 'Kasir Per Shift', usesDateRange: true, hasChart: false },
      { id: 'by-shift-unit', label: 'Pendapatan Per Unit', usesDateRange: true, hasChart: false },
    ],
  },
  {
    id: 'inpatient',
    label: 'Rawat Inap',
    shortLabel: 'Rawat Inap',
    description: 'Indikator BOR/ALOS/BTO/TOI/GDR/NDR, sensus bed, daftar pasien, cara bayar, dan per ruangan',
    icon: BedDouble,
    items: [
      { id: 'indicators', label: 'Indikator BOR/ALOS', usesDateRange: true, hasChart: false },
      { id: 'census', label: 'Sensus Tempat Tidur', usesDateRange: false, hasChart: true },
      { id: 'list', label: 'Daftar Pasien Ranap', usesDateRange: true, hasChart: false },
      { id: 'by-payment', label: 'Ranap Per Cara Bayar', usesDateRange: true, hasChart: true },
      { id: 'by-room', label: 'Ranap Per Ruangan', usesDateRange: true, hasChart: true },
    ],
  },
  {
    id: 'pharmacy',
    label: 'Farmasi',
    shortLabel: 'Farmasi',
    description: 'Resep harian, komposisi resep, obat terbanyak, per dokter, per depo, dan waktu tunggu',
    icon: Pill,
    items: [
      { id: 'daily', label: 'Resep Harian', usesDateRange: true, hasChart: true },
      { id: 'mix-resep', label: 'Komposisi Resep', usesDateRange: true, hasChart: true },
      { id: 'top-medicines', label: 'Obat Terbanyak', usesDateRange: true, hasChart: true },
      { id: 'by-doctor', label: 'Resep Per Dokter', usesDateRange: true, hasChart: false },
      { id: 'by-depo', label: 'Resep Per Depo', usesDateRange: true, hasChart: true },
      { id: 'tat', label: 'Waktu Tunggu (TAT)', usesDateRange: true, hasChart: false },
    ],
  },
  {
    id: 'penunjang',
    label: 'Penunjang Medis',
    shortLabel: 'Penunjang',
    description: 'Order lab & radiologi harian, mix order, pemeriksaan terbanyak, hasil kritis, dan TAT',
    icon: FlaskConical,
    items: [
      { id: 'daily', label: 'Order Harian', usesDateRange: true, hasChart: true },
      { id: 'mix-order', label: 'Mix Order', usesDateRange: true, hasChart: true },
      { id: 'top-lab', label: 'Lab Terbanyak', usesDateRange: true, hasChart: true },
      { id: 'top-radiology', label: 'Radiologi Terbanyak', usesDateRange: true, hasChart: true },
      { id: 'critical-results', label: 'Hasil Kritis', usesDateRange: true, hasChart: false },
      { id: 'tat', label: 'TAT Penunjang', usesDateRange: true, hasChart: false },
    ],
  },
  {
    id: 'services',
    label: 'Layanan & Tindakan',
    shortLabel: 'Layanan',
    description: 'Volume tindakan per pasien, rekap harian, cara bayar, kelas, pasien operasi, dan jadwal OK',
    icon: Stethoscope,
    items: [
      { id: 'per-patient', label: 'Tindakan Per Pasien', usesDateRange: true, hasChart: true },
      { id: 'summary', label: 'Rekap Tindakan', usesDateRange: true, hasChart: true },
      { id: 'by-payment', label: 'Per Cara Bayar', usesDateRange: true, hasChart: true },
      { id: 'by-class', label: 'Per Kelas', usesDateRange: true, hasChart: true },
      { id: 'surgery-patients', label: 'Pasien Operasi', usesDateRange: true, hasChart: false },
      { id: 'surgery-schedule', label: 'Jadwal Operasi', usesDateRange: true, hasChart: true },
    ],
  },
  {
    id: 'inventory',
    label: 'Inventaris & Stok',
    shortLabel: 'Inventaris',
    description: 'Stok obat per depo, obat kadaluarsa, stok inventaris ruangan, dan mutasi stok',
    icon: Boxes,
    items: [
      { id: 'medicine-stock', label: 'Stok Obat', usesDateRange: false, hasChart: false },
      { id: 'expired-medicines', label: 'Obat Kadaluarsa', usesDateRange: false, hasChart: false },
      { id: 'stock', label: 'Stok Inventaris', usesDateRange: false, hasChart: false },
      { id: 'mutations', label: 'Mutasi Stok', usesDateRange: true, hasChart: false },
    ],
  },
  {
    id: 'hr',
    label: 'SDM & Kepegawaian',
    shortLabel: 'SDM',
    description: 'Rekap pegawai, daftar dokter, spesialisasi, masa berlaku STR/SIP, dan beban kerja dokter',
    icon: UserCheck,
    items: [
      { id: 'summary', label: 'Rekap Pegawai', usesDateRange: false, hasChart: true },
      { id: 'doctors', label: 'Daftar Dokter', usesDateRange: false, hasChart: false },
      { id: 'by-specialization', label: 'Sebaran Spesialisasi', usesDateRange: false, hasChart: true },
      { id: 'license-expiry', label: 'Masa Berlaku STR/SIP', usesDateRange: false, hasChart: false },
      { id: 'doctor-workload', label: 'Beban Kerja Dokter', usesDateRange: true, hasChart: true },
    ],
  },
  {
    id: 'kemenkes',
    label: 'Kemenkes / RL',
    shortLabel: 'Kemenkes RL',
    description: 'Indikator mutu RS, RL 1.2 TT, ringkasan TT, RL 3.1, RL 3.2, RL 4A, dan RL 5.1',
    icon: Landmark,
    items: [
      { id: 'quality-indicators', label: 'Indikator Mutu', usesDateRange: true, hasChart: false },
      { id: 'rl12-beds', label: 'RL 1.2 Tempat Tidur', usesDateRange: false, hasChart: false },
      { id: 'bed-summary', label: 'Ringkasan TT', usesDateRange: false, hasChart: true },
      { id: 'rl31-outpatient', label: 'RL 3.1 Penyakit Rajal', usesDateRange: true, hasChart: false },
      { id: 'rl32-inpatient', label: 'RL 3.2 Penyakit Ranap', usesDateRange: true, hasChart: false },
      { id: 'rl4a-visits', label: 'RL 4A Kunjungan', usesDateRange: true, hasChart: true },
      { id: 'rl51-workforce', label: 'RL 5.1 Ketenagaan', usesDateRange: false, hasChart: true },
    ],
  },
];

export function getCategoryConfig(categoryId?: string): ReportCategoryConfig {
  return REPORT_CATEGORIES.find((c) => c.id === categoryId) || REPORT_CATEGORIES[0];
}
