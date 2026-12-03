import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { PageShell, PageHeader, PageContent } from '@/components/layout/page-shell';
import { patientsApi } from '@/lib/api';
import type { Patient } from '@/lib/api';
import { vclaimApi, type VClaimPeserta } from '@/lib/api/vclaim';
import { satuSehatApi } from '@/lib/api/integrations';
import { usePermission } from '@/hooks/usePermission';
import { useToast } from '@/hooks/use-toast';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { setPageTitle } from '@/lib/page-title';
import {
  Loader2,
  Pencil,
  User,
  CheckCircle,
  CheckCircle2,
  XCircle,
  Smartphone,
  Search,
  RefreshCw,
  Save,
  AlertCircle,
  ShieldCheck,
  Globe,
  Power,
} from 'lucide-react';
import { format, parseISO, differenceInYears } from 'date-fns';
import { id } from 'date-fns/locale';
import { formatPatientName } from '@/lib/print-utils';

interface SatuSehatPatientEntry {
  id: string;
  name: string;
  gender?: string;
  birthDate?: string;
  identifiers: { system?: string; value?: string }[];
  active?: boolean;
}

export default function PatientShow() {
  const navigate = useNavigate();
  const { id: patientId } = useParams();
  const { toast } = useToast();
  const { hasPermission } = usePermission();
  const [patient, setPatient] = useState<Patient | null>(null);
  const [loading, setLoading] = useState(true);
  const [statusUpdating, setStatusUpdating] = useState(false);
  const [statusDialogOpen, setStatusDialogOpen] = useState(false);
  const [finalizing, setFinalizing] = useState(false);
  const [unfinalizing, setUnfinalizing] = useState(false);

  // Integration Modals
  const [bpjsModalOpen, setBpjsModalOpen] = useState(false);
  const [satuSehatModalOpen, setSatuSehatModalOpen] = useState(false);

  // BPJS VClaim Peserta Lookup State
  const [bpjsMode, setBpjsMode] = useState<'nik' | 'nokartu'>('nik');
  const [bpjsQuery, setBpjsQuery] = useState('');
  const [bpjsTglSep, setBpjsTglSep] = useState(() => format(new Date(), 'yyyy-MM-dd'));
  const [bpjsLoading, setBpjsLoading] = useState(false);
  const [bpjsApplying, setBpjsApplying] = useState(false);
  const [bpjsError, setBpjsError] = useState<string | null>(null);
  const [bpjsResult, setBpjsResult] = useState<VClaimPeserta | null>(null);

  // SatuSehat Patient Lookup State
  const [ssLookupLoading, setSsLookupLoading] = useState(false);
  const [ssLookupResult, setSsLookupResult] = useState<{
    message: string;
    nik: string;
    nama_lokal: string;
    nama_satusehat: string;
    satusehat_id: string;
  } | null>(null);
  const [ssLookupError, setSsLookupError] = useState<string | null>(null);

  const [ssSearchNik, setSsSearchNik] = useState('');
  const [ssSearchLoading, setSsSearchLoading] = useState(false);
  const [ssSearchError, setSsSearchError] = useState<string | null>(null);
  const [ssSearchTotal, setSsSearchTotal] = useState<number | null>(null);
  const [ssSearchEntries, setSsSearchEntries] = useState<SatuSehatPatientEntry[]>([]);

  useEffect(() => {
    setPageTitle('Detail Pasien');
    loadPatient();
  }, [patientId]);

  const loadPatient = async () => {
    try {
      const response = await patientsApi.getById(Number(patientId));
      const data: Patient = response.data;
      setPatient(data);
      setSsSearchNik((prev) => prev || data.nik || '');
      if (data.no_bpjs && !data.nik) {
        setBpjsMode('nokartu');
        setBpjsQuery((prev) => prev || data.no_bpjs || '');
      } else {
        setBpjsQuery((prev) => prev || data.nik || data.no_bpjs || '');
      }
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: "Gagal memuat data pasien.",
      });
      navigate('/patients');
    } finally {
      setLoading(false);
    }
  };

  const handleToggleStatus = () => {
    setStatusDialogOpen(true);
  };

  const handleOpenBpjsModal = () => {
    if (patient) {
      setBpjsError(null);
      if (bpjsMode === 'nik' && !bpjsQuery && patient.nik) {
        setBpjsQuery(patient.nik);
      } else if (bpjsMode === 'nokartu' && !bpjsQuery && patient.no_bpjs) {
        setBpjsQuery(patient.no_bpjs);
      }
    }
    setBpjsModalOpen(true);
  };

  const handleOpenSatuSehatModal = () => {
    if (patient) {
      setSsLookupError(null);
      setSsSearchError(null);
      if (!ssSearchNik && patient.nik) {
        setSsSearchNik(patient.nik);
      }
    }
    setSatuSehatModalOpen(true);
  };

  const handleFinalize = async () => {
    if (!patientId) return;
    setFinalizing(true);
    try {
      await patientsApi.finalize(Number(patientId));
      toast({
        variant: "success",
        title: "Berhasil!",
        description: "Data pasien berhasil difinalisasi.",
      });
      loadPatient();
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: error.response?.data?.error || "Gagal memfinalisasi data pasien.",
      });
    } finally {
      setFinalizing(false);
    }
  };

  const handleUnfinalize = async () => {
    if (!patientId) return;
    setUnfinalizing(true);
    try {
      await patientsApi.unfinalize(Number(patientId));
      toast({
        variant: "success",
        title: "Berhasil!",
        description: "Finalisasi data pasien berhasil dibuka.",
      });
      loadPatient();
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: error.response?.data?.error || "Gagal membuka finalisasi data pasien.",
      });
    } finally {
      setUnfinalizing(false);
    }
  };

  const handleSwitchBpjsMode = (mode: 'nik' | 'nokartu') => {
    setBpjsMode(mode);
    setBpjsError(null);
    if (patient) {
      setBpjsQuery(mode === 'nik' ? (patient.nik || '') : (patient.no_bpjs || ''));
    }
  };

  const handleCheckBpjs = async () => {
    const cleanQuery = bpjsQuery.replace(/\D/g, '').trim();
    const tglSep = bpjsTglSep || format(new Date(), 'yyyy-MM-dd');

    if (bpjsMode === 'nik' && cleanQuery.length !== 16) {
      setBpjsError('NIK harus terdiri dari 16 digit angka.');
      return;
    }
    if (bpjsMode === 'nokartu' && cleanQuery.length < 13) {
      setBpjsError('Nomor Kartu BPJS minimal 13 digit.');
      return;
    }

    setBpjsLoading(true);
    setBpjsError(null);
    setBpjsResult(null);
    try {
      const res =
        bpjsMode === 'nik'
          ? await vclaimApi.getPesertaByNIK(cleanQuery, tglSep)
          : await vclaimApi.getPesertaByNoKartu(cleanQuery, tglSep);

      if (res.data?.data) {
        setBpjsResult(res.data.data);
      } else {
        setBpjsError('Data peserta BPJS tidak ditemukan.');
      }
    } catch (err: any) {
      setBpjsError(err.response?.data?.error || 'Gagal mengecek kepesertaan BPJS.');
    } finally {
      setBpjsLoading(false);
    }
  };

  const handleApplyBpjsToPatient = async () => {
    if (!patient || !bpjsResult) return;
    const kelasMap: Record<string, string> = { '1': 'Kelas 1', '2': 'Kelas 2', '3': 'Kelas 3' };
    const mappedKelas =
      kelasMap[bpjsResult.hakKelas?.kode] || bpjsResult.hakKelas?.keterangan || patient.kelas_bpjs || '';
    const faskesName = bpjsResult.provUmum?.nmProvider || patient.faskes_tingkat_1 || '';

    setBpjsApplying(true);
    try {
      await patientsApi.update(patient.id, {
        nama_lengkap: patient.nama_lengkap,
        jenis_kelamin: patient.jenis_kelamin,
        jenis_jaminan: 'BPJS',
        no_bpjs: bpjsResult.noKartu || patient.no_bpjs,
        kelas_bpjs: mappedKelas,
        faskes_tingkat_1: faskesName,
      });
      toast({
        variant: 'success',
        title: 'Berhasil',
        description: `Data BPJS (${bpjsResult.noKartu}) disimpan ke profil pasien.`,
      });
      await loadPatient();
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Gagal menyimpan data BPJS',
        description: err.response?.data?.error || 'Terjadi kesalahan saat menyimpan ke data pasien.',
      });
    } finally {
      setBpjsApplying(false);
    }
  };

  const handleLookupSatuSehat = async () => {
    if (!patient) return;
    if (!patient.nik) {
      setSsLookupError('NIK pasien belum diisi, tidak dapat melakukan lookup IHS.');
      return;
    }

    setSsLookupLoading(true);
    setSsLookupError(null);
    setSsLookupResult(null);
    try {
      const res = await satuSehatApi.lookupPatientIHS(patient.id);
      setSsLookupResult(res.data);
      toast({
        variant: 'success',
        title: 'Lookup SatuSehat Berhasil',
        description: `IHS Number: ${res.data.satusehat_id}`,
      });
      await loadPatient();
    } catch (err: any) {
      const msg =
        err.response?.data?.message ||
        err.response?.data?.error ||
        'Gagal melakukan lookup pasien ke SatuSehat.';
      setSsLookupError(msg);
    } finally {
      setSsLookupLoading(false);
    }
  };

  const handleSearchSatuSehatByNik = async () => {
    const cleanNik = ssSearchNik.replace(/\D/g, '').trim();
    if (cleanNik.length !== 16) {
      setSsSearchError('NIK harus terdiri dari 16 digit angka.');
      return;
    }

    setSsSearchLoading(true);
    setSsSearchError(null);
    setSsSearchTotal(null);
    setSsSearchEntries([]);
    try {
      const res = await satuSehatApi.searchPatient(cleanNik);
      const bundle = res.data?.data as Record<string, any> | undefined;
      const rawEntries = Array.isArray(bundle?.entry) ? bundle.entry : [];
      const total = typeof bundle?.total === 'number' ? bundle.total : rawEntries.length;

      const parsed: SatuSehatPatientEntry[] = rawEntries
        .map((item: any) => {
          const r = item?.resource;
          if (!r) return null;
          const names = Array.isArray(r.name) ? r.name : [];
          const primaryName =
            names[0]?.text ||
            (Array.isArray(names[0]?.given) ? `${names[0].given.join(' ')} ${names[0]?.family || ''}`.trim() : '') ||
            '-';
          const identifiers = Array.isArray(r.identifier)
            ? r.identifier.map((idItem: any) => ({
                system: idItem?.system,
                value: idItem?.value,
              }))
            : [];
          return {
            id: String(r.id || '-'),
            name: primaryName,
            gender: r.gender,
            birthDate: r.birthDate,
            identifiers,
            active: typeof r.active === 'boolean' ? r.active : undefined,
          };
        })
        .filter(Boolean) as SatuSehatPatientEntry[];

      setSsSearchTotal(total);
      setSsSearchEntries(parsed);
    } catch (err: any) {
      setSsSearchError(err.response?.data?.error || 'Gagal mencari data pasien di SatuSehat.');
    } finally {
      setSsSearchLoading(false);
    }
  };

  const confirmToggleStatus = async () => {
    if (!patient) return;
    const isCurrentlyInactive = patient.status === 'Tidak Aktif';
    const nextStatus = isCurrentlyInactive ? 'Aktif' : 'Tidak Aktif';

    setStatusUpdating(true);
    setStatusDialogOpen(false);
    try {
      await patientsApi.updateStatus(patient.id, nextStatus);
      toast({
        variant: "success",
        title: "Berhasil!",
        description: `Pasien berhasil ${isCurrentlyInactive ? 'diaktifkan kembali' : 'dinonaktifkan'}.`,
      });
      await loadPatient();
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: error.response?.data?.error || "Gagal memperbarui status pasien.",
      });
    } finally {
      setStatusUpdating(false);
    }
  };

  const formatDate = (dateString?: string) => {
    if (!dateString) return '-';
    try {
      return format(parseISO(dateString), 'dd MMMM yyyy', { locale: id });
    } catch {
      return '-';
    }
  };

  const formatDateTime = (dateString?: string) => {
    if (!dateString) return '-';
    try {
      return format(parseISO(dateString), 'dd MMMM yyyy HH:mm', { locale: id });
    } catch {
      return '-';
    }
  };

  const calculateAge = (birthDate?: string) => {
    if (!birthDate) return '-';
    try {
      const age = differenceInYears(new Date(), parseISO(birthDate));
      return `${age} tahun`;
    } catch {
      return '-';
    }
  };

  const getStatusVariant = (status: string) => {
    switch (status) {
      case 'Aktif':
        return 'default';
      case 'Tidak Aktif':
        return 'secondary';
      case 'Meninggal':
        return 'destructive';
      default:
        return 'outline';
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!patient) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center">
          <p className="text-lg font-semibold">Pasien tidak ditemukan</p>
          <Button onClick={() => navigate('/patients')} className="mt-4">
            Kembali ke Daftar Pasien
          </Button>
        </div>
      </div>
    );
  }

  return (
    <PageShell>
      <PageHeader
        title={formatPatientName(patient.nama_lengkap, patient.jenis_kelamin, patient.status_perkawinan, patient.tanggal_lahir)}
        description={`No. RM: ${patient.no_rm} • ${patient.jenis_kelamin === 'L' ? 'Laki-laki' : 'Perempuan'} • ${calculateAge(patient.tanggal_lahir)}`}
        icon={User}
        onBack={() => window.history.back()}
        badges={
          <>
            {patient.registration_source === 'mjkn' && (
              <Badge variant="outline" className="rounded-none bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800 gap-1">
                <Smartphone className="h-3 w-3" />
                Mobile JKN
              </Badge>
            )}
            {patient.is_final ? (
              <Badge variant="default" className="rounded-none bg-green-600">
                <CheckCircle className="mr-1 h-3 w-3" />
                Final
              </Badge>
            ) : (
              <Badge variant="secondary" className="rounded-none">
                <XCircle className="mr-1 h-3 w-3" />
                Belum Final
              </Badge>
            )}
            {patient.satusehat_id && (
              <Badge variant="outline" className="rounded-none bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800 font-mono text-[10px]">
                IHS: {patient.satusehat_id}
              </Badge>
            )}
            <Badge variant={getStatusVariant(patient.status)} className="rounded-none">
              {patient.status}
            </Badge>
          </>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {(hasPermission('patients.view') || hasPermission('patients.update') || hasPermission('registrations.view')) && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleOpenBpjsModal}
                className="rounded-none h-8 px-3 text-xs font-semibold shadow-none border-emerald-300 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-300 dark:hover:bg-emerald-950/50"
              >
                <ShieldCheck className="mr-1.5 h-3.5 w-3.5" />
                BPJS
              </Button>
            )}
            {(hasPermission('patients.view') ||
              hasPermission('patients.update') ||
              hasPermission('registrations.view') ||
              hasPermission('integrations.view') ||
              hasPermission('integrations.manage')) && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleOpenSatuSehatModal}
                className="rounded-none h-8 px-3 text-xs font-semibold shadow-none border-sky-300 text-sky-700 hover:bg-sky-50 dark:border-sky-800 dark:text-sky-300 dark:hover:bg-sky-950/50"
              >
                <Globe className="mr-1.5 h-3.5 w-3.5" />
                Satu Sehat
              </Button>
            )}
            {hasPermission('patients.update') && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate(`/patients/${patientId}/edit`)}
                className="rounded-none h-8 px-3 text-xs font-semibold shadow-none"
              >
                <Pencil className="mr-1.5 h-3.5 w-3.5" />
                Edit
              </Button>
            )}
            {hasPermission('patients.update') && patient.status !== 'Meninggal' && (
              <Button
                variant={patient.status === 'Tidak Aktif' ? 'default' : 'destructive'}
                size="sm"
                onClick={handleToggleStatus}
                disabled={statusUpdating}
                className="rounded-none h-8 px-3 text-xs font-semibold shadow-none"
              >
                {statusUpdating ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Power className="mr-1.5 h-3.5 w-3.5" />
                )}
                {patient.status === 'Tidak Aktif' ? 'Aktifkan' : 'Nonaktifkan'}
              </Button>
            )}
            {/* Tombol Finalisasi */}
            {!patient.is_final && hasPermission('patients.finalize') && (
              <Button
                variant="default"
                size="sm"
                onClick={handleFinalize}
                disabled={finalizing}
                className="rounded-none h-8 px-3 text-xs font-semibold shadow-none"
              >
                {finalizing ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CheckCircle className="mr-1.5 h-3.5 w-3.5" />
                )}
                Finalisasi
              </Button>
            )}
            {/* Tombol Buka Finalisasi */}
            {patient.is_final && hasPermission('patients.finalize') && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleUnfinalize}
                disabled={unfinalizing}
                className="rounded-none h-8 px-3 text-xs font-semibold shadow-none"
              >
                {unfinalizing ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <XCircle className="mr-1.5 h-3.5 w-3.5" />
                )}
                Buka Finalisasi
              </Button>
            )}
          </div>
        }
      />

      <PageContent noPadding className="flex-none min-w-0">
        <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
          {/* Identitas Pasien */}
          <section className="p-4 sm:p-5 space-y-4">
            <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
              Identitas Pasien
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800">
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">NIK</div>
                <div className="mt-1 text-xs font-mono text-foreground">{patient.nik || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5 sm:col-span-2">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Nama Lengkap</div>
                <div className="mt-1 text-xs font-semibold text-foreground">
                  {formatPatientName(patient.nama_lengkap, patient.jenis_kelamin, patient.status_perkawinan, patient.tanggal_lahir)}
                </div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Nama Panggilan</div>
                <div className="mt-1 text-xs text-foreground">{patient.nama_panggilan || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Jenis Kelamin</div>
                <div className="mt-1 text-xs text-foreground">{patient.jenis_kelamin === "L" ? "Laki-laki" : "Perempuan"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5 sm:col-span-2">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Tempat, Tanggal Lahir</div>
                <div className="mt-1 text-xs text-foreground">{patient.tempat_lahir || "-"}, {formatDate(patient.tanggal_lahir)}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Umur</div>
                <div className="mt-1 text-xs text-foreground">{calculateAge(patient.tanggal_lahir)}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Golongan Darah</div>
                <div className="mt-1 text-xs text-foreground">{patient.golongan_darah || "-"} {patient.rhesus ? `(${patient.rhesus})` : ""}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Agama</div>
                <div className="mt-1 text-xs text-foreground">{patient.agama || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Status Perkawinan</div>
                <div className="mt-1 text-xs text-foreground">{patient.status_perkawinan || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Pendidikan</div>
                <div className="mt-1 text-xs text-foreground">{patient.pendidikan_terakhir || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Pekerjaan</div>
                <div className="mt-1 text-xs text-foreground">{patient.pekerjaan || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5 lg:col-span-3">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Kewarganegaraan</div>
                <div className="mt-1 text-xs text-foreground">{patient.kewarganegaraan || "WNI"}</div>
              </div>
            </div>
          </section>

          {/* Alamat */}
          <section className="p-4 sm:p-5 space-y-4">
            <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
              Alamat
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800">
              <div className="bg-background px-3.5 py-2.5 space-y-1">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Alamat KTP</div>
                <div className="text-xs font-medium text-foreground">{patient.alamat_ktp || "-"}</div>
                <div className="text-xs text-muted-foreground">
                  RT/RW: {patient.rt_ktp || "-"}/{patient.rw_ktp || "-"}, Kel. {patient.kelurahan_ktp || "-"}, Kec. {patient.kecamatan_ktp || "-"}
                </div>
                <div className="text-xs text-muted-foreground">
                  {patient.kota_ktp || "-"}, {patient.provinsi_ktp || "-"} {patient.kode_pos_ktp || ""}
                </div>
              </div>
              <div className="bg-background px-3.5 py-2.5 space-y-1">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Alamat Domisili</div>
                <div className="text-xs font-medium text-foreground">{patient.alamat_domisili || patient.alamat_ktp || "-"}</div>
                <div className="text-xs text-muted-foreground">
                  RT/RW: {patient.rt_domisili || patient.rt_ktp || "-"}/{patient.rw_domisili || patient.rw_ktp || "-"}, Kel. {patient.kelurahan_domisili || patient.kelurahan_ktp || "-"}, Kec. {patient.kecamatan_domisili || patient.kecamatan_ktp || "-"}
                </div>
                <div className="text-xs text-muted-foreground">
                  {patient.kota_domisili || patient.kota_ktp || "-"}, {patient.provinsi_domisili || patient.provinsi_ktp || "-"} {patient.kode_pos_domisili || patient.kode_pos_ktp || ""}
                </div>
              </div>
            </div>
          </section>

          {/* Kontak */}
          <section className="p-4 sm:p-5 space-y-4">
            <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
              Kontak
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800">
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">No. Telepon</div>
                <div className="mt-1 text-xs font-mono text-foreground">{patient.no_telepon || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">No. HP</div>
                <div className="mt-1 text-xs font-mono text-foreground">{patient.no_hp || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">No. HP Alternatif</div>
                <div className="mt-1 text-xs font-mono text-foreground">{patient.no_hp_alternatif || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Email</div>
                <div className="mt-1 text-xs text-foreground">{patient.email || "-"}</div>
              </div>
            </div>
          </section>

          {/* Penanggung Jawab */}
          <section className="p-4 sm:p-5 space-y-4">
            <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
              Penanggung Jawab
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800">
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Nama</div>
                <div className="mt-1 text-xs text-foreground">{patient.nama_penanggung_jawab || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Hubungan</div>
                <div className="mt-1 text-xs text-foreground">{patient.hubungan_penanggung_jawab || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">NIK</div>
                <div className="mt-1 text-xs font-mono text-foreground">{patient.nik_penanggung_jawab || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Telepon</div>
                <div className="mt-1 text-xs font-mono text-foreground">{patient.telepon_penanggung_jawab || "-"}</div>
              </div>
            </div>
          </section>

          {/* Jaminan */}
          <section className="p-4 sm:p-5 space-y-4">
            <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
              Jaminan Kesehatan
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800">
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Jenis Jaminan</div>
                <div className="mt-1">
                  <Badge variant="outline" className="rounded-none text-[10px] font-semibold px-1.5 py-0.5">
                    {patient.jenis_jaminan}
                  </Badge>
                </div>
              </div>
              {(patient.jenis_jaminan === "BPJS" || patient.jenis_jaminan === "JKN") && (
                <>
                  <div className="bg-background px-3.5 py-2.5">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">No. BPJS</div>
                    <div className="mt-1 text-xs font-mono text-foreground">{patient.no_bpjs || "-"}</div>
                  </div>
                  <div className="bg-background px-3.5 py-2.5">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Kelas BPJS</div>
                    <div className="mt-1 text-xs text-foreground">
                      {patient.kelas_bpjs
                        ? (patient.kelas_bpjs.toLowerCase().startsWith('kelas') ? patient.kelas_bpjs : `Kelas ${patient.kelas_bpjs}`)
                        : "-"}
                    </div>
                  </div>
                  <div className="bg-background px-3.5 py-2.5">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Faskes Tingkat 1</div>
                    <div className="mt-1 text-xs text-foreground">{patient.faskes_tingkat_1 || "-"}</div>
                  </div>
                </>
              )}
              {patient.jenis_jaminan === "Asuransi Swasta" && (
                <>
                  <div className="bg-background px-3.5 py-2.5">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Nama Asuransi</div>
                    <div className="mt-1 text-xs text-foreground">{patient.nama_asuransi || "-"}</div>
                  </div>
                  <div className="bg-background px-3.5 py-2.5">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">No. Polis</div>
                    <div className="mt-1 text-xs font-mono text-foreground">{patient.no_polis_asuransi || "-"}</div>
                  </div>
                  <div className="bg-background px-3.5 py-2.5">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Masa Berlaku</div>
                    <div className="mt-1 text-xs text-foreground">{formatDate(patient.masa_berlaku_asuransi)}</div>
                  </div>
                </>
              )}
            </div>
          </section>

          {/* Riwayat Medis */}
          <section className="p-4 sm:p-5 space-y-4">
            <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
              Riwayat Medis Penting
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800">
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Alergi Obat</div>
                <div className="mt-1 text-xs text-foreground">{patient.alergi_obat || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Alergi Makanan</div>
                <div className="mt-1 text-xs text-foreground">{patient.alergi_makanan || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Alergi Lainnya</div>
                <div className="mt-1 text-xs text-foreground">{patient.alergi_lainnya || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Penyakit Kronis</div>
                <div className="mt-1 text-xs text-foreground">{patient.penyakit_kronis || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5 sm:col-span-2">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Riwayat Operasi</div>
                <div className="mt-1 text-xs text-foreground">{patient.riwayat_operasi || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5 sm:col-span-2">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Obat Rutin</div>
                <div className="mt-1 text-xs text-foreground">{patient.obat_rutin || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5 sm:col-span-2">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Disabilitas</div>
                <div className="mt-1 text-xs text-foreground">{patient.disabilitas || "-"}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5 sm:col-span-2">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Catatan Khusus</div>
                <div className="mt-1 text-xs text-foreground">{patient.catatan_khusus || "-"}</div>
              </div>
            </div>
          </section>

          {/* Informasi Sistem */}
          <section className="p-4 sm:p-5 space-y-4">
            <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
              Informasi Sistem
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800">
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">ID Pasien</div>
                <div className="mt-1 text-xs font-mono text-foreground">#{patient.id}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Tanggal Registrasi</div>
                <div className="mt-1 text-xs text-foreground">{formatDateTime(patient.tanggal_registrasi)}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Kunjungan Terakhir</div>
                <div className="mt-1 text-xs text-foreground">{formatDateTime(patient.tanggal_kunjungan_terakhir)}</div>
              </div>
              <div className="bg-background px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Terakhir Diperbarui</div>
                <div className="mt-1 text-xs text-foreground">{formatDateTime(patient.updated_at)}</div>
              </div>
            </div>
          </section>
        </div>
      </PageContent>

      {/* Modal Cek Kepesertaan BPJS Kesehatan (VClaim) */}
      <Dialog open={bpjsModalOpen} onOpenChange={setBpjsModalOpen}>
        <DialogContent className="sm:max-w-3xl rounded-none p-0 gap-0 border-neutral-200 dark:border-neutral-800 max-h-[90vh] flex flex-col overflow-hidden">
          <DialogHeader className="px-5 py-4 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/40 space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <div>
                  <DialogTitle className="text-sm font-bold uppercase tracking-wider">
                    Cek Kepesertaan BPJS Kesehatan (VClaim)
                  </DialogTitle>
                  <DialogDescription className="text-xs">
                    {formatPatientName(patient.nama_lengkap, patient.jenis_kelamin, patient.status_perkawinan, patient.tanggal_lahir)} &middot; No. RM {patient.no_rm}
                  </DialogDescription>
                </div>
              </div>
              <div className="inline-flex border border-neutral-300 dark:border-neutral-700 bg-background">
                <button
                  type="button"
                  onClick={() => handleSwitchBpjsMode('nik')}
                  className={`px-3 py-1.5 text-xs font-semibold transition-colors ${
                    bpjsMode === 'nik'
                      ? 'bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  Via NIK
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchBpjsMode('nokartu')}
                  className={`px-3 py-1.5 text-xs font-semibold border-l border-neutral-300 dark:border-neutral-700 transition-colors ${
                    bpjsMode === 'nokartu'
                      ? 'bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  Via NOKA (No. Kartu)
                </button>
              </div>
            </div>
          </DialogHeader>

          <div className="p-5 space-y-4 overflow-y-auto">
            <div className="border border-neutral-200 dark:border-neutral-800 bg-neutral-50/40 dark:bg-neutral-900/20 p-3.5 space-y-3">
              <div className="text-[11px] font-mono text-muted-foreground">
                Endpoint: {bpjsMode === 'nik' ? 'GET /Peserta/nik/{nik}/tglSEP/{tglSEP}' : 'GET /Peserta/nokartu/{noKartu}/tglSEP/{tglSEP}'}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                <div className="sm:col-span-6 space-y-1">
                  <Label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {bpjsMode === 'nik' ? 'NIK (16 Digit)' : 'Nomor Kartu BPJS (NOKA)'}
                  </Label>
                  <Input
                    value={bpjsQuery}
                    onChange={(e) => setBpjsQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleCheckBpjs();
                      }
                    }}
                    placeholder={bpjsMode === 'nik' ? 'Masukkan 16 digit NIK...' : 'Masukkan 13 digit No. Kartu BPJS...'}
                    className="h-9 rounded-none font-mono text-xs bg-background"
                  />
                </div>
                <div className="sm:col-span-3 space-y-1">
                  <Label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Tanggal Pelayanan / SEP
                  </Label>
                  <Input
                    type="date"
                    value={bpjsTglSep}
                    onChange={(e) => setBpjsTglSep(e.target.value)}
                    className="h-9 rounded-none text-xs bg-background"
                  />
                </div>
                <div className="sm:col-span-3">
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleCheckBpjs}
                    disabled={bpjsLoading}
                    className="w-full h-9 rounded-none text-xs font-semibold shadow-none"
                  >
                    {bpjsLoading ? (
                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Search className="mr-1.5 h-3.5 w-3.5" />
                    )}
                    Cek Kepesertaan
                  </Button>
                </div>
              </div>
            </div>

            {bpjsError && (
              <div className="flex items-start gap-2 border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{bpjsError}</span>
              </div>
            )}

            {!bpjsResult && !bpjsError && !bpjsLoading && (
              <div className="border border-dashed border-neutral-300 dark:border-neutral-700 px-4 py-8 text-center text-xs text-muted-foreground">
                Pilih pencarian <span className="font-semibold text-foreground">Via NIK</span> atau <span className="font-semibold text-foreground">Via NOKA</span> lalu klik <span className="font-semibold text-foreground">Cek Kepesertaan</span> untuk menampilkan data peserta BPJS.
              </div>
            )}

            {bpjsResult && (
              <div className="space-y-3 border border-neutral-300 dark:border-neutral-700 bg-background p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-neutral-200 dark:border-neutral-800">
                  <div className="flex flex-wrap items-center gap-2">
                    {bpjsResult.statusPeserta?.kode === '0' ? (
                      <Badge className="rounded-none bg-emerald-600 text-white text-[10px] font-semibold">
                        <CheckCircle2 className="mr-1 h-3 w-3" />
                        {bpjsResult.statusPeserta?.keterangan || 'AKTIF'} (Kode {bpjsResult.statusPeserta?.kode})
                      </Badge>
                    ) : (
                      <Badge variant="destructive" className="rounded-none text-[10px] font-semibold">
                        <XCircle className="mr-1 h-3 w-3" />
                        {bpjsResult.statusPeserta?.keterangan || 'TIDAK AKTIF'} (Kode {bpjsResult.statusPeserta?.kode || '-'})
                      </Badge>
                    )}
                    <span className="text-sm font-semibold text-foreground">{bpjsResult.nama}</span>
                    <span className="text-xs font-mono text-muted-foreground">({bpjsResult.noKartu})</span>
                  </div>
                  {hasPermission('patients.update') && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleApplyBpjsToPatient}
                      disabled={bpjsApplying}
                      className="h-8 rounded-none text-xs font-semibold shadow-none"
                    >
                      {bpjsApplying ? (
                        <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Save className="mr-1.5 h-3.5 w-3.5" />
                      )}
                      Simpan ke Data Pasien
                    </Button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800">
                  <div className="bg-background px-3 py-2">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">No. Kartu BPJS</div>
                    <div className="mt-0.5 text-xs font-mono font-semibold text-foreground">{bpjsResult.noKartu || '-'}</div>
                  </div>
                  <div className="bg-background px-3 py-2">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">NIK</div>
                    <div className="mt-0.5 text-xs font-mono text-foreground">{bpjsResult.nik || '-'}</div>
                  </div>
                  <div className="bg-background px-3 py-2">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Nama Peserta</div>
                    <div className="mt-0.5 text-xs font-semibold text-foreground">{bpjsResult.nama || '-'}</div>
                  </div>
                  <div className="bg-background px-3 py-2">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Hak Kelas</div>
                    <div className="mt-0.5 text-xs text-foreground">
                      {bpjsResult.hakKelas?.keterangan || '-'} {bpjsResult.hakKelas?.kode ? `(Kode ${bpjsResult.hakKelas.kode})` : ''}
                    </div>
                  </div>
                  <div className="bg-background px-3 py-2">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Jenis Peserta</div>
                    <div className="mt-0.5 text-xs text-foreground">
                      {bpjsResult.jenisPeserta?.keterangan || '-'} {bpjsResult.jenisPeserta?.kode ? `(Kode ${bpjsResult.jenisPeserta.kode})` : ''}
                    </div>
                  </div>
                  <div className="bg-background px-3 py-2">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Jenis Kelamin / PISA</div>
                    <div className="mt-0.5 text-xs text-foreground">
                      {bpjsResult.sex === 'L' ? 'Laki-laki (L)' : bpjsResult.sex === 'P' ? 'Perempuan (P)' : bpjsResult.sex || '-'} &middot; PISA {bpjsResult.pisa || '-'}
                    </div>
                  </div>
                  <div className="bg-background px-3 py-2 sm:col-span-2">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Faskes Tk. 1 (Prov Umum)</div>
                    <div className="mt-0.5 text-xs text-foreground">
                      {bpjsResult.provUmum?.nmProvider || '-'} {bpjsResult.provUmum?.kdProvider ? `(${bpjsResult.provUmum.kdProvider})` : ''}
                    </div>
                  </div>
                  <div className="bg-background px-3 py-2">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Tanggal Lahir</div>
                    <div className="mt-0.5 text-xs text-foreground">{bpjsResult.tglLahir || '-'}</div>
                  </div>
                  <div className="bg-background px-3 py-2">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Umur Sekarang</div>
                    <div className="mt-0.5 text-xs text-foreground">{bpjsResult.umur?.umurSekarang || '-'}</div>
                  </div>
                  <div className="bg-background px-3 py-2">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Umur Saat Pelayanan</div>
                    <div className="mt-0.5 text-xs text-foreground">{bpjsResult.umur?.umurSaatPelayanan || '-'}</div>
                  </div>
                  <div className="bg-background px-3 py-2">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">TMT / TAT / Cetak Kartu</div>
                    <div className="mt-0.5 text-xs text-foreground">
                      {bpjsResult.tglTMT || '-'} / {bpjsResult.tglTAT || '-'} / {bpjsResult.tglCetakKartu || '-'}
                    </div>
                  </div>
                  <div className="bg-background px-3 py-2">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">No. MR / No. Telepon (BPJS)</div>
                    <div className="mt-0.5 text-xs font-mono text-foreground">
                      {bpjsResult.mr?.noMR || bpjsResult.noMr || '-'} / {bpjsResult.mr?.noTelepon || '-'}
                    </div>
                  </div>
                  <div className="bg-background px-3 py-2">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Dinsos / No. SKTM</div>
                    <div className="mt-0.5 text-xs text-foreground">
                      {bpjsResult.informasi?.dinsos || '-'} / {bpjsResult.informasi?.noSKTM || '-'}
                    </div>
                  </div>
                  <div className="bg-background px-3 py-2">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Prolanis PRB / COB</div>
                    <div className="mt-0.5 text-xs text-foreground">
                      {bpjsResult.informasi?.prolanisPRB || '-'} / {bpjsResult.cob?.nmAsuransi ? `${bpjsResult.cob.nmAsuransi} (${bpjsResult.cob.noAsuransi || '-'})` : '-'}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Modal Cek & Lookup SatuSehat Patient (IHS) */}
      <Dialog open={satuSehatModalOpen} onOpenChange={setSatuSehatModalOpen}>
        <DialogContent className="sm:max-w-2xl rounded-none p-0 gap-0 border-neutral-200 dark:border-neutral-800 max-h-[90vh] flex flex-col overflow-hidden">
          <DialogHeader className="px-5 py-4 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/40 space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center border border-sky-300 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300">
                  <Globe className="h-4 w-4" />
                </div>
                <div>
                  <DialogTitle className="text-sm font-bold uppercase tracking-wider">
                    SatuSehat Patient (IHS)
                  </DialogTitle>
                  <DialogDescription className="text-xs">
                    {formatPatientName(patient.nama_lengkap, patient.jenis_kelamin, patient.status_perkawinan, patient.tanggal_lahir)} &middot; No. RM {patient.no_rm}
                  </DialogDescription>
                </div>
              </div>
              {(hasPermission('integrations.manage') ||
                hasPermission('patients.update') ||
                hasPermission('patients.create') ||
                hasPermission('registrations.update') ||
                hasPermission('registrations.create')) && (
                <Button
                  type="button"
                  size="sm"
                  variant={patient.satusehat_id ? 'outline' : 'default'}
                  onClick={handleLookupSatuSehat}
                  disabled={ssLookupLoading || !patient.nik}
                  className="h-8 rounded-none text-xs font-semibold shadow-none"
                >
                  {ssLookupLoading ? (
                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                  )}
                  {patient.satusehat_id ? 'Lookup Ulang IHS' : 'Lookup & Simpan IHS'}
                </Button>
              )}
            </div>
          </DialogHeader>

          <div className="p-5 space-y-4 overflow-y-auto">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800">
              <div className="bg-background px-3 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Status SatuSehat</div>
                <div className="mt-1">
                  {patient.satusehat_id ? (
                    <Badge className="rounded-none bg-emerald-600 text-white text-[10px] font-semibold">
                      <CheckCircle2 className="mr-1 h-3 w-3" />
                      Terhubung IHS
                    </Badge>
                  ) : (
                    <Badge variant="secondary" className="rounded-none text-[10px] font-semibold">
                      <AlertCircle className="mr-1 h-3 w-3" />
                      Belum Lookup
                    </Badge>
                  )}
                </div>
              </div>
              <div className="bg-background px-3 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">IHS Number</div>
                <div className="mt-1 text-xs font-mono font-semibold text-foreground break-all">{patient.satusehat_id || '-'}</div>
              </div>
              <div className="bg-background px-3 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">NIK Acuan Lookup</div>
                <div className="mt-1 text-xs font-mono text-foreground">{patient.nik || '-'}</div>
              </div>
            </div>

            {ssLookupError && (
              <div className="flex items-start gap-2 border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{ssLookupError}</span>
              </div>
            )}

            {ssLookupResult && (
              <div className="border border-emerald-300 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/30 p-3.5 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>{ssLookupResult.message}</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <div>
                    <div className="text-[10px] font-semibold uppercase text-muted-foreground">IHS Number</div>
                    <div className="font-mono font-semibold text-foreground">{ssLookupResult.satusehat_id}</div>
                  </div>
                  <div>
                    <div className="text-[10px] font-semibold uppercase text-muted-foreground">Nama SatuSehat</div>
                    <div className="text-foreground">{ssLookupResult.nama_satusehat || '-'}</div>
                  </div>
                </div>
              </div>
            )}

            <div className="border border-neutral-200 dark:border-neutral-800 bg-neutral-50/40 dark:bg-neutral-900/20 p-3.5 space-y-3">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-foreground">
                  Cek Data Patient di SatuSehat (via NIK)
                </div>
                <div className="text-[11px] font-mono text-muted-foreground">
                  GET /Patient?identifier=https://fhir.kemkes.go.id/id/nik|&#123;nik&#125;
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                <div className="sm:col-span-8 space-y-1">
                  <Label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    NIK Pasien (16 Digit)
                  </Label>
                  <Input
                    value={ssSearchNik}
                    onChange={(e) => setSsSearchNik(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleSearchSatuSehatByNik();
                      }
                    }}
                    placeholder="Masukkan 16 digit NIK..."
                    className="h-9 rounded-none font-mono text-xs bg-background"
                  />
                </div>
                <div className="sm:col-span-4">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handleSearchSatuSehatByNik}
                    disabled={ssSearchLoading}
                    className="w-full h-9 rounded-none text-xs font-semibold shadow-none bg-background"
                  >
                    {ssSearchLoading ? (
                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Search className="mr-1.5 h-3.5 w-3.5" />
                    )}
                    Cek SatuSehat
                  </Button>
                </div>
              </div>

              {ssSearchError && (
                <div className="flex items-start gap-2 border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{ssSearchError}</span>
                </div>
              )}

              {ssSearchTotal !== null && ssSearchEntries.length === 0 && !ssSearchError && (
                <div className="border border-amber-300 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/30 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
                  Patient dengan NIK <span className="font-mono font-semibold">{ssSearchNik}</span> tidak ditemukan di SatuSehat (total: 0).
                </div>
              )}

              {ssSearchEntries.length > 0 && (
                <div className="space-y-2">
                  {ssSearchEntries.map((entry) => (
                    <div
                      key={entry.id}
                      className="grid grid-cols-1 sm:grid-cols-2 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700"
                    >
                      <div className="bg-background px-3 py-2">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">IHS Number</div>
                        <div className="mt-0.5 text-xs font-mono font-semibold text-foreground">{entry.id}</div>
                      </div>
                      <div className="bg-background px-3 py-2">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Nama SatuSehat</div>
                        <div className="mt-0.5 text-xs font-semibold text-foreground">{entry.name}</div>
                      </div>
                      <div className="bg-background px-3 py-2">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Gender / Tgl Lahir</div>
                        <div className="mt-0.5 text-xs text-foreground">
                          {entry.gender || '-'} / {entry.birthDate || '-'}
                        </div>
                      </div>
                      <div className="bg-background px-3 py-2">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Identifier</div>
                        <div className="mt-0.5 space-y-0.5 text-[11px] font-mono text-foreground">
                          {entry.identifiers.length > 0
                            ? entry.identifiers.map((idItem, idx) => (
                                <div key={idx} className="truncate" title={`${idItem.system || ''}: ${idItem.value || ''}`}>
                                  {idItem.system?.split('/').pop()}: {idItem.value}
                                </div>
                              ))
                            : '-'}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={statusDialogOpen}
        onOpenChange={setStatusDialogOpen}
        onConfirm={confirmToggleStatus}
        title={patient.status === 'Tidak Aktif' ? 'Aktifkan Data Pasien' : 'Nonaktifkan Data Pasien'}
        description={
          patient.status === 'Tidak Aktif'
            ? `Apakah Anda yakin ingin mengaktifkan kembali pasien "${patient.nama_lengkap}" (${patient.no_rm})?`
            : `Apakah Anda yakin ingin menonaktifkan pasien "${patient.nama_lengkap}" (${patient.no_rm})? Data pasien tetap tersimpan dan dapat diaktifkan kembali kapan saja.`
        }
        confirmText={patient.status === 'Tidak Aktif' ? 'Aktifkan' : 'Nonaktifkan'}
        cancelText="Batal"
        variant={patient.status === 'Tidak Aktif' ? 'default' : 'destructive'}
      />
    </PageShell>
  );
}


