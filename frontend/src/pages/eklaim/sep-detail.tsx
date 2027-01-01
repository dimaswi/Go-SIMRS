import { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { PageShell, PageHeader, PageContent } from '@/components/layout/page-shell';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  eklaimApi,
  eklaimStatusLabels,
  eklaimStatusColors,
} from '@/lib/api/eklaim';
import type { SEPData, EKlaim, EKlaimStatus } from '@/lib/api/eklaim';
import { printApi } from '@/lib/api';
import { useToast } from '@/hooks/use-toast';
import { setPageTitle } from '@/lib/page-title';
import { cn } from '@/lib/utils';
import {
  Loader2,
  ArrowLeft,
  Copy,
  Check,
  FileText,
  Send,
  CheckCircle2,
  AlertCircle,
  Printer,
  RefreshCw,
  User,
  Stethoscope,
  ClipboardList,
  Building2,
  ExternalLink,
  ShieldCheck,
  Activity,
} from 'lucide-react';
import { format, differenceInYears } from 'date-fns';
import { id as localeId } from 'date-fns/locale';

interface Diagnosis {
  id: number;
  icd10_code: string;
  icd10_name: string;
  type: string;
}

interface VisitProcedure {
  id: number;
  procedure?: {
    name: string;
    icd9cm_code: string;
  };
  status: string;
}

const TUJUAN_KUNJ_LABELS: Record<string, string> = {
  '0': 'Normal',
  '1': 'Prosedur',
  '2': 'Konsul Dokter',
};

const KLS_NAIK_LABELS: Record<string, string> = {
  '1': 'VVIP',
  '2': 'VIP',
  '3': 'Kelas 1',
  '4': 'Kelas 2',
  '5': 'Kelas 3',
  '6': 'ICCU',
  '7': 'ICU',
  '8': 'Diatas Kelas 1',
};

const formatDate = (dateString?: string) => {
  if (!dateString) return '-';
  try {
    return format(new Date(dateString), 'dd MMM yyyy', { locale: localeId });
  } catch {
    return dateString;
  }
};

const formatDateTime = (dateString?: string) => {
  if (!dateString) return '-';
  try {
    return format(new Date(dateString), 'dd MMM yyyy, HH:mm', { locale: localeId });
  } catch {
    return dateString;
  }
};

const formatAge = (dob?: string) => {
  if (!dob) return '';
  try {
    const years = differenceInYears(new Date(), new Date(dob));
    if (Number.isNaN(years) || years < 0) return '';
    return `${years} thn`;
  } catch {
    return '';
  }
};

const formatCurrency = (val?: number) => {
  if (val == null || Number.isNaN(Number(val))) return '-';
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
  }).format(Number(val));
};

function InfoRow({
  label,
  value,
  mono = false,
  copyValue,
  copiedKey,
  onCopy,
}: {
  label: string;
  value: React.ReactNode;
  mono?: boolean;
  copyValue?: string;
  copiedKey?: string | null;
  onCopy?: (key: string, val: string) => void;
}) {
  const isCopied = copiedKey === label;
  return (
    <div className="flex items-start justify-between gap-3 py-2 border-b border-border/50 last:border-b-0">
      <span className="text-xs text-muted-foreground shrink-0">{label}</span>
      <div className="flex items-center gap-1.5 min-w-0 text-right">
        <span className={cn('text-xs font-medium text-foreground break-words', mono && 'font-mono')}>
          {value || '-'}
        </span>
        {copyValue && onCopy ? (
          <button
            type="button"
            onClick={() => onCopy(label, copyValue)}
            className="text-muted-foreground hover:text-foreground transition-colors shrink-0"
            title={`Salin ${label}`}
          >
            {isCopied ? (
              <Check className="h-3 w-3 text-emerald-600" />
            ) : (
              <Copy className="h-3 w-3" />
            )}
          </button>
        ) : null}
      </div>
    </div>
  );
}

export default function SEPDetailPage() {
  const { sepId } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [printingSep, setPrintingSep] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [sep, setSep] = useState<SEPData | null>(null);
  const [diagnoses, setDiagnoses] = useState<Diagnosis[]>([]);
  const [visitProcedures, setVisitProcedures] = useState<VisitProcedure[]>([]);
  const [eklaimData, setEklaimData] = useState<EKlaim | null>(null);

  // New Claim Modal state
  const [claimDialogOpen, setClaimDialogOpen] = useState(false);
  const [claimNomorKartu, setClaimNomorKartu] = useState('');
  const [claimNomorSEP, setClaimNomorSEP] = useState('');
  const [claimNomorRM, setClaimNomorRM] = useState('');
  const [claimNamaPasien, setClaimNamaPasien] = useState('');
  const [claimTglLahir, setClaimTglLahir] = useState('');
  const [claimGender, setClaimGender] = useState('0');

  const loadData = useCallback(async () => {
    if (!sepId) return;
    setLoading(true);
    try {
      const response = await eklaimApi.getSEPDetail(Number(sepId));
      setSep(response.sep);
      setDiagnoses(response.diagnoses || []);
      setVisitProcedures(response.visit_procedures || []);
      setEklaimData(response.eklaim || null);
    } catch {
      toast({ variant: 'destructive', title: 'Error!', description: 'Gagal memuat detail SEP.' });
    } finally {
      setLoading(false);
    }
  }, [sepId, toast]);

  useEffect(() => {
    setPageTitle('Detail SEP');
    loadData();
  }, [loadData]);

  const handleCopy = async (key: string, val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedKey(key);
      toast({ title: 'Tersalin', description: `${key}: ${val}` });
      setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      // Clipboard unavailable
    }
  };

  const handlePrintSep = async () => {
    if (!sep) return;
    setPrintingSep(true);
    try {
      await printApi.sep(sep.id);
    } catch {
      toast({ variant: 'destructive', title: 'Gagal Cetak', description: 'Tidak dapat membuka cetakan SEP.' });
    } finally {
      setPrintingSep(false);
    }
  };

  const handleOpenClaimDialog = () => {
    if (!sep) return;
    setClaimNomorKartu(sep.no_kartu || '');
    setClaimNomorSEP(sep.no_sep || '');
    setClaimNomorRM(sep.no_mr || '');
    setClaimNamaPasien(sep.nama_pasien || '');
    const rawDob = (sep.tgl_lahir || '').trim();
    setClaimTglLahir(rawDob.length >= 10 ? rawDob.slice(0, 10) : rawDob);
    setClaimGender(sep.jenis_kelamin === 'L' ? '1' : sep.jenis_kelamin === 'P' ? '2' : '0');
    setClaimDialogOpen(true);
  };

  const handleCreateClaim = async () => {
    if (!sepId) return;
    if (!claimNomorSEP.trim() || !claimNomorKartu.trim() || !claimNamaPasien.trim()) {
      toast({
        variant: 'destructive',
        title: 'Data belum lengkap',
        description: 'Nomor SEP, Nomor Kartu BPJS, dan Nama Pasien wajib diisi.',
      });
      return;
    }
    setSubmitting(true);
    try {
      const normalizedDob =
        claimTglLahir.length === 10 ? `${claimTglLahir} 00:00:00` : claimTglLahir;
      const response = await eklaimApi.createClaim(Number(sepId), {
        nomor_kartu: claimNomorKartu.trim(),
        nomor_sep: claimNomorSEP.trim(),
        nomor_rm: claimNomorRM.trim(),
        nama_pasien: claimNamaPasien.trim(),
        tgl_lahir: normalizedDob,
        gender: Number(claimGender),
      });
      setClaimDialogOpen(false);
      toast({
        variant: 'success',
        title: 'Berhasil!',
        description: 'Klaim baru berhasil dikirim ke server E-Klaim.',
      });
      if (response.eklaim?.id) {
        navigate(`/eklaim/data-klaim/${response.eklaim.id}`);
      } else {
        loadData();
      }
    } catch (err: any) {
      const msg = err?.response?.data?.error || 'Gagal membuat klaim baru.';
      toast({ variant: 'destructive', title: 'Error!', description: msg });
      if (err?.response?.status === 409) {
        setClaimDialogOpen(false);
        loadData();
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64 gap-2 text-xs text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin text-primary" />
        Memuat detail SEP...
      </div>
    );
  }

  if (!sep) {
    return (
      <PageShell>
        <PageContent className="flex flex-col items-center justify-center gap-3 py-16 text-center">
          <AlertCircle className="h-8 w-8 text-muted-foreground/50" />
          <p className="text-sm text-muted-foreground">Data SEP tidak ditemukan.</p>
          <Button variant="outline" size="sm" onClick={() => navigate('/eklaim/data-klaim?tab=unclaimed')}>
            <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
            Kembali ke Daftar SEP
          </Button>
        </PageContent>
      </PageShell>
    );
  }

  const isRanap = sep.jns_pelayanan === '1' || sep.jns_pelayanan?.toLowerCase().includes('inap');
  const serviceLabel = isRanap
    ? 'Rawat Inap'
    : sep.jns_pelayanan === '2'
      ? 'Rawat Jalan'
      : sep.jns_pelayanan || '-';

  const sepStatusLower = (sep.status || '').toLowerCase();
  const isSepActive = sepStatusLower === 'aktif' || sepStatusLower === 'active';
  const isSepCancelled = sepStatusLower === 'batal' || sepStatusLower === 'cancelled';

  const patientAge = formatAge(sep.tgl_lahir);
  const kelasHakLabel = sep.kls_rawat_hak
    ? sep.kls_rawat_hak.toLowerCase().includes('kelas')
      ? sep.kls_rawat_hak
      : `Kelas ${sep.kls_rawat_hak}`
    : '-';
  const kelasNaikLabel = sep.kls_rawat_naik
    ? KLS_NAIK_LABELS[sep.kls_rawat_naik] || sep.kls_rawat_naik
    : '';

  const readinessItems = [
    {
      label: 'Status SEP Aktif',
      ok: isSepActive,
      detail: isSepActive ? 'SEP valid untuk pengajuan klaim' : `Status saat ini: ${sep.status || '-'}`,
    },
    {
      label: 'Terhubung ke Kunjungan SIMRS',
      ok: Boolean(sep.visit_id),
      detail: sep.visit?.visit_number
        ? `No. Kunjungan ${sep.visit.visit_number}`
        : sep.visit_id
          ? `Visit #${sep.visit_id}`
          : 'Belum tertaut ke kunjungan',
    },
    {
      label: 'Diagnosa Rekam Medis (ICD-10)',
      ok: diagnoses.length > 0,
      detail:
        diagnoses.length > 0
          ? `${diagnoses.length} diagnosa tercatat di RM`
          : sep.diag_awal
            ? `Belum di RM (SEP awal: ${sep.diag_awal})`
            : 'Belum ada diagnosa di RM',
    },
    {
      label: 'Prosedur / Tindakan (ICD-9-CM)',
      ok: visitProcedures.length > 0,
      detail:
        visitProcedures.length > 0
          ? `${visitProcedures.length} tindakan tercatat di RM`
          : 'Opsional — belum ada tindakan di RM',
      optional: true,
    },
  ];

  return (
    <PageShell>
      <PageHeader
        icon={FileText}
        title="Detail SEP"
        description={sep.no_sep}
        onBack={() => navigate('/eklaim/data-klaim?tab=unclaimed')}
        actions={
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              variant="outline"
              size="sm"
              className="h-8 px-2.5 text-xs"
              onClick={() => handleCopy('No. SEP', sep.no_sep)}
              title="Salin Nomor SEP"
            >
              {copiedKey === 'No. SEP' ? (
                <Check className="h-3.5 w-3.5 mr-1 text-emerald-600" />
              ) : (
                <Copy className="h-3.5 w-3.5 mr-1" />
              )}
              Salin SEP
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-8 px-2.5 text-xs"
              onClick={handlePrintSep}
              disabled={printingSep}
            >
              {printingSep ? (
                <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
              ) : (
                <Printer className="h-3.5 w-3.5 mr-1" />
              )}
              Cetak SEP
            </Button>
            <Button
              variant="outline"
              size="icon"
              className="h-8 w-8"
              onClick={loadData}
              disabled={loading}
              title="Muat ulang"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
            </Button>
            {eklaimData ? (
              <Button
                variant="brand"
                size="sm"
                className="h-8 text-xs"
                onClick={() => navigate(`/eklaim/data-klaim/${eklaimData.id}`)}
              >
                <Send className="mr-1.5 h-3.5 w-3.5" />
                Buka E-Klaim
              </Button>
            ) : (
              <Button
                variant="brand"
                size="sm"
                className="h-8 text-xs"
                onClick={handleOpenClaimDialog}
                disabled={submitting || isSepCancelled}
              >
                {submitting ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="mr-1.5 h-3.5 w-3.5" />
                )}
                Buat Klaim
              </Button>
            )}
          </div>
        }
      />

      <PageContent noPadding>
        {/* Top KPI / Summary Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 border-b border-border divide-y lg:divide-y-0 divide-x divide-border bg-muted/20">
          <div className="px-4 py-3">
            <div className="text-[11px] font-medium text-muted-foreground">Status SEP &amp; Klaim</div>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <Badge
                className={cn(
                  'text-[11px]',
                  isSepActive
                    ? 'bg-emerald-600 hover:bg-emerald-600'
                    : isSepCancelled
                      ? 'bg-destructive hover:bg-destructive'
                      : 'bg-secondary text-secondary-foreground',
                )}
              >
                SEP {sep.status || '-'}
              </Badge>
              {eklaimData ? (
                <Badge
                  className={cn(
                    'text-[11px]',
                    eklaimStatusColors[eklaimData.status as EKlaimStatus] || '',
                  )}
                >
                  {eklaimStatusLabels[eklaimData.status as EKlaimStatus] || eklaimData.status}
                </Badge>
              ) : (
                <Badge variant="outline" className="text-[11px] border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-400">
                  Belum Diklaim
                </Badge>
              )}
            </div>
          </div>

          <div className="px-4 py-3">
            <div className="text-[11px] font-medium text-muted-foreground">Jenis Pelayanan &amp; Hak Kelas</div>
            <div className="mt-1 flex flex-wrap items-baseline gap-2">
              <span className="text-sm font-bold text-foreground">{serviceLabel}</span>
              <Badge variant="secondary" className="text-[11px] font-normal">
                {kelasHakLabel}
              </Badge>
              {kelasNaikLabel ? (
                <Badge variant="outline" className="text-[10px] border-sky-300 text-sky-700">
                  Naik {kelasNaikLabel}
                </Badge>
              ) : null}
            </div>
          </div>

          <div className="px-4 py-3">
            <div className="text-[11px] font-medium text-muted-foreground">Diagnosa Rekam Medis</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-sm font-bold tabular-nums text-foreground">
                {diagnoses.length} diagnosa
              </span>
              {sep.diag_awal ? (
                <span className="text-[11px] font-mono text-muted-foreground truncate">
                  SEP: {sep.diag_awal}
                </span>
              ) : null}
            </div>
          </div>

          <div className="px-4 py-3">
            <div className="text-[11px] font-medium text-muted-foreground">Prosedur / Tindakan RM</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-sm font-bold tabular-nums text-foreground">
                {visitProcedures.length} tindakan
              </span>
              <span className="text-[11px] text-muted-foreground">
                Tgl SEP: {formatDate(sep.tgl_sep)}
              </span>
            </div>
          </div>
        </div>

        {/* Main 12-col Content Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-border">
          {/* Left 8 columns: Core SEP, Patient, Clinical RM */}
          <div className="lg:col-span-8 divide-y divide-border">
            {/* Patient + SEP Details side-by-side */}
            <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-border">
              {/* Identitas Pasien */}
              <section className="p-4 bg-background">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2">
                    <div className="flex h-7 w-7 items-center justify-center rounded-md bg-primary/10 text-primary">
                      <User className="h-3.5 w-3.5" />
                    </div>
                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
                        Data Pasien &amp; Peserta
                      </h3>
                      <p className="text-[11px] text-muted-foreground">Identitas peserta BPJS</p>
                    </div>
                  </div>
                  {sep.patient_id ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-[11px] text-primary"
                      onClick={() => navigate(`/patient-search/${sep.patient_id}`)}
                    >
                      Profil
                      <ExternalLink className="ml-1 h-3 w-3" />
                    </Button>
                  ) : null}
                </div>

                <div>
                  <InfoRow label="Nama Pasien" value={sep.nama_pasien || '-'} />
                  <InfoRow
                    label="No. Rekam Medis"
                    value={sep.no_mr || '-'}
                    mono
                    copyValue={sep.no_mr}
                    copiedKey={copiedKey}
                    onCopy={handleCopy}
                  />
                  <InfoRow
                    label="No. Kartu BPJS"
                    value={sep.no_kartu || '-'}
                    mono
                    copyValue={sep.no_kartu}
                    copiedKey={copiedKey}
                    onCopy={handleCopy}
                  />
                  {sep.nik || sep.patient?.nik ? (
                    <InfoRow
                      label="NIK"
                      value={sep.nik || sep.patient?.nik}
                      mono
                      copyValue={sep.nik || sep.patient?.nik}
                      copiedKey={copiedKey}
                      onCopy={handleCopy}
                    />
                  ) : null}
                  <InfoRow
                    label="Tanggal Lahir"
                    value={
                      patientAge
                        ? `${formatDate(sep.tgl_lahir)} (${patientAge})`
                        : formatDate(sep.tgl_lahir)
                    }
                  />
                  <InfoRow
                    label="Jenis Kelamin"
                    value={
                      sep.jenis_kelamin === 'L'
                        ? 'Laki-laki'
                        : sep.jenis_kelamin === 'P'
                          ? 'Perempuan'
                          : sep.jenis_kelamin || '-'
                    }
                  />
                  {sep.no_telp ? <InfoRow label="No. Telepon" value={sep.no_telp} mono /> : null}
                </div>
              </section>

              {/* Rincian SEP & Rujukan */}
              <section className="p-4 bg-background">
                <div className="flex items-center gap-2 mb-3">
                  <div className="flex h-7 w-7 items-center justify-center rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                    <ShieldCheck className="h-3.5 w-3.5" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
                      Informasi SEP &amp; Rujukan
                    </h3>
                    <p className="text-[11px] text-muted-foreground">Surat Eligibilitas Peserta</p>
                  </div>
                </div>

                <div>
                  <InfoRow
                    label="No. SEP"
                    value={sep.no_sep}
                    mono
                    copyValue={sep.no_sep}
                    copiedKey={copiedKey}
                    onCopy={handleCopy}
                  />
                  <InfoRow label="Tanggal SEP" value={formatDate(sep.tgl_sep)} />
                  <InfoRow
                    label="Poli / Unit"
                    value={
                      sep.nama_poli
                        ? `${sep.nama_poli}${sep.kode_poli ? ` (${sep.kode_poli})` : ''}`
                        : '-'
                    }
                  />
                  <InfoRow label="DPJP" value={sep.nama_dpjp || '-'} />
                  <InfoRow
                    label="Diagnosa Awal SEP"
                    value={
                      sep.diag_awal || sep.nama_diagnosa ? (
                        <span className="inline-flex flex-wrap items-center justify-end gap-1">
                          {sep.diag_awal ? (
                            <Badge variant="secondary" className="font-mono text-[10px] px-1.5 py-0">
                              {sep.diag_awal}
                            </Badge>
                          ) : null}
                          <span>{sep.nama_diagnosa || ''}</span>
                        </span>
                      ) : (
                        '-'
                      )
                    }
                  />
                  {sep.no_rujukan || sep.nama_rujukan ? (
                    <InfoRow
                      label="Rujukan"
                      value={
                        <span className="inline-flex flex-col items-end">
                          <span>{sep.nama_rujukan || '-'}</span>
                          {sep.no_rujukan ? (
                            <span className="font-mono text-[11px] text-muted-foreground">
                              {sep.no_rujukan}
                              {sep.tgl_rujukan ? ` • ${formatDate(sep.tgl_rujukan)}` : ''}
                            </span>
                          ) : null}
                        </span>
                      }
                    />
                  ) : null}
                  {sep.no_surat_kontrol ? (
                    <InfoRow label="No. Surat Kontrol" value={sep.no_surat_kontrol} mono />
                  ) : null}
                  {sep.tujuan_kunj && TUJUAN_KUNJ_LABELS[sep.tujuan_kunj] ? (
                    <InfoRow label="Tujuan Kunjungan" value={TUJUAN_KUNJ_LABELS[sep.tujuan_kunj]} />
                  ) : null}
                  {sep.catatan ? <InfoRow label="Catatan" value={sep.catatan} /> : null}
                </div>

                {/* Special Flags (COB / Katarak / Laka Lantas) */}
                {(sep.cob === '1' || sep.katarak === '1' || (sep.laka_lantas && sep.laka_lantas !== '0')) && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {sep.cob === '1' && (
                      <Badge variant="outline" className="text-[10px] border-sky-300 bg-sky-50 text-sky-700">
                        COB
                      </Badge>
                    )}
                    {sep.katarak === '1' && (
                      <Badge variant="outline" className="text-[10px] border-amber-300 bg-amber-50 text-amber-700">
                        Katarak
                      </Badge>
                    )}
                    {sep.laka_lantas && sep.laka_lantas !== '0' && (
                      <Badge variant="destructive" className="text-[10px]">
                        KLL / Kecelakaan Kerja
                      </Badge>
                    )}
                  </div>
                )}
              </section>
            </div>

            {/* Clinical RM Section: Diagnosa & Prosedur */}
            <div className="grid grid-cols-1 xl:grid-cols-2 divide-y xl:divide-y-0 xl:divide-x divide-border">
              {/* Diagnosa RM */}
              <section className="p-4 bg-background space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Stethoscope className="h-4 w-4 text-primary" />
                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
                        Diagnosa (Rekam Medis)
                      </h3>
                      <p className="text-[11px] text-muted-foreground">
                        ICD-10 asli dari kunjungan pasien
                      </p>
                    </div>
                  </div>
                  <Badge variant="secondary" className="text-[11px] tabular-nums">
                    {diagnoses.length}
                  </Badge>
                </div>

                {diagnoses.length === 0 ? (
                  <div className="rounded-md border border-dashed border-border bg-muted/20 px-4 py-6 text-center space-y-2">
                    <p className="text-xs text-muted-foreground">
                      Belum ada diagnosa ICD-10 tercatat di rekam medis kunjungan ini.
                    </p>
                    {sep.diag_awal ? (
                      <p className="text-[11px] text-muted-foreground">
                        Diagnosa awal pada SEP:{' '}
                        <span className="font-mono font-semibold text-foreground">{sep.diag_awal}</span>{' '}
                        {sep.nama_diagnosa ? `— ${sep.nama_diagnosa}` : ''}
                      </p>
                    ) : null}
                    {sep.visit_id ? (
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 text-xs mt-1"
                        onClick={() => navigate(`/visits/${sep.visit_id}`)}
                      >
                        Buka Kunjungan &amp; Isi RM
                        <ExternalLink className="ml-1.5 h-3 w-3" />
                      </Button>
                    ) : null}
                  </div>
                ) : (
                  <div className="rounded-md border border-border overflow-hidden">
                    <Table>
                      <TableHeader>
                        <TableRow className="bg-muted/40">
                          <TableHead className="w-9 text-[11px]">#</TableHead>
                          <TableHead className="w-[90px] text-[11px]">ICD-10</TableHead>
                          <TableHead className="text-[11px]">Nama Diagnosa</TableHead>
                          <TableHead className="w-[88px] text-[11px]">Tipe</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {diagnoses.map((d, i) => (
                          <TableRow key={d.id}>
                            <TableCell className="text-xs text-muted-foreground">{i + 1}</TableCell>
                            <TableCell className="font-mono text-xs font-semibold">{d.icd10_code}</TableCell>
                            <TableCell className="text-xs">{d.icd10_name}</TableCell>
                            <TableCell>
                              <Badge
                                variant={d.type === 'primary' ? 'default' : 'outline'}
                                className="text-[10px]"
                              >
                                {d.type === 'primary'
                                  ? 'Primer'
                                  : d.type === 'secondary'
                                    ? 'Sekunder'
                                    : d.type}
                              </Badge>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </section>

              {/* Prosedur / Tindakan RM */}
              <section className="p-4 bg-background space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ClipboardList className="h-4 w-4 text-primary" />
                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
                        Prosedur / Tindakan (RM)
                      </h3>
                      <p className="text-[11px] text-muted-foreground">
                        ICD-9-CM &amp; tindakan medis kunjungan
                      </p>
                    </div>
                  </div>
                  <Badge variant="secondary" className="text-[11px] tabular-nums">
                    {visitProcedures.length}
                  </Badge>
                </div>

                {visitProcedures.length === 0 ? (
                  <div className="rounded-md border border-dashed border-border bg-muted/20 px-4 py-6 text-center space-y-2">
                    <p className="text-xs text-muted-foreground">
                      Belum ada prosedur / tindakan tercatat di rekam medis kunjungan ini.
                    </p>
                    {sep.visit_id ? (
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 text-xs mt-1"
                        onClick={() => navigate(`/visits/${sep.visit_id}`)}
                      >
                        Lihat Tindakan di Kunjungan
                        <ExternalLink className="ml-1.5 h-3 w-3" />
                      </Button>
                    ) : null}
                  </div>
                ) : (
                  <div className="rounded-md border border-border overflow-hidden">
                    <Table>
                      <TableHeader>
                        <TableRow className="bg-muted/40">
                          <TableHead className="w-9 text-[11px]">#</TableHead>
                          <TableHead className="w-[90px] text-[11px]">ICD-9-CM</TableHead>
                          <TableHead className="text-[11px]">Nama Prosedur</TableHead>
                          <TableHead className="w-[88px] text-[11px]">Status</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {visitProcedures.map((vp, i) => (
                          <TableRow key={vp.id}>
                            <TableCell className="text-xs text-muted-foreground">{i + 1}</TableCell>
                            <TableCell className="font-mono text-xs font-semibold">
                              {vp.procedure?.icd9cm_code || '-'}
                            </TableCell>
                            <TableCell className="text-xs">{vp.procedure?.name || '-'}</TableCell>
                            <TableCell>
                              <Badge variant="outline" className="text-[10px]">
                                {vp.status}
                              </Badge>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </section>
            </div>
          </div>

          {/* Right 4 columns: Claim Readiness + Linked Visit */}
          <aside className="lg:col-span-4 divide-y divide-border bg-muted/10">
            {/* Claim Action & Readiness Panel */}
            <section className="p-4 space-y-3">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-primary" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
                  {eklaimData ? 'Ringkasan E-Klaim' : 'Kesiapan Pembuatan Klaim'}
                </h3>
              </div>

              {eklaimData ? (
                <div className="rounded-md border border-emerald-200 dark:border-emerald-900 bg-emerald-50/60 dark:bg-emerald-950/20 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-muted-foreground">Status Klaim</span>
                    <Badge
                      className={cn(
                        'text-[11px]',
                        eklaimStatusColors[eklaimData.status as EKlaimStatus] || '',
                      )}
                    >
                      {eklaimStatusLabels[eklaimData.status as EKlaimStatus] || eklaimData.status}
                    </Badge>
                  </div>
                  {eklaimData.cbg_code ? (
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-muted-foreground">Kode INA-CBG</span>
                      <span className="font-mono font-bold text-foreground">{eklaimData.cbg_code}</span>
                    </div>
                  ) : null}
                  {eklaimData.cbg_tariff > 0 ? (
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-muted-foreground">Tarif INA-CBG</span>
                      <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                        {formatCurrency(eklaimData.cbg_tariff)}
                      </span>
                    </div>
                  ) : null}
                  <Button
                    variant="brand"
                    size="sm"
                    className="w-full mt-2 h-8 text-xs"
                    onClick={() => navigate(`/eklaim/data-klaim/${eklaimData.id}`)}
                  >
                    <Send className="mr-1.5 h-3.5 w-3.5" />
                    Buka Halaman E-Klaim
                  </Button>
                </div>
              ) : (
                <>
                  <div className="space-y-2">
                    {readinessItems.map((item) => (
                      <div
                        key={item.label}
                        className="flex items-start gap-2 rounded-md border border-border/70 bg-background px-3 py-2"
                      >
                        {item.ok ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                        ) : (
                          <AlertCircle
                            className={cn(
                              'h-4 w-4 shrink-0 mt-0.5',
                              item.optional ? 'text-muted-foreground' : 'text-amber-500',
                            )}
                          />
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-foreground">{item.label}</div>
                          <div className="text-[11px] text-muted-foreground">{item.detail}</div>
                        </div>
                      </div>
                    ))}
                  </div>

                  <Button
                    variant="brand"
                    size="sm"
                    className="w-full h-9 text-xs"
                    onClick={handleOpenClaimDialog}
                    disabled={submitting || isSepCancelled}
                  >
                    {submitting ? (
                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="mr-1.5 h-3.5 w-3.5" />
                    )}
                    Buat Klaim Baru (new_claim)
                  </Button>
                  {isSepCancelled ? (
                    <p className="text-[11px] text-destructive text-center">
                      SEP berstatus batal tidak dapat dibuatkan klaim baru.
                    </p>
                  ) : null}
                </>
              )}
            </section>

            {/* Linked SIMRS Visit Panel */}
            <section className="p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-primary" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
                    Kunjungan SIMRS
                  </h3>
                </div>
                {sep.visit_id ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-[11px] text-primary"
                    onClick={() => navigate(`/visits/${sep.visit_id}`)}
                  >
                    Buka RM
                    <ExternalLink className="ml-1 h-3 w-3" />
                  </Button>
                ) : null}
              </div>

              {sep.visit ? (
                <div className="rounded-md border border-border/70 bg-background px-3 py-1">
                  <InfoRow label="No. Kunjungan" value={sep.visit.visit_number || `#${sep.visit.id}`} mono />
                  <InfoRow label="Unit / Ruangan" value={sep.visit.room?.name || '-'} />
                  <InfoRow label="Dokter" value={sep.visit.doctor?.nama_lengkap || sep.nama_dpjp || '-'} />
                  <InfoRow label="Tgl Masuk" value={formatDateTime(sep.visit.start_time || sep.visit.created_at)} />
                  {sep.visit.end_time ? (
                    <InfoRow label="Tgl Keluar" value={formatDateTime(sep.visit.end_time)} />
                  ) : null}
                  <InfoRow
                    label="Status"
                    value={
                      <Badge variant="outline" className="text-[10px]">
                        {sep.visit.status || '-'}
                      </Badge>
                    }
                  />
                </div>
              ) : (
                <div className="rounded-md border border-dashed border-border bg-background px-3 py-4 text-center text-xs text-muted-foreground">
                  SEP ini belum terhubung ke data kunjungan SIMRS.
                </div>
              )}
            </section>
          </aside>
        </div>

        {/* New Claim Dialog */}
        <Dialog
          open={claimDialogOpen}
          onOpenChange={(open) => {
            if (!open && !submitting) setClaimDialogOpen(false);
          }}
        >
          <DialogContent className="max-w-lg p-0 gap-0 overflow-hidden">
            <DialogHeader className="px-5 py-3.5 border-b border-[var(--line)] bg-[var(--canvas)] space-y-0.5 text-left">
              <DialogTitle className="text-sm font-bold uppercase tracking-tight text-[var(--ink)]">
                Buat Klaim Baru (New Claim)
              </DialogTitle>
              <DialogDescription className="text-[11px] font-mono text-[var(--ink-3)]">
                Pastikan identitas SEP &amp; peserta sudah sesuai sebelum dikirim ke server E-Klaim.
              </DialogDescription>
            </DialogHeader>

            <div className="divide-y divide-[var(--line)] bg-[var(--subtle)]">
              <div className="grid gap-3 px-5 py-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label
                    htmlFor="claimNomorSEP"
                    className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-2)]"
                  >
                    No. SEP
                  </Label>
                  <Input
                    id="claimNomorSEP"
                    value={claimNomorSEP}
                    onChange={(e) => setClaimNomorSEP(e.target.value)}
                    placeholder="Nomor SEP"
                    className="h-8 rounded-[5px] bg-[var(--canvas)] font-mono text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label
                    htmlFor="claimNomorKartu"
                    className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-2)]"
                  >
                    No. Kartu BPJS
                  </Label>
                  <Input
                    id="claimNomorKartu"
                    value={claimNomorKartu}
                    onChange={(e) => setClaimNomorKartu(e.target.value)}
                    placeholder="Nomor kartu peserta"
                    className="h-8 rounded-[5px] bg-[var(--canvas)] font-mono text-xs"
                  />
                </div>
              </div>

              <div className="grid gap-3 px-5 py-3 sm:grid-cols-[120px_minmax(0,1fr)]">
                <div className="space-y-1">
                  <Label
                    htmlFor="claimNomorRM"
                    className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-2)]"
                  >
                    No. RM
                  </Label>
                  <Input
                    id="claimNomorRM"
                    value={claimNomorRM}
                    onChange={(e) => setClaimNomorRM(e.target.value)}
                    placeholder="Nomor RM"
                    className="h-8 rounded-[5px] bg-[var(--canvas)] font-mono text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label
                    htmlFor="claimNamaPasien"
                    className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-2)]"
                  >
                    Nama Pasien
                  </Label>
                  <Input
                    id="claimNamaPasien"
                    value={claimNamaPasien}
                    onChange={(e) => setClaimNamaPasien(e.target.value)}
                    placeholder="Nama lengkap pasien"
                    className="h-8 rounded-[5px] bg-[var(--canvas)] text-xs"
                  />
                </div>
              </div>

              <div className="grid gap-3 px-5 py-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label
                    htmlFor="claimTglLahir"
                    className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-2)]"
                  >
                    Tanggal Lahir
                  </Label>
                  <Input
                    id="claimTglLahir"
                    type="date"
                    value={claimTglLahir}
                    onChange={(e) => setClaimTglLahir(e.target.value)}
                    className="h-8 rounded-[5px] bg-[var(--canvas)] font-mono text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label
                    htmlFor="claimGender"
                    className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-2)]"
                  >
                    Jenis Kelamin
                  </Label>
                  <Select value={claimGender} onValueChange={setClaimGender}>
                    <SelectTrigger className="h-8 rounded-[5px] bg-[var(--canvas)] text-xs">
                      <SelectValue placeholder="Pilih" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="1">Laki-laki</SelectItem>
                      <SelectItem value="2">Perempuan</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="px-5 py-2.5 text-[11px] font-mono text-[var(--ink-3)]">
                Data rekam medis (diagnosa &amp; prosedur) akan diduplikasi otomatis setelah klaim dibuat.
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-[var(--line)] bg-[var(--canvas)] px-5 py-3">
              <Button
                variant="outline"
                size="sm"
                className="h-8 rounded-[5px] px-3 text-xs"
                onClick={() => setClaimDialogOpen(false)}
                disabled={submitting}
              >
                Batal
              </Button>
              <Button
                variant="brand"
                size="sm"
                className="h-8 rounded-[5px] px-3.5 text-xs"
                onClick={handleCreateClaim}
                disabled={submitting || !claimNomorSEP.trim()}
              >
                {submitting ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="mr-1.5 h-3.5 w-3.5" />
                )}
                {submitting ? 'Mengirim...' : 'Buat Klaim'}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </PageContent>
    </PageShell>
  );
}
