import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  AlertTriangle,
  ArrowLeft,
  Clock,
  Loader2,
  ShieldCheck,
  ExternalLink,
  SquarePen,
  Expand,
  User,
} from "lucide-react";
import { patientAllergyApi, ALLERGY_CATEGORY_LABELS, api, bpjsApi, patientsApi } from "@/lib/api";
import { restoreCasemixContext } from "@/lib/api/client";
import type { Patient, PatientAllergy } from "@/lib/api";
import { MedicalRecordPrintSelect } from "./print-select";
import { EditDoctorDialog } from "./edit-doctor-dialog";
import { useToast } from "@/hooks/use-toast";
import { formatVisitRoomBed, visitsApi } from "@/lib/api/visits";
import { formatPatientName } from "@/lib/print-utils";

interface SEPInfo {
  no_sep: string;
  tgl_sep: string;
  nama_poli: string;
  nama_dpjp: string;
  diag_awal: string;
  nama_diagnosa: string;
  status: string;
}

interface PatientInfoProps {
  visit: {
    id: number;
    visit_number: string;
    visit_type: string;
    status: string;
    room_id?: number;
    doctor_id?: number;
    registration_id?: number;
    check_in_time?: string;
    admission_time?: string;
    discharge_time?: string;
    referral_from?: number; // For consultation orders
    registration?: {
      id?: number;
      registration_number: string;
      status?: string;
      payment_method?: string;
      bpjs_number?: string;
      insurance_name?: string;
      complaint?: string;
      patient?: {
        id: number;
        no_rm: string;
        nama_lengkap: string;
        jenis_kelamin: string;
        tanggal_lahir?: string;
        no_telepon?: string;
        no_hp?: string;
        alamat_ktp?: string;
        golongan_darah?: string;
        rhesus?: string;
        alergi_obat?: string;
        alergi_makanan?: string;
        alergi_lainnya?: string;
        penyakit_kronis?: string;
        obat_rutin?: string;
        status_perkawinan?: string;
      };
    };
    room?: {
      code: string;
      name: string;
      type?: string;
      service_type?: string;
    };
    doctor?: {
      id?: number;
      nama_lengkap: string;
    };
    room_queue?: {
      queue_number: string;
      priority: string;
    };
  };
  onVisitRefresh?: () => void;
  variant?: "default" | "compact" | "header-trigger";
}

const calculateAge = (birthDate: string) => {
  const today = new Date();
  const birth = new Date(birthDate);
  let age = today.getFullYear() - birth.getFullYear();
  const monthDiff = today.getMonth() - birth.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) {
    age--;
  }
  return age;
};

const formatDateValue = (value?: string) => {
  if (!value) return "-";
  try {
    return new Date(value).toLocaleDateString("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  } catch {
    return "-";
  }
};

const formatDateTimeValue = (value?: string) => {
  if (!value) return "-";
  try {
    return new Date(value).toLocaleString("id-ID", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "-";
  }
};

const formatFieldValue = (value?: string | number | null) => {
  if (value === null || value === undefined) return "-";
  const normalized = String(value).trim();
  return normalized ? normalized : "-";
};

const formatFullAddress = (
  mainAddress?: string,
  kelurahan?: string,
  kecamatan?: string,
  kota?: string,
  provinsi?: string,
  kodePos?: string,
  rt?: string,
  rw?: string,
) => {
  const firstLine = (mainAddress || "").trim();
  const areaParts = [kelurahan, kecamatan, kota, provinsi]
    .map((value) => (value || "").trim())
    .filter(Boolean);
  const areaLine = areaParts.join(", ");
  const rtRw = [rt, rw]
    .map((value) => (value || "").trim())
    .filter(Boolean);
  const rtRwLine = rtRw.length > 0 ? `RT/RW ${rtRw.join("/")}` : "";
  const kodePosLine = (kodePos || "").trim() ? `Kode Pos ${String(kodePos).trim()}` : "";
  const result = [firstLine, areaLine, rtRwLine, kodePosLine].filter(Boolean).join("\n");
  return result || "-";
};

const getStatusBadge = (status: string, compact = false) => {
  const variants: Record<string, { variant: any; label: string }> = {
    waiting: { variant: "secondary", label: "Menunggu" },
    in_queue: { variant: "default", label: "Dalam Antrian" },
    in_progress: { variant: "default", label: "Sedang Dilayani" },
    completed: { variant: "outline", label: "Selesai" },
    cancelled: { variant: "destructive", label: "Dibatalkan" },
  };
  const config = variants[status] || { variant: "secondary", label: status };
  return (
    <Badge
      variant={config.variant}
      className={compact ? "h-5 px-1.5 text-[10px]" : undefined}
    >
      {config.label}
    </Badge>
  );
};

// Get visit category label based on visit_type and service_type
const getVisitCategoryLabel = (visit: PatientInfoProps["visit"]) => {
  const serviceType = visit.room?.service_type;
  const visitType = visit.visit_type;
  const hasReferral = !!visit.referral_from;

  if (visitType === "pharmacy") return "Order Farmasi";
  if (visitType === "radiology") return "Order Radiologi";
  if (visitType === "lab") return "Order Laboratorium";
  if (visitType === "consultation" && hasReferral) return "Konsultasi";
  if (visitType === "surgery") return "Operasi";
  if (serviceType === "gawat_darurat" || visitType === "emergency") return "UGD";
  if (serviceType === "rawat_inap" || visitType === "inpatient") return "Rawat Inap";
  if (serviceType === "rawat_jalan" || visitType === "outpatient") return "Rawat Jalan";
  if (visitType === "consultation") return "Konsultasi";
  return visitType || "Kunjungan";
};

export function PatientInfo({ visit, onVisitRefresh, variant = "default" }: PatientInfoProps) {
  const navigate = useNavigate();

  const { toast } = useToast();
  const patient = visit.registration?.patient;
  const patientId = patient?.id;
  const [patientDetail, setPatientDetail] = useState<Patient | null>(null);
  const [loadingPatientDetail, setLoadingPatientDetail] = useState(false);
  const modalPatient = (patientDetail || patient) as (Partial<Patient> & NonNullable<typeof patient>) | undefined;

  // Patient allergies from dedicated allergy table
  const [patientAllergies, setPatientAllergies] = useState<PatientAllergy[]>([]);
  const [loadingAllergies, setLoadingAllergies] = useState(false);

  // SEP Info
  const [sepInfo, setSepInfo] = useState<SEPInfo | null>(null);
  const [editDoctorOpen, setEditDoctorOpen] = useState(false);
  const [editAdmissionOpen, setEditAdmissionOpen] = useState(false);
  const [admissionInput, setAdmissionInput] = useState("");
  const [savingAdmission, setSavingAdmission] = useState(false);
  const [patientDetailOpen, setPatientDetailOpen] = useState(false);

  const toLocalDateTimeInput = (iso?: string) => {
    const d = iso ? new Date(iso) : new Date();
    if (Number.isNaN(d.getTime())) return "";
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const handleOpenAdmissionEditor = () => {
    setAdmissionInput(toLocalDateTimeInput(visit.admission_time || visit.check_in_time));
    setEditAdmissionOpen(true);
  };

  const handleSaveAdmissionTime = async () => {
    if (!admissionInput) {
      toast({ variant: "destructive", title: "Waktu masuk wajib diisi" });
      return;
    }
    setSavingAdmission(true);
    try {
      await visitsApi.update(visit.id, {
        admission_time: new Date(admissionInput).toISOString(),
      });
      toast({ title: "Berhasil", description: "Waktu masuk pasien berhasil diperbarui." });
      setEditAdmissionOpen(false);
      onVisitRefresh?.();
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Gagal",
        description: error.response?.data?.error || "Gagal memperbarui waktu masuk.",
      });
    } finally {
      setSavingAdmission(false);
    }
  };

  // Load patient allergies from database
  useEffect(() => {
    const loadAllergies = async () => {
      if (!patientId) return;

      setLoadingAllergies(true);
      try {
        const response = await patientAllergyApi.getByPatient(patientId);
        setPatientAllergies(response.data.data || []);
      } catch (error) {
        console.error("Failed to load patient allergies:", error);
      } finally {
        setLoadingAllergies(false);
      }
    };

    loadAllergies();
  }, [patientId]);

  // Visit payload only contains partial patient fields; fetch full profile for modal details.
  useEffect(() => {
    if (!patientDetailOpen || !patientId) return;
    if (patientDetail?.id === patientId) return;

    let cancelled = false;

    const loadPatientDetail = async () => {
      setLoadingPatientDetail(true);
      try {
        const response = await patientsApi.getById(patientId);
        if (!cancelled) {
          setPatientDetail(response.data || null);
        }
      } catch {
        if (!cancelled) {
          toast({
            variant: "destructive",
            title: "Data pasien belum lengkap",
            description: "Detail lengkap pasien tidak berhasil dimuat, menampilkan data kunjungan yang tersedia.",
          });
        }
      } finally {
        if (!cancelled) {
          setLoadingPatientDetail(false);
        }
      }
    };

    loadPatientDetail();

    return () => {
      cancelled = true;
    };
  }, [patientDetailOpen, patientId, patientDetail?.id, toast]);

  // Load SEP info if BPJS payment
  useEffect(() => {
    const loadSEP = async () => {
      if (visit.registration?.payment_method !== 'bpjs' || !visit.id) return;

      try {
        // Prioritas 1: Cari SEP berdasarkan visit_id
        try {
          const visitSepResponse = await api.get(`/bpjs/vclaim/sep/visit/${visit.id}`);
          if (visitSepResponse.data.data) {
            setSepInfo(visitSepResponse.data.data);
            return; // Found SEP by visit_id, stop here
          }
        } catch (visitError) {
          // SEP not found by visit_id, continue to registration
        }

        // Prioritas 2: Fallback ke registration_id (untuk backward compatibility)
        const regId = (visit as any).registration_id || (visit.registration as any)?.id;
        if (regId) {
          const response = await api.get(`/bpjs/vclaim/sep/registration/${regId}`);
          if (response.data.data) {
            setSepInfo(response.data.data);
          }
        }
      } catch (error) {
        // SEP not found is okay
        setSepInfo(null);
      }
    };

    loadSEP();
  }, [visit.id, visit.registration?.payment_method]);

  // Check if patient has allergies - prefer allergies from database, fallback to master data
  const hasAllergyRecords = patientAllergies.length > 0;
  const hasLegacyAllergies = modalPatient?.alergi_obat || modalPatient?.alergi_makanan || modalPatient?.alergi_lainnya;
  const hasAllergies = hasAllergyRecords || hasLegacyAllergies;

  // Check if this is inpatient visit
  const isInpatient = visit.room?.service_type === "rawat_inap" || visit.visit_type === "inpatient";

  // Check if this is emergency (UGD) visit
  const isEmergency = visit.room?.service_type === "igd" ||
    visit.room?.type === "igd" ||
    visit.room?.type === "emergency" ||
    visit.visit_type === "emergency";

  // Check if patient is discharged
  const isPatientDischarged = visit.registration?.status === "completed" ||
    visit.registration?.status === "discharged" ||
    visit.status === "completed";

  const isOutpatientPoli =
    !isInpatient &&
    !isEmergency &&
    (visit.visit_type === "outpatient" || visit.room?.service_type === "rawat_jalan");

  // I-Care state
  const [icareOpen, setIcareOpen] = useState(false);
  const [icareUrl, setIcareUrl] = useState<string | null>(null);
  const [icareLoading, setIcareLoading] = useState(false);

  const handleICareOpen = useCallback(async () => {
    setIcareLoading(true);
    try {
      const response = await bpjsApi.icareValidate(visit.id);
      const url = response.data.url;
      if (url) {
        setIcareUrl(url);
        setIcareOpen(true);
      } else {
        toast({
          variant: "destructive",
          title: "Gagal",
          description: "URL I-Care tidak ditemukan dalam response BPJS",
        });
      }
    } catch (error: any) {
      const msg = error?.response?.data?.error || error?.message || "Gagal memuat I-Care";
      toast({
        variant: "destructive",
        title: "Gagal",
        description: msg,
      });
    } finally {
      setIcareLoading(false);
    }
  }, [visit.id, toast]);

  // Helper: Get initials from patient name
  const getInitials = (name?: string) => {
    if (!name) return "?";
    const parts = name.split(" ").filter(Boolean);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return parts[0]?.[0]?.toUpperCase() || "?";
  };

  const paymentLabel = visit.registration?.payment_method === "bpjs"
    ? "BPJS"
    : visit.registration?.payment_method === "insurance"
      ? "Asuransi"
      : visit.registration?.payment_method === "cash"
        ? "Tunai"
        : "-";

  const currentRoomId = (visit as any).room_id || (visit.room as any)?.id || 0;
  const currentDoctorId = (visit as any).doctor_id || visit.doctor?.id || null;
  const isCasemixMode = restoreCasemixContext().isCasemix || Boolean((visit as any)?.is_casemix);

  const handleOpenDpjpEditor = () => {
    if (!currentRoomId && !isCasemixMode) {
      toast({
        variant: "destructive",
        title: "Ruangan tidak tersedia",
        description: "Data ruangan belum tersedia untuk ganti DPJP.",
      });
      return;
    }
    setEditDoctorOpen(true);
  };

  const renderField = (
    label: string,
    value: React.ReactNode,
    options?: { mono?: boolean; span2?: boolean }
  ) => {
    const isEmpty =
      value === null ||
      value === undefined ||
      value === "" ||
      value === "-" ||
      value === "- / -";
    return (
      <div className={cn("min-w-0", options?.span2 && "sm:col-span-2")}>
        <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
          {label}
        </div>
        <div
          className={cn(
            "mt-0.5 text-xs font-medium break-words",
            isEmpty ? "text-[var(--ink-3)]" : "text-[var(--ink)]",
            options?.mono && "font-mono"
          )}
        >
          {value || "-"}
        </div>
      </div>
    );
  };

  const formattedModalName =
    formatPatientName(
      modalPatient?.nama_lengkap,
      modalPatient?.jenis_kelamin,
      modalPatient?.status_perkawinan,
      modalPatient?.tanggal_lahir
    ) || "-";
  const modalGenderLabel =
    modalPatient?.jenis_kelamin === "L"
      ? "Laki-laki"
      : modalPatient?.jenis_kelamin === "P"
        ? "Perempuan"
        : "-";
  const modalAgeLabel = modalPatient?.tanggal_lahir
    ? `${calculateAge(modalPatient.tanggal_lahir)} thn`
    : "";

  const alamatKtpText = formatFullAddress(
    modalPatient?.alamat_ktp,
    modalPatient?.kelurahan_ktp,
    modalPatient?.kecamatan_ktp,
    modalPatient?.kota_ktp,
    modalPatient?.provinsi_ktp,
    modalPatient?.kode_pos_ktp,
    modalPatient?.rt_ktp,
    modalPatient?.rw_ktp
  );
  const alamatDomisiliText = formatFullAddress(
    modalPatient?.alamat_domisili,
    modalPatient?.kelurahan_domisili,
    modalPatient?.kecamatan_domisili,
    modalPatient?.kota_domisili,
    modalPatient?.provinsi_domisili,
    modalPatient?.kode_pos_domisili,
    modalPatient?.rt_domisili,
    modalPatient?.rw_domisili
  );

  const patientDetailContent = (
    <div className="flex flex-1 min-h-0 flex-col overflow-hidden bg-[var(--subtle)]">
      {loadingPatientDetail && (
        <div className="shrink-0 flex items-center justify-center gap-2 border-b border-[var(--line)] bg-[var(--subtle)] px-5 py-2 text-[11px] text-[var(--ink-3)]">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--wa)]" />
          Memuat data lengkap pasien...
        </div>
      )}

      {/* Scrollable Alternating Bands (Zero Nested Cards) */}
      <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[var(--line)]">
        {/* 01 · Kunjungan & Layanan */}
        <section className="bg-[var(--subtle)] px-5 py-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="border-l-2 border-[var(--wa)] pl-2.5 text-[11px] font-bold uppercase tracking-wider text-[var(--ink)]">
              01 · Kunjungan &amp; Layanan
            </h3>
            <div className="flex items-center gap-2">
              {getStatusBadge(visit.status, true)}
              {(currentRoomId > 0 || isCasemixMode) && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 rounded-[5px] bg-[var(--canvas)] px-2.5 text-[11px]"
                  onClick={handleOpenDpjpEditor}
                >
                  <SquarePen className="mr-1 h-3 w-3" />
                  Ubah DPJP
                </Button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-3">
            {renderField("No. Kunjungan", visit.visit_number || "-", { mono: true })}
            {renderField("No. Pendaftaran", visit.registration?.registration_number || "-", { mono: true })}
            {renderField(
              "Kategori & Penjamin",
              `${getVisitCategoryLabel(visit)} • ${paymentLabel}${visit.room_queue?.queue_number ? ` • ${visit.room_queue.queue_number}` : ""}`
            )}
            {renderField("Ruangan", formatVisitRoomBed(visit, sepInfo?.nama_poli).full)}
            {renderField(
              "Dokter DPJP",
              <button
                type="button"
                className="text-left font-semibold text-[var(--wa)] hover:underline underline-offset-2"
                onClick={handleOpenDpjpEditor}
              >
                {visit.doctor?.nama_lengkap || sepInfo?.nama_dpjp || "Pilih DPJP"}
              </button>
            )}
            {renderField("Waktu Check-in", formatDateTimeValue(visit.check_in_time), { mono: true })}
            {renderField(
              "Waktu Masuk",
              <span className="inline-flex items-center gap-1.5">
                <span>{formatDateTimeValue(visit.admission_time)}</span>
                {(visit.visit_type === "inpatient" || Boolean(visit.admission_time)) && (
                  <button
                    type="button"
                    className="inline-flex items-center font-sans text-[11px] font-semibold text-[var(--wa)] hover:underline"
                    onClick={handleOpenAdmissionEditor}
                    title="Ubah waktu masuk pasien"
                  >
                    <SquarePen className="mr-0.5 h-3 w-3" />
                    Ubah
                  </button>
                )}
              </span>,
              { mono: true }
            )}
            {visit.discharge_time &&
              renderField("Waktu Pulang", formatDateTimeValue(visit.discharge_time), { mono: true })}
            {sepInfo && renderField("No. SEP", sepInfo.no_sep, { mono: true })}
            {sepInfo &&
              renderField(
                "Poli / DPJP SEP",
                `${sepInfo.nama_poli || "-"} • ${sepInfo.nama_dpjp || "-"}`,
                { span2: true }
              )}
          </div>

          {visit.registration?.complaint && (
            <div className="rounded-[5px] border border-[var(--line)] border-l-2 border-l-[var(--wa)] bg-[var(--canvas)] px-3 py-2 text-xs">
              <span className="mr-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--ink-3)]">
                Keluhan:
              </span>
              <span className="text-[var(--ink)]">{visit.registration.complaint}</span>
            </div>
          )}
        </section>

        {/* 02 · Identitas & Kontak Pasien */}
        <section className="bg-[var(--canvas)] px-5 py-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="border-l-2 border-[var(--wa)] pl-2.5 text-[11px] font-bold uppercase tracking-wider text-[var(--ink)]">
              02 · Identitas &amp; Kontak Pasien
            </h3>
            {!isCasemixMode && patientId && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 rounded-[5px] px-2.5 text-[11px]"
                onClick={(e) => {
                  e.stopPropagation();
                  navigate(`/patients/${patientId}/edit`);
                }}
              >
                <SquarePen className="mr-1 h-3 w-3" />
                Edit Pasien
              </Button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-3">
            {renderField("NIK", formatFieldValue(modalPatient?.nik), { mono: true })}
            {renderField(
              "TTL / Usia",
              modalPatient?.tanggal_lahir
                ? `${formatFieldValue(modalPatient?.tempat_lahir)}, ${formatDateValue(modalPatient.tanggal_lahir)} (${calculateAge(modalPatient.tanggal_lahir)} thn)`
                : "-",
              { span2: true }
            )}
            {renderField(
              "Gol. Darah",
              modalPatient?.golongan_darah
                ? `${modalPatient.golongan_darah}${modalPatient?.rhesus ? ` (${modalPatient.rhesus})` : ""}`
                : "-"
            )}
            {renderField("Agama", formatFieldValue(modalPatient?.agama))}
            {renderField("Kewarganegaraan", formatFieldValue(modalPatient?.kewarganegaraan))}
            {renderField("Pendidikan", formatFieldValue(modalPatient?.pendidikan_terakhir))}
            {renderField("Pekerjaan", formatFieldValue(modalPatient?.pekerjaan))}
            {renderField(
              "Suku / Bahasa",
              `${formatFieldValue(modalPatient?.suku)} / ${formatFieldValue(modalPatient?.bahasa)}`
            )}
            {renderField("No. HP", formatFieldValue(modalPatient?.no_hp), { mono: true })}
            {renderField("Telepon Rumah", formatFieldValue(modalPatient?.no_telepon), { mono: true })}
            {renderField("Email", formatFieldValue(modalPatient?.email))}
            {modalPatient?.no_hp_alternatif &&
              renderField("HP Alternatif", formatFieldValue(modalPatient?.no_hp_alternatif), { mono: true })}
          </div>
        </section>

        {/* 03 · Alamat */}
        <section className="bg-[var(--subtle)] px-5 py-4 space-y-3">
          <h3 className="border-l-2 border-[var(--wa)] pl-2.5 text-[11px] font-bold uppercase tracking-wider text-[var(--ink)]">
            03 · Alamat
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {renderField("Alamat KTP", alamatKtpText.replace(/\n+/g, ", "))}
            {renderField("Alamat Domisili", alamatDomisiliText.replace(/\n+/g, ", "))}
          </div>
        </section>

        {/* 04 · Penanggung Jawab & Jaminan */}
        <section className="bg-[var(--canvas)] px-5 py-4 space-y-3">
          <h3 className="border-l-2 border-[var(--wa)] pl-2.5 text-[11px] font-bold uppercase tracking-wider text-[var(--ink)]">
            04 · Penanggung Jawab &amp; Jaminan
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-3">
            {renderField("Nama PJ", formatFieldValue(modalPatient?.nama_penanggung_jawab))}
            {renderField("Hubungan", formatFieldValue(modalPatient?.hubungan_penanggung_jawab))}
            {renderField("NIK PJ", formatFieldValue(modalPatient?.nik_penanggung_jawab), { mono: true })}
            {renderField("Telepon PJ", formatFieldValue(modalPatient?.telepon_penanggung_jawab), { mono: true })}
            {renderField("Jenis Jaminan", formatFieldValue(modalPatient?.jenis_jaminan))}
            {renderField(
              "No. BPJS",
              formatFieldValue(modalPatient?.no_bpjs || visit.registration?.bpjs_number),
              { mono: true }
            )}
            {renderField(
              "Kelas / Faskes 1",
              `${formatFieldValue(modalPatient?.kelas_bpjs)} / ${formatFieldValue(modalPatient?.faskes_tingkat_1)}`
            )}
            {renderField(
              "Asuransi / Polis",
              `${formatFieldValue(modalPatient?.nama_asuransi || visit.registration?.insurance_name)} / ${formatFieldValue(modalPatient?.no_polis_asuransi)}`
            )}
          </div>
        </section>

        {/* 05 · Riwayat Medis Penting */}
        <section className="bg-[var(--subtle)] px-5 py-4 space-y-3">
          <div className="flex items-center gap-2">
            <h3 className="border-l-2 border-[var(--wa)] pl-2.5 text-[11px] font-bold uppercase tracking-wider text-[var(--ink)]">
              05 · Riwayat Medis Penting
            </h3>
            {loadingAllergies && <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--wa)]" />}
          </div>

          {hasAllergies && (
            <div className="flex flex-wrap gap-1.5">
              {hasAllergyRecords &&
                patientAllergies.map((allergy) => (
                  <Badge
                    key={allergy.id}
                    variant="outline"
                    className={cn(
                      "h-5 rounded-[4px] border px-2 text-[10px] font-semibold",
                      allergy.criticality === "high"
                        ? "border-red-200 bg-red-50 text-red-700"
                        : "border-amber-200 bg-amber-50 text-amber-700"
                    )}
                  >
                    {ALLERGY_CATEGORY_LABELS[allergy.category]}: {allergy.snomed_display}
                  </Badge>
                ))}
              {!hasAllergyRecords && hasLegacyAllergies && (
                <Badge
                  variant="outline"
                  className="h-5 rounded-[4px] border-amber-200 bg-amber-50 px-2 text-[10px] font-semibold text-amber-800"
                >
                  {[modalPatient?.alergi_obat, modalPatient?.alergi_makanan, modalPatient?.alergi_lainnya]
                    .filter(Boolean)
                    .join(", ")}
                </Badge>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-3">
            {renderField("Penyakit Kronis", formatFieldValue(modalPatient?.penyakit_kronis))}
            {renderField("Riwayat Operasi", formatFieldValue(modalPatient?.riwayat_operasi))}
            {renderField("Obat Rutin", formatFieldValue(modalPatient?.obat_rutin))}
            {renderField("Disabilitas", formatFieldValue(modalPatient?.disabilitas))}
            {renderField("Catatan Khusus", formatFieldValue(modalPatient?.catatan_khusus), { span2: true })}
          </div>
        </section>
      </div>

      {/* Sticky Footer */}
      <div className="shrink-0 flex items-center justify-between gap-2 border-t border-[var(--line)] bg-[var(--canvas)] px-5 py-3">
        <div className="font-mono text-[11px] text-[var(--ink-3)]">
          No. RM: {modalPatient?.no_rm || "-"}
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 rounded-[5px] px-4 text-xs"
          onClick={() => setPatientDetailOpen(false)}
        >
          Tutup
        </Button>
      </div>
    </div>
  );

  const modalsBlock = (
    <>
      <Sheet open={patientDetailOpen} onOpenChange={setPatientDetailOpen}>
        <SheetContent
          side="right"
          className="w-full sm:max-w-[700px] p-0 gap-0 flex flex-col border-l border-[var(--line)] bg-[var(--subtle)]"
        >
          <SheetHeader className="shrink-0 border-b border-[var(--line)] bg-[var(--canvas)] px-5 py-3.5 pr-12 text-left space-y-0">
            <div className="flex items-center gap-3">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-[6px] border border-[var(--wa)]/15 bg-[var(--wa-tint)] text-xs font-bold text-[var(--wa)]">
                {getInitials(modalPatient?.nama_lengkap)}
              </div>
              <div className="min-w-0">
                <SheetTitle className="truncate text-sm font-bold uppercase tracking-tight text-[var(--ink)]">
                  {formattedModalName}
                </SheetTitle>
                <SheetDescription className="mt-0.5 font-mono text-[11px] text-[var(--ink-3)]">
                  No. RM {modalPatient?.no_rm || "-"} • {modalGenderLabel}
                  {modalAgeLabel ? ` • ${modalAgeLabel}` : ""}
                </SheetDescription>
              </div>
            </div>
          </SheetHeader>
          {patientDetailContent}
        </SheetContent>
      </Sheet>

      <EditDoctorDialog
        open={editDoctorOpen}
        onOpenChange={setEditDoctorOpen}
        visitId={visit.id}
        roomId={currentRoomId}
        currentDoctorId={currentDoctorId}
        onSuccess={() => {
          onVisitRefresh?.();
        }}
      />

      {/* Edit Waktu Masuk Modal */}
      <Dialog open={editAdmissionOpen} onOpenChange={setEditAdmissionOpen}>
        <DialogContent className="sm:max-w-[420px] p-0 gap-0 overflow-hidden">
          <DialogHeader className="!m-0 flex-row items-center gap-2.5 border-b border-[var(--line)] bg-[var(--canvas)] px-5 py-3.5 pr-12 text-left space-y-0">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-[6px] border border-[var(--wa)]/15 bg-[var(--wa-tint)] text-[var(--wa)]">
              <Clock className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <DialogTitle className="text-sm font-bold uppercase tracking-tight text-[var(--ink)]">
                Ubah Waktu Masuk
              </DialogTitle>
              <DialogDescription className="mt-0.5 font-mono text-[11px] text-[var(--ink-3)]">
                Acuan tanggal masuk rawat inap kunjungan ini
              </DialogDescription>
            </div>
          </DialogHeader>
          <div className="space-y-2 bg-[var(--subtle)] px-5 py-4">
            <Label className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
              Tanggal &amp; Jam Masuk
            </Label>
            <Input
              type="datetime-local"
              value={admissionInput}
              onChange={(e) => setAdmissionInput(e.target.value)}
              className="h-8 rounded-[5px] bg-[var(--canvas)] font-mono text-xs"
            />
          </div>
          <DialogFooter className="!m-0 border-t border-[var(--line)] bg-[var(--canvas)] px-5 py-3 sm:justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setEditAdmissionOpen(false)}
              className="h-8 rounded-[5px] text-xs"
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="brand"
              size="sm"
              onClick={handleSaveAdmissionTime}
              disabled={savingAdmission}
              className="h-8 rounded-[5px] text-xs"
            >
              {savingAdmission ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}
              Simpan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Sheet open={icareOpen} onOpenChange={setIcareOpen}>
        <SheetContent
          side="right"
          className="w-full sm:w-[90vw] sm:max-w-[1140px] p-0 gap-0 flex flex-col border-l border-[var(--line)] bg-[var(--subtle)]"
        >
          <SheetHeader className="shrink-0 border-b border-[var(--line)] bg-[var(--canvas)] px-5 py-3.5 pr-12 text-left space-y-0">
            <div className="flex items-center gap-2.5">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-[6px] border border-[var(--wa)]/15 bg-[var(--wa-tint)] text-[var(--wa)]">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <SheetTitle className="text-sm font-bold uppercase tracking-tight text-[var(--ink)]">
                  BPJS I-Care
                </SheetTitle>
                <SheetDescription className="mt-0.5 truncate font-mono text-[11px] text-[var(--ink-3)]">
                  {modalPatient?.nama_lengkap || "-"} • No. RM {modalPatient?.no_rm || "-"}
                </SheetDescription>
              </div>
            </div>
          </SheetHeader>
          <div className="flex-1 overflow-hidden bg-[var(--canvas)]">
            {icareUrl ? (
              <iframe
                src={icareUrl}
                className="h-full w-full border-0"
                title="BPJS I-Care"
                sandbox="allow-same-origin allow-scripts allow-forms allow-popups"
              />
            ) : (
              <div className="flex h-full items-center justify-center gap-2 text-xs text-[var(--ink-3)]">
                <Loader2 className="h-4 w-4 animate-spin text-[var(--wa)]" />
                Memuat I-Care...
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );

  if (variant === "header-trigger") {
    return (
      <>
        <div className="flex items-center gap-1.5">
          {hasAllergies && (
            <Badge
              variant="destructive"
              className="h-8 w-8 justify-center rounded-[5px] p-0 animate-allergy-blink"
              title="Pasien memiliki riwayat alergi"
              aria-label="Pasien memiliki riwayat alergi"
            >
              <AlertTriangle className="h-4 w-4" />
            </Badge>
          )}
          {sepInfo && isOutpatientPoli && (
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-8 w-8 rounded-[5px]"
              onClick={handleICareOpen}
              disabled={icareLoading}
              title="BPJS I-Care"
              aria-label="BPJS I-Care"
            >
              {icareLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="h-8 w-8 rounded-[5px]"
            onClick={() => setPatientDetailOpen(true)}
            title="Detail Pasien"
            aria-label="Detail Pasien"
          >
            <User className="h-4 w-4" />
          </Button>
        </div>
        {modalsBlock}
      </>
    );
  }

  if (variant === "compact") {
    return (
      <>
        <div className="flex flex-col bg-transparent">
          <div
            className="cursor-pointer px-3 py-2.5 transition-colors hover:bg-neutral-100/70 dark:hover:bg-neutral-900/50"
            onClick={() => setPatientDetailOpen(true)}
            title="Klik untuk melihat detail pasien & kunjungan"
          >
            <div className="flex items-start gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center bg-neutral-900 dark:bg-white text-xs font-bold text-white dark:text-neutral-900">
                {getInitials(patient?.nama_lengkap)}
              </div>
              <div className="min-w-0 space-y-0.5">
                <h3 className="line-clamp-2 text-xs font-bold leading-tight text-neutral-900 dark:text-white">
                  {formatPatientName(patient?.nama_lengkap, patient?.jenis_kelamin, patient?.status_perkawinan, patient?.tanggal_lahir)}
                </h3>
                <p className="font-mono text-[11px] text-muted-foreground">{patient?.no_rm || "-"}</p>
                <div className="flex flex-wrap items-center gap-1 text-[11px] text-muted-foreground">
                  <span>{patient?.jenis_kelamin === "L" ? "Laki-laki" : patient?.jenis_kelamin === "P" ? "Perempuan" : "-"}</span>
                  {patient?.tanggal_lahir && (
                    <>
                      <span className="text-muted-foreground/40">•</span>
                      <span>{calculateAge(patient.tanggal_lahir)} thn</span>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="mt-2.5 grid grid-cols-[62px_minmax(0,1fr)] items-center gap-x-2 gap-y-1 border-t border-neutral-200 dark:border-neutral-800 pt-2 text-[11px]">
              <span className="text-muted-foreground">Ruangan</span>
              <span className="truncate text-right font-medium">{formatVisitRoomBed(visit).full}</span>
              <span className="text-muted-foreground">Dokter</span>
              <span className="truncate text-right font-medium">{visit.doctor?.nama_lengkap || "-"}</span>
              <span className="text-muted-foreground">Status</span>
              <div className="flex justify-end">{getStatusBadge(visit.status, true)}</div>
            </div>

            {(hasAllergies || sepInfo || isPatientDischarged) && (
              <div className="mt-2 flex flex-wrap gap-1">
                {hasAllergies && (
                  <Badge variant="destructive" className="h-5 gap-1 rounded-none px-1.5 py-0 text-[10px] animate-allergy-blink">
                    <AlertTriangle className="h-3 w-3" />
                    Alergi
                  </Badge>
                )}
                {sepInfo && (
                  <Badge variant="outline" className="h-5 gap-1 rounded-none px-1.5 py-0 text-[10px] text-muted-foreground">
                    <ShieldCheck className="h-3 w-3" />
                    SEP
                  </Badge>
                )}
                {isPatientDischarged && (
                  <Badge variant="secondary" className="h-5 rounded-none px-1.5 py-0 text-[10px]">Selesai</Badge>
                )}
              </div>
            )}
          </div>
        </div>
        {modalsBlock}
      </>
    );
  }

  return (
    <div>
      {/* Header Bar */}
      <div
        className="flex items-start sm:items-center justify-between gap-2 py-2 cursor-pointer select-none group rounded-xl border bg-card px-3 sm:px-4"
        onClick={() => setPatientDetailOpen(true)}
      >
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
          <Button
            variant="ghost"
            size="icon"
            onClick={(e) => { e.stopPropagation(); window.history.back(); }}
            className="flex-shrink-0 h-8 w-8 rounded-full"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 text-primary font-semibold text-sm flex-shrink-0">
            {getInitials(patient?.nama_lengkap)}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 sm:gap-2">
              <h3 className="text-sm font-semibold truncate">
                {formatPatientName(patient?.nama_lengkap, patient?.jenis_kelamin, patient?.status_perkawinan, patient?.tanggal_lahir)}
              </h3>
              <span className="font-mono text-[10px] sm:text-[11px] text-muted-foreground flex-shrink-0">
                {patient?.no_rm || "-"}
              </span>
            </div>
            <div className="flex items-center gap-1 mt-0.5 text-[11px] sm:text-xs text-muted-foreground flex-wrap">
              <span>{patient?.jenis_kelamin === "L" ? "Laki-laki" : patient?.jenis_kelamin === "P" ? "Perempuan" : "-"}</span>
              {patient?.tanggal_lahir && (
                <><span className="text-muted-foreground/40">·</span><span>{calculateAge(patient.tanggal_lahir)} thn</span></>
              )}
              <span className="text-muted-foreground/40">·</span>
              <span>{getVisitCategoryLabel(visit)}</span>
            </div>
          </div>
        </div>
        <div className="flex items-center justify-end gap-1.5 sm:gap-2 flex-shrink-0 flex-wrap max-w-[48%] sm:max-w-none">
          {/* Quick badges */}
          {hasAllergies && (
            <Badge variant="destructive" className="gap-1 text-[10px] px-1.5 py-0 h-5 animate-allergy-blink">
              <AlertTriangle className="h-3 w-3" />
              <span className="hidden sm:inline">Alergi</span>
            </Badge>
          )}
          {sepInfo && (
            <Badge variant="outline" className="gap-1 text-[10px] px-1.5 py-0 h-5 text-muted-foreground">
              <ShieldCheck className="h-3 w-3" />
              <span className="hidden sm:inline">SEP</span>
            </Badge>
          )}
          {isPatientDischarged && (
            <Badge variant="secondary" className="text-[10px] px-1.5 py-0 h-5">
              <span className="hidden sm:inline">Selesai</span>
              <span className="sm:hidden">OK</span>
            </Badge>
          )}
          {/* I-Care Button (only for BPJS outpatient/poli patients with SEP) */}
          {sepInfo && isOutpatientPoli && (
            <div onClick={(e) => e.stopPropagation()}>
              <Button
                variant="outline"
                size="sm"
                className="h-7 w-7 sm:w-auto px-0 sm:px-2 text-xs gap-1"
                onClick={handleICareOpen}
                disabled={icareLoading}
              >
                {icareLoading ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <ExternalLink className="h-3 w-3" />
                )}
                <span className="hidden sm:inline">I-Care</span>
              </Button>
            </div>
          )}
          {/* Print Select */}
          <div onClick={(e) => e.stopPropagation()}>
            <MedicalRecordPrintSelect
              visitId={visit.id}
              isInpatient={isInpatient}
              isEmergency={isEmergency}
            />
          </div>
          <div className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] sm:text-xs text-muted-foreground">
            <Expand className="h-3 w-3" />
            <span className="hidden sm:inline">Detail Pasien</span>
          </div>
        </div>
      </div>
      {modalsBlock}
    </div>
  );
}
