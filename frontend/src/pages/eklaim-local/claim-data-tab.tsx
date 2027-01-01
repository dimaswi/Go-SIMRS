import { useState, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SimpleTooltip } from '@/components/ui/tooltip';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import {
  caraMasukOptions,
  jenisRawatOptions,
  kelasRawatOptions,
  dischargeStatusOptions,
  kodeTarifOptions,
  payorOptions,
  upgradeClassClassOptions,
  upgradeClassPayorOptions,
  nomorKartuTOptions,
  bayiLahirStatusOptions,
  onsetKontraksiOptions,
  deliveryMethodOptions,
  letakJaninOptions,
  kondisiBayiOptions,
  shkLokasiOptions,
  shkAlasanOptions,
} from '@/lib/api/eklaim-local';
import { eklaimLocalApi } from '@/lib/api/eklaim-local';
import type { EKlaimLocal, OriginalRM } from '@/lib/api/eklaim-local';
import {
  Plus,
  Trash2,
  RefreshCw,
  Send,
  Loader2,
  CheckCircle,
  AlertCircle,
  Lock,
  ChevronDown,
  ChevronRight,
  Save,
} from 'lucide-react';
import { format } from 'date-fns';
import { id as localeId } from 'date-fns/locale';
import { useToast } from '@/hooks/use-toast';

// ========= Types =========
interface TarifRSValues {
  prosedur_non_bedah: number;
  prosedur_bedah: number;
  konsultasi: number;
  tenaga_ahli: number;
  keperawatan: number;
  penunjang: number;
  radiologi: number;
  laboratorium: number;
  pelayanan_darah: number;
  rehabilitasi: number;
  kamar: number;
  rawat_intensif: number;
  obat: number;
  obat_kronis: number;
  obat_kemoterapi: number;
  alkes: number;
  bmhp: number;
  sewa_alat: number;
}

const TARIF_RS_FIELDS: { key: keyof TarifRSValues; label: string }[] = [
  { key: 'prosedur_non_bedah', label: 'Prosedur Non Bedah' },
  { key: 'prosedur_bedah', label: 'Prosedur Bedah' },
  { key: 'konsultasi', label: 'Konsultasi' },
  { key: 'tenaga_ahli', label: 'Tenaga Ahli' },
  { key: 'keperawatan', label: 'Keperawatan' },
  { key: 'penunjang', label: 'Penunjang' },
  { key: 'radiologi', label: 'Radiologi' },
  { key: 'laboratorium', label: 'Laboratorium' },
  { key: 'pelayanan_darah', label: 'Pelayanan Darah' },
  { key: 'rehabilitasi', label: 'Rehabilitasi' },
  { key: 'kamar', label: 'Kamar / Akomodasi' },
  { key: 'rawat_intensif', label: 'Rawat Intensif' },
  { key: 'obat', label: 'Obat' },
  { key: 'obat_kronis', label: 'Obat Kronis' },
  { key: 'obat_kemoterapi', label: 'Obat Kemoterapi' },
  { key: 'alkes', label: 'Alkes' },
  { key: 'bmhp', label: 'BMHP' },
  { key: 'sewa_alat', label: 'Sewa Alat' },
];

const emptyTarifRS = (): TarifRSValues => ({
  prosedur_non_bedah: 0,
  prosedur_bedah: 0,
  konsultasi: 0,
  tenaga_ahli: 0,
  keperawatan: 0,
  penunjang: 0,
  radiologi: 0,
  laboratorium: 0,
  pelayanan_darah: 0,
  rehabilitasi: 0,
  kamar: 0,
  rawat_intensif: 0,
  obat: 0,
  obat_kronis: 0,
  obat_kemoterapi: 0,
  alkes: 0,
  bmhp: 0,
  sewa_alat: 0,
});

function extractTarifFromDetail(d?: EKlaimLocal): TarifRSValues {
  const rm = d?.rm_duplicate;
  if (!rm) return emptyTarifRS();
  return {
    prosedur_non_bedah: Number(rm.tarif_prosedur_non_bedah || 0),
    prosedur_bedah: Number(rm.tarif_prosedur_bedah || 0),
    konsultasi: Number(rm.tarif_konsultasi || 0),
    tenaga_ahli: Number(rm.tarif_tenaga_ahli || 0),
    keperawatan: Number(rm.tarif_keperawatan || 0),
    penunjang: Number(rm.tarif_penunjang || 0),
    radiologi: Number(rm.tarif_radiologi || 0),
    laboratorium: Number(rm.tarif_laboratorium || 0),
    pelayanan_darah: Number(rm.tarif_pelayanan_darah || 0),
    rehabilitasi: Number(rm.tarif_rehabilitasi || 0),
    kamar: Number(rm.tarif_kamar || 0),
    rawat_intensif: Number(rm.tarif_rawat_intensif || 0),
    obat: Number(rm.tarif_obat || 0),
    obat_kronis: Number(rm.tarif_obat_kronis || 0),
    obat_kemoterapi: Number(rm.tarif_obat_kemoterapi || 0),
    alkes: Number(rm.tarif_alkes || 0),
    bmhp: Number(rm.tarif_bmhp || 0),
    sewa_alat: Number(rm.tarif_sewa_alat || 0),
  };
}

interface DeliveryEntry {
  delivery_sequence: string;
  delivery_method: string;
  delivery_dttm: string;
  letak_janin: string;
  kondisi: string;
  use_manual: string;
  use_forcep: string;
  use_vacuum: string;
  shk_spesimen_ambil: string;
  shk_lokasi: string;
  shk_spesimen_dttm: string;
  shk_alasan: string;
}

const emptyDelivery = (): DeliveryEntry => ({
  delivery_sequence: '1',
  delivery_method: 'vaginal',
  delivery_dttm: '',
  letak_janin: 'kepala',
  kondisi: 'livebirth',
  use_manual: '0',
  use_forcep: '0',
  use_vacuum: '0',
  shk_spesimen_ambil: '',
  shk_lokasi: '',
  shk_spesimen_dttm: '',
  shk_alasan: '',
});

interface ClaimDataTabProps {
  detail: EKlaimLocal;
  originalRM?: OriginalRM;
  onBuildPayload: (builder: () => Record<string, any>) => void;
  onRefresh?: () => void;
  disabled?: boolean;
  onSubmitClaimData: () => Promise<void>;
  submitting?: boolean;
}

const FIELD_LABEL = 'text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)]';
const FIELD_INPUT = 'h-8 text-xs bg-[var(--canvas)] border-[var(--line-strong)] rounded-[5px]';
const FIELD_SELECT = 'h-8 text-xs bg-[var(--canvas)] border-[var(--line-strong)] rounded-[5px]';

function CollapsibleBand({
  title,
  subtitle,
  summary,
  active,
  open,
  onToggle,
  children,
}: {
  title: string;
  subtitle?: string;
  summary?: string;
  active?: boolean;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <div>
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center justify-between gap-3 bg-[var(--subtle)] px-5 py-3 text-left transition-colors hover:bg-[var(--rail)]/55"
      >
        <div className="flex min-w-0 items-center gap-2">
          {open ? (
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--ink-3)]" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[var(--ink-3)]" />
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--ink)]">{title}</span>
              {subtitle && (
                <span className="text-[11px] font-normal text-[var(--ink-3)]">{subtitle}</span>
              )}
            </div>
          </div>
        </div>
        <span
          className={cn(
            'shrink-0 rounded-[4px] border px-2 py-0.5 text-[10.5px] font-medium',
            active
              ? 'border-[var(--wa)]/30 bg-[var(--wa-tint)] text-[var(--wa)]'
              : 'border-[var(--line)] bg-[var(--canvas)] text-[var(--ink-3)]'
          )}
        >
          {summary || (active ? 'Aktif' : 'Opsional')}
        </span>
      </button>
      {open && (
        <div className="border-t border-[var(--line)] bg-[var(--canvas)] px-5 py-4">
          {children}
        </div>
      )}
    </div>
  );
}

// Helper: map SIMRS disposition type to E-Klaim discharge_status code
function mapDischargeStatus(dispositionType?: string): string {
  if (!dispositionType) return '';
  switch (dispositionType.toLowerCase().trim()) {
    // Pulang normal / atas persetujuan dokter
    case 'pulang': case 'sembuh': case 'membaik': case 'pulang_sehat': return '1';
    // Dirujuk ke RS lain
    case 'rujuk': case 'rujuk_keluar': case 'pindah_rs': case 'transfer': return '2';
    // Atas permintaan sendiri (APS) / Pulang Paksa
    case 'aps': case 'pulang_paksa': case 'menolak_rawat': return '3';
    // Meninggal
    case 'meninggal': case 'dod': case 'meninggal_48': case 'meninggal_lebih_48': return '4';
    // Lain-lain (rawat inap lanjutan, kontrol, dll)
    case 'rawat_inap': case 'kontrol': case 'lain_lain': case 'lainnya': return '5';
    default: return '';
  }
}

// Helper: format number to IDR currency
function formatRp(val: number): string {
  return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(val);
}

// Helper: convert E-Klaim date (yyyy-mm-dd HH:mm:ss) to HTML datetime-local (yyyy-mm-ddTHH:mm:ss)
function toDatetimeLocal(val: string): string {
  if (!val) return '';
  // Already has 'T' separator → already in HTML format
  if (val.includes('T')) return val;
  // Has space separator → replace with T
  if (val.includes(' ')) return val.replace(' ', 'T');
  // Date only (yyyy-mm-dd) → append default time
  if (/^\d{4}-\d{2}-\d{2}$/.test(val)) return val + 'T00:00:00';
  return val;
}

// Helper: convert HTML datetime-local (yyyy-mm-ddTHH:mm or yyyy-mm-ddTHH:mm:ss) to E-Klaim format (yyyy-mm-dd HH:mm:ss)
function fromDatetimeLocal(val: string): string {
  if (!val) return '';
  const result = val.replace('T', ' ');
  // Ensure seconds are always present (HH:mm → HH:mm:ss)
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(result)) return result + ':00';
  return result;
}

export default function ClaimDataTab({ detail, originalRM, onBuildPayload, onRefresh, disabled, onSubmitClaimData, submitting }: ClaimDataTabProps) {
  const { toast } = useToast();
  // ========= State: Data Umum =========
  const [tglMasuk, setTglMasuk] = useState('');
  const [tglPulang, setTglPulang] = useState('');
  const [caraMasuk, setCaraMasuk] = useState('');
  const [jenisRawat, setJenisRawat] = useState('');
  const [kelasRawat, setKelasRawat] = useState('');
  const [dischargeStatus, setDischargeStatus] = useState('');

  // ========= State: Dokter & Coder =========
  const [namaDokter, setNamaDokter] = useState('');
  const [coderNik, setCoderNik] = useState('');

  // ========= State: Tarif & Payor =========
  const [kodeTarif, setKodeTarif] = useState('');
  const [payorId, setPayorId] = useState('');
  const [payorCd, setPayorCd] = useState('');
  const [cobCd, setCobCd] = useState('');
  const [tarifPoliEks, setTarifPoliEks] = useState('');

  // ========= State: ICU & Ventilator =========
  const [icuIndikator, setIcuIndikator] = useState('0');
  const [icuLos, setIcuLos] = useState('0');
  const [ventilatorHour, setVentilatorHour] = useState('0');
  const [ventilatorUseInd, setVentilatorUseInd] = useState('0');
  const [ventilatorStart, setVentilatorStart] = useState('');
  const [ventilatorStop, setVentilatorStop] = useState('');

  // ========= State: Tekanan Darah =========
  const [sistole, setSistole] = useState('0');
  const [diastole, setDiastole] = useState('0');

  // ========= State: Neonatus & ADL =========
  const [birthWeight, setBirthWeight] = useState('0');
  const [adlSubAcute, setAdlSubAcute] = useState('0');
  const [adlChronic, setAdlChronic] = useState('0');

  // ========= State: Upgrade Kelas =========
  const [upgradeClassInd, setUpgradeClassInd] = useState('0');
  const [upgradeClassClass, setUpgradeClassClass] = useState('');
  const [upgradeClassLos, setUpgradeClassLos] = useState('0');
  const [upgradeClassPayor, setUpgradeClassPayor] = useState('');
  const [addPaymentPct, setAddPaymentPct] = useState('0');

  // ========= State: Khusus =========
  const [nomorKartuT, setNomorKartuT] = useState('');
  const [bayiLahirStatusCd, setBayiLahirStatusCd] = useState('0');
  const [dializerSingleUse, setDializerSingleUse] = useState('0');
  const [kantongDarah, setKantongDarah] = useState('0');
  const [alteplaseInd, setAlteplaseInd] = useState('0');

  // ========= State: APGAR =========
  const [apgarM1Appearance, setApgarM1Appearance] = useState('0');
  const [apgarM1Pulse, setApgarM1Pulse] = useState('0');
  const [apgarM1Grimace, setApgarM1Grimace] = useState('0');
  const [apgarM1Activity, setApgarM1Activity] = useState('0');
  const [apgarM1Respiration, setApgarM1Respiration] = useState('0');
  const [apgarM5Appearance, setApgarM5Appearance] = useState('0');
  const [apgarM5Pulse, setApgarM5Pulse] = useState('0');
  const [apgarM5Grimace, setApgarM5Grimace] = useState('0');
  const [apgarM5Activity, setApgarM5Activity] = useState('0');
  const [apgarM5Respiration, setApgarM5Respiration] = useState('0');

  // ========= State: Persalinan =========
  const [persUsiaKehamilan, setPersUsiaKehamilan] = useState('');
  const [persGravida, setPersGravida] = useState('');
  const [persPartus, setPersPartus] = useState('');
  const [persAbortus, setPersAbortus] = useState('');
  const [persOnsetKontraksi, setPersOnsetKontraksi] = useState('');
  const [deliveries, setDeliveries] = useState<DeliveryEntry[]>([]);

  // ========= Collapsible Optional Bands =========
  const [icuOpen, setIcuOpen] = useState(false);
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [specialOpen, setSpecialOpen] = useState(false);
  const [obstetriOpen, setObstetriOpen] = useState(false);
  const [syncingTarif, setSyncingTarif] = useState(false);
  const [savingTarif, setSavingTarif] = useState(false);
  const [tarifRS, setTarifRS] = useState<TarifRSValues>(() => extractTarifFromDetail(detail));
  const [tarifDirty, setTarifDirty] = useState(false);

  // ========= Load data from detail, with RM Edit / originalRM fallback =========
  useEffect(() => {
    if (!detail) return;
    const d = detail;
    const rmEdit = d.rm_duplicate;
    const rm = originalRM;

    setTglMasuk(toDatetimeLocal(d.tgl_masuk || ''));
    setTglPulang(toDatetimeLocal(d.tgl_pulang || ''));
    setCaraMasuk(d.cara_masuk || '');
    setJenisRawat(d.jenis_rawat || '');
    setKelasRawat(d.kelas_rawat || '');

    // discharge_status: detail â†’ RM Edit disposition â†’ original disposition
    const ds = d.discharge_status
      || mapDischargeStatus(rmEdit?.disposition_type)
      || mapDischargeStatus(rm?.disposition?.disposition_type);
    setDischargeStatus(ds);

    setNamaDokter(d.nama_dokter || '');
    setCoderNik(d.coder_nik || '');
    setKodeTarif(d.kode_tarif || '');
    setPayorId(d.payor_id || '');
    setPayorCd(d.payor_cd || '');
    setCobCd(d.cob_cd || '');
    setTarifPoliEks(d.tarif_poli_eks || '');
    setIcuIndikator(d.icu_indikator || '0');
    setIcuLos(d.icu_los || '0');
    setVentilatorHour(d.ventilator_hour || '0');
    setVentilatorUseInd(d.ventilator_use_ind || '0');
    setVentilatorStart(d.ventilator_start || '');
    setVentilatorStop(d.ventilator_stop || '');

    // sistole/diastole: detail â†’ RM Edit â†’ originalRM physical exam
    const rawSistole = d.sistole
      || rmEdit?.systolic
      || rm?.physical_examination?.systolic
      || 0;
    const rawDiastole = d.diastole
      || rmEdit?.diastolic
      || rm?.physical_examination?.diastolic
      || 0;
    setSistole(String(rawSistole));
    setDiastole(String(rawDiastole));

    setBirthWeight(d.birth_weight || '0');
    setAdlSubAcute(d.adl_sub_acute || '0');
    setAdlChronic(d.adl_chronic || '0');
    setUpgradeClassInd(d.upgrade_class_ind || '0');
    setUpgradeClassClass(d.upgrade_class_class || '');
    setUpgradeClassLos(d.upgrade_class_los || '0');
    setUpgradeClassPayor(d.upgrade_class_payor || '');
    setAddPaymentPct(d.add_payment_pct || '0');
    setNomorKartuT(d.nomor_kartu_t || '');
    setBayiLahirStatusCd(String(d.bayi_lahir_status_cd || 0));
    setDializerSingleUse(String(d.dializer_single_use || 0));
    setKantongDarah(String(d.kantong_darah || 0));
    setAlteplaseInd(String(d.alteplase_ind || 0));

    // APGAR
    setApgarM1Appearance(String(d.apgar_menit1_appearance || 0));
    setApgarM1Pulse(String(d.apgar_menit1_pulse || 0));
    setApgarM1Grimace(String(d.apgar_menit1_grimace || 0));
    setApgarM1Activity(String(d.apgar_menit1_activity || 0));
    setApgarM1Respiration(String(d.apgar_menit1_respiration || 0));
    setApgarM5Appearance(String(d.apgar_menit5_appearance || 0));
    setApgarM5Pulse(String(d.apgar_menit5_pulse || 0));
    setApgarM5Grimace(String(d.apgar_menit5_grimace || 0));
    setApgarM5Activity(String(d.apgar_menit5_activity || 0));
    setApgarM5Respiration(String(d.apgar_menit5_respiration || 0));

    // Persalinan
    setPersUsiaKehamilan(d.persalinan_usia_kehamilan || '');
    setPersGravida(d.persalinan_gravida || '');
    setPersPartus(d.persalinan_partus || '');
    setPersAbortus(d.persalinan_abortus || '');
    setPersOnsetKontraksi(d.persalinan_onset_kontraksi || '');
    let parsedDeliveries: DeliveryEntry[] = [];
    if (d.persalinan_delivery_json) {
      try {
        parsedDeliveries = JSON.parse(d.persalinan_delivery_json);
      } catch {
        parsedDeliveries = [];
      }
    }
    setDeliveries(parsedDeliveries);

    // Auto-expand optional bands when relevant data exists
    setIcuOpen(d.icu_indikator === '1');
    setUpgradeOpen(d.upgrade_class_ind === '1');
    setSpecialOpen(
      d.payor_id === '71' ||
      d.payor_id === '73' ||
      Number(d.dializer_single_use || 0) === 1 ||
      Number(d.kantong_darah || 0) > 0 ||
      Number(d.alteplase_ind || 0) === 1
    );
    const hasApgarData =
      Number(d.apgar_menit1_appearance || 0) > 0 ||
      Number(d.apgar_menit1_pulse || 0) > 0 ||
      Number(d.apgar_menit5_appearance || 0) > 0 ||
      Number(d.apgar_menit5_pulse || 0) > 0;
    setObstetriOpen(
      hasApgarData ||
      Boolean(d.persalinan_usia_kehamilan || d.persalinan_gravida || parsedDeliveries.length > 0)
    );

    setTarifRS(extractTarifFromDetail(d));
    setTarifDirty(false);

  }, [detail, originalRM]);

  // ========= Load defaults from config (auto-fill empty fields) =========
  useEffect(() => {
    const loadDefaults = async () => {
      try {
        const defaults = await eklaimLocalApi.getDefaults();
        // Only fill if the field is still empty (detail didn't provide a value)
        if (defaults.coder_nik && !detail.coder_nik) {
          setCoderNik(defaults.coder_nik);
        }
        if (defaults.kode_tarif && !detail.kode_tarif) {
          setKodeTarif(defaults.kode_tarif);
        }
      } catch {
        // Silent fail - defaults are optional
      }
    };
    loadDefaults();
  }, [detail.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // ========= Build payload for parent =========
  const buildPayload = useCallback((): Record<string, any> => {
    const payload: Record<string, any> = {
      tgl_masuk: fromDatetimeLocal(tglMasuk),
      tgl_pulang: fromDatetimeLocal(tglPulang),
      cara_masuk: caraMasuk,
      jenis_rawat: jenisRawat,
      kelas_rawat: kelasRawat,
      discharge_status: dischargeStatus,
      coder_nik: coderNik,
      nama_dokter: namaDokter,
      kode_tarif: kodeTarif,
      payor_id: payorId,
      payor_cd: payorCd,
      cob_cd: cobCd,
      icu_indikator: icuIndikator,
      icu_los: icuLos,
      ventilator_hour: ventilatorHour,
      birth_weight: birthWeight,
      adl_sub_acute: adlSubAcute,
      adl_chronic: adlChronic,
      upgrade_class_ind: upgradeClassInd,
      upgrade_class_class: upgradeClassClass,
      upgrade_class_los: upgradeClassLos,
      upgrade_class_payor: upgradeClassPayor,
      add_payment_pct: addPaymentPct,
      sistole: parseInt(sistole) || 0,
      diastole: parseInt(diastole) || 0,
      nomor_kartu_t: nomorKartuT,
      bayi_lahir_status_cd: parseInt(bayiLahirStatusCd) || 0,
      dializer_single_use: parseInt(dializerSingleUse) || 0,
      kantong_darah: parseInt(kantongDarah) || 0,
      alteplase_ind: parseInt(alteplaseInd) || 0,
      tarif_poli_eks: tarifPoliEks,
      tarif_rs: {
        prosedur_non_bedah: String(Math.round(tarifRS.prosedur_non_bedah || 0)),
        prosedur_bedah: String(Math.round(tarifRS.prosedur_bedah || 0)),
        konsultasi: String(Math.round(tarifRS.konsultasi || 0)),
        tenaga_ahli: String(Math.round(tarifRS.tenaga_ahli || 0)),
        keperawatan: String(Math.round(tarifRS.keperawatan || 0)),
        penunjang: String(Math.round(tarifRS.penunjang || 0)),
        radiologi: String(Math.round(tarifRS.radiologi || 0)),
        laboratorium: String(Math.round(tarifRS.laboratorium || 0)),
        pelayanan_darah: String(Math.round(tarifRS.pelayanan_darah || 0)),
        rehabilitasi: String(Math.round(tarifRS.rehabilitasi || 0)),
        kamar: String(Math.round(tarifRS.kamar || 0)),
        rawat_intensif: String(Math.round(tarifRS.rawat_intensif || 0)),
        obat: String(Math.round(tarifRS.obat || 0)),
        obat_kronis: String(Math.round(tarifRS.obat_kronis || 0)),
        obat_kemoterapi: String(Math.round(tarifRS.obat_kemoterapi || 0)),
        alkes: String(Math.round(tarifRS.alkes || 0)),
        bmhp: String(Math.round(tarifRS.bmhp || 0)),
        sewa_alat: String(Math.round(tarifRS.sewa_alat || 0)),
      },
    };

    // Ventilator detail
    if (ventilatorUseInd === '1') {
      payload.ventilator = {
        use_ind: '1',
        start_dttm: ventilatorStart,
        stop_dttm: ventilatorStop,
      };
    }

    // APGAR
    const hasApgar =
      parseInt(apgarM1Appearance) > 0 || parseInt(apgarM1Pulse) > 0 ||
      parseInt(apgarM5Appearance) > 0 || parseInt(apgarM5Pulse) > 0;
    if (hasApgar) {
      payload.apgar = {
        menit_1: {
          appearance: parseInt(apgarM1Appearance) || 0,
          pulse: parseInt(apgarM1Pulse) || 0,
          grimace: parseInt(apgarM1Grimace) || 0,
          activity: parseInt(apgarM1Activity) || 0,
          respiration: parseInt(apgarM1Respiration) || 0,
        },
        menit_5: {
          appearance: parseInt(apgarM5Appearance) || 0,
          pulse: parseInt(apgarM5Pulse) || 0,
          grimace: parseInt(apgarM5Grimace) || 0,
          activity: parseInt(apgarM5Activity) || 0,
          respiration: parseInt(apgarM5Respiration) || 0,
        },
      };
    }

    // Persalinan
    if (persUsiaKehamilan || persGravida) {
      payload.persalinan = {
        usia_kehamilan: persUsiaKehamilan,
        gravida: persGravida,
        partus: persPartus,
        abortus: persAbortus,
        onset_kontraksi: persOnsetKontraksi,
        delivery: deliveries.length > 0 ? deliveries : undefined,
      };
    }

    return payload;
  }, [
    tglMasuk, tglPulang, caraMasuk, jenisRawat, kelasRawat, dischargeStatus,
    coderNik, namaDokter, kodeTarif, payorId, payorCd, cobCd,
    icuIndikator, icuLos, ventilatorHour, ventilatorUseInd, ventilatorStart, ventilatorStop,
    birthWeight, adlSubAcute, adlChronic,
    upgradeClassInd, upgradeClassClass, upgradeClassLos, upgradeClassPayor, addPaymentPct,
    sistole, diastole, nomorKartuT, bayiLahirStatusCd, dializerSingleUse, kantongDarah, alteplaseInd,
    tarifPoliEks, apgarM1Appearance, apgarM1Pulse, apgarM1Grimace, apgarM1Activity, apgarM1Respiration,
    apgarM5Appearance, apgarM5Pulse, apgarM5Grimace, apgarM5Activity, apgarM5Respiration,
    persUsiaKehamilan, persGravida, persPartus, persAbortus, persOnsetKontraksi, deliveries,
    tarifRS,
  ]);

  // Register payload builder with parent
  useEffect(() => {
    onBuildPayload(() => buildPayload());
  }, [buildPayload, onBuildPayload]);

  // ========= Payor onChange =========
  const handlePayorChange = (val: string) => {
    setPayorId(val);
    const found = payorOptions.find((p) => p.value === val);
    if (found) setPayorCd(found.cd);
  };

  // ========= Delivery helpers =========
  const addDelivery = () => {
    const d = emptyDelivery();
    d.delivery_sequence = String(deliveries.length + 1);
    setDeliveries([...deliveries, d]);
  };

  const updateDelivery = (idx: number, field: keyof DeliveryEntry, value: string) => {
    setDeliveries((prev) => {
      const copy = [...prev];
      copy[idx] = { ...copy[idx], [field]: value };
      return copy;
    });
  };

  const removeDelivery = (idx: number) => {
    setDeliveries((prev) => prev.filter((_, i) => i !== idx).map((d, i) => ({ ...d, delivery_sequence: String(i + 1) })));
  };

  const handleTarifChange = (key: keyof TarifRSValues, raw: string) => {
    const cleaned = raw.replace(/[^0-9]/g, '');
    const numeric = cleaned === '' ? 0 : parseInt(cleaned, 10);
    setTarifRS((prev) => ({ ...prev, [key]: Number.isNaN(numeric) ? 0 : numeric }));
    setTarifDirty(true);
  };

  const handleSaveTarif = async () => {
    setSavingTarif(true);
    try {
      try {
        await eklaimLocalApi.updateTarifRS(detail.id, tarifRS as unknown as Record<string, number>);
      } catch (primaryErr: any) {
        // Fallback ke PUT /:id/rm-duplicate bila server backend belum direstart untuk route baru /:id/tarif-rs
        if (primaryErr?.response?.status === 404 && detail.rm_duplicate) {
          const rm = detail.rm_duplicate as Record<string, any>;
          const {
            id: _id,
            eklaim_local_id: _eid,
            visit_id: _vid,
            total_tarif: _tt,
            duplicated_at: _da,
            duplicated_by: _db,
            original_diagnoses_json: _od,
            original_procedures_json: _op,
            original_tarif_json: _ot,
            diagnoses: _diag,
            procedures: _proc,
            orders: _ord,
            medicine_items: _med,
            cppt_notes: _cppt,
            nursing_cares: _nc,
            fluid_balances: _fb,
            billing: _bill,
            laboratory_orders: _lo,
            radiology_orders: _ro,
            consultation_orders: _co,
            surgery_orders: _so,
            pharmacy_orders: _po,
            ...scalarFields
          } = rm;
          await eklaimLocalApi.updateRMDuplicate(detail.id, {
            ...scalarFields,
            rm_discharge_status: rm.discharge_status || '',
            tarif_prosedur_non_bedah: tarifRS.prosedur_non_bedah,
            tarif_prosedur_bedah: tarifRS.prosedur_bedah,
            tarif_konsultasi: tarifRS.konsultasi,
            tarif_tenaga_ahli: tarifRS.tenaga_ahli,
            tarif_keperawatan: tarifRS.keperawatan,
            tarif_penunjang: tarifRS.penunjang,
            tarif_radiologi: tarifRS.radiologi,
            tarif_laboratorium: tarifRS.laboratorium,
            tarif_pelayanan_darah: tarifRS.pelayanan_darah,
            tarif_rehabilitasi: tarifRS.rehabilitasi,
            tarif_kamar: tarifRS.kamar,
            tarif_rawat_intensif: tarifRS.rawat_intensif,
            tarif_obat: tarifRS.obat,
            tarif_obat_kronis: tarifRS.obat_kronis,
            tarif_obat_kemoterapi: tarifRS.obat_kemoterapi,
            tarif_alkes: tarifRS.alkes,
            tarif_bmhp: tarifRS.bmhp,
            tarif_sewa_alat: tarifRS.sewa_alat,
          } as any);
        } else {
          throw primaryErr;
        }
      }
      setTarifDirty(false);
      onRefresh?.();
      toast({ variant: 'success', title: 'Berhasil', description: 'Rincian tarif RS berhasil disimpan.' });
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Gagal',
        description: err?.response?.data?.error || 'Gagal menyimpan rincian tarif RS.',
      });
    } finally {
      setSavingTarif(false);
    }
  };

  const liveTotalTarif = TARIF_RS_FIELDS.reduce((sum, f) => sum + Number(tarifRS[f.key] || 0), 0);

  // ========= Render =========
  const ApgarSelect = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className={FIELD_SELECT}><SelectValue /></SelectTrigger>
      <SelectContent>
        <SelectItem value="0">0</SelectItem>
        <SelectItem value="1">1</SelectItem>
        <SelectItem value="2">2</SelectItem>
      </SelectContent>
    </Select>
  );

  const apgarM1Total =
    (parseInt(apgarM1Appearance) || 0) +
    (parseInt(apgarM1Pulse) || 0) +
    (parseInt(apgarM1Grimace) || 0) +
    (parseInt(apgarM1Activity) || 0) +
    (parseInt(apgarM1Respiration) || 0);
  const apgarM5Total =
    (parseInt(apgarM5Appearance) || 0) +
    (parseInt(apgarM5Pulse) || 0) +
    (parseInt(apgarM5Grimace) || 0) +
    (parseInt(apgarM5Activity) || 0) +
    (parseInt(apgarM5Respiration) || 0);

  const hasIcuData = icuIndikator === '1';
  const hasUpgradeData = upgradeClassInd === '1';
  const hasSpecialData =
    payorId === '71' ||
    payorId === '73' ||
    dializerSingleUse === '1' ||
    Number(kantongDarah) > 0 ||
    alteplaseInd === '1';
  const hasObstetriData =
    apgarM1Total > 0 ||
    apgarM5Total > 0 ||
    Boolean(persUsiaKehamilan || persGravida || deliveries.length > 0);

  const sentAtFormatted = detail.set_claim_data_sent_at
    ? (() => {
        try {
          return format(new Date(detail.set_claim_data_sent_at), 'dd MMM yyyy HH:mm', { locale: localeId });
        } catch {
          return detail.set_claim_data_sent_at;
        }
      })()
    : '';

  const showStatusStrip = Boolean(disabled || detail.set_claim_data_success || detail.form_data_saved);

  return (
    <div className="divide-y divide-[var(--line)]">
      {/* Slim Single-Line Status Strip (merges lock + sync status cleanly) */}
      {showStatusStrip && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 bg-[var(--subtle)] px-5 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            {detail.set_claim_data_success ? (
              <>
                <CheckCircle className="h-3.5 w-3.5 shrink-0 text-[var(--wa)]" />
                <span className="font-medium text-[var(--ink)]">Data klaim terkirim ke E-Klaim</span>
                {sentAtFormatted && (
                  <span className="font-mono text-[11px] text-[var(--ink-3)]">· {sentAtFormatted}</span>
                )}
              </>
            ) : detail.form_data_saved ? (
              <>
                <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                <span className="font-medium text-amber-800 dark:text-amber-300">
                  Tersimpan lokal, belum dikirim ke E-Klaim
                </span>
                <span className="text-[11px] text-[var(--ink-3)]">· Klik Update Data Klaim di bawah untuk mengirim</span>
              </>
            ) : null}
          </div>

          {disabled && (
            <div className="inline-flex items-center gap-1.5 rounded-[4px] border border-amber-300/70 bg-amber-50/80 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
              <Lock className="h-3 w-3 shrink-0" />
              Terkunci (iDRG Final) — lakukan Edit Ulang iDRG untuk mengubah
            </div>
          )}
        </div>
      )}

      <div className={cn('divide-y divide-[var(--line)]', disabled && 'pointer-events-none opacity-65')}>
        {/* ===================== Band 1: Data Umum & Perawatan ===================== */}
        <section className="bg-[var(--canvas)] px-5 py-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--ink)]">
              Data Umum &amp; Perawatan
            </h4>
            <span className="text-[11px] text-[var(--ink-3)]">Format tanggal mengikuti standar E-Klaim</span>
          </div>
          <div className="grid grid-cols-1 gap-x-4 gap-y-3 md:grid-cols-3">
            <div className="space-y-1">
              <Label className={FIELD_LABEL}>Tanggal &amp; Jam Masuk</Label>
              <Input
                type="datetime-local"
                step="1"
                value={tglMasuk}
                onChange={(e) => setTglMasuk(e.target.value)}
                className={FIELD_INPUT}
              />
            </div>
            <div className="space-y-1">
              <Label className={FIELD_LABEL}>Tanggal &amp; Jam Pulang</Label>
              <Input
                type="datetime-local"
                step="1"
                value={tglPulang}
                onChange={(e) => setTglPulang(e.target.value)}
                className={FIELD_INPUT}
              />
            </div>
            <div className="space-y-1">
              <Label className={FIELD_LABEL}>Cara Masuk</Label>
              <Select value={caraMasuk} onValueChange={setCaraMasuk}>
                <SelectTrigger className={FIELD_SELECT}><SelectValue placeholder="Pilih cara masuk" /></SelectTrigger>
                <SelectContent>
                  {caraMasukOptions.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className={FIELD_LABEL}>Jenis Rawat</Label>
              <Select value={jenisRawat} onValueChange={setJenisRawat}>
                <SelectTrigger className={FIELD_SELECT}><SelectValue placeholder="Pilih jenis rawat" /></SelectTrigger>
                <SelectContent>
                  {jenisRawatOptions.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className={FIELD_LABEL}>Kelas Rawat</Label>
              <Select value={kelasRawat} onValueChange={setKelasRawat}>
                <SelectTrigger className={FIELD_SELECT}><SelectValue placeholder="Pilih kelas rawat" /></SelectTrigger>
                <SelectContent>
                  {kelasRawatOptions.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className={FIELD_LABEL}>Status Pulang</Label>
              <Select value={dischargeStatus} onValueChange={setDischargeStatus}>
                <SelectTrigger className={FIELD_SELECT}><SelectValue placeholder="Pilih status pulang" /></SelectTrigger>
                <SelectContent>
                  {dischargeStatusOptions.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
        </section>

        {/* ===================== Band 2: Dokter, Coder & Jaminan ===================== */}
        <section className="bg-[var(--subtle)] px-5 py-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--ink)]">
              Dokter, Coder &amp; Jaminan
            </h4>
            <span className="text-[11px] text-[var(--ink-3)]">NIK Coder wajib terdaftar di Personnel Registration E-Klaim</span>
          </div>
          <div className="grid grid-cols-1 gap-x-4 gap-y-3 md:grid-cols-3">
            <div className="space-y-1">
              <Label className={FIELD_LABEL}>Nama Dokter DPJP</Label>
              <Input
                value={namaDokter}
                onChange={(e) => setNamaDokter(e.target.value)}
                placeholder="Nama dokter penanggung jawab"
                className={FIELD_INPUT}
              />
            </div>
            <div className="space-y-1">
              <Label className={FIELD_LABEL}>
                NIK Coder <span className="text-destructive">*</span>
              </Label>
              <Input
                value={coderNik}
                onChange={(e) => setCoderNik(e.target.value)}
                placeholder="NIK petugas coder"
                className={cn(FIELD_INPUT, 'font-mono')}
              />
            </div>
            <div className="space-y-1">
              <Label className={FIELD_LABEL}>Kode Tarif</Label>
              <Select value={kodeTarif} onValueChange={setKodeTarif}>
                <SelectTrigger className={FIELD_SELECT}><SelectValue placeholder="Pilih kode tarif" /></SelectTrigger>
                <SelectContent>
                  {kodeTarifOptions.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className={FIELD_LABEL}>
                Payor / Jaminan <span className="text-destructive">*</span>
              </Label>
              <Select value={payorId} onValueChange={handlePayorChange}>
                <SelectTrigger className={FIELD_SELECT}><SelectValue placeholder="Pilih jaminan" /></SelectTrigger>
                <SelectContent>
                  {payorOptions.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className={FIELD_LABEL}>COB Code</Label>
              <Input
                value={cobCd}
                onChange={(e) => setCobCd(e.target.value)}
                placeholder='Kosong atau "#" untuk hapus'
                className={FIELD_INPUT}
              />
            </div>
            {jenisRawat === '2' && kelasRawat === '1' && (
              <div className="space-y-1">
                <Label className={FIELD_LABEL}>Tarif Poli Eksekutif</Label>
                <Input
                  type="number"
                  value={tarifPoliEks}
                  onChange={(e) => setTarifPoliEks(e.target.value)}
                  placeholder="0"
                  className={cn(FIELD_INPUT, 'font-mono')}
                />
              </div>
            )}
          </div>
        </section>

        {/* ===================== Band 3: Vital & Klinis Dasar ===================== */}
        <section className="bg-[var(--canvas)] px-5 py-4 space-y-3">
          <h4 className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--ink)]">
            Vital &amp; Klinis Dasar
          </h4>
          <div className="grid grid-cols-2 gap-x-4 gap-y-3 md:grid-cols-5">
            <div className="space-y-1">
              <Label className={FIELD_LABEL}>Sistole (mmHg)</Label>
              <Input type="number" value={sistole} onChange={(e) => setSistole(e.target.value)} className={cn(FIELD_INPUT, 'font-mono')} />
            </div>
            <div className="space-y-1">
              <Label className={FIELD_LABEL}>Diastole (mmHg)</Label>
              <Input type="number" value={diastole} onChange={(e) => setDiastole(e.target.value)} className={cn(FIELD_INPUT, 'font-mono')} />
            </div>
            <div className="space-y-1">
              <Label className={FIELD_LABEL}>Berat Lahir (g)</Label>
              <Input type="number" value={birthWeight} onChange={(e) => setBirthWeight(e.target.value)} className={cn(FIELD_INPUT, 'font-mono')} />
            </div>
            <div className="space-y-1">
              <Label className={FIELD_LABEL}>ADL Sub-Acute (12–60)</Label>
              <Input type="number" min="12" max="60" value={adlSubAcute} onChange={(e) => setAdlSubAcute(e.target.value)} className={cn(FIELD_INPUT, 'font-mono')} />
            </div>
            <div className="space-y-1">
              <Label className={FIELD_LABEL}>ADL Chronic (12–60)</Label>
              <Input type="number" min="12" max="60" value={adlChronic} onChange={(e) => setAdlChronic(e.target.value)} className={cn(FIELD_INPUT, 'font-mono')} />
            </div>
          </div>
        </section>

        {/* ===================== Band 4: Tarif RS (Breakdown E-Klaim — Editable) ===================== */}
        <section className="bg-[var(--subtle)] px-5 py-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <h4 className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--ink)]">
                Tarif RS (Breakdown E-Klaim)
              </h4>
              <span className="font-mono text-xs font-bold text-[var(--wa)]">
                Total: {formatRp(liveTotalTarif)}
              </span>
              {tarifDirty && !disabled && (
                <span className="rounded-[4px] border border-amber-300/70 bg-amber-50/80 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
                  Belum disimpan
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 pointer-events-auto">
              {!disabled && tarifDirty && (
                <Button
                  type="button"
                  variant="brand"
                  size="sm"
                  disabled={savingTarif}
                  className="h-7 gap-1.5 rounded-[5px] text-xs"
                  onClick={handleSaveTarif}
                >
                  {savingTarif ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />}
                  Simpan Tarif
                </Button>
              )}
              {detail.rm_duplicate && !disabled && (
                <SimpleTooltip content="Sinkronisasi ulang komponen tarif RS dari Billing">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={syncingTarif}
                    className="h-7 gap-1.5 rounded-[5px] border-[var(--line-strong)] bg-[var(--canvas)] text-xs text-[var(--ink-2)] hover:text-[var(--ink)]"
                    onClick={async (e) => {
                      e.stopPropagation();
                      setSyncingTarif(true);
                      try {
                        await eklaimLocalApi.syncBillingTarif(detail.id);
                        setTarifDirty(false);
                        onRefresh?.();
                        toast({ variant: 'success', title: 'Berhasil', description: 'Tarif RS berhasil disinkronisasi dari billing.' });
                      } catch (err: any) {
                        toast({ variant: 'destructive', title: 'Gagal', description: err?.response?.data?.error || 'Gagal sync tarif dari billing' });
                      } finally {
                        setSyncingTarif(false);
                      }
                    }}
                  >
                    <RefreshCw className={cn('h-3 w-3', syncingTarif && 'animate-spin')} />
                    Sync Billing
                  </Button>
                </SimpleTooltip>
              )}
            </div>
          </div>

          <div className="overflow-hidden rounded-[6px] border border-[var(--line)] bg-[var(--canvas)]">
            <div className="-mr-px grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
              {TARIF_RS_FIELDS.map(({ key, label }) => {
                const amount = Number(tarifRS[key] || 0);
                const hasValue = amount > 0;
                return (
                  <div
                    key={key}
                    className="flex items-center justify-between gap-2 border-b border-r border-[var(--line)] px-3 py-1.5 text-xs transition-colors focus-within:bg-[var(--subtle)]/70"
                  >
                    <label
                      htmlFor={`tarif-${key}`}
                      className={cn(
                        'truncate select-none',
                        hasValue ? 'font-medium text-[var(--ink)]' : 'text-[var(--ink-3)]'
                      )}
                    >
                      {label}
                    </label>
                    <div className="flex shrink-0 items-center gap-1 rounded-[4px] border border-transparent bg-transparent px-1.5 py-0.5 transition-colors focus-within:border-[var(--wa)] focus-within:bg-[var(--canvas)] hover:border-[var(--line-strong)]">
                      <span className={cn('font-mono text-[11px]', hasValue ? 'text-[var(--ink-2)]' : 'text-[var(--ink-3)]/70')}>
                        Rp
                      </span>
                      <input
                        id={`tarif-${key}`}
                        type="text"
                        inputMode="numeric"
                        disabled={disabled}
                        value={amount > 0 ? new Intl.NumberFormat('id-ID').format(amount) : '0'}
                        onFocus={(e) => e.currentTarget.select()}
                        onChange={(e) => handleTarifChange(key, e.target.value)}
                        className={cn(
                          'w-24 bg-transparent text-right font-mono text-xs tabular-nums focus:outline-none',
                          hasValue ? 'font-semibold text-[var(--ink)]' : 'text-[var(--ink-3)]/75'
                        )}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="flex items-center justify-between bg-[var(--subtle)] px-3 py-2 text-xs">
              <span className="font-semibold uppercase tracking-wider text-[var(--ink-2)]">Total Tarif RS</span>
              <span className="font-mono text-sm font-bold tabular-nums text-[var(--ink)]">
                {formatRp(liveTotalTarif)}
              </span>
            </div>
          </div>
        </section>

        {/* ===================== Collapsible 1: ICU & Ventilator ===================== */}
        <CollapsibleBand
          title="ICU & Ventilator"
          subtitle="Rawat intensif dan lama pemakaian ventilator"
          active={hasIcuData}
          summary={hasIcuData ? `ICU ${icuLos || 0} hari · Vent ${ventilatorHour || 0} jam` : 'Tidak Ada'}
          open={icuOpen}
          onToggle={() => setIcuOpen((v) => !v)}
        >
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-x-4 gap-y-3 md:grid-cols-3">
              <div className="space-y-1">
                <Label className={FIELD_LABEL}>ICU Indikator</Label>
                <Select value={icuIndikator} onValueChange={setIcuIndikator}>
                  <SelectTrigger className={FIELD_SELECT}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="0">Tidak</SelectItem>
                    <SelectItem value="1">Ya</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {icuIndikator === '1' && (
                <>
                  <div className="space-y-1">
                    <Label className={FIELD_LABEL}>ICU LOS (hari)</Label>
                    <Input type="number" value={icuLos} onChange={(e) => setIcuLos(e.target.value)} className={cn(FIELD_INPUT, 'font-mono')} />
                  </div>
                  <div className="space-y-1">
                    <Label className={FIELD_LABEL}>Ventilator (jam)</Label>
                    <Input type="number" value={ventilatorHour} onChange={(e) => setVentilatorHour(e.target.value)} className={cn(FIELD_INPUT, 'font-mono')} />
                  </div>
                </>
              )}
            </div>
            {icuIndikator === '1' && (
              <div className="grid grid-cols-1 gap-x-4 gap-y-3 border-t border-[var(--line)] pt-3 md:grid-cols-3">
                <div className="space-y-1">
                  <Label className={FIELD_LABEL}>Pemakaian Ventilator</Label>
                  <Select value={ventilatorUseInd} onValueChange={setVentilatorUseInd}>
                    <SelectTrigger className={FIELD_SELECT}><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="0">Tidak Ada</SelectItem>
                      <SelectItem value="1">Ada Pemakaian</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {ventilatorUseInd === '1' && (
                  <>
                    <div className="space-y-1">
                      <Label className={FIELD_LABEL}>Waktu Mulai Ventilator</Label>
                      <Input type="datetime-local" value={ventilatorStart} onChange={(e) => setVentilatorStart(e.target.value)} className={FIELD_INPUT} />
                    </div>
                    <div className="space-y-1">
                      <Label className={FIELD_LABEL}>Waktu Selesai Ventilator</Label>
                      <Input type="datetime-local" value={ventilatorStop} onChange={(e) => setVentilatorStop(e.target.value)} className={FIELD_INPUT} />
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </CollapsibleBand>

        {/* ===================== Collapsible 2: Upgrade Kelas ===================== */}
        <CollapsibleBand
          title="Upgrade Kelas"
          subtitle="Naik kelas rawat inap & penanggung selisih biaya"
          active={hasUpgradeData}
          summary={hasUpgradeData ? `${upgradeClassClass || 'Naik Kelas'} · ${upgradeClassLos || 0} hari` : 'Tidak Naik Kelas'}
          open={upgradeOpen}
          onToggle={() => setUpgradeOpen((v) => !v)}
        >
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-x-4 gap-y-3 md:grid-cols-5">
              <div className="space-y-1">
                <Label className={FIELD_LABEL}>Naik Kelas?</Label>
                <Select value={upgradeClassInd} onValueChange={setUpgradeClassInd}>
                  <SelectTrigger className={FIELD_SELECT}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="0">Tidak</SelectItem>
                    <SelectItem value="1">Ya</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {upgradeClassInd === '1' && (
                <>
                  <div className="space-y-1">
                    <Label className={FIELD_LABEL}>Kelas Tujuan</Label>
                    <Select value={upgradeClassClass} onValueChange={setUpgradeClassClass}>
                      <SelectTrigger className={FIELD_SELECT}><SelectValue placeholder="Pilih kelas" /></SelectTrigger>
                      <SelectContent>
                        {upgradeClassClassOptions.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className={FIELD_LABEL}>LOS Naik Kelas (hari)</Label>
                    <Input type="number" value={upgradeClassLos} onChange={(e) => setUpgradeClassLos(e.target.value)} className={cn(FIELD_INPUT, 'font-mono')} />
                  </div>
                  <div className="space-y-1">
                    <Label className={FIELD_LABEL}>Penanggung Biaya</Label>
                    <Select value={upgradeClassPayor} onValueChange={setUpgradeClassPayor}>
                      <SelectTrigger className={FIELD_SELECT}><SelectValue placeholder="Pilih" /></SelectTrigger>
                      <SelectContent>
                        {upgradeClassPayorOptions.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className={FIELD_LABEL}>Add Payment % (VIP/VVIP)</Label>
                    <Input type="number" value={addPaymentPct} onChange={(e) => setAddPaymentPct(e.target.value)} className={cn(FIELD_INPUT, 'font-mono')} />
                  </div>
                </>
              )}
            </div>
            {upgradeClassInd === '1' && (
              <p className="text-[11px] text-amber-700 dark:text-amber-400">
                Semua 5 parameter (indikator, kelas tujuan, LOS, penanggung, dan add payment %) wajib dilengkapi bersamaan.
              </p>
            )}
          </div>
        </CollapsibleBand>

        {/* ===================== Collapsible 3: Field Khusus ===================== */}
        <CollapsibleBand
          title="Field Khusus"
          subtitle="COVID-19, BBL, Hemodialisa, Transfusi Darah & Stroke"
          active={hasSpecialData}
          summary={hasSpecialData ? 'Terisi' : 'Default'}
          open={specialOpen}
          onToggle={() => setSpecialOpen((v) => !v)}
        >
          <div className="space-y-3">
            {(payorId === '71' || payorId === '73') && (
              <div className="grid grid-cols-1 gap-x-4 gap-y-3 border-b border-[var(--line)] pb-3 md:grid-cols-2">
                {payorId === '71' && (
                  <div className="space-y-1">
                    <Label className={FIELD_LABEL}>Jenis Identitas COVID-19 (nomor_kartu_t)</Label>
                    <Select value={nomorKartuT} onValueChange={setNomorKartuT}>
                      <SelectTrigger className={FIELD_SELECT}><SelectValue placeholder="Pilih jenis identitas" /></SelectTrigger>
                      <SelectContent>
                        {nomorKartuTOptions.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                )}
                {payorId === '73' && (
                  <div className="space-y-1">
                    <Label className={FIELD_LABEL}>Status Bayi Baru Lahir</Label>
                    <Select value={bayiLahirStatusCd} onValueChange={setBayiLahirStatusCd}>
                      <SelectTrigger className={FIELD_SELECT}><SelectValue placeholder="Pilih status" /></SelectTrigger>
                      <SelectContent>
                        {bayiLahirStatusOptions.map((o) => <SelectItem key={String(o.value)} value={String(o.value)}>{o.label}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>
            )}
            <div className="grid grid-cols-1 gap-x-4 gap-y-3 md:grid-cols-3">
              <div className="space-y-1">
                <Label className={FIELD_LABEL}>Dializer (Hemodialisa)</Label>
                <Select value={dializerSingleUse} onValueChange={setDializerSingleUse}>
                  <SelectTrigger className={FIELD_SELECT}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="0">Multiple Use</SelectItem>
                    <SelectItem value="1">Single Use</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className={FIELD_LABEL}>Jumlah Kantong Darah</Label>
                <Input type="number" min="0" value={kantongDarah} onChange={(e) => setKantongDarah(e.target.value)} className={cn(FIELD_INPUT, 'font-mono')} />
              </div>
              <div className="space-y-1">
                <Label className={FIELD_LABEL}>Alteplase (Stroke / G-4-14)</Label>
                <Select value={alteplaseInd} onValueChange={setAlteplaseInd}>
                  <SelectTrigger className={FIELD_SELECT}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="0">Tidak</SelectItem>
                    <SelectItem value="1">Ya</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
        </CollapsibleBand>

        {/* ===================== Collapsible 4: APGAR & Persalinan ===================== */}
        <CollapsibleBand
          title="APGAR Score & Persalinan"
          subtitle="Khusus kasus neonatus (≤ 1 hari) dan rawat inap obstetri"
          active={hasObstetriData}
          summary={
            hasObstetriData
              ? [
                  (apgarM1Total > 0 || apgarM5Total > 0) ? `APGAR ${apgarM1Total}/${apgarM5Total}` : '',
                  deliveries.length > 0 ? `${deliveries.length} Bayi` : (persUsiaKehamilan ? `UK ${persUsiaKehamilan} mgg` : ''),
                ].filter(Boolean).join(' · ')
              : 'Opsional'
          }
          open={obstetriOpen}
          onToggle={() => setObstetriOpen((v) => !v)}
        >
          <div className="space-y-5">
            {/* APGAR Sub-block */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[var(--ink)]">APGAR Score (Neonatus ≤ 1 hari)</p>
                <span className="font-mono text-[11px] text-[var(--ink-3)]">
                  Menit 1: <strong className="text-[var(--ink)]">{apgarM1Total}</strong> · Menit 5: <strong className="text-[var(--ink)]">{apgarM5Total}</strong>
                </span>
              </div>
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                <div className="space-y-2 rounded-[6px] border border-[var(--line)] bg-[var(--subtle)] p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">Menit ke-1</p>
                  <div className="grid grid-cols-5 gap-2">
                    <div className="space-y-1"><Label className="text-[10px] text-[var(--ink-3)]">App</Label><ApgarSelect value={apgarM1Appearance} onChange={setApgarM1Appearance} /></div>
                    <div className="space-y-1"><Label className="text-[10px] text-[var(--ink-3)]">Pulse</Label><ApgarSelect value={apgarM1Pulse} onChange={setApgarM1Pulse} /></div>
                    <div className="space-y-1"><Label className="text-[10px] text-[var(--ink-3)]">Grim</Label><ApgarSelect value={apgarM1Grimace} onChange={setApgarM1Grimace} /></div>
                    <div className="space-y-1"><Label className="text-[10px] text-[var(--ink-3)]">Act</Label><ApgarSelect value={apgarM1Activity} onChange={setApgarM1Activity} /></div>
                    <div className="space-y-1"><Label className="text-[10px] text-[var(--ink-3)]">Resp</Label><ApgarSelect value={apgarM1Respiration} onChange={setApgarM1Respiration} /></div>
                  </div>
                </div>
                <div className="space-y-2 rounded-[6px] border border-[var(--line)] bg-[var(--subtle)] p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">Menit ke-5</p>
                  <div className="grid grid-cols-5 gap-2">
                    <div className="space-y-1"><Label className="text-[10px] text-[var(--ink-3)]">App</Label><ApgarSelect value={apgarM5Appearance} onChange={setApgarM5Appearance} /></div>
                    <div className="space-y-1"><Label className="text-[10px] text-[var(--ink-3)]">Pulse</Label><ApgarSelect value={apgarM5Pulse} onChange={setApgarM5Pulse} /></div>
                    <div className="space-y-1"><Label className="text-[10px] text-[var(--ink-3)]">Grim</Label><ApgarSelect value={apgarM5Grimace} onChange={setApgarM5Grimace} /></div>
                    <div className="space-y-1"><Label className="text-[10px] text-[var(--ink-3)]">Act</Label><ApgarSelect value={apgarM5Activity} onChange={setApgarM5Activity} /></div>
                    <div className="space-y-1"><Label className="text-[10px] text-[var(--ink-3)]">Resp</Label><ApgarSelect value={apgarM5Respiration} onChange={setApgarM5Respiration} /></div>
                  </div>
                </div>
              </div>
            </div>

            {/* Persalinan Sub-block */}
            <div className="space-y-3 border-t border-[var(--line)] pt-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[var(--ink)]">Data Persalinan</p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={addDelivery}
                  className="h-7 gap-1 rounded-[5px] border-[var(--line-strong)] bg-[var(--canvas)] text-xs"
                >
                  <Plus className="h-3.5 w-3.5" /> Tambah Bayi
                </Button>
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-3 md:grid-cols-5">
                <div className="space-y-1">
                  <Label className={FIELD_LABEL}>Usia Kehamilan (mgg)</Label>
                  <Input type="number" value={persUsiaKehamilan} onChange={(e) => setPersUsiaKehamilan(e.target.value)} className={cn(FIELD_INPUT, 'font-mono')} />
                </div>
                <div className="space-y-1">
                  <Label className={FIELD_LABEL}>Gravida</Label>
                  <Input type="number" value={persGravida} onChange={(e) => setPersGravida(e.target.value)} className={cn(FIELD_INPUT, 'font-mono')} />
                </div>
                <div className="space-y-1">
                  <Label className={FIELD_LABEL}>Partus</Label>
                  <Input type="number" value={persPartus} onChange={(e) => setPersPartus(e.target.value)} className={cn(FIELD_INPUT, 'font-mono')} />
                </div>
                <div className="space-y-1">
                  <Label className={FIELD_LABEL}>Abortus</Label>
                  <Input type="number" value={persAbortus} onChange={(e) => setPersAbortus(e.target.value)} className={cn(FIELD_INPUT, 'font-mono')} />
                </div>
                <div className="space-y-1">
                  <Label className={FIELD_LABEL}>Onset Kontraksi</Label>
                  <Select value={persOnsetKontraksi} onValueChange={setPersOnsetKontraksi}>
                    <SelectTrigger className={FIELD_SELECT}><SelectValue placeholder="Pilih" /></SelectTrigger>
                    <SelectContent>
                      {onsetKontraksiOptions.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {deliveries.length > 0 ? (
                <div className="space-y-2.5">
                  {deliveries.map((del, idx) => (
                    <div key={idx} className="space-y-3 rounded-[6px] border border-[var(--line)] bg-[var(--subtle)] p-3.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink)]">
                          Bayi #{del.delivery_sequence}
                        </span>
                        <SimpleTooltip content="Hapus data bayi">
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            className="h-7 w-7 rounded-[5px] border-[var(--line-strong)] bg-[var(--canvas)] text-destructive hover:bg-destructive/10"
                            onClick={() => removeDelivery(idx)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </SimpleTooltip>
                      </div>
                      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                        <div className="space-y-1">
                          <Label className={FIELD_LABEL}>Metode</Label>
                          <Select value={del.delivery_method} onValueChange={(v) => updateDelivery(idx, 'delivery_method', v)}>
                            <SelectTrigger className={FIELD_SELECT}><SelectValue /></SelectTrigger>
                            <SelectContent>{deliveryMethodOptions.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-1">
                          <Label className={FIELD_LABEL}>Waktu Kelahiran</Label>
                          <Input className={FIELD_INPUT} type="datetime-local" value={del.delivery_dttm} onChange={(e) => updateDelivery(idx, 'delivery_dttm', e.target.value)} />
                        </div>
                        <div className="space-y-1">
                          <Label className={FIELD_LABEL}>Letak Janin</Label>
                          <Select value={del.letak_janin} onValueChange={(v) => updateDelivery(idx, 'letak_janin', v)}>
                            <SelectTrigger className={FIELD_SELECT}><SelectValue /></SelectTrigger>
                            <SelectContent>{letakJaninOptions.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-1">
                          <Label className={FIELD_LABEL}>Kondisi Bayi</Label>
                          <Select value={del.kondisi} onValueChange={(v) => updateDelivery(idx, 'kondisi', v)}>
                            <SelectTrigger className={FIELD_SELECT}><SelectValue /></SelectTrigger>
                            <SelectContent>{kondisiBayiOptions.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
                          </Select>
                        </div>
                      </div>
                      <div className="grid grid-cols-3 gap-3 md:grid-cols-6 border-t border-[var(--line)] pt-2.5">
                        <div className="space-y-1">
                          <Label className={FIELD_LABEL}>Manual</Label>
                          <Select value={del.use_manual} onValueChange={(v) => updateDelivery(idx, 'use_manual', v)}>
                            <SelectTrigger className={FIELD_SELECT}><SelectValue /></SelectTrigger>
                            <SelectContent><SelectItem value="0">Tidak</SelectItem><SelectItem value="1">Ya</SelectItem></SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-1">
                          <Label className={FIELD_LABEL}>Forcep</Label>
                          <Select value={del.use_forcep} onValueChange={(v) => updateDelivery(idx, 'use_forcep', v)}>
                            <SelectTrigger className={FIELD_SELECT}><SelectValue /></SelectTrigger>
                            <SelectContent><SelectItem value="0">Tidak</SelectItem><SelectItem value="1">Ya</SelectItem></SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-1">
                          <Label className={FIELD_LABEL}>Vacuum</Label>
                          <Select value={del.use_vacuum} onValueChange={(v) => updateDelivery(idx, 'use_vacuum', v)}>
                            <SelectTrigger className={FIELD_SELECT}><SelectValue /></SelectTrigger>
                            <SelectContent><SelectItem value="0">Tidak</SelectItem><SelectItem value="1">Ya</SelectItem></SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-1">
                          <Label className={FIELD_LABEL}>SHK Diambil?</Label>
                          <Select value={del.shk_spesimen_ambil} onValueChange={(v) => updateDelivery(idx, 'shk_spesimen_ambil', v)}>
                            <SelectTrigger className={FIELD_SELECT}><SelectValue placeholder="Pilih" /></SelectTrigger>
                            <SelectContent><SelectItem value="ya">Ya</SelectItem><SelectItem value="tidak">Tidak</SelectItem></SelectContent>
                          </Select>
                        </div>
                        {del.shk_spesimen_ambil === 'ya' && (
                          <>
                            <div className="space-y-1">
                              <Label className={FIELD_LABEL}>Lokasi SHK</Label>
                              <Select value={del.shk_lokasi} onValueChange={(v) => updateDelivery(idx, 'shk_lokasi', v)}>
                                <SelectTrigger className={FIELD_SELECT}><SelectValue placeholder="Pilih" /></SelectTrigger>
                                <SelectContent>{shkLokasiOptions.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
                              </Select>
                            </div>
                            <div className="space-y-1">
                              <Label className={FIELD_LABEL}>Waktu SHK</Label>
                              <Input className={FIELD_INPUT} type="datetime-local" value={del.shk_spesimen_dttm} onChange={(e) => updateDelivery(idx, 'shk_spesimen_dttm', e.target.value)} />
                            </div>
                          </>
                        )}
                        {del.shk_spesimen_ambil === 'tidak' && (
                          <div className="space-y-1 md:col-span-2">
                            <Label className={FIELD_LABEL}>Alasan Tidak SHK</Label>
                            <Select value={del.shk_alasan} onValueChange={(v) => updateDelivery(idx, 'shk_alasan', v)}>
                              <SelectTrigger className={FIELD_SELECT}><SelectValue placeholder="Pilih" /></SelectTrigger>
                              <SelectContent>{shkAlasanOptions.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
                            </Select>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[var(--ink-3)]">
                  Belum ada data delivery. Klik &quot;Tambah Bayi&quot; jika kasus persalinan.
                </p>
              )}
            </div>
          </div>
        </CollapsibleBand>
      </div>

      {/* Flush Submit Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[var(--subtle)] px-5 py-3">
        <p className="text-xs text-[var(--ink-3)]">
          {!detail.new_claim_success
            ? 'Buat klaim baru terlebih dahulu sebelum mengirim data klaim.'
            : disabled
              ? 'Form terkunci karena iDRG sudah final. Klik Edit Ulang iDRG untuk mengubah.'
              : 'Pastikan data perawatan, DPJP, NIK Coder, dan tarif RS sudah sesuai sebelum mengirim.'}
        </p>
        <Button
          variant="brand"
          size="sm"
          className="h-8 gap-1.5 rounded-[5px] text-xs"
          onClick={onSubmitClaimData}
          disabled={submitting || !detail.new_claim_success || disabled}
        >
          {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
          {(detail.set_claim_data_success || detail.form_data_saved) ? 'Update Data Klaim' : 'Kirim Data Klaim'}
        </Button>
      </div>
    </div>
  );
}

