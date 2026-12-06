import { useEffect, useState } from 'react';
import { format } from 'date-fns';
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
import { patientsApi, type Patient } from '@/lib/api';
import {
  vclaimApi,
  type VClaimPeserta,
  type VClaimRujukan,
  type VClaimRujukanKeluarListItem,
  type VClaimRujukanKeluarDetail,
  type VClaimFingerPrint,
} from '@/lib/api/vclaim';
import { satuSehatApi } from '@/lib/api/integrations';
import { usePermission } from '@/hooks/usePermission';
import { useToast } from '@/hooks/use-toast';
import { formatPatientName } from '@/lib/print-utils';
import {
  AlertCircle,
  ArrowRightLeft,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  Fingerprint,
  Globe,
  Loader2,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  XCircle,
} from 'lucide-react';

interface SatuSehatPatientEntry {
  id: string;
  name: string;
  gender?: string;
  birthDate?: string;
  identifiers: { system?: string; value?: string }[];
  active?: boolean;
}

interface PatientRujukanItem extends VClaimRujukan {
  asalFaskes: '1' | '2';
}

interface PatientIntegrationActionsProps {
  patient: Patient;
  onPatientUpdated: () => Promise<void> | void;
}

export function PatientIntegrationActions({
  patient,
  onPatientUpdated,
}: PatientIntegrationActionsProps) {
  const { hasPermission } = usePermission();
  const { toast } = useToast();

  // Integration Modals
  const [bpjsModalOpen, setBpjsModalOpen] = useState(false);
  const [satuSehatModalOpen, setSatuSehatModalOpen] = useState(false);

  // BPJS VClaim Peserta Lookup State
  const [bpjsActiveMenu, setBpjsActiveMenu] = useState<'kepesertaan' | 'rujukan' | 'biometrik'>('kepesertaan');
  const [bpjsMode, setBpjsMode] = useState<'nik' | 'nokartu'>('nik');
  const [bpjsQuery, setBpjsQuery] = useState('');
  const [bpjsTglSep, setBpjsTglSep] = useState(() => format(new Date(), 'yyyy-MM-dd'));
  const [bpjsLoading, setBpjsLoading] = useState(false);
  const [bpjsApplying, setBpjsApplying] = useState(false);
  const [bpjsError, setBpjsError] = useState<string | null>(null);
  const [bpjsResult, setBpjsResult] = useState<VClaimPeserta | null>(null);

  // BPJS VClaim Rujukan Pasien State
  const [rujukanSource, setRujukanSource] = useState<'all' | 'faskes1' | 'faskes2' | 'nomor' | 'keluar'>('all');
  const [rujukanNoKartu, setRujukanNoKartu] = useState('');
  const [rujukanNomor, setRujukanNomor] = useState('');
  const [rujukanNomorAsal, setRujukanNomorAsal] = useState<'1' | '2'>('1');
  const [rujukanTglMulai, setRujukanTglMulai] = useState(() =>
    format(new Date(new Date().getFullYear(), new Date().getMonth(), 1), 'yyyy-MM-dd'),
  );
  const [rujukanTglAkhir, setRujukanTglAkhir] = useState(() => format(new Date(), 'yyyy-MM-dd'));
  const [rujukanFilterPatientOnly, setRujukanFilterPatientOnly] = useState(true);
  const [rujukanLoading, setRujukanLoading] = useState(false);
  const [rujukanError, setRujukanError] = useState<string | null>(null);
  const [rujukanNotes, setRujukanNotes] = useState<string | null>(null);
  const [rujukanList, setRujukanList] = useState<PatientRujukanItem[]>([]);
  const [rujukanSearched, setRujukanSearched] = useState(false);
  const [selectedRujukan, setSelectedRujukan] = useState<PatientRujukanItem | null>(null);
  const [rujukanSepCounts, setRujukanSepCounts] = useState<Record<string, string>>({});
  const [rujukanSepLoading, setRujukanSepLoading] = useState<string | null>(null);
  const [rujukanKeluarList, setRujukanKeluarList] = useState<VClaimRujukanKeluarListItem[]>([]);
  const [selectedRujukanKeluar, setSelectedRujukanKeluar] = useState<VClaimRujukanKeluarDetail | null>(null);
  const [rujukanKeluarDetailLoading, setRujukanKeluarDetailLoading] = useState<string | null>(null);
  const [copiedRujukanNo, setCopiedRujukanNo] = useState<string | null>(null);

  // BPJS VClaim Biometrik / Finger Print State
  const [fingerNoKartu, setFingerNoKartu] = useState('');
  const [fingerTglPelayanan, setFingerTglPelayanan] = useState(() => format(new Date(), 'yyyy-MM-dd'));
  const [fingerLoading, setFingerLoading] = useState(false);
  const [fingerError, setFingerError] = useState<string | null>(null);
  const [fingerResult, setFingerResult] = useState<VClaimFingerPrint | null>(null);
  const [fingerSearched, setFingerSearched] = useState(false);
  const [fingerCheckedMeta, setFingerCheckedMeta] = useState<{ noKartu: string; tglPelayanan: string } | null>(null);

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
    setSsSearchNik(patient.nik || '');
    const hasBpjsCard = Boolean(patient.no_bpjs?.trim());
    const isBpjsInsured = patient.jenis_jaminan === 'BPJS' || patient.jenis_jaminan === 'JKN';
    if ((isBpjsInsured && hasBpjsCard) || (hasBpjsCard && !patient.nik)) {
      setBpjsMode('nokartu');
      setBpjsQuery(patient.no_bpjs || '');
    } else {
      setBpjsMode('nik');
      setBpjsQuery(patient.nik || patient.no_bpjs || '');
    }
    setRujukanNoKartu(patient.no_bpjs || '');
    setFingerNoKartu(patient.no_bpjs || '');
    setBpjsResult(null);
    setBpjsError(null);
    setRujukanList([]);
    setRujukanSearched(false);
    setRujukanError(null);
    setRujukanNotes(null);
    setSelectedRujukan(null);
    setFingerResult(null);
    setFingerError(null);
    setFingerSearched(false);
    setFingerCheckedMeta(null);
  }, [patient.id, patient.nik, patient.no_bpjs, patient.jenis_jaminan]);

  const handleOpenBpjsModal = () => {
    setBpjsError(null);
    setRujukanError(null);
    setFingerError(null);
    if (bpjsMode === 'nik' && !bpjsQuery) {
      setBpjsQuery(bpjsResult?.nik || patient.nik || '');
    } else if (bpjsMode === 'nokartu' && !bpjsQuery) {
      setBpjsQuery(bpjsResult?.noKartu || patient.no_bpjs || '');
    }
    if (!rujukanNoKartu) {
      setRujukanNoKartu(bpjsResult?.noKartu || patient.no_bpjs || '');
    }
    if (!fingerNoKartu) {
      setFingerNoKartu(bpjsResult?.noKartu || patient.no_bpjs || '');
    }
    setBpjsModalOpen(true);
  };

  const handleOpenSatuSehatModal = () => {
    setSsLookupError(null);
    setSsSearchError(null);
    if (!ssSearchNik && patient.nik) {
      setSsSearchNik(patient.nik);
    }
    setSatuSehatModalOpen(true);
  };

  const handleSwitchBpjsMode = (mode: 'nik' | 'nokartu') => {
    setBpjsMode(mode);
    setBpjsError(null);
    setBpjsQuery(
      mode === 'nik'
        ? (bpjsResult?.nik || patient.nik || '')
        : (bpjsResult?.noKartu || patient.no_bpjs || ''),
    );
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
        if (res.data.data.noKartu) {
          setRujukanNoKartu(res.data.data.noKartu);
          setFingerNoKartu(res.data.data.noKartu);
        }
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
    if (!bpjsResult) return;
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
      await onPatientUpdated();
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

  const handleSwitchBpjsMenu = (menu: 'kepesertaan' | 'rujukan' | 'biometrik') => {
    setBpjsActiveMenu(menu);
    if (menu === 'rujukan') {
      const cardNo = (rujukanNoKartu || bpjsResult?.noKartu || patient.no_bpjs || '').replace(/\D/g, '').trim();
      if (cardNo && !rujukanNoKartu) {
        setRujukanNoKartu(cardNo);
      }
      if (
        cardNo.length >= 13 &&
        !rujukanSearched &&
        !rujukanLoading &&
        (rujukanSource === 'all' || rujukanSource === 'faskes1' || rujukanSource === 'faskes2')
      ) {
        void handleFetchRujukan(rujukanSource, cardNo);
      }
    }
    if (menu === 'biometrik') {
      const cardNo = (fingerNoKartu || bpjsResult?.noKartu || rujukanNoKartu || patient.no_bpjs || '')
        .replace(/\D/g, '')
        .trim();
      if (cardNo && !fingerNoKartu) {
        setFingerNoKartu(cardNo);
      }
      if (cardNo.length >= 13 && !fingerSearched && !fingerLoading) {
        void handleCheckFingerPrint(cardNo);
      }
    }
  };

  const handleCheckFingerPrint = async (cardOverride?: string) => {
    const cleanCard = (cardOverride ?? fingerNoKartu).replace(/\D/g, '').trim();
    const tglPelayanan = fingerTglPelayanan || format(new Date(), 'yyyy-MM-dd');

    if (cleanCard.length < 13) {
      setFingerError('Nomor Kartu BPJS minimal 13 digit untuk mengecek biometrik / fingerprint.');
      return;
    }

    setFingerLoading(true);
    setFingerError(null);
    setFingerResult(null);
    setFingerSearched(true);
    try {
      const res = await vclaimApi.getFingerPrint(cleanCard, tglPelayanan);
      if (res.data?.data) {
        setFingerResult(res.data.data);
        setFingerCheckedMeta({ noKartu: cleanCard, tglPelayanan });
      } else {
        setFingerError('Data validasi fingerprint tidak ditemukan.');
      }
    } catch (err: any) {
      setFingerError(err.response?.data?.error || 'Gagal mengecek validasi biometrik / fingerprint BPJS.');
    } finally {
      setFingerLoading(false);
    }
  };

  const handleCopyRujukanNo = async (no: string) => {
    if (!no) return;
    try {
      await navigator.clipboard.writeText(no);
      setCopiedRujukanNo(no);
      setTimeout(() => setCopiedRujukanNo(null), 1500);
    } catch {
      // Clipboard API may be unavailable
    }
  };

  const handleFetchRujukan = async (
    sourceOverride?: 'all' | 'faskes1' | 'faskes2' | 'nomor' | 'keluar',
    cardOverride?: string,
  ) => {
    const source = sourceOverride ?? rujukanSource;
    setRujukanLoading(true);
    setRujukanError(null);
    setRujukanNotes(null);
    setRujukanSearched(true);
    setSelectedRujukan(null);
    setSelectedRujukanKeluar(null);

    try {
      if (source === 'nomor') {
        const noRuj = rujukanNomor.trim();
        if (!noRuj) {
          setRujukanError('Nomor rujukan wajib diisi.');
          setRujukanList([]);
          return;
        }
        const res = await vclaimApi.getRujukanByNomor(noRuj, rujukanNomorAsal);
        const wrapper = res.data?.data;
        if (wrapper?.rujukan) {
          const item: PatientRujukanItem = {
            ...wrapper.rujukan,
            asalFaskes: wrapper.asalFaskes === '2' ? '2' : rujukanNomorAsal,
          };
          setRujukanList([item]);
          setSelectedRujukan(item);
        } else {
          setRujukanList([]);
          setRujukanError('Data rujukan tidak ditemukan.');
        }
        return;
      }

      if (source === 'keluar') {
        if (!rujukanTglMulai || !rujukanTglAkhir) {
          setRujukanError('Tanggal mulai dan tanggal akhir wajib diisi.');
          setRujukanKeluarList([]);
          return;
        }
        const res = await vclaimApi.getListRujukanKeluar(rujukanTglMulai, rujukanTglAkhir);
        const items = res.data?.data || [];
        setRujukanKeluarList(items);
        if (items.length === 0) {
          setRujukanNotes('Tidak ada data rujukan keluar pada rentang tanggal tersebut.');
        }
        return;
      }

      const cleanCard = (cardOverride ?? rujukanNoKartu).replace(/\D/g, '').trim();
      if (cleanCard.length < 13) {
        setRujukanError('Nomor Kartu BPJS minimal 13 digit untuk mengambil daftar rujukan peserta.');
        setRujukanList([]);
        return;
      }

      if (source === 'faskes1') {
        const res = await vclaimApi.getRujukanByPeserta(cleanCard, '1');
        const items = (res.data?.data || []).map((r) => ({ ...r, asalFaskes: '1' as const }));
        setRujukanList(items);
        if (items.length === 0) setRujukanNotes('Tidak ditemukan rujukan Faskes Tk. 1 (PCare) untuk peserta ini.');
        return;
      }

      if (source === 'faskes2') {
        const res = await vclaimApi.getRujukanByPeserta(cleanCard, '2');
        const items = (res.data?.data || []).map((r) => ({ ...r, asalFaskes: '2' as const }));
        setRujukanList(items);
        if (items.length === 0) setRujukanNotes('Tidak ditemukan rujukan Faskes Tk. 2 (RS) untuk peserta ini.');
        return;
      }

      // 'all': ambil dari FKTP/PCare dan RS secara paralel agar semua rujukan pasien terlihat
      const [resFktp, resRs] = await Promise.allSettled([
        vclaimApi.getRujukanByPeserta(cleanCard, '1'),
        vclaimApi.getRujukanByPeserta(cleanCard, '2'),
      ]);

      const combined: PatientRujukanItem[] = [];
      const notes: string[] = [];

      if (resFktp.status === 'fulfilled') {
        const fktpItems = (resFktp.value.data?.data || []).map((r) => ({ ...r, asalFaskes: '1' as const }));
        combined.push(...fktpItems);
        if (fktpItems.length === 0) notes.push('FKTP: 0 data');
      } else {
        const msg = (resFktp.reason as any)?.response?.data?.error || 'gagal memuat FKTP';
        notes.push(`FKTP (${msg})`);
      }

      if (resRs.status === 'fulfilled') {
        const rsItems = (resRs.value.data?.data || []).map((r) => ({ ...r, asalFaskes: '2' as const }));
        combined.push(...rsItems);
        if (rsItems.length === 0) notes.push('RS: 0 data');
      } else {
        const msg = (resRs.reason as any)?.response?.data?.error || 'gagal memuat RS';
        notes.push(`RS (${msg})`);
      }

      combined.sort((a, b) => (b.tglKunjungan || '').localeCompare(a.tglKunjungan || ''));
      setRujukanList(combined);

      if (combined.length === 0 && resFktp.status === 'rejected' && resRs.status === 'rejected') {
        setRujukanError(`Gagal mengambil rujukan dari FKTP maupun RS: ${notes.join(' | ')}`);
      } else if (notes.length > 0) {
        setRujukanNotes(notes.join(' · '));
      }
    } catch (err: any) {
      setRujukanError(err.response?.data?.error || 'Gagal mengambil data rujukan BPJS.');
    } finally {
      setRujukanLoading(false);
    }
  };

  const handleCheckRujukanJumlahSep = async (item: PatientRujukanItem) => {
    if (!item.noKunjungan) return;
    setRujukanSepLoading(item.noKunjungan);
    try {
      const res = await vclaimApi.getRujukanJumlahSEP(item.noKunjungan, item.asalFaskes);
      const count = res.data?.data?.jumlah_sep ?? '0';
      setRujukanSepCounts((prev) => ({ ...prev, [item.noKunjungan]: count }));
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Gagal cek jumlah SEP',
        description: err.response?.data?.error || 'Gagal mengambil jumlah SEP terbit untuk rujukan ini.',
      });
    } finally {
      setRujukanSepLoading(null);
    }
  };

  const handleLoadRujukanKeluarDetail = async (noRujukan: string) => {
    setRujukanKeluarDetailLoading(noRujukan);
    try {
      const res = await vclaimApi.getRujukanKeluarByNomor(noRujukan);
      if (res.data?.data) {
        setSelectedRujukanKeluar(res.data.data);
      }
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Gagal memuat detail rujukan keluar',
        description: err.response?.data?.error || 'Detail rujukan keluar tidak ditemukan.',
      });
    } finally {
      setRujukanKeluarDetailLoading(null);
    }
  };

  const handleLookupSatuSehat = async () => {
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
      await onPatientUpdated();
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

  const canAccessBpjs =
    hasPermission('patients.view') ||
    hasPermission('patients.update') ||
    hasPermission('registrations.view');

  const canAccessSatuSehat =
    hasPermission('patients.view') ||
    hasPermission('patients.update') ||
    hasPermission('registrations.view') ||
    hasPermission('integrations.view') ||
    hasPermission('integrations.manage');

  return (
    <>
      {canAccessBpjs && (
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
      {canAccessSatuSehat && (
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

      {/* Modal Cek Kepesertaan, Rujukan & Biometrik BPJS Kesehatan (VClaim) */}
      <Dialog open={bpjsModalOpen} onOpenChange={setBpjsModalOpen}>
        <DialogContent className="sm:max-w-6xl w-[95vw] rounded-none p-0 gap-0 border-neutral-200 dark:border-neutral-800 max-h-[92vh] flex flex-col overflow-hidden">
          <DialogHeader className="px-5 py-3.5 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/40 space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <div>
                  <DialogTitle className="text-sm font-bold uppercase tracking-wider">
                    BPJS Kesehatan (VClaim)
                  </DialogTitle>
                  <DialogDescription className="text-xs">
                    {formatPatientName(patient.nama_lengkap, patient.jenis_kelamin, patient.status_perkawinan, patient.tanggal_lahir)} &middot; No. RM {patient.no_rm}
                    {(bpjsResult?.noKartu || patient.no_bpjs) ? ` · NOKA ${bpjsResult?.noKartu || patient.no_bpjs}` : ''}
                  </DialogDescription>
                </div>
              </div>
              <div className="inline-flex border border-neutral-300 dark:border-neutral-700 bg-background">
                <button
                  type="button"
                  onClick={() => handleSwitchBpjsMenu('kepesertaan')}
                  className={`px-3 py-1.5 text-xs font-semibold transition-colors flex items-center gap-1.5 ${
                    bpjsActiveMenu === 'kepesertaan'
                      ? 'bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Kepesertaan
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchBpjsMenu('rujukan')}
                  className={`px-3 py-1.5 text-xs font-semibold border-l border-neutral-300 dark:border-neutral-700 transition-colors flex items-center gap-1.5 ${
                    bpjsActiveMenu === 'rujukan'
                      ? 'bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <ArrowRightLeft className="h-3.5 w-3.5" />
                  Data Rujukan
                  {rujukanList.length > 0 && (
                    <Badge variant="secondary" className="ml-0.5 rounded-none px-1.5 py-0 text-[10px]">
                      {rujukanList.length}
                    </Badge>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchBpjsMenu('biometrik')}
                  className={`px-3 py-1.5 text-xs font-semibold border-l border-neutral-300 dark:border-neutral-700 transition-colors flex items-center gap-1.5 ${
                    bpjsActiveMenu === 'biometrik'
                      ? 'bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <Fingerprint className="h-3.5 w-3.5" />
                  Cek Biometrik
                </button>
              </div>
            </div>
          </DialogHeader>

          <div className="p-4 sm:p-5 space-y-4 overflow-y-auto">
            {bpjsActiveMenu === 'kepesertaan' ? (
              <>
                <div className="border border-neutral-200 dark:border-neutral-800 bg-neutral-50/40 dark:bg-neutral-900/20 p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleSwitchBpjsMode('nik')}
                        className={`px-2.5 py-1 text-xs font-semibold border transition-colors ${
                          bpjsMode === 'nik'
                            ? 'border-neutral-900 bg-neutral-900 text-white dark:border-white dark:bg-white dark:text-neutral-900'
                            : 'border-neutral-300 dark:border-neutral-700 bg-background text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        Via NIK
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSwitchBpjsMode('nokartu')}
                        className={`px-2.5 py-1 text-xs font-semibold border transition-colors ${
                          bpjsMode === 'nokartu'
                            ? 'border-neutral-900 bg-neutral-900 text-white dark:border-white dark:bg-white dark:text-neutral-900'
                            : 'border-neutral-300 dark:border-neutral-700 bg-background text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        Via NOKA (No. Kartu)
                      </button>
                    </div>
                    <div className="text-[11px] font-mono text-muted-foreground">
                      Endpoint: {bpjsMode === 'nik' ? 'GET /Peserta/nik/{nik}/tglSEP/{tglSEP}' : 'GET /Peserta/nokartu/{noKartu}/tglSEP/{tglSEP}'}
                    </div>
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
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            if (bpjsResult.noKartu) setRujukanNoKartu(bpjsResult.noKartu);
                            setBpjsActiveMenu('rujukan');
                            if (bpjsResult.noKartu) {
                              void handleFetchRujukan('all', bpjsResult.noKartu);
                            }
                          }}
                          className="h-8 rounded-none text-xs font-semibold shadow-none"
                        >
                          <ArrowRightLeft className="mr-1.5 h-3.5 w-3.5" />
                          Lihat Rujukan Pasien
                        </Button>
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
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800">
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
                      <div className="bg-background px-3 py-2 sm:col-span-2">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Prolanis PRB / COB</div>
                        <div className="mt-0.5 text-xs text-foreground">
                          {bpjsResult.informasi?.prolanisPRB || '-'} / {bpjsResult.cob?.nmAsuransi ? `${bpjsResult.cob.nmAsuransi} (${bpjsResult.cob.noAsuransi || '-'})` : '-'}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </>
            ) : bpjsActiveMenu === 'rujukan' ? (
              <div className="space-y-3">
                <div className="border border-neutral-200 dark:border-neutral-800 bg-neutral-50/40 dark:bg-neutral-900/20 p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1">
                      {[
                        { key: 'all', label: 'Semua (FKTP + RS)' },
                        { key: 'faskes1', label: 'FKTP / PCare' },
                        { key: 'faskes2', label: 'RS (Faskes 2)' },
                        { key: 'nomor', label: 'Cari No. Rujukan' },
                        { key: 'keluar', label: 'Rujukan Keluar RS' },
                      ].map((tab) => (
                        <button
                          key={tab.key}
                          type="button"
                          onClick={() => {
                            const nextSource = tab.key as 'all' | 'faskes1' | 'faskes2' | 'nomor' | 'keluar';
                            setRujukanSource(nextSource);
                            setRujukanError(null);
                            setRujukanNotes(null);
                          }}
                          className={`px-2.5 py-1 text-xs font-semibold border transition-colors ${
                            rujukanSource === tab.key
                              ? 'border-neutral-900 bg-neutral-900 text-white dark:border-white dark:bg-white dark:text-neutral-900'
                              : 'border-neutral-300 dark:border-neutral-700 bg-background text-muted-foreground hover:text-foreground'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                    <span className="text-[11px] font-mono text-muted-foreground">
                      {rujukanSource === 'all' && 'GET /Rujukan/List/Peserta + /Rujukan/RS/List/Peserta'}
                      {rujukanSource === 'faskes1' && 'GET /Rujukan/List/Peserta/{noKartu}'}
                      {rujukanSource === 'faskes2' && 'GET /Rujukan/RS/List/Peserta/{noKartu}'}
                      {rujukanSource === 'nomor' && (rujukanNomorAsal === '2' ? 'GET /Rujukan/RS/{noRujukan}' : 'GET /Rujukan/{noRujukan}')}
                      {rujukanSource === 'keluar' && 'GET /Rujukan/Keluar/List/tglMulai/{awal}/tglAkhir/{akhir}'}
                    </span>
                  </div>

                  {rujukanSource === 'nomor' ? (
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                      <div className="sm:col-span-6 space-y-1">
                        <Label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                          Nomor Rujukan
                        </Label>
                        <Input
                          value={rujukanNomor}
                          onChange={(e) => setRujukanNomor(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleFetchRujukan('nomor');
                            }
                          }}
                          placeholder="Masukkan nomor rujukan BPJS..."
                          className="h-8 rounded-none font-mono text-xs bg-background"
                        />
                      </div>
                      <div className="sm:col-span-3 space-y-1">
                        <Label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                          Asal Faskes
                        </Label>
                        <div className="grid grid-cols-2 border border-neutral-300 dark:border-neutral-700 bg-background h-8">
                          <button
                            type="button"
                            onClick={() => setRujukanNomorAsal('1')}
                            className={`text-xs font-semibold ${rujukanNomorAsal === '1' ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900' : 'text-muted-foreground'}`}
                          >
                            FKTP (1)
                          </button>
                          <button
                            type="button"
                            onClick={() => setRujukanNomorAsal('2')}
                            className={`text-xs font-semibold border-l border-neutral-300 dark:border-neutral-700 ${rujukanNomorAsal === '2' ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900' : 'text-muted-foreground'}`}
                          >
                            RS (2)
                          </button>
                        </div>
                      </div>
                      <div className="sm:col-span-3">
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => handleFetchRujukan('nomor')}
                          disabled={rujukanLoading}
                          className="w-full h-8 rounded-none text-xs font-semibold shadow-none"
                        >
                          {rujukanLoading ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Search className="mr-1.5 h-3.5 w-3.5" />}
                          Cari No. Rujukan
                        </Button>
                      </div>
                    </div>
                  ) : rujukanSource === 'keluar' ? (
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                      <div className="sm:col-span-3 space-y-1">
                        <Label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                          Tanggal Mulai
                        </Label>
                        <Input
                          type="date"
                          value={rujukanTglMulai}
                          onChange={(e) => setRujukanTglMulai(e.target.value)}
                          className="h-8 rounded-none text-xs bg-background"
                        />
                      </div>
                      <div className="sm:col-span-3 space-y-1">
                        <Label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                          Tanggal Akhir
                        </Label>
                        <Input
                          type="date"
                          value={rujukanTglAkhir}
                          onChange={(e) => setRujukanTglAkhir(e.target.value)}
                          className="h-8 rounded-none text-xs bg-background"
                        />
                      </div>
                      <div className="sm:col-span-3 flex items-center h-8">
                        <label className="flex items-center gap-2 text-xs cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={rujukanFilterPatientOnly}
                            onChange={(e) => setRujukanFilterPatientOnly(e.target.checked)}
                            className="h-3.5 w-3.5"
                          />
                          <span>Filter pasien ini ({rujukanNoKartu || patient.no_bpjs || '-'})</span>
                        </label>
                      </div>
                      <div className="sm:col-span-3">
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => handleFetchRujukan('keluar')}
                          disabled={rujukanLoading}
                          className="w-full h-8 rounded-none text-xs font-semibold shadow-none"
                        >
                          {rujukanLoading ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Search className="mr-1.5 h-3.5 w-3.5" />}
                          Ambil Rujukan Keluar
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                      <div className="sm:col-span-8 space-y-1">
                        <Label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                          Nomor Kartu BPJS Pasien (NOKA)
                        </Label>
                        <Input
                          value={rujukanNoKartu}
                          onChange={(e) => setRujukanNoKartu(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleFetchRujukan();
                            }
                          }}
                          placeholder="Masukkan 13 digit No. Kartu BPJS pasien..."
                          className="h-8 rounded-none font-mono text-xs bg-background"
                        />
                      </div>
                      <div className="sm:col-span-4">
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => handleFetchRujukan()}
                          disabled={rujukanLoading}
                          className="w-full h-8 rounded-none text-xs font-semibold shadow-none"
                        >
                          {rujukanLoading ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Search className="mr-1.5 h-3.5 w-3.5" />}
                          Ambil Data Rujukan
                        </Button>
                      </div>
                    </div>
                  )}
                </div>

                {rujukanError && (
                  <div className="flex items-start gap-2 border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{rujukanError}</span>
                  </div>
                )}

                {rujukanNotes && !rujukanError && (
                  <div className="border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/40 px-3 py-1.5 text-[11px] font-mono text-muted-foreground">
                    Info BPJS: {rujukanNotes}
                  </div>
                )}

                {rujukanSource === 'keluar' ? (
                  (() => {
                    const activeCard = (rujukanNoKartu || bpjsResult?.noKartu || patient.no_bpjs || '').replace(/\D/g, '').trim();
                    const visibleKeluar =
                      rujukanFilterPatientOnly && activeCard
                        ? rujukanKeluarList.filter((item) => item.noKartu === activeCard)
                        : rujukanKeluarList;

                    if (!rujukanSearched && !rujukanLoading) {
                      return (
                        <div className="border border-dashed border-neutral-300 dark:border-neutral-700 px-4 py-8 text-center text-xs text-muted-foreground">
                          Pilih rentang tanggal lalu klik <span className="font-semibold text-foreground">Ambil Rujukan Keluar</span> untuk melihat daftar rujukan keluar dari BPJS.
                        </div>
                      );
                    }
                    if (!rujukanLoading && visibleKeluar.length === 0) {
                      return (
                        <div className="border border-dashed border-neutral-300 dark:border-neutral-700 px-4 py-8 text-center text-xs text-muted-foreground">
                          Tidak ada rujukan keluar ditemukan {rujukanFilterPatientOnly && activeCard ? `untuk No. Kartu ${activeCard}` : 'pada rentang tanggal tersebut'}.
                        </div>
                      );
                    }
                    return (
                      <div className="space-y-3">
                        <div className="border border-neutral-200 dark:border-neutral-800 overflow-x-auto">
                          <table className="w-full text-xs">
                            <thead className="bg-neutral-50 dark:bg-neutral-900/60 border-b border-neutral-200 dark:border-neutral-800">
                              <tr className="text-left text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                                <th className="px-3 py-2">No. Rujukan &amp; SEP</th>
                                <th className="px-3 py-2">Tgl Rujukan</th>
                                <th className="px-3 py-2">Pasien</th>
                                <th className="px-3 py-2">Tujuan PPK</th>
                                <th className="px-3 py-2 text-right">Aksi</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                              {visibleKeluar.map((item) => (
                                <tr key={item.noRujukan} className="hover:bg-neutral-50/60 dark:hover:bg-neutral-900/40">
                                  <td className="px-3 py-2">
                                    <div className="flex items-center gap-1 font-mono font-semibold text-foreground">
                                      <span>{item.noRujukan}</span>
                                      <button type="button" onClick={() => handleCopyRujukanNo(item.noRujukan)} className="text-muted-foreground hover:text-foreground">
                                        {copiedRujukanNo === item.noRujukan ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                                      </button>
                                    </div>
                                    <div className="text-[11px] font-mono text-muted-foreground">SEP: {item.noSep || '-'}</div>
                                  </td>
                                  <td className="px-3 py-2 font-mono">{item.tglRujukan || '-'}</td>
                                  <td className="px-3 py-2">
                                    <div className="font-medium">{item.nama || '-'}</div>
                                    <div className="text-[11px] font-mono text-muted-foreground">{item.noKartu || '-'}</div>
                                  </td>
                                  <td className="px-3 py-2">
                                    <Badge variant="outline" className="rounded-none text-[10px] mr-1.5">
                                      {item.jnsPelayanan === '1' ? 'Rawat Inap' : 'Rawat Jalan'}
                                    </Badge>
                                    <span>{item.ppkDirujuk} - {item.namaPpkDirujuk}</span>
                                  </td>
                                  <td className="px-3 py-2 text-right">
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      className="h-7 rounded-none text-xs"
                                      disabled={rujukanKeluarDetailLoading === item.noRujukan}
                                      onClick={() => handleLoadRujukanKeluarDetail(item.noRujukan)}
                                    >
                                      {rujukanKeluarDetailLoading === item.noRujukan ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <Eye className="mr-1 h-3 w-3" />}
                                      Detail
                                    </Button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>

                        {selectedRujukanKeluar && (
                          <div className="border border-neutral-300 dark:border-neutral-700 bg-background p-3.5">
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800">
                              <div className="bg-background px-3 py-2">
                                <div className="text-[10px] font-semibold uppercase text-muted-foreground">No. Rujukan Keluar</div>
                                <div className="mt-0.5 text-xs font-mono font-semibold">{selectedRujukanKeluar.noRujukan}</div>
                              </div>
                              <div className="bg-background px-3 py-2">
                                <div className="text-[10px] font-semibold uppercase text-muted-foreground">No. SEP Asal</div>
                                <div className="mt-0.5 text-xs font-mono">{selectedRujukanKeluar.noSep} ({selectedRujukanKeluar.tglSep})</div>
                              </div>
                              <div className="bg-background px-3 py-2">
                                <div className="text-[10px] font-semibold uppercase text-muted-foreground">Tgl Rujukan / Rencana</div>
                                <div className="mt-0.5 text-xs font-mono">{selectedRujukanKeluar.tglRujukan} / {selectedRujukanKeluar.tglRencanaKunjungan}</div>
                              </div>
                              <div className="bg-background px-3 py-2">
                                <div className="text-[10px] font-semibold uppercase text-muted-foreground">Tipe Rujukan</div>
                                <div className="mt-0.5 text-xs">{selectedRujukanKeluar.namaTipeRujukan || selectedRujukanKeluar.tipeRujukan}</div>
                              </div>
                              <div className="bg-background px-3 py-2 sm:col-span-2">
                                <div className="text-[10px] font-semibold uppercase text-muted-foreground">PPK Dirujuk &amp; Poli Tujuan</div>
                                <div className="mt-0.5 text-xs">{selectedRujukanKeluar.ppkDirujuk} - {selectedRujukanKeluar.namaPpkDirujuk} ({selectedRujukanKeluar.namaPoliRujukan || selectedRujukanKeluar.poliRujukan || '-'})</div>
                              </div>
                              <div className="bg-background px-3 py-2 sm:col-span-2">
                                <div className="text-[10px] font-semibold uppercase text-muted-foreground">Diagnosa &amp; Catatan</div>
                                <div className="mt-0.5 text-xs">{selectedRujukanKeluar.diagRujukan} - {selectedRujukanKeluar.namaDiagRujukan}{selectedRujukanKeluar.catatan ? ` · ${selectedRujukanKeluar.catatan}` : ''}</div>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })()
                ) : !rujukanSearched && !rujukanLoading ? (
                  <div className="border border-dashed border-neutral-300 dark:border-neutral-700 px-4 py-8 text-center text-xs text-muted-foreground">
                    Masukkan Nomor Kartu BPJS pasien lalu klik <span className="font-semibold text-foreground">Ambil Data Rujukan</span> untuk menampilkan seluruh rujukan pasien dari FKTP &amp; RS.
                  </div>
                ) : !rujukanLoading && rujukanList.length === 0 ? (
                  <div className="border border-dashed border-neutral-300 dark:border-neutral-700 px-4 py-8 text-center text-xs text-muted-foreground">
                    Tidak ada data rujukan ditemukan untuk pasien ini.
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="border border-neutral-200 dark:border-neutral-800 overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead className="bg-neutral-50 dark:bg-neutral-900/60 border-b border-neutral-200 dark:border-neutral-800">
                          <tr className="text-left text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                            <th className="px-3 py-2">No. Rujukan</th>
                            <th className="px-3 py-2">Tanggal &amp; Masa Berlaku</th>
                            <th className="px-3 py-2">Faskes Perujuk</th>
                            <th className="px-3 py-2">Poli &amp; Pelayanan</th>
                            <th className="px-3 py-2">Diagnosa &amp; Keluhan</th>
                            <th className="px-3 py-2 text-right">SEP / Detail</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                          {rujukanList.map((item) => {
                            const expiryDate =
                              item.tglRujukanBerakhir ||
                              (item.tglKunjungan
                                ? format(new Date(new Date(item.tglKunjungan).getTime() + 89 * 86400000), 'yyyy-MM-dd')
                                : '');
                            const isExpired = expiryDate ? new Date(expiryDate) < new Date(new Date().toISOString().slice(0, 10)) : false;
                            const isSelected = selectedRujukan?.noKunjungan === item.noKunjungan && selectedRujukan?.asalFaskes === item.asalFaskes;
                            const sepCount = rujukanSepCounts[item.noKunjungan];
                            return (
                              <tr
                                key={`${item.asalFaskes}-${item.noKunjungan}`}
                                className={`hover:bg-neutral-50/60 dark:hover:bg-neutral-900/40 ${isSelected ? 'bg-emerald-50/40 dark:bg-emerald-950/20' : ''}`}
                              >
                                <td className="px-3 py-2 align-top">
                                  <div className="flex items-center gap-1.5">
                                    <span className="font-mono font-semibold text-foreground">{item.noKunjungan}</span>
                                    <button
                                      type="button"
                                      onClick={() => handleCopyRujukanNo(item.noKunjungan)}
                                      className="text-muted-foreground hover:text-foreground"
                                      title="Salin nomor rujukan"
                                    >
                                      {copiedRujukanNo === item.noKunjungan ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                                    </button>
                                  </div>
                                  <Badge variant="outline" className="mt-1 rounded-none text-[10px]">
                                    {item.asalFaskes === '2' ? 'Faskes 2 / RS' : 'Faskes 1 / FKTP'}
                                  </Badge>
                                </td>
                                <td className="px-3 py-2 align-top">
                                  <div className="font-mono">{item.tglKunjungan || '-'}</div>
                                  <div className="mt-1 flex items-center gap-1.5">
                                    <span className="text-[11px] font-mono text-muted-foreground">s/d {expiryDate || '-'}</span>
                                    {expiryDate && (
                                      <Badge className={`rounded-none text-[10px] px-1 py-0 ${isExpired ? 'bg-destructive/15 text-destructive border border-destructive/30' : 'bg-emerald-600 text-white'}`}>
                                        {isExpired ? 'Expired' : 'Aktif'}
                                      </Badge>
                                    )}
                                  </div>
                                </td>
                                <td className="px-3 py-2 align-top">
                                  <div className="font-medium text-foreground">{item.provPerujuk?.nama || '-'}</div>
                                  <div className="text-[11px] font-mono text-muted-foreground">{item.provPerujuk?.kode || '-'}</div>
                                </td>
                                <td className="px-3 py-2 align-top">
                                  <div className="font-medium text-foreground">
                                    {item.poliRujukan?.kode ? `${item.poliRujukan.kode} - ` : ''}{item.poliRujukan?.nama || '-'}
                                  </div>
                                  <div className="text-[11px] text-muted-foreground">{item.pelayanan?.nama || '-'}</div>
                                </td>
                                <td className="px-3 py-2 align-top max-w-[260px]">
                                  <div className="font-medium text-foreground">
                                    {item.diagnosa?.kode ? `${item.diagnosa.kode} - ` : ''}{item.diagnosa?.nama || '-'}
                                  </div>
                                  {item.keluhan && (
                                    <div className="text-[11px] text-muted-foreground line-clamp-2">{item.keluhan}</div>
                                  )}
                                </td>
                                <td className="px-3 py-2 align-top text-right">
                                  <div className="flex items-center justify-end gap-1.5">
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      className="h-7 rounded-none px-2 text-[11px]"
                                      disabled={rujukanSepLoading === item.noKunjungan}
                                      onClick={() => handleCheckRujukanJumlahSep(item)}
                                    >
                                      {rujukanSepLoading === item.noKunjungan ? (
                                        <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                                      ) : null}
                                      {sepCount !== undefined ? `SEP: ${sepCount}` : 'Cek SEP'}
                                    </Button>
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant={isSelected ? 'default' : 'outline'}
                                      className="h-7 rounded-none px-2 text-[11px]"
                                      onClick={() => setSelectedRujukan(isSelected ? null : item)}
                                    >
                                      <Eye className="mr-1 h-3 w-3" />
                                      Detail
                                    </Button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {selectedRujukan && (
                      <div className="border border-neutral-300 dark:border-neutral-700 bg-background p-3.5 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-neutral-200 dark:border-neutral-800">
                          <div className="text-xs font-bold uppercase tracking-wider text-foreground">
                            Detail Rujukan {selectedRujukan.noKunjungan}
                          </div>
                          {rujukanSepCounts[selectedRujukan.noKunjungan] !== undefined && (
                            <Badge variant="outline" className="rounded-none font-mono text-[11px]">
                              Jumlah SEP Terbit: {rujukanSepCounts[selectedRujukan.noKunjungan]}
                            </Badge>
                          )}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800">
                          <div className="bg-background px-3 py-2">
                            <div className="text-[10px] font-semibold uppercase text-muted-foreground">Peserta</div>
                            <div className="mt-0.5 text-xs font-semibold">{selectedRujukan.peserta?.nama || '-'}</div>
                            <div className="text-[11px] font-mono text-muted-foreground">{selectedRujukan.peserta?.noKartu || '-'} / NIK {selectedRujukan.peserta?.nik || '-'}</div>
                          </div>
                          <div className="bg-background px-3 py-2">
                            <div className="text-[10px] font-semibold uppercase text-muted-foreground">Hak Kelas / Jenis Peserta</div>
                            <div className="mt-0.5 text-xs">
                              {selectedRujukan.peserta?.hakKelas?.keterangan || (selectedRujukan.peserta?.hakKelas as any)?.nama || '-'} · {selectedRujukan.peserta?.jenisPeserta?.keterangan || (selectedRujukan.peserta?.jenisPeserta as any)?.nama || '-'}
                            </div>
                          </div>
                          <div className="bg-background px-3 py-2">
                            <div className="text-[10px] font-semibold uppercase text-muted-foreground">Faskes Perujuk</div>
                            <div className="mt-0.5 text-xs">{selectedRujukan.provPerujuk?.kode} - {selectedRujukan.provPerujuk?.nama}</div>
                          </div>
                          <div className="bg-background px-3 py-2">
                            <div className="text-[10px] font-semibold uppercase text-muted-foreground">Poli &amp; Pelayanan</div>
                            <div className="mt-0.5 text-xs">{selectedRujukan.poliRujukan?.kode} - {selectedRujukan.poliRujukan?.nama} ({selectedRujukan.pelayanan?.nama || '-'})</div>
                          </div>
                          <div className="bg-background px-3 py-2 sm:col-span-2">
                            <div className="text-[10px] font-semibold uppercase text-muted-foreground">Diagnosa</div>
                            <div className="mt-0.5 text-xs">{selectedRujukan.diagnosa?.kode} - {selectedRujukan.diagnosa?.nama}</div>
                          </div>
                          <div className="bg-background px-3 py-2 sm:col-span-2">
                            <div className="text-[10px] font-semibold uppercase text-muted-foreground">Keluhan</div>
                            <div className="mt-0.5 text-xs">{selectedRujukan.keluhan || '-'}</div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <div className="border border-neutral-200 dark:border-neutral-800 bg-neutral-50/40 dark:bg-neutral-900/20 p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                      <Fingerprint className="h-3.5 w-3.5 text-emerald-600" />
                      <span>Cek Validasi Biometrik / Finger Print BPJS</span>
                    </div>
                    <span className="text-[11px] font-mono text-muted-foreground">
                      Endpoint: GET /SEP/FingerPrint/Peserta/{'{noKartu}'}/TglPelayanan/{'{tglPelayanan}'}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                    <div className="sm:col-span-6 space-y-1">
                      <Label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Nomor Kartu BPJS Pasien (NOKA)
                      </Label>
                      <Input
                        value={fingerNoKartu}
                        onChange={(e) => setFingerNoKartu(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void handleCheckFingerPrint();
                          }
                        }}
                        placeholder="Masukkan 13 digit No. Kartu BPJS..."
                        className="h-9 rounded-none font-mono text-xs bg-background"
                      />
                    </div>
                    <div className="sm:col-span-3 space-y-1">
                      <Label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Tanggal Pelayanan
                      </Label>
                      <Input
                        type="date"
                        value={fingerTglPelayanan}
                        onChange={(e) => setFingerTglPelayanan(e.target.value)}
                        className="h-9 rounded-none text-xs bg-background"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => void handleCheckFingerPrint()}
                        disabled={fingerLoading}
                        className="w-full h-9 rounded-none text-xs font-semibold shadow-none"
                      >
                        {fingerLoading ? (
                          <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Fingerprint className="mr-1.5 h-3.5 w-3.5" />
                        )}
                        Cek Biometrik
                      </Button>
                    </div>
                  </div>
                </div>

                {fingerError && (
                  <div className="flex items-start gap-2 border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{fingerError}</span>
                  </div>
                )}

                {!fingerResult && !fingerError && !fingerLoading && (
                  <div className="border border-dashed border-neutral-300 dark:border-neutral-700 px-4 py-8 text-center text-xs text-muted-foreground">
                    Masukkan Nomor Kartu BPJS dan Tanggal Pelayanan lalu klik <span className="font-semibold text-foreground">Cek Biometrik</span> untuk mengecek status validasi fingerprint peserta.
                  </div>
                )}

                {fingerResult && (
                  <div className="space-y-3 border border-neutral-300 dark:border-neutral-700 bg-background p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-neutral-200 dark:border-neutral-800">
                      <div className="flex flex-wrap items-center gap-2">
                        {fingerResult.kode === '1' ? (
                          <Badge className="rounded-none bg-emerald-600 text-white text-[10px] font-semibold">
                            <CheckCircle2 className="mr-1 h-3 w-3" />
                            SUDAH VALIDASI FINGERPRINT (Kode 1)
                          </Badge>
                        ) : (
                          <Badge variant="destructive" className="rounded-none text-[10px] font-semibold">
                            <XCircle className="mr-1 h-3 w-3" />
                            BELUM VALIDASI FINGERPRINT (Kode {fingerResult.kode || '0'})
                          </Badge>
                        )}
                      </div>
                      <span className="text-[11px] font-mono text-muted-foreground">
                        NOKA {fingerCheckedMeta?.noKartu || fingerNoKartu || '-'} &middot; {fingerCheckedMeta?.tglPelayanan || fingerTglPelayanan}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800">
                      <div className="bg-background px-3 py-2.5">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Kode Validasi</div>
                        <div className="mt-0.5 text-xs font-mono font-semibold text-foreground">{fingerResult.kode || '-'}</div>
                      </div>
                      <div className="bg-background px-3 py-2.5">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">No. Kartu BPJS</div>
                        <div className="mt-0.5 text-xs font-mono text-foreground">{fingerCheckedMeta?.noKartu || fingerNoKartu || '-'}</div>
                      </div>
                      <div className="bg-background px-3 py-2.5">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Tanggal Pelayanan</div>
                        <div className="mt-0.5 text-xs font-mono text-foreground">{fingerCheckedMeta?.tglPelayanan || fingerTglPelayanan || '-'}</div>
                      </div>
                      <div className="bg-background px-3 py-2.5 sm:col-span-3">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Status Dari BPJS</div>
                        <div className="mt-0.5 text-xs font-medium text-foreground">{fingerResult.status || '-'}</div>
                      </div>
                    </div>
                  </div>
                )}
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
    </>
  );
}
