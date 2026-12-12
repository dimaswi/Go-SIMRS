import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Loader2,
  AlertTriangle,
  CheckCircle2,
  Home,
  Hospital,
  ExternalLink,
  ArrowRight,
  XCircle,
  Trash2,
  Printer,
} from "lucide-react";
import { useMasterData } from "@/hooks/useMasterData";
import { medicalRecordsApi, type Disposition } from "@/lib/api/medical-records";
import { admissionRequestApi } from "@/lib/api/admission-request";
import { vclaimApi, type VClaimSPRIResponse } from "@/lib/api/vclaim";
import { printApi } from "@/lib/api";
import { visitsApi } from "@/lib/api/visits";
import { registrationApi } from "@/lib/api/queue";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import {
  DischargeDrawer,
  AdmissionDrawer,
  type DispositionFormData,
} from "./disposition-drawers";

interface DispositionFormProps {
  visitId: number;
  initialData?: Disposition;
  onSave?: (data: Disposition) => void;
  isEmergency?: boolean;
  readOnly?: boolean;
  externalData?: Partial<Disposition>;
  useExternalData?: boolean;
  onNavigateToDeathCertificate?: () => void;
}

const DISPOSITION_ORDER = ["pulang", "rawat_inap", "aps"] as const;

const dispositionIcons: Record<string, React.ReactNode> = {
  pulang: <Home className="h-5 w-5" />,
  rawat_inap: <Hospital className="h-5 w-5" />,
  aps: <ExternalLink className="h-5 w-5" />,
};

const dispositionLabels: Record<string, string> = {
  pulang: "Pulang",
  kontrol: "Kontrol",
  rawat_inap: "Lanjut Rawat Inap",
  rujuk: "Rujuk",
  aps: "Atas Permintaan Sendiri",
};

const dispositionDescriptions: Record<string, string> = {
  pulang: "Pasien dipulangkan (Pulang, Kontrol, Rujuk, atau Lanjut Rawat Inap)",
  rawat_inap: "Pasien dilanjutkan ke perawatan rawat inap",
  aps: "Pasien pulang atas permintaan sendiri (APS)",
};

interface PendingOrdersInfo {
  has_pending_orders: boolean;
  pending_medicine_orders: number;
  pending_procedure_orders: number;
  pending_pharmacy_visits: number;
  can_discharge: boolean;
  is_inpatient: boolean;
  visit_type: string;
  registration_type: string;
}

const EMPTY_FORM_DATA: DispositionFormData = {
  disposition_type: "",
  disposition_note: "",
  discharge_status: "",
  discharge_condition: "",
  referral_facility: "",
  referral_address: "",
  referral_phone: "",
  referral_specialist: "",
  referral_reason: "",
  referral_urgency: "",
  referral_diagnosis: "",
  referral_therapy: "",
  referral_lab_result: "",
  referral_notes: "",
  referral_mode: "manual",
  referral_no_rujukan: "",
  referral_no_sep: "",
  referral_tgl_rujukan: "",
  referral_tgl_rencana_kunjungan: "",
  referral_ppk_code: "",
  referral_jns_pelayanan: "2",
  referral_tipe_rujukan: "0",
  referral_poli_code: "",
  referral_diag_code: "",
  referral_khusus_id: "",
  referral_khusus_diagnosa_codes: "",
  referral_khusus_procedure_codes: "",
  admission_type: "",
  admission_reason: "",
  admission_priority: "normal",
  preferred_class: "",
  special_notes: "",
  death_time: "",
  death_cause: "",
  follow_up_date: "",
  follow_up_instruction: "",
  follow_up_room_id: undefined,
  follow_up_doctor_id: undefined,
  discharge_medication: "",
  discharge_instruction: "",
  outpatient_room_id: undefined,
  outpatient_doctor_id: undefined,
  transfer_reason: "",
};

export function DispositionForm({
  visitId,
  initialData,
  onSave,
  readOnly = false,
  externalData,
  useExternalData = false,
}: DispositionFormProps) {
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [canceling, setCanceling] = useState(false);
  const [showCancelDialog, setShowCancelDialog] = useState(false);
  const [pendingOrdersInfo, setPendingOrdersInfo] = useState<PendingOrdersInfo | null>(null);

  const [spriResult, setSpriResult] = useState<(VClaimSPRIResponse & { id?: number }) | null>(null);
  const [hasActiveKontrol, setHasActiveKontrol] = useState(false);
  const [hasActiveRujukan, setHasActiveRujukan] = useState(false);
  const [patientData, setPatientData] = useState<{
    id: number;
    no_rm: string;
    nama_lengkap: string;
    nik?: string;
    no_bpjs?: string;
    tanggal_lahir?: string;
    jenis_kelamin?: string;
  } | null>(null);

  const [dischargeDrawerOpen, setDischargeDrawerOpen] = useState(false);
  const [admissionDrawerOpen, setAdmissionDrawerOpen] = useState(false);
  const [loadedDispositionData, setLoadedDispositionData] = useState<Disposition | null>(null);

  const isDisabled = useExternalData
    ? false
    : !!(initialData?.disposition_type || loadedDispositionData?.disposition_type);

  const { data: dispositionData } = useMasterData("disposition_type");
  const { data: dischargeConditionData } = useMasterData("discharge_condition");

  const dispositionOptions = DISPOSITION_ORDER.filter(
    (code) => !(code === "rawat_inap" && pendingOrdersInfo?.is_inpatient)
  ).map((code) => {
    const master = dispositionData.find((d) => d.code === code);
    return {
      value: code,
      label: dispositionLabels[code] || master?.name || code,
      description: dispositionDescriptions[code] || master?.description || "",
      icon: dispositionIcons[code],
    };
  });

  const dischargeConditionOptions = dischargeConditionData.map((item) => ({
    value: item.code,
    label: item.name,
  }));

  const [formData, setFormData] = useState<DispositionFormData>({
    ...EMPTY_FORM_DATA,
    disposition_type: initialData?.disposition_type || "",
    disposition_note: initialData?.disposition_note || "",
    discharge_status: initialData?.discharge_status || "",
    discharge_condition: initialData?.discharge_condition || "",
    admission_type: initialData?.admission_type || "",
    admission_reason: initialData?.admission_reason || "",
    discharge_medication: initialData?.discharge_medication || "",
    discharge_instruction: initialData?.discharge_instruction || "",
  });

  useEffect(() => {
    if (useExternalData) {
      const d = externalData || {};
      setFormData((prev) => ({
        ...prev,
        disposition_type: d.disposition_type || "",
        disposition_note: d.disposition_note || "",
        discharge_status: d.discharge_status || "",
        discharge_condition: d.discharge_condition || "",
        admission_type: d.admission_type || "",
        admission_reason: d.admission_reason || "",
        discharge_medication: d.discharge_medication || "",
        discharge_instruction: d.discharge_instruction || "",
      }));
      setLoading(false);
      return;
    }

    const loadData = async () => {
      if (!visitId) return;
      setLoading(true);
      try {
        const [dispRes, pendingRes, visitRes] = await Promise.all([
          medicalRecordsApi.getDisposition(visitId).catch(() => null),
          medicalRecordsApi.checkPendingOrders(visitId).catch(() => null),
          visitsApi.getById(visitId).catch(() => null),
        ]);

        if (dispRes?.data) {
          setLoadedDispositionData(dispRes.data);
          setFormData((prev) => ({
            ...prev,
            disposition_type: dispRes.data.disposition_type || "",
            disposition_note: dispRes.data.disposition_note || "",
            discharge_status: dispRes.data.discharge_status || "",
            discharge_condition: dispRes.data.discharge_condition || "",
            admission_type: dispRes.data.admission_type || "",
            admission_reason: dispRes.data.admission_reason || "",
            discharge_medication: dispRes.data.discharge_medication || "",
            discharge_instruction: dispRes.data.discharge_instruction || "",
          }));
        }

        if (pendingRes?.data) {
          setPendingOrdersInfo(pendingRes.data);
        }

        if (visitRes?.data?.registration_id) {
          try {
            const regRes = await registrationApi.getById(visitRes.data.registration_id);
            const registration = regRes.data?.data;
            if (registration?.patient) {
              const p = registration.patient as Record<string, unknown>;
              setPatientData({
                id: (p.id as number) || (p.ID as number) || 0,
                no_rm: (p.no_rm as string) || (p.medical_record_number as string) || "",
                nama_lengkap: (p.nama_lengkap as string) || (p.name as string) || "",
                nik: p.nik as string,
                no_bpjs:
                  registration.bpjs_number ||
                  (p.no_bpjs as string) ||
                  (p.bpjs_number as string),
                tanggal_lahir: (p.tanggal_lahir as string) || (p.date_of_birth as string),
                jenis_kelamin: (p.jenis_kelamin as string) || (p.gender as string),
              });
            }
          } catch {
            // ignore patient info failure
          }
        }

        const regId = visitRes?.data?.registration_id;
        const [spriSettled, skSettled, refSettled] = await Promise.allSettled([
          vclaimApi.getSPRIByVisit(visitId).catch(() =>
            regId ? vclaimApi.getSPRIByRegistration(regId) : Promise.reject()
          ),
          vclaimApi.getSuratKontrolByVisit(visitId).catch(() =>
            regId ? vclaimApi.getSuratKontrolByRegistration(regId) : Promise.reject()
          ),
          vclaimApi.getRujukanByVisit(visitId),
        ]);

        let detectedSpri: (VClaimSPRIResponse & { id?: number }) | null = null;
        if (spriSettled.status === "fulfilled" && spriSettled.value?.data?.data && spriSettled.value.data.data.status !== "cancelled") {
          const spriData = spriSettled.value.data.data;
          detectedSpri = {
            id: spriData.id,
            noSPRI: spriData.no_spri,
            tglRencanaKontrol: spriData.tgl_rencana_kontrol,
            namaDokter: spriData.nama_dokter,
            noKartu: spriData.no_kartu,
            nama: spriData.nama,
            kelamin: spriData.kelamin,
            tglLahir: spriData.tgl_lahir,
            namaDiagnosa: spriData.nama_diagnosa,
          };
        }
        setSpriResult(detectedSpri);

        const activeSKData =
          skSettled.status === "fulfilled" && skSettled.value?.data?.data && skSettled.value.data.data.status !== "cancelled"
            ? skSettled.value.data.data
            : null;
        const hasSK =
          Boolean(activeSKData) ||
          Boolean(dispRes?.data?.follow_up_registration_id);
        setHasActiveKontrol(hasSK);

        const hasRef =
          (refSettled.status === "fulfilled" && Boolean(refSettled.value?.data?.data && refSettled.value.data.data.status !== "cancelled")) ||
          Boolean(dispRes?.data?.referral_facility || dispRes?.data?.referral_reason);
        setHasActiveRujukan(hasRef);

        if (!dispRes?.data?.disposition_type) {
          const autoOutcome = detectedSpri
            ? "rawat_inap"
            : hasRef
              ? "rujuk"
              : hasSK
                ? "kontrol"
                : "pulang";
          setFormData((prev) => ({
            ...prev,
            discharge_status: prev.discharge_status || autoOutcome,
            follow_up_date: prev.follow_up_date || activeSKData?.tgl_rencana_kontrol || "",
          }));
        } else if (activeSKData?.tgl_rencana_kontrol) {
          setFormData((prev) => ({
            ...prev,
            follow_up_date: prev.follow_up_date || activeSKData.tgl_rencana_kontrol || "",
          }));
        }
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [visitId, useExternalData, externalData]);

  // Refresh pending orders when returning from another tab (e.g. Farmasi / Diagnostik)
  useEffect(() => {
    if (useExternalData || !visitId) return;
    const handleFocus = async () => {
      try {
        const res = await medicalRecordsApi.checkPendingOrders(visitId);
        if (res?.data) {
          setPendingOrdersInfo(res.data);
        }
      } catch {
        // ignore
      }
    };
    window.addEventListener("focus", handleFocus);
    return () => window.removeEventListener("focus", handleFocus);
  }, [visitId, useExternalData]);

  const handleCancelDisposition = async () => {
    setCanceling(true);
    try {
      const canceledItems: string[] = [];
      const failedItems: string[] = [];

      const isRawatInap =
        formData.disposition_type === "rawat_inap" ||
        loadedDispositionData?.disposition_type === "rawat_inap";
      if (isRawatInap) {
        try {
          const admissionResponse = await admissionRequestApi.getAll({
            source_visit_id: visitId,
            status: "pending",
            limit: 1,
          } as { source_visit_id?: number; status?: string; limit?: number });
          const admissions = admissionResponse.data?.data || [];
          if (admissions.length > 0) {
            await admissionRequestApi.cancel(admissions[0].id);
            canceledItems.push(`Permintaan Rawat Inap: ${admissions[0].request_number}`);
          }
        } catch {
          failedItems.push("Permintaan Rawat Inap");
        }
      }

      try {
        await medicalRecordsApi.cancelDisposition(visitId);
        canceledItems.push("Data Disposisi");
      } catch (err: unknown) {
        const error = err as { response?: { status?: number } };
        if (error.response?.status === 404) {
          canceledItems.push("Data Disposisi (sudah dibatalkan)");
        } else {
          failedItems.push("Data Disposisi");
        }
      }

      if (failedItems.length === 0) {
        toast({
          title: "Pembatalan Berhasil",
          description: `Berhasil membatalkan: ${canceledItems.join(", ")}`,
        });
        setLoadedDispositionData(null);
        setFormData((prev) => ({
          ...prev,
          disposition_type: "",
          disposition_note: "",
          discharge_status: "",
          discharge_condition: "",
          discharge_instruction: "",
          discharge_medication: "",
          follow_up_date: "",
          follow_up_instruction: "",
          follow_up_room_id: undefined,
          follow_up_doctor_id: undefined,
          referral_facility: "",
          referral_specialist: "",
          referral_urgency: "",
          referral_reason: "",
          referral_notes: "",
        }));
        onSave?.({} as any);
      } else {
        toast({
          title: "Pembatalan Sebagian Berhasil",
          description: `Berhasil: ${canceledItems.join(", ")}. Gagal: ${failedItems.join(", ")}`,
          variant: "destructive",
        });
      }

      setShowCancelDialog(false);
    } catch {
      toast({
        title: "Gagal",
        description: "Terjadi kesalahan saat membatalkan disposisi",
        variant: "destructive",
      });
    } finally {
      setCanceling(false);
    }
  };

  const handleChange = (field: string, value: string | number | undefined) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const recommendedOutcome: "rawat_inap" | "rujuk" | "kontrol" | "pulang" = spriResult
    ? "rawat_inap"
    : hasActiveRujukan
      ? "rujuk"
      : hasActiveKontrol
        ? "kontrol"
        : "pulang";

  const detectedFollowUpBanner: { type: "rawat_inap" | "rujuk" | "kontrol" | "pulang"; message: string } | null =
    spriResult
      ? {
          type: "rawat_inap",
          message: `Pasien memiliki SPRI terbit (${spriResult.noSPRI}) — Tindak lanjut otomatis diarahkan ke Rawat Inap.`,
        }
      : hasActiveRujukan
        ? {
            type: "rujuk",
            message: "Pasien memiliki Surat Rujukan aktif — Tindak lanjut otomatis diarahkan ke Rujuk.",
          }
        : hasActiveKontrol
          ? {
              type: "kontrol",
              message: "Pasien memiliki Surat Kontrol / Jadwal Kontrol aktif — Tindak lanjut otomatis diarahkan ke Kontrol.",
            }
          : null;

  const handleDispositionSelect = (type: string) => {
    if (type === "rawat_inap") {
      setFormData((prev) => ({
        ...prev,
        disposition_type: "rawat_inap",
        discharge_status: "rawat_inap",
      }));
      setAdmissionDrawerOpen(true);
      return;
    }

    if (type === "aps") {
      setFormData((prev) => ({
        ...prev,
        disposition_type: "aps",
        discharge_status: recommendedOutcome === "pulang" ? prev.discharge_status || "pulang" : recommendedOutcome,
      }));
      setDischargeDrawerOpen(true);
      return;
    }

    // type === "pulang": tentukan otomatis berdasarkan SPRI -> Rawat Inap, Rujukan -> Rujuk, Kontrol -> Kontrol, lainnya -> Pulang
    setFormData((prev) => ({
      ...prev,
      disposition_type: recommendedOutcome,
      discharge_status: recommendedOutcome,
    }));
    setDischargeDrawerOpen(true);
  };

  const handleSubmit = async () => {
    if (useExternalData) {
      onSave?.(formData as any);
      setDischargeDrawerOpen(false);
      setAdmissionDrawerOpen(false);
      return;
    }

    if (pendingOrdersInfo?.has_pending_orders) {
      toast({
        title: "Tidak dapat memproses",
        description: "Masih ada order yang belum selesai. Selesaikan semua order terlebih dahulu.",
        variant: "destructive",
      });
      return;
    }

    setSaving(true);
    try {
      const ensureAdmissionRequestIfNeeded = async () => {
        const existingRes = await admissionRequestApi.getAll({
          source_visit_id: visitId,
          limit: 5,
        } as { source_visit_id?: number; limit?: number });
        const activeExisting = (existingRes.data?.data || []).find(
          (item) => item.status === "pending" || item.status === "approved"
        );
        if (activeExisting) {
          return activeExisting.request_number;
        }
        const admissionResponse = await admissionRequestApi.create({
          source_visit_id: visitId,
          admission_type: formData.admission_type || "elektif",
          admission_reason:
            formData.admission_reason ||
            (formData.disposition_type === "rawat_inap"
              ? "Lanjut Rawat Inap"
              : `Tindak Lanjut Rawat Inap (${formData.disposition_type.toUpperCase()})`),
          priority: formData.admission_priority,
          preferred_class: formData.preferred_class,
          special_notes: spriResult
            ? `${formData.special_notes ? `${formData.special_notes}\n` : ""}SPRI: ${spriResult.noSPRI}`
            : formData.special_notes,
          suggested_bed_id: (formData as any).suggested_bed_id,
        });
        return admissionResponse.data.data.request_number;
      };

      const ensureLocalSPRIIfNeeded = async () => {
        if (spriResult) return;
        try {
          const spriRes = await vclaimApi.createLocalSPRI({
            no_kartu: patientData?.no_bpjs || patientData?.nik || patientData?.no_rm || "UMUM",
            nama: patientData?.nama_lengkap || "",
            kelamin: patientData?.jenis_kelamin || "",
            tgl_lahir: patientData?.tanggal_lahir ? String(patientData.tanggal_lahir).split("T")[0] : "",
            kode_dokter: "-",
            nama_dokter: "",
            poli_kontrol: "-",
            nama_poli: "Rawat Inap",
            tgl_rencana_kontrol: new Date().toISOString().split("T")[0],
            nama_diagnosa: formData.admission_reason || "Indikasi Rawat Inap",
            visit_id: visitId,
          });
          const createdSpri = spriRes.data?.data;
          if (createdSpri) {
            setSpriResult({
              id: createdSpri.id,
              noSPRI: createdSpri.no_spri,
              tglRencanaKontrol: createdSpri.tgl_rencana_kontrol,
              kodeDokter: createdSpri.kode_dokter,
              namaDokter: createdSpri.nama_dokter,
              namaPoli: createdSpri.nama_poli,
              namaDiagnosa: createdSpri.nama_diagnosa || "",
              noKartu: createdSpri.no_kartu,
              nama: createdSpri.nama,
              kelamin: createdSpri.kelamin,
              tglLahir: createdSpri.tgl_lahir,
            });
          }
        } catch {
          // non-fatal if local SPRI creation fails
        }
      };

      if (formData.disposition_type === "rawat_inap" && !dischargeDrawerOpen) {
        let admissionMsg = "";
        try {
          const reqNo = await ensureAdmissionRequestIfNeeded();
          if (reqNo) admissionMsg = ` (${reqNo})`;
        } catch (err) {
          if (formData.admission_reason || (formData as any).suggested_bed_id) {
            throw err;
          }
        }
        await ensureLocalSPRIIfNeeded();

        const payload = {
          disposition_type: formData.disposition_type,
          disposition_note: formData.disposition_note,
          admission_type: formData.admission_type,
          admission_reason: formData.admission_reason,
          create_admission: false,
          create_follow_up: false,
        };

        const response = await medicalRecordsApi.saveDisposition(visitId, payload);

        toast({
          title: "Berhasil",
          description: `Status lanjut rawat inap berhasil disimpan${admissionMsg}.`,
        });

        window.dispatchEvent(new CustomEvent("refresh-print-options"));
        window.dispatchEvent(new CustomEvent("refresh-final-visit"));

        setAdmissionDrawerOpen(false);
        setLoadedDispositionData(response.data);
        onSave?.(response.data);
        return;
      }

      let dischargeAdmissionMsg = "";
      if (formData.disposition_type === "rawat_inap" || formData.discharge_status === "rawat_inap") {
        try {
          const reqNo = await ensureAdmissionRequestIfNeeded();
          if (reqNo) dischargeAdmissionMsg = ` • Permintaan Rawat Inap ${reqNo}`;
        } catch {
          // ignore if admission request creation not needed/blocked
        }
        await ensureLocalSPRIIfNeeded();
      }

      const isKontrolOutcome =
        formData.disposition_type === "kontrol" || formData.discharge_status === "kontrol";
      const isRujukOutcome =
        formData.disposition_type === "rujuk" || formData.discharge_status === "rujuk";

      if (isKontrolOutcome && !hasActiveKontrol && (!formData.follow_up_date || !formData.follow_up_room_id)) {
        toast({
          title: "Data Kontrol Belum Lengkap",
          description: "Isi Tanggal Kontrol dan Poli Tujuan Kontrol agar pendaftaran dan antrean kontrol terbuat.",
          variant: "destructive",
        });
        setSaving(false);
        return;
      }

      const shouldCreateFollowUp =
        isKontrolOutcome && (Boolean(formData.follow_up_date && formData.follow_up_room_id) || hasActiveKontrol);

      const payload: Record<string, unknown> = {
        disposition_type: formData.disposition_type,
        disposition_note: formData.disposition_note,
        discharge_status: formData.discharge_status,
        discharge_condition: formData.discharge_condition,
        discharge_instruction: formData.discharge_instruction,
        discharge_medication: formData.discharge_medication,
        create_admission: false,
        create_follow_up: shouldCreateFollowUp,
      };

      if (isKontrolOutcome) {
        if (formData.follow_up_date) payload.follow_up_date = formData.follow_up_date;
        if (formData.follow_up_room_id) payload.follow_up_room_id = formData.follow_up_room_id;
        if (formData.follow_up_doctor_id) payload.follow_up_doctor_id = formData.follow_up_doctor_id;
        if (formData.follow_up_instruction) payload.follow_up_instruction = formData.follow_up_instruction;
      }

      if (isRujukOutcome) {
        if (formData.referral_facility) payload.referral_facility = formData.referral_facility;
        if (formData.referral_specialist) payload.referral_specialist = formData.referral_specialist;
        if (formData.referral_urgency) payload.referral_urgency = formData.referral_urgency;
        if (formData.referral_reason) payload.referral_reason = formData.referral_reason;
        if (formData.referral_notes) payload.referral_notes = formData.referral_notes;
      }

      const response = await medicalRecordsApi.saveDisposition(visitId, payload as any);

      toast({
        title: "Berhasil",
        description: `Status pemulangan pasien berhasil disimpan${dischargeAdmissionMsg}`,
      });

      window.dispatchEvent(new CustomEvent("refresh-print-options"));
      window.dispatchEvent(new CustomEvent("refresh-final-visit"));

      setDischargeDrawerOpen(false);
      setLoadedDispositionData(response.data);
      onSave?.(response.data);
    } catch (err) {
      const errorMessage =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        "Gagal menyimpan disposisi";
      toast({
        title: "Gagal",
        description: errorMessage,
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="-mx-4 sm:-mx-5 -my-4 sm:-my-5 p-6 sm:p-8 flex items-center justify-center min-h-[220px]">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <>
      <div className="-mx-4 sm:-mx-5 -my-4 sm:-my-5 divide-y divide-neutral-200 dark:divide-neutral-800 border-b border-neutral-200 dark:border-neutral-800">
        {/* Header Strip */}
        <div className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
          <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
              Pasien Pulang &amp; Kondisi Pemulangan
            </h3>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Pilih status pemulangan pasien (<strong>Pulang</strong>, <strong>Lanjut Rawat Inap</strong>, atau <strong>APS</strong>). Opsi tindak lanjut (Pulang / Kontrol / Rujuk / Rawat Inap) dan kondisi keluar dipilih di dalam formulir.
            </p>
          </div>
          {!useExternalData && (
            <span
              className={cn(
                "border px-2.5 py-1 text-[11px] font-mono",
                isDisabled
                  ? "border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300"
                  : "border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 text-muted-foreground"
              )}
            >
              {isDisabled ? "Sudah Dipulangkan" : `${dispositionOptions.length} kondisi pulang`}
            </span>
          )}
        </div>

        {/* Pending Orders Warning */}
        {!useExternalData && pendingOrdersInfo?.has_pending_orders && (
          <div className="p-4 sm:p-5">
            <div className="border-l-4 border-destructive bg-destructive/5 border border-destructive/30 px-4 py-3 space-y-2 text-xs">
              <div className="flex items-center gap-2 font-semibold text-destructive">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>Perhatian: Ada Order yang Belum Selesai</span>
              </div>
              <ul className="list-disc list-inside space-y-0.5 text-destructive/90 pl-1">
                {pendingOrdersInfo.pending_medicine_orders > 0 && (
                  <li>{pendingOrdersInfo.pending_medicine_orders} order obat belum diserahkan</li>
                )}
                {pendingOrdersInfo.pending_procedure_orders > 0 && (
                  <li>{pendingOrdersInfo.pending_procedure_orders} order tindakan belum selesai</li>
                )}
                {pendingOrdersInfo.pending_pharmacy_visits > 0 && (
                  <li>{pendingOrdersInfo.pending_pharmacy_visits} kunjungan farmasi belum selesai</li>
                )}
              </ul>
              <p className="text-[11px] text-destructive/80">
                Pasien tidak dapat dipulangkan sampai semua order diselesaikan atau dibatalkan.
              </p>
            </div>
          </div>
        )}

        {/* Saved Disposition Summary */}
        {!useExternalData && isDisabled && (
          <div className="p-4 sm:p-5 space-y-4">
            <div className="border-l-4 border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 px-4 py-3 flex items-center gap-2 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>Pasien Sudah Dipulangkan</span>
            </div>

            <div className="border border-neutral-200 dark:border-neutral-800 divide-y divide-neutral-200 dark:divide-neutral-800">
              <div className="p-3.5 sm:p-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <span className="text-[11px] font-medium text-muted-foreground">Status Pemulangan</span>
                  <p className="text-xs font-semibold text-foreground mt-0.5">
                    {dispositionLabels[formData.disposition_type] ||
                      dispositionOptions.find((o) => o.value === formData.disposition_type)?.label ||
                      formData.disposition_type ||
                      "-"}
                  </p>
                </div>
                {formData.discharge_status && (
                  <div>
                    <span className="text-[11px] font-medium text-muted-foreground">Tindak Lanjut Pulang</span>
                    <p className="text-xs font-semibold text-foreground mt-0.5">
                      {dispositionLabels[formData.discharge_status] || formData.discharge_status}
                    </p>
                  </div>
                )}
                {formData.discharge_condition && (
                  <div>
                    <span className="text-[11px] font-medium text-muted-foreground">Kondisi Klinis Saat Pulang</span>
                    <p className="text-xs font-semibold text-foreground mt-0.5">
                      {dischargeConditionOptions.find((c) => c.value === formData.discharge_condition)?.label ||
                        formData.discharge_condition}
                    </p>
                  </div>
                )}
              </div>

              {formData.disposition_note && (
                <div className="p-3.5 sm:p-4">
                  <span className="text-[11px] font-medium text-muted-foreground">Catatan Pemulangan</span>
                  <p className="text-xs text-foreground mt-0.5 leading-relaxed">{formData.disposition_note}</p>
                </div>
              )}

              {formData.discharge_instruction && (
                <div className="p-3.5 sm:p-4">
                  <span className="text-[11px] font-medium text-muted-foreground">Instruksi Pasien</span>
                  <p className="text-xs text-foreground mt-0.5 leading-relaxed whitespace-pre-line">
                    {formData.discharge_instruction}
                  </p>
                </div>
              )}

              {formData.discharge_medication && (
                <div className="p-3.5 sm:p-4">
                  <span className="text-[11px] font-medium text-muted-foreground">Obat Pulang</span>
                  <p className="text-xs text-foreground mt-0.5 leading-relaxed whitespace-pre-line">
                    {formData.discharge_medication}
                  </p>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <p className="text-[11px] text-muted-foreground">
                Membatalkan disposisi akan mengaktifkan kembali kunjungan ini tanpa menghapus SPRI / SKDP / Rujuk di tab RM.
              </p>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {(formData.disposition_type === "kontrol" || formData.discharge_status === "kontrol") &&
                  loadedDispositionData?.follow_up_registration_id && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => printApi.suratKontrolSimrs(loadedDispositionData.follow_up_registration_id!)}
                      className="h-8 rounded-none text-xs gap-1.5"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      Cetak Surat Kontrol
                    </Button>
                  )}
                {(formData.disposition_type === "rujuk" || formData.discharge_status === "rujuk") && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => printApi.referralLetter(visitId)}
                    className="h-8 rounded-none text-xs gap-1.5"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Cetak Surat Rujukan
                  </Button>
                )}
                {(formData.disposition_type === "rawat_inap" || formData.discharge_status === "rawat_inap") &&
                  spriResult?.id && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => printApi.spri(spriResult.id!)}
                      className="h-8 rounded-none text-xs gap-1.5"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      Cetak SPRI
                    </Button>
                  )}
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={() => setShowCancelDialog(true)}
                  className="h-8 rounded-none text-xs gap-1.5 shrink-0"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  Batalkan Disposisi
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Disposition Type Selection */}
        {!isDisabled && (
          <div className="p-4 sm:p-5 space-y-3">
            <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
              Pilih Kondisi Pulang Pasien
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {dispositionOptions.map((option) => {
                const isBlockedByPending = pendingOrdersInfo?.has_pending_orders;
                const isSelected = formData.disposition_type === option.value;

                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => handleDispositionSelect(option.value)}
                    disabled={isDisabled || isBlockedByPending || readOnly}
                    className={cn(
                      "p-4 rounded-none border text-left transition-all flex flex-col gap-2 group",
                      isSelected
                        ? "border-neutral-900 dark:border-neutral-100 bg-neutral-900/[0.04] dark:bg-white/[0.06] ring-1 ring-neutral-900 dark:ring-neutral-100"
                        : isDisabled || isBlockedByPending
                        ? "border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-900/30 opacity-50 cursor-not-allowed"
                        : "border-neutral-200 dark:border-neutral-800 hover:border-neutral-900 dark:hover:border-neutral-100 hover:bg-neutral-50/70 dark:hover:bg-neutral-900/40"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2 text-neutral-900 dark:text-neutral-100">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={cn(
                            "transition-colors",
                            isSelected
                              ? "text-neutral-900 dark:text-neutral-100"
                              : "text-muted-foreground group-hover:text-neutral-900 dark:group-hover:text-neutral-100"
                          )}
                        >
                          {option.icon}
                        </span>
                        <span className="text-xs font-bold uppercase tracking-wider truncate">
                          {option.label}
                        </span>
                      </div>
                      <ArrowRight
                        className={cn(
                          "h-3.5 w-3.5 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity shrink-0",
                          isSelected && "opacity-100 text-neutral-900 dark:text-neutral-100"
                        )}
                      />
                    </div>
                    <p className="text-[11px] text-muted-foreground leading-relaxed">{option.description}</p>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Discharge Drawer (Pulang / Kontrol / Rujuk / APS) */}
      <DischargeDrawer
        open={dischargeDrawerOpen}
        onOpenChange={setDischargeDrawerOpen}
        formData={formData}
        onFormChange={handleChange}
        onSubmit={handleSubmit}
        saving={saving}
        isDisabled={isDisabled || readOnly}
        patientData={patientData}
        dischargeConditionOptions={dischargeConditionOptions}
        detectedFollowUp={detectedFollowUpBanner}
      />

      {/* Admission Drawer (Lanjut Rawat Inap) */}
      <AdmissionDrawer
        open={admissionDrawerOpen}
        onOpenChange={setAdmissionDrawerOpen}
        formData={formData}
        onFormChange={handleChange}
        onSubmit={handleSubmit}
        saving={saving}
        isDisabled={isDisabled || readOnly}
        patientData={patientData}
        spriResult={spriResult}
      />

      {/* Cancel Disposition Dialog */}
      {!useExternalData && (
        <Dialog open={showCancelDialog} onOpenChange={setShowCancelDialog}>
          <DialogContent className="sm:max-w-[520px] p-0 gap-0 rounded-none overflow-hidden">
            <DialogHeader className="px-5 py-4 border-b border-neutral-200 dark:border-neutral-800 space-y-1">
              <DialogTitle className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-destructive">
                <Trash2 className="h-4 w-4" />
                Batalkan Disposisi
              </DialogTitle>
              <DialogDescription className="text-xs">
                Apakah Anda yakin ingin membatalkan status pemulangan pasien ini?
              </DialogDescription>
            </DialogHeader>

            <div className="p-5 space-y-3">
              <div className="border-l-4 border-destructive bg-destructive/5 border border-destructive/30 px-4 py-3 text-xs space-y-2">
                <div className="flex items-center gap-2 font-semibold text-destructive">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>Peringatan</span>
                </div>
                <p className="text-destructive/90">Tindakan ini akan:</p>
                <ul className="list-disc list-inside space-y-1 text-destructive/90">
                  {(loadedDispositionData?.disposition_type || formData.disposition_type) === "rawat_inap" && (
                    <li>Membatalkan permintaan rawat inap (jika masih pending)</li>
                  )}
                  <li>Mengaktifkan kembali status kunjungan pasien</li>
                </ul>
              </div>

              <p className="text-[11px] text-muted-foreground leading-relaxed">
                <strong>Catatan:</strong> Surat SPRI, SKDP / Kontrol, dan Rujukan yang sudah diterbitkan di tab{" "}
                <strong>SPRI / SKDP / Rujuk</strong> tidak akan ikut terhapus.
              </p>
            </div>

            <DialogFooter className="px-5 py-3 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-900/30 flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowCancelDialog(false)}
                disabled={canceling}
                className="h-8 rounded-none text-xs"
              >
                Batal
              </Button>
              <Button
                type="button"
                variant="destructive"
                onClick={handleCancelDisposition}
                disabled={canceling}
                className="h-8 rounded-none text-xs gap-1.5"
              >
                {canceling ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Membatalkan...
                  </>
                ) : (
                  <>
                    <XCircle className="h-3.5 w-3.5" />
                    Ya, Batalkan
                  </>
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
