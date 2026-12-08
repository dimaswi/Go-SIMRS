import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Combobox } from "@/components/ui/combobox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Loader2,
  Hospital,
  Calendar,
  Send,
  Printer,
  PenTool,
  CheckCircle2,
  Search,
  Plus,
  Save,
  Trash2,
  Pencil,
  XCircle,
  ArrowRight,
  Ban,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { medicalRecordsApi, type Disposition } from "@/lib/api/medical-records";
import { visitsApi } from "@/lib/api/visits";
import { registrationApi } from "@/lib/api/queue";
import { roomsApi, schedulesApi, type Room } from "@/lib/api/rooms";
import { ppkApi } from "@/lib/api/ppk";
import { icd10Api } from "@/lib/api/icd";
import { DOCUMENT_TYPES, printApi } from "@/lib/api";
import {
  vclaimApi,
  type SEPLocal,
  type SPRILocal,
  type SuratKontrolLocal,
  type VClaimReferralLocal,
  type VClaimSPRIResponse,
  type SuratKontrolResponse,
} from "@/lib/api/vclaim";
import { BPJSControlSection } from "./bpjs-control-section";
import { CheckInQRCode } from "@/components/qrcode/checkin-qrcode";
import { SearchModal } from "@/components/sep/search-modal";
import { SignOnBehalfDialog } from "@/components/signature/sign-on-behalf-dialog";
import { emitMedicalRecordTabIndicator, emitMedicalRecordTabSaved } from "./tab-indicator";

type LetterSectionType = "spri" | "skdp" | "rujuk";
type ReferralMode = "manual" | "bpjs_v1" | "bpjs_v2" | "bpjs_khusus";
type SPRIMode = "bpjs" | "local";
type SKDPMode = "bpjs_v1" | "bpjs_v2" | "local_skdp" | "simrs_schedule";

interface AvailableDoctor {
  employee_id: number;
  employee_name: string;
  start_time: string;
  end_time: string;
  max_patients: number;
}

interface FollowUpLettersFormProps {
  visitId: number;
  isEmergency?: boolean;
  isInpatient?: boolean;
  readOnly?: boolean;
  onUpdate?: () => void;
}

export function FollowUpLettersForm({
  visitId,
  isEmergency = false,
  isInpatient = false,
  readOnly = false,
  onUpdate,
}: FollowUpLettersFormProps) {
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [visitServiceType, setVisitServiceType] = useState<string>("");
  const [activeSection, setActiveSection] = useState<LetterSectionType>(
    isInpatient ? "skdp" : "spri"
  );
  const [spriMode, setSpriMode] = useState<SPRIMode>("bpjs");
  const [skdpMode, setSkdpMode] = useState<SKDPMode>("bpjs_v1");

  // Patient, SEP, and existing records
  const [patientData, setPatientData] = useState<any>(null);
  const [registrationId, setRegistrationId] = useState<number | undefined>();
  const [activeSEP, setActiveSEP] = useState<SEPLocal | null>(null);
  const [disposition, setDisposition] = useState<Disposition | null>(null);
  const [spriDoc, setSpriDoc] = useState<SPRILocal | null>(null);
  const [suratKontrolDoc, setSuratKontrolDoc] = useState<SuratKontrolLocal | null>(null);
  const [bpjsReferral, setBpjsReferral] = useState<VClaimReferralLocal | null>(null);
  const [followUpRegInfo, setFollowUpRegInfo] = useState<{
    id: number;
    registration_number: string;
    scheduled_date: string;
    room_name?: string;
    doctor_name?: string;
    queue_number?: string;
  } | null>(null);

  // SIMRS Follow-up form state
  const [followUpRooms, setFollowUpRooms] = useState<Room[]>([]);
  const [followUpDate, setFollowUpDate] = useState<string>(
    new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split("T")[0]
  );
  const [followUpRoomId, setFollowUpRoomId] = useState<number | undefined>();
  const [followUpDoctorId, setFollowUpDoctorId] = useState<number | undefined>();
  const [followUpInstruction, setFollowUpInstruction] = useState("");
  const [availableDoctors, setAvailableDoctors] = useState<AvailableDoctor[]>([]);
  const [loadingDoctors, setLoadingDoctors] = useState(false);
  const [savingFollowUp, setSavingFollowUp] = useState(false);
  const [cancelingFollowUp, setCancelingFollowUp] = useState(false);

  // Referral form state
  const [referralMode, setReferralMode] = useState<ReferralMode>("manual");
  const [referralForm, setReferralForm] = useState({
    referral_facility: "",
    referral_address: "",
    referral_phone: "",
    referral_specialist: "",
    referral_reason: "",
    referral_urgency: "elektif",
    referral_diagnosis: "",
    referral_therapy: "",
    referral_lab_result: "",
    referral_notes: "",
    referral_no_sep: "",
    referral_no_rujukan: "",
    referral_tgl_rujukan: new Date().toISOString().split("T")[0],
    referral_tgl_rencana_kunjungan: new Date().toISOString().split("T")[0],
    referral_faskes: "2",
    referral_ppk_code: "",
    referral_jns_pelayanan: "2",
    referral_tipe_rujukan: "0",
    referral_poli_code: "",
    referral_diag_code: "",
    referral_khusus_id: "",
    referral_khusus_diagnosa_codes: "",
    referral_khusus_procedure_codes: "",
  });
  const [selectedPoliNama, setSelectedPoliNama] = useState("");
  const [selectedDiagnosaNama, setSelectedDiagnosaNama] = useState("");
  const [savingReferral, setSavingReferral] = useState(false);
  const [bpjsSubmitting, setBpjsSubmitting] = useState(false);
  const [deletingManualReferral, setDeletingManualReferral] = useState(false);
  const [isEditingReferral, setIsEditingReferral] = useState(false);

  // Search/create modals for referral
  const [diagnosaModalOpen, setDiagnosaModalOpen] = useState(false);
  const [poliModalOpen, setPoliModalOpen] = useState(false);
  const [ppkSearchModalOpen, setPpkSearchModalOpen] = useState(false);
  const [ppkDialogOpen, setPpkDialogOpen] = useState(false);
  const [ppkSaving, setPpkSaving] = useState(false);
  const [ppkForm, setPpkForm] = useState({ kode_bpjs: "", nama: "", alamat: "", telepon: "" });

  // Signature modal state
  const [showSignDialog, setShowSignDialog] = useState(false);
  const [signDoc, setSignDoc] = useState<{ type: string; id: number; title: string } | null>(null);
  const [printingDoc, setPrintingDoc] = useState<"spri" | "skdp" | "skdp_simrs" | "rujuk" | null>(null);

  const handlePrintDoc = async (
    type: "spri" | "skdp" | "skdp_simrs" | "rujuk",
    fn: () => Promise<unknown>
  ) => {
    setPrintingDoc(type);
    try {
      await fn();
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Gagal Mencetak",
        description: err?.response?.data?.error || "Gagal memuat cetakan PDF",
      });
    } finally {
      setPrintingDoc(null);
    }
  };

  // Service-type availability rules:
  // - UGD (gawat_darurat): Surat Kontrol disabled
  // - Rawat Inap (rawat_inap): SPRI disabled
  // - Rawat Jalan (rawat_jalan): All enabled
  const resolvedIsUGD = isEmergency || visitServiceType === "gawat_darurat";
  const resolvedIsInpatient = isInpatient || visitServiceType === "rawat_inap";
  const spriDisabled = resolvedIsInpatient;
  const skdpDisabled = resolvedIsUGD;

  useEffect(() => {
    if (activeSection === "spri" && spriDisabled) {
      setActiveSection("skdp");
    } else if (activeSection === "skdp" && skdpDisabled) {
      setActiveSection("spri");
    }
  }, [activeSection, spriDisabled, skdpDisabled]);

  const updateIndicators = (
    spri: SPRILocal | null,
    sk: SuratKontrolLocal | null,
    disp: Disposition | null,
    refBpjs: VClaimReferralLocal | null
  ) => {
    const hasSPRI = Boolean(spri && spri.status !== "cancelled");
    const hasSKDP = Boolean((sk && sk.status !== "cancelled") || disp?.follow_up_registration_id);
    const hasRujuk = Boolean(
      (refBpjs && refBpjs.status !== "cancelled") ||
      disp?.referral_facility ||
      disp?.referral_reason
    );
    const activeCount = (hasSPRI ? 1 : 0) + (hasSKDP ? 1 : 0) + (hasRujuk ? 1 : 0);
    emitMedicalRecordTabIndicator("followup-letters", String(activeCount));
    emitMedicalRecordTabSaved("followup-letters", activeCount > 0);
  };

  const loadAllData = async () => {
    setLoading(true);
    try {
      const [visitRes, dispRes, roomsRes] = await Promise.all([
        visitsApi.getById(visitId),
        medicalRecordsApi.getDisposition(visitId).catch(() => ({ data: null as any })),
        roomsApi.getAll({ limit: 1000, is_active: "true" }).catch(() => ({ data: { data: [] } })),
      ]);

      const visit = visitRes.data;
      const serviceType =
        visit?.room?.service_type ||
        (visit?.visit_type === "inpatient"
          ? "rawat_inap"
          : visit?.visit_type === "emergency"
            ? "gawat_darurat"
            : "");
      setVisitServiceType(serviceType);

      const regId = visit?.registration_id || visit?.registration?.id;
      setRegistrationId(regId);
      setPatientData(visit?.registration?.patient || null);
      const allRooms = roomsRes.data?.data || [];
      setFollowUpRooms(
        allRooms.filter(
          (r) =>
            (r.room_type?.toLowerCase().includes("poli") || r.service_type === "rawat_jalan") &&
            r.is_active
        )
      );

      const disp: Disposition | null = dispRes?.data?.id ? dispRes.data : null;
      setDisposition(disp);

      if (disp) {
        if (disp.follow_up_date) {
          setFollowUpDate(String(disp.follow_up_date).split("T")[0]);
        }
        if (disp.follow_up_room_id) {
          setFollowUpRoomId(disp.follow_up_room_id);
        } else if (visit?.room_id && visit?.room?.service_type === "rawat_jalan") {
          setFollowUpRoomId(visit.room_id);
        }
        setFollowUpInstruction(disp.follow_up_instruction || "");

        if (disp.follow_up_registration_id) {
          try {
            const regRes = await registrationApi.getById(disp.follow_up_registration_id);
            const r = regRes.data?.data;
            if (r && r.status !== "cancelled") {
              setFollowUpRegInfo({
                id: r.id || r.ID || disp.follow_up_registration_id!,
                registration_number: r.registration_number,
                scheduled_date:
                  r.scheduled_date?.split("T")[0] || disp.follow_up_date?.split("T")[0] || "",
                room_name: r.destination_room?.name || disp.follow_up_room?.name,
                doctor_name: r.doctor?.nama_lengkap,
                queue_number: r.visit?.room_queue?.queue_number,
              });
            } else {
              setFollowUpRegInfo(null);
            }
          } catch {
            setFollowUpRegInfo(null);
          }
        } else {
          setFollowUpRegInfo(null);
        }

        setReferralForm((prev) => ({
          ...prev,
          referral_facility: disp.referral_facility || prev.referral_facility,
          referral_address: disp.referral_address || prev.referral_address,
          referral_phone: disp.referral_phone || prev.referral_phone,
          referral_specialist: disp.referral_specialist || prev.referral_specialist,
          referral_reason: disp.referral_reason || prev.referral_reason,
          referral_urgency: disp.referral_urgency || prev.referral_urgency || "elektif",
          referral_diagnosis: disp.referral_diagnosis || prev.referral_diagnosis,
          referral_therapy: disp.referral_therapy || prev.referral_therapy,
          referral_lab_result: disp.referral_lab_result || prev.referral_lab_result,
          referral_notes: disp.referral_notes || prev.referral_notes,
        }));
      } else {
        setFollowUpRegInfo(null);
        if (visit?.room_id && visit?.room?.service_type === "rawat_jalan") {
          setFollowUpRoomId(visit.room_id);
        }
      }

      // Active SEP
      let sepLocal: SEPLocal | null = null;
      try {
        const sepRes = await vclaimApi.getSEPByVisit(visitId);
        if (sepRes.data?.data) sepLocal = sepRes.data.data;
      } catch {
        if (regId) {
          try {
            const sepRegRes = await vclaimApi.getSEPByRegistration(regId);
            if (sepRegRes.data?.data) sepLocal = sepRegRes.data.data;
          } catch {
            sepLocal = null;
          }
        }
      }
      setActiveSEP(sepLocal);
      if (sepLocal?.no_sep) {
        setReferralForm((prev) => ({
          ...prev,
          referral_no_sep: prev.referral_no_sep || sepLocal?.no_sep || "",
        }));
      } else {
        setSpriMode((prev) => (visit?.registration?.patient?.no_bpjs ? prev : "local"));
        setSkdpMode((prev) => (prev === "bpjs_v1" ? "local_skdp" : prev));
      }

      // SPRI
      let loadedSpri: SPRILocal | null = null;
      try {
        const spriRes = await vclaimApi.getSPRIByVisit(visitId);
        if (spriRes.data?.data) loadedSpri = spriRes.data.data;
      } catch {
        if (regId) {
          try {
            const spriReg = await vclaimApi.getSPRIByRegistration(regId);
            if (spriReg.data?.data) loadedSpri = spriReg.data.data;
          } catch {
            loadedSpri = null;
          }
        }
      }
      setSpriDoc(loadedSpri);
      if (loadedSpri) {
        setSpriMode(loadedSpri.is_bpjs ? "bpjs" : "local");
      }

      // Surat Kontrol BPJS
      let loadedSK: SuratKontrolLocal | null = null;
      try {
        const skRes = await vclaimApi.getSuratKontrolByVisit(visitId);
        if (skRes.data?.data) loadedSK = skRes.data.data;
      } catch {
        if (regId) {
          try {
            const skReg = await vclaimApi.getSuratKontrolByRegistration(regId);
            if (skReg.data?.data) loadedSK = skReg.data.data;
          } catch {
            loadedSK = null;
          }
        }
      }
      setSuratKontrolDoc(loadedSK);
      if (loadedSK) {
        const isLocalSK =
          loadedSK.source_type === "simrs" ||
          loadedSK.no_surat_kontrol?.includes("LOCAL") ||
          loadedSK.no_surat_kontrol?.startsWith("SK-");
        setSkdpMode(isLocalSK ? "local_skdp" : loadedSK.is_prb ? "bpjs_v2" : "bpjs_v1");
      } else if (disp?.follow_up_registration_id) {
        setSkdpMode("simrs_schedule");
      }

      // BPJS Rujukan
      let loadedRef: VClaimReferralLocal | null = null;
      try {
        const refRes = await vclaimApi.getRujukanByVisit(visitId);
        const ref = refRes.data?.data;
        if (ref && ref.status !== "cancelled") {
          loadedRef = ref;
          setReferralForm((prev) => ({
            ...prev,
            referral_no_rujukan: ref.no_rujukan || "",
            referral_no_sep: ref.no_sep || prev.referral_no_sep || "",
            referral_tgl_rujukan: ref.tgl_rujukan || prev.referral_tgl_rujukan,
            referral_tgl_rencana_kunjungan:
              ref.tgl_rencana_kunjungan || prev.referral_tgl_rencana_kunjungan,
            referral_ppk_code: ref.ppk_dirujuk || "",
            referral_facility: disp?.referral_facility || ref.nama_ppk_dirujuk || ref.ppk_dirujuk || "",
            referral_jns_pelayanan: ref.jns_pelayanan || "2",
            referral_tipe_rujukan: ref.tipe_rujukan || "0",
            referral_poli_code: ref.poli_rujukan || "",
            referral_diag_code: ref.diag_rujukan || "",
            referral_reason: disp?.referral_reason || ref.catatan || "",
            referral_khusus_id: ref.khusus_id_rujukan || "",
            referral_khusus_diagnosa_codes: ref.khusus_diagnosa_codes || "",
            referral_khusus_procedure_codes: ref.khusus_procedure_codes || "",
          }));
          setSelectedPoliNama(ref.poli_rujukan_nama || "");
          setSelectedDiagnosaNama(ref.diag_rujukan_nama || "");
          if (ref.version === "v1") setReferralMode("bpjs_v1");
          else if (ref.version === "v2") setReferralMode("bpjs_v2");
        }
      } catch {
        loadedRef = null;
      }
      setBpjsReferral(loadedRef);
      setIsEditingReferral(false);
      if (loadedRef) {
        if (loadedRef.version === "v1") setReferralMode("bpjs_v1");
        else if (loadedRef.version === "v2") setReferralMode("bpjs_v2");
      } else if (disp?.referral_facility || disp?.referral_reason) {
        setReferralMode("manual");
      } else if (sepLocal?.no_sep) {
        setReferralMode((prev) => (prev === "manual" ? "bpjs_v2" : prev));
      }

      updateIndicators(loadedSpri, loadedSK, disp, loadedRef);
    } catch {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Gagal memuat data surat tindak lanjut RM",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (visitId) {
      loadAllData();
    }
  }, [visitId]);

  // Load available doctors for selected follow-up room + date
  useEffect(() => {
    const loadDoctors = async () => {
      if (!followUpRoomId || !followUpDate) {
        setAvailableDoctors([]);
        return;
      }
      setLoadingDoctors(true);
      try {
        const res = await schedulesApi.getAvailableDoctorsByDate(followUpRoomId, followUpDate);
        const doctorsForDay: AvailableDoctor[] = res.data?.data || [];
        setAvailableDoctors(doctorsForDay);
        if (doctorsForDay.length === 1 && !followUpDoctorId) {
          setFollowUpDoctorId(doctorsForDay[0].employee_id);
        }
      } catch {
        setAvailableDoctors([]);
      } finally {
        setLoadingDoctors(false);
      }
    };
    loadDoctors();
  }, [followUpRoomId, followUpDate]);

  // Save SIMRS follow-up schedule
  const handleSaveFollowUpSIMRS = async () => {
    if (!followUpDate || !followUpRoomId) {
      toast({
        variant: "destructive",
        title: "Data belum lengkap",
        description: "Tanggal kontrol dan Spesialis wajib dipilih.",
      });
      return;
    }
    setSavingFollowUp(true);
    try {
      await medicalRecordsApi.saveVisitFollowUp(visitId, {
        follow_up_date: followUpDate,
        follow_up_room_id: followUpRoomId,
        follow_up_doctor_id: followUpDoctorId,
        follow_up_instruction: followUpInstruction,
        create_follow_up: true,
      });
      toast({
        title: "Berhasil",
        description: "Jadwal kontrol SIMRS berhasil diterbitkan.",
      });
      await loadAllData();
      window.dispatchEvent(new CustomEvent("refresh-print-options"));
      onUpdate?.();
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Gagal menyimpan jadwal kontrol",
        description: err?.response?.data?.error || "Terjadi kesalahan.",
      });
    } finally {
      setSavingFollowUp(false);
    }
  };

  const [confirmAction, setConfirmAction] = useState<"cancel-followup" | "delete-manual-referral" | "delete-bpjs-referral" | null>(null);

  const handleCancelFollowUpSIMRS = () => {
    setConfirmAction("cancel-followup");
  };

  const executeCancelFollowUpSIMRS = async () => {
    setCancelingFollowUp(true);
    try {
      await medicalRecordsApi.cancelFollowUpRegistration(visitId);
      setConfirmAction(null);
      toast({
        title: "Berhasil",
        description: "Jadwal kontrol SIMRS berhasil dibatalkan.",
      });
      await loadAllData();
      window.dispatchEvent(new CustomEvent("refresh-print-options"));
      onUpdate?.();
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Gagal membatalkan jadwal kontrol",
        description: err?.response?.data?.error || "Terjadi kesalahan.",
      });
    } finally {
      setCancelingFollowUp(false);
    }
  };

  // Referral helpers
  const setRefField = (field: keyof typeof referralForm, value: string) => {
    setReferralForm((prev) => ({ ...prev, [field]: value }));
  };

  const searchReferralDiagnosa = async (keyword: string) => {
    try {
      const res = await icd10Api.search({ search: keyword, limit: 50, valid_only: true });
      return (res || []).map((item) => ({ kode: item.code, nama: item.display }));
    } catch {
      return [];
    }
  };

  const searchReferralPoliSpesialistik = async (keyword: string) => {
    if (!referralForm.referral_ppk_code || !referralForm.referral_tgl_rujukan) {
      toast({
        variant: "destructive",
        title: "Lengkapi PPK & Tanggal",
        description: "Pilih PPK dirujuk dan tanggal rujukan terlebih dahulu.",
      });
      return [];
    }
    try {
      const res = await vclaimApi.getRujukanSpesialistik(
        referralForm.referral_ppk_code,
        referralForm.referral_tgl_rujukan,
        keyword || undefined
      );
      return res.data.data || [];
    } catch {
      return [];
    }
  };

  const savePPK = async () => {
    if (!ppkForm.kode_bpjs.trim() || !ppkForm.nama.trim()) {
      toast({
        variant: "destructive",
        title: "Validasi",
        description: "Kode BPJS dan Nama PPK wajib diisi.",
      });
      return;
    }
    setPpkSaving(true);
    try {
      const res = await ppkApi.create({
        kode_bpjs: ppkForm.kode_bpjs.trim(),
        nama: ppkForm.nama.trim(),
        alamat: ppkForm.alamat.trim(),
        telepon: ppkForm.telepon.trim(),
      });
      const created = res.data.data;
      setRefField("referral_ppk_code", created.kode_bpjs);
      setRefField("referral_facility", created.nama);
      setPpkDialogOpen(false);
      setPpkForm({ kode_bpjs: "", nama: "", alamat: "", telepon: "" });
      toast({ title: "Berhasil", description: "Master PPK berhasil ditambahkan." });
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Gagal",
        description: err?.response?.data?.error || "Gagal menyimpan PPK.",
      });
    } finally {
      setPpkSaving(false);
    }
  };

  const handleSaveManualReferral = async () => {
    if (!referralForm.referral_facility.trim()) {
      toast({
        variant: "destructive",
        title: "Data belum lengkap",
        description: "Fasilitas kesehatan tujuan rujukan wajib diisi.",
      });
      return;
    }
    setSavingReferral(true);
    try {
      await medicalRecordsApi.saveVisitReferral(visitId, {
        referral_facility: referralForm.referral_facility,
        referral_address: referralForm.referral_address,
        referral_phone: referralForm.referral_phone,
        referral_specialist: referralForm.referral_specialist,
        referral_reason: referralForm.referral_reason,
        referral_urgency: referralForm.referral_urgency,
        referral_diagnosis: referralForm.referral_diagnosis,
        referral_therapy: referralForm.referral_therapy,
        referral_lab_result: referralForm.referral_lab_result,
        referral_notes: referralForm.referral_notes,
      });
      toast({
        title: "Berhasil",
        description: "Data surat rujukan berhasil disimpan.",
      });
      setIsEditingReferral(false);
      await loadAllData();
      window.dispatchEvent(new CustomEvent("refresh-print-options"));
      onUpdate?.();
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Gagal menyimpan surat rujukan",
        description: err?.response?.data?.error || "Terjadi kesalahan.",
      });
    } finally {
      setSavingReferral(false);
    }
  };

  const handleDeleteManualReferral = () => {
    setConfirmAction("delete-manual-referral");
  };

  const executeDeleteManualReferral = async () => {
    setDeletingManualReferral(true);
    try {
      await medicalRecordsApi.deleteVisitReferral(visitId);
      setConfirmAction(null);
      setReferralForm((prev) => ({
        ...prev,
        referral_facility: "",
        referral_address: "",
        referral_phone: "",
        referral_specialist: "",
        referral_reason: "",
        referral_urgency: "elektif",
        referral_diagnosis: "",
        referral_therapy: "",
        referral_lab_result: "",
        referral_notes: "",
      }));
      toast({
        title: "Berhasil",
        description: "Data surat rujukan manual berhasil dihapus.",
      });
      await loadAllData();
      window.dispatchEvent(new CustomEvent("refresh-print-options"));
      onUpdate?.();
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Gagal menghapus rujukan",
        description: err?.response?.data?.error || "Terjadi kesalahan.",
      });
    } finally {
      setDeletingManualReferral(false);
    }
  };

  const createOrUpdateBPJSReferral = async () => {
    const noSEP = referralForm.referral_no_sep || activeSEP?.no_sep || "";
    if (!noSEP) {
      toast({ variant: "destructive", title: "Data tidak lengkap", description: "Nomor SEP wajib diisi." });
      return;
    }
    if (!referralForm.referral_ppk_code) {
      toast({ variant: "destructive", title: "Data tidak lengkap", description: "PPK dirujuk wajib dipilih." });
      return;
    }
    if (!referralForm.referral_diag_code) {
      toast({ variant: "destructive", title: "Data tidak lengkap", description: "Kode diagnosis rujukan wajib diisi." });
      return;
    }
    if (!referralForm.referral_tgl_rujukan) {
      toast({ variant: "destructive", title: "Data tidak lengkap", description: "Tanggal rujukan wajib diisi." });
      return;
    }
    if (referralMode === "bpjs_v2" && !referralForm.referral_tgl_rencana_kunjungan) {
      toast({ variant: "destructive", title: "Data tidak lengkap", description: "Tanggal rencana kunjungan wajib diisi untuk V2." });
      return;
    }

    setBpjsSubmitting(true);
    try {
      const basePayload = {
        no_sep: noSEP,
        visit_id: visitId,
        registration_id: registrationId || activeSEP?.registration_id,
        patient_id: patientData?.id,
        sep_id: activeSEP?.id,
        tgl_rujukan: referralForm.referral_tgl_rujukan,
        ppk_dirujuk: referralForm.referral_ppk_code,
        nama_ppk_dirujuk: referralForm.referral_facility || undefined,
        jns_pelayanan: referralForm.referral_jns_pelayanan || "2",
        catatan: referralForm.referral_reason || "",
        diag_rujukan: referralForm.referral_diag_code,
        diag_rujukan_nama: selectedDiagnosaNama || undefined,
        tipe_rujukan: referralForm.referral_tipe_rujukan || "0",
        poli_rujukan: referralForm.referral_tipe_rujukan === "2" ? "" : referralForm.referral_poli_code || "",
        poli_rujukan_nama: referralForm.referral_tipe_rujukan === "2" ? "" : selectedPoliNama || undefined,
      };

      let noRujukan = referralForm.referral_no_rujukan || "";
      if (referralMode === "bpjs_v1") {
        if (noRujukan) {
          await vclaimApi.updateRujukanV1(noRujukan, basePayload);
        } else {
          const res = await vclaimApi.createRujukanV1(basePayload);
          noRujukan = res.data.data?.noRujukan || "";
        }
      } else if (referralMode === "bpjs_v2") {
        const payload = {
          ...basePayload,
          tgl_rencana_kunjungan: referralForm.referral_tgl_rencana_kunjungan || "",
        };
        if (noRujukan) {
          await vclaimApi.updateRujukanV2(noRujukan, payload);
        } else {
          const res = await vclaimApi.createRujukanV2(payload);
          noRujukan = res.data.data?.noRujukan || "";
        }
      }

      if (referralForm.referral_facility || referralForm.referral_ppk_code) {
        await medicalRecordsApi
          .saveVisitReferral(visitId, {
            referral_facility: referralForm.referral_facility || referralForm.referral_ppk_code,
            referral_address: referralForm.referral_address,
            referral_phone: referralForm.referral_phone,
            referral_specialist: selectedPoliNama || referralForm.referral_specialist,
            referral_reason: referralForm.referral_reason,
            referral_urgency: referralForm.referral_urgency || "elektif",
            referral_diagnosis: selectedDiagnosaNama
              ? `${referralForm.referral_diag_code} - ${selectedDiagnosaNama}`
              : referralForm.referral_diagnosis || referralForm.referral_diag_code,
            referral_therapy: referralForm.referral_therapy,
            referral_lab_result: referralForm.referral_lab_result,
            referral_notes: referralForm.referral_notes,
          })
          .catch(() => { });
      }

      toast({
        title: "Berhasil",
        description: noRujukan ? `Rujukan BPJS ${noRujukan} berhasil disimpan.` : "Rujukan BPJS berhasil disimpan.",
      });
      setIsEditingReferral(false);
      await loadAllData();
      window.dispatchEvent(new CustomEvent("refresh-print-options"));
      onUpdate?.();
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Gagal",
        description: err?.response?.data?.error || "Gagal menyimpan rujukan BPJS.",
      });
    } finally {
      setBpjsSubmitting(false);
    }
  };

  const deleteBPJSReferral = () => {
    const targetNoRujukan = referralForm.referral_no_rujukan || bpjsReferral?.no_rujukan;
    if (!targetNoRujukan) return;
    setConfirmAction("delete-bpjs-referral");
  };

  const executeDeleteBPJSReferral = async () => {
    const targetNoRujukan = referralForm.referral_no_rujukan || bpjsReferral?.no_rujukan;
    if (!targetNoRujukan) return;
    setBpjsSubmitting(true);
    try {
      await vclaimApi.deleteRujukan(targetNoRujukan);
      if (hasSavedManualReferral) {
        await medicalRecordsApi.deleteVisitReferral(visitId).catch(() => { });
      }
      setConfirmAction(null);
      setRefField("referral_no_rujukan", "");
      setRefField("referral_khusus_id", "");
      setBpjsReferral(null);
      setIsEditingReferral(false);
      toast({ title: "Berhasil", description: "Rujukan BPJS berhasil dihapus." });
      await loadAllData();
      window.dispatchEvent(new CustomEvent("refresh-print-options"));
      onUpdate?.();
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Gagal",
        description: err?.response?.data?.error || "Gagal menghapus rujukan BPJS.",
      });
    } finally {
      setBpjsSubmitting(false);
    }
  };

  const createRujukanKhusus = async () => {
    if (!referralForm.referral_no_rujukan) {
      toast({ variant: "destructive", title: "Data tidak lengkap", description: "Nomor rujukan dasar wajib diisi." });
      return;
    }
    const diagnosaCodes = (referralForm.referral_khusus_diagnosa_codes || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const procedureCodes = (referralForm.referral_khusus_procedure_codes || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (!diagnosaCodes.length) {
      toast({ variant: "destructive", title: "Data tidak lengkap", description: "Minimal satu kode diagnosis khusus wajib diisi." });
      return;
    }
    setBpjsSubmitting(true);
    try {
      await vclaimApi.createRujukanKhusus({
        no_rujukan: referralForm.referral_no_rujukan,
        diagnosa_codes: diagnosaCodes,
        procedure_codes: procedureCodes,
      });
      toast({ title: "Berhasil", description: "Rujukan khusus BPJS berhasil dibuat." });
      setIsEditingReferral(false);
      await loadAllData();
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Gagal",
        description: err?.response?.data?.error || "Gagal membuat rujukan khusus.",
      });
    } finally {
      setBpjsSubmitting(false);
    }
  };

  const deleteRujukanKhusus = async () => {
    if (!referralForm.referral_khusus_id || !referralForm.referral_no_rujukan) return;
    setBpjsSubmitting(true);
    try {
      await vclaimApi.deleteRujukanKhusus({
        id_rujukan: referralForm.referral_khusus_id,
        no_rujukan: referralForm.referral_no_rujukan,
      });
      setRefField("referral_khusus_id", "");
      toast({ title: "Berhasil", description: "Rujukan khusus BPJS berhasil dihapus." });
      await loadAllData();
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Gagal",
        description: err?.response?.data?.error || "Gagal menghapus rujukan khusus.",
      });
    } finally {
      setBpjsSubmitting(false);
    }
  };

  const spriForControl: VClaimSPRIResponse | null = spriDoc
    ? {
      noSPRI: spriDoc.no_spri,
      tglRencanaKontrol: spriDoc.tgl_rencana_kontrol,
      namaDokter: spriDoc.nama_dokter,
      kodeDokter: spriDoc.kode_dokter,
      kodePoli: spriDoc.kode_poli,
      namaPoli: spriDoc.nama_poli,
      isBPJS: spriDoc.is_bpjs,
      noKartu: spriDoc.no_kartu,
      nama: spriDoc.nama,
      kelamin: spriDoc.kelamin,
      tglLahir: spriDoc.tgl_lahir,
      kodeDiagnosa: spriDoc.kode_diagnosa,
      namaDiagnosa: spriDoc.nama_diagnosa,
    }
    : null;

  const skForControl: SuratKontrolResponse | null = suratKontrolDoc
    ? {
      noSuratKontrol: suratKontrolDoc.no_surat_kontrol,
      tglRencanaKontrol: suratKontrolDoc.tgl_rencana_kontrol,
      namaDokter: suratKontrolDoc.nama_dokter,
      noKartu: suratKontrolDoc.no_kartu,
      nama: suratKontrolDoc.nama,
      kelamin: suratKontrolDoc.kelamin,
      tglLahir: suratKontrolDoc.tgl_lahir,
      namaDiagnosa: suratKontrolDoc.nama_diagnosa,
    }
    : null;

  const hasSavedSPRI = Boolean(spriDoc && spriDoc.status !== "cancelled");
  const hasSavedSKDP = Boolean((suratKontrolDoc && suratKontrolDoc.status !== "cancelled") || followUpRegInfo);
  const hasSavedManualReferral = Boolean(disposition?.referral_facility || disposition?.referral_reason);
  const hasSavedBPJSReferral = Boolean(bpjsReferral && bpjsReferral.status !== "cancelled");
  const canPrintReferral = hasSavedManualReferral || hasSavedBPJSReferral;
  const totalActiveCount = (hasSavedSPRI ? 1 : 0) + (hasSavedSKDP ? 1 : 0) + (canPrintReferral ? 1 : 0);

  if (loading) {
    return (
      <div className="-mx-4 sm:-mx-5 -my-4 sm:-my-5 p-6 sm:p-8 flex items-center justify-center min-h-[220px]">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const sectionCards = [
    {
      id: "spri" as const,
      title: "SPRI (Rawat Inap)",
      description: spriDisabled
        ? "Tidak tersedia untuk kunjungan Rawat Inap"
        : "Surat Perintah Rawat Inap (BPJS / Lokal)",
      icon: <Hospital className="h-4 w-4 shrink-0" />,
      disabled: spriDisabled,
      active: hasSavedSPRI,
    },
    {
      id: "skdp" as const,
      title: "SKDP / Surat Kontrol",
      description: skdpDisabled
        ? "Tidak tersedia untuk kunjungan UGD"
        : "Kontrol BPJS VClaim & Jadwal SIMRS",
      icon: <Calendar className="h-4 w-4 shrink-0" />,
      disabled: skdpDisabled,
      active: hasSavedSKDP,
    },
    {
      id: "rujuk" as const,
      title: "Surat Rujuk / Rujukan",
      description: "Rujukan Manual SIMRS & BPJS (V1 / V2 / Khusus)",
      icon: <Send className="h-4 w-4 shrink-0" />,
      disabled: false,
      active: canPrintReferral,
    },
  ];

  return (
    <>
      <div className="-mx-4 sm:-mx-5 -my-4 sm:-my-5 divide-y divide-neutral-200 dark:divide-neutral-800 border-b border-neutral-200 dark:border-neutral-800 [&_input]:rounded-none [&_textarea]:rounded-none">
        {/* Header Strip - matched with DispositionForm & SuratForm */}
        <div className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
          <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
              Penerbitan Surat SPRI, SKDP / Kontrol, &amp; Rujukan
            </h3>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Terbitkan dan kelola surat SPRI, SKDP / jadwal kontrol, maupun rujukan langsung dari rekam medis.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {readOnly && (
              <span className="border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 px-2.5 py-1 text-[11px] text-muted-foreground">
                Mode Baca · Cetak &amp; TTD Aktif
              </span>
            )}
            <span className="border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 px-2.5 py-1 text-[11px] font-mono text-muted-foreground">
              {totalActiveCount} dokumen aktif
            </span>
          </div>
        </div>

        {/* Selector Cards - crisp rectangular RM style */}
        <div className="p-4 sm:p-5 space-y-3">
          <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
            Pilih Jenis Surat / Tindak Lanjut
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {sectionCards.map((card) => {
              const isSelected = activeSection === card.id;
              return (
                <button
                  key={card.id}
                  type="button"
                  disabled={card.disabled}
                  onClick={() => !card.disabled && setActiveSection(card.id)}
                  className={cn(
                    "p-4 rounded-none border text-left transition-all flex flex-col gap-2 group",
                    card.disabled
                      ? "border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-900/30 opacity-50 cursor-not-allowed"
                      : isSelected
                        ? "border-neutral-900 dark:border-neutral-100 bg-neutral-900/[0.04] dark:bg-white/[0.06] ring-1 ring-neutral-900 dark:ring-neutral-100"
                        : "border-neutral-200 dark:border-neutral-800 hover:border-neutral-900 dark:hover:border-neutral-100 hover:bg-neutral-50/70 dark:hover:bg-neutral-900/40"
                  )}
                >
                  <div className="flex items-center justify-between gap-2 text-neutral-900 dark:text-neutral-100">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={cn(
                          "transition-colors",
                          card.disabled
                            ? "text-muted-foreground"
                            : isSelected
                              ? "text-neutral-900 dark:text-neutral-100"
                              : "text-muted-foreground group-hover:text-neutral-900 dark:group-hover:text-neutral-100"
                        )}
                      >
                        {card.icon}
                      </span>
                      <span className="text-xs font-bold uppercase tracking-wider truncate">
                        {card.title}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {card.disabled ? (
                        <Badge variant="outline" className="h-5 px-1.5 rounded-none text-[10px] gap-1 text-muted-foreground">
                          <Ban className="h-2.5 w-2.5" />
                          Nonaktif
                        </Badge>
                      ) : card.active ? (
                        <Badge variant="secondary" className="h-5 px-1.5 rounded-none font-mono text-[10px] bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                          Terbit
                        </Badge>
                      ) : (
                        <ArrowRight
                          className={cn(
                            "h-3.5 w-3.5 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity",
                            isSelected && "opacity-100 text-neutral-900 dark:text-neutral-100"
                          )}
                        />
                      )}
                    </div>
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-relaxed">
                    {card.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* ==================== SECTION 1: SPRI ==================== */}
        {activeSection === "spri" && !spriDisabled && (
          <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
            {spriDoc && spriDoc.status !== "cancelled" && (
              <div className="p-4 sm:p-5">
                <div className="border-l-4 border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                      <span className="text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                        SPRI Aktif
                      </span>
                      <Badge variant="outline" className="rounded-none font-mono text-[11px]">
                        {spriDoc.no_spri}
                      </Badge>
                      {!spriDoc.is_bpjs && (
                        <Badge variant="secondary" className="rounded-none text-[10px]">
                          Draft Lokal
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Poli: <span className="text-foreground font-medium">{spriDoc.nama_poli || spriDoc.kode_poli}</span> ·{" "}
                      Dokter: <span className="text-foreground font-medium">{spriDoc.nama_dokter}</span> ·{" "}
                      Tgl: <span className="text-foreground font-medium">{spriDoc.tgl_rencana_kontrol}</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8 rounded-none text-xs gap-1.5"
                      onClick={() => {
                        setSignDoc({
                          type: DOCUMENT_TYPES.SPRI,
                          id: spriDoc.id,
                          title: `SPRI (${spriDoc.no_spri})`,
                        });
                        setShowSignDialog(true);
                      }}
                    >
                      <PenTool className="h-3.5 w-3.5" />
                      TTD
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8 rounded-none text-xs gap-1.5"
                      disabled={printingDoc === "spri"}
                      onClick={() => handlePrintDoc("spri", () => printApi.spri(spriDoc.id))}
                    >
                      {printingDoc === "spri" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Printer className="h-3.5 w-3.5" />}
                      Cetak SPRI
                    </Button>
                  </div>
                </div>
              </div>
            )}

            <div className="p-4 sm:p-5 space-y-3">
              {!hasSavedSPRI && (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
                        Formulir SPRI
                      </h4>
                    </div>
                    <div className="w-[230px]">
                      <Combobox
                        options={[
                          { value: "bpjs", label: "SPRI BPJS (VClaim)" },
                          { value: "local", label: "SPRI Lokal (Draft SIMRS)" },
                        ]}
                        value={spriMode}
                        onValueChange={(val) => setSpriMode((val || "bpjs") as SPRIMode)}
                        placeholder="Pilih jalur SPRI..."
                        searchPlaceholder="Cari jalur..."
                        disabled={readOnly}
                        className="h-8 rounded-none text-xs"
                      />
                    </div>
                  </div>
                </div>
              )}
              <BPJSControlSection
                dispositionType="rawat_inap"
                activeSEP={activeSEP}
                patient={patientData}
                visitId={visitId}
                isDisabled={readOnly}
                defaultEnabled
                controlMode={spriMode}
                hideHeaderControls
                existingSPRI={spriForControl}
                onSPRICreated={() => {
                  loadAllData();
                  window.dispatchEvent(new CustomEvent("refresh-print-options"));
                  onUpdate?.();
                }}
                onSPRICleared={() => {
                  setSpriDoc(null);
                  loadAllData();
                  window.dispatchEvent(new CustomEvent("refresh-print-options"));
                  onUpdate?.();
                }}
              />
            </div>
          </div>
        )}

        {/* ==================== SECTION 2: SKDP / SURAT KONTROL ==================== */}
        {activeSection === "skdp" && !skdpDisabled && (
          <div className="p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 dark:border-neutral-800 pb-3">
              <div className="flex flex-wrap items-center gap-3">
                <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
                    {hasSavedSKDP ? "Surat Kontrol Aktif" : "Jenis Surat Kontrol"}
                  </h4>
                </div>
                {!hasSavedSKDP && (
                  <div className="w-[270px]">
                    <Combobox
                      options={[
                        { value: "bpjs_v1", label: "Surat Kontrol BPJS V1 (Standar)" },
                        { value: "bpjs_v2", label: "Surat Kontrol BPJS V2 (PRB)" },
                        { value: "local_skdp", label: "Surat Kontrol Lokal (SIMRS)" },
                        { value: "simrs_schedule", label: "Jadwal Kontrol SIMRS (Antrean & QR)" },
                      ]}
                      value={skdpMode}
                      onValueChange={(val) => setSkdpMode((val || "bpjs_v1") as SKDPMode)}
                      placeholder="Pilih jenis surat kontrol..."
                      searchPlaceholder="Cari jenis..."
                      disabled={readOnly}
                      className="h-8 rounded-none text-xs"
                    />
                  </div>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                {skdpMode !== "simrs_schedule" && suratKontrolDoc && suratKontrolDoc.status !== "cancelled" && (
                  <>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8 rounded-none text-xs gap-1.5"
                      onClick={() => {
                        setSignDoc({
                          type: DOCUMENT_TYPES.SURAT_KONTROL,
                          id: suratKontrolDoc.id,
                          title: `Surat Kontrol (${suratKontrolDoc.no_surat_kontrol})`,
                        });
                        setShowSignDialog(true);
                      }}
                    >
                      <PenTool className="h-3.5 w-3.5" />
                      TTD
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8 rounded-none text-xs gap-1.5"
                      disabled={printingDoc === "skdp"}
                      onClick={() => handlePrintDoc("skdp", () => printApi.suratKontrol(suratKontrolDoc.id))}
                    >
                      {printingDoc === "skdp" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Printer className="h-3.5 w-3.5" />}
                      Cetak SKDP
                    </Button>
                  </>
                )}
                {skdpMode === "simrs_schedule" && followUpRegInfo && (
                  <span className="border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 px-2.5 py-1 text-[11px] font-mono text-emerald-700 dark:text-emerald-300">
                    {followUpRegInfo.registration_number}
                  </span>
                )}
              </div>
            </div>

            {skdpMode !== "simrs_schedule" ? (
              <BPJSControlSection
                dispositionType="pulang"
                activeSEP={activeSEP}
                patient={patientData}
                visitId={visitId}
                isDisabled={readOnly}
                defaultEnabled
                controlMode={skdpMode === "local_skdp" ? "local" : "bpjs"}
                controlledVersion={skdpMode === "bpjs_v2" ? "v2" : "v1"}
                hideHeaderControls
                existingSuratKontrol={skForControl}
                onSuratKontrolCreated={() => {
                  loadAllData();
                  window.dispatchEvent(new CustomEvent("refresh-print-options"));
                  onUpdate?.();
                }}
                onSuratKontrolCleared={() => {
                  setSuratKontrolDoc(null);
                  loadAllData();
                  window.dispatchEvent(new CustomEvent("refresh-print-options"));
                  onUpdate?.();
                }}
              />
            ) : (
              <div>

                {followUpRegInfo ? (
                  <div className="border-l-4 border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1 text-xs">
                      <div className="flex items-center gap-1.5 font-semibold text-emerald-800 dark:text-emerald-200">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                        Jadwal Kontrol SIMRS Terdaftar
                      </div>
                      <p className="text-muted-foreground">
                        Tanggal: <span className="font-medium text-foreground">{followUpRegInfo.scheduled_date}</span> ·{" "}
                        Poli: <span className="font-medium text-foreground">{followUpRegInfo.room_name || "-"}</span> ·{" "}
                        Dokter: <span className="font-medium text-foreground">{followUpRegInfo.doctor_name || "-"}</span>
                      </p>
                      {disposition?.follow_up_instruction && (
                        <p className="text-muted-foreground">Catatan: {disposition.follow_up_instruction}</p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {patientData?.nama_lengkap && (
                        <CheckInQRCode
                          registrationId={followUpRegInfo.id}
                          registrationNumber={followUpRegInfo.registration_number}
                          patientName={patientData.nama_lengkap}
                          scheduledDate={followUpRegInfo.scheduled_date}
                          roomName={followUpRegInfo.room_name}
                          doctorName={followUpRegInfo.doctor_name}
                          queueNumber={followUpRegInfo.queue_number}
                        />
                      )}
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 rounded-none text-xs gap-1.5"
                        disabled={printingDoc === "skdp_simrs"}
                        onClick={() => handlePrintDoc("skdp_simrs", () => printApi.suratKontrolSimrs(followUpRegInfo.id))}
                      >
                        {printingDoc === "skdp_simrs" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Printer className="h-3.5 w-3.5" />}
                        Cetak Surat Kontrol
                      </Button>
                      {!readOnly && (
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive"
                          className="h-8 rounded-none text-xs gap-1.5"
                          disabled={cancelingFollowUp}
                          onClick={handleCancelFollowUpSIMRS}
                        >
                          {cancelingFollowUp ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <XCircle className="h-3.5 w-3.5" />}
                          Batalkan Jadwal
                        </Button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <Label className="text-xs font-medium">Tanggal Kontrol</Label>
                        <Input
                          type="date"
                          value={followUpDate}
                          onChange={(e) => setFollowUpDate(e.target.value)}
                          disabled={readOnly}
                          className="h-8 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs font-medium">Spesialis</Label>
                        <Combobox
                          options={followUpRooms.map((r) => ({ value: String(r.id), label: r.name }))}
                          value={followUpRoomId ? String(followUpRoomId) : ""}
                          onValueChange={(val) => {
                            setFollowUpRoomId(val ? Number(val) : undefined);
                            setFollowUpDoctorId(undefined);
                          }}
                          placeholder="Pilih poli kontrol..."
                          searchPlaceholder="Cari poli..."
                          disabled={readOnly}
                          className="h-8 rounded-none text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs font-medium">Dokter Tujuan</Label>
                        <Combobox
                          options={availableDoctors.map((d) => ({
                            value: String(d.employee_id),
                            label: `${d.employee_name} (${d.start_time}-${d.end_time})`,
                          }))}
                          value={followUpDoctorId ? String(followUpDoctorId) : ""}
                          onValueChange={(val) => setFollowUpDoctorId(val ? Number(val) : undefined)}
                          placeholder={loadingDoctors ? "Memuat jadwal..." : "Pilih dokter (opsional)..."}
                          searchPlaceholder="Cari dokter..."
                          emptyText="Tidak ada jadwal praktik pada hari tersebut"
                          disabled={readOnly || loadingDoctors}
                          className="h-8 rounded-none text-xs"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <Label className="text-xs font-medium">Instruksi Kontrol</Label>
                      <Textarea
                        value={followUpInstruction}
                        onChange={(e) => setFollowUpInstruction(e.target.value)}
                        placeholder="Catatan atau instruksi saat pasien kontrol kembali..."
                        disabled={readOnly}
                        className="min-h-[60px] text-xs"
                      />
                    </div>

                    {!readOnly && (
                      <div className="flex justify-end">
                        <Button
                          type="button"
                          size="sm"
                          className="h-8 rounded-none text-xs gap-1.5"
                          onClick={handleSaveFollowUpSIMRS}
                          disabled={savingFollowUp}
                        >
                          {savingFollowUp ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                          Terbitkan Jadwal Kontrol SIMRS
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ==================== SECTION 3: SURAT RUJUK / RUJUKAN ==================== */}
        {activeSection === "rujuk" && (
          <div className="p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 dark:border-neutral-800 pb-3">
              <div className="flex flex-wrap items-center gap-3">
                <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
                    {canPrintReferral && !isEditingReferral ? "Surat Rujukan Aktif" : "Jalur Rujukan"}
                  </h4>
                </div>
                {(!canPrintReferral || isEditingReferral) && (
                  <div className="w-[220px]">
                    <Combobox
                      options={[
                        { value: "manual", label: "Manual SIMRS" },
                        { value: "bpjs_v1", label: "BPJS V1" },
                        { value: "bpjs_v2", label: "BPJS V2" },
                        { value: "bpjs_khusus", label: "BPJS Khusus" },
                      ]}
                      value={referralMode}
                      onValueChange={(val) => setReferralMode((val || "manual") as ReferralMode)}
                      placeholder="Pilih jalur rujukan..."
                      searchPlaceholder="Cari jalur..."
                      disabled={readOnly}
                      className="h-8 rounded-none text-xs"
                    />
                  </div>
                )}
              </div>

              {canPrintReferral && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 rounded-none text-xs gap-1.5"
                    onClick={() => {
                      setSignDoc({
                        type: DOCUMENT_TYPES.REFERRAL_LETTER,
                        id: visitId,
                        title: "Surat Rujukan",
                      });
                      setShowSignDialog(true);
                    }}
                  >
                    <PenTool className="h-3.5 w-3.5" />
                    TTD
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 rounded-none text-xs gap-1.5"
                    disabled={printingDoc === "rujuk"}
                    onClick={() => handlePrintDoc("rujuk", () => printApi.referralLetter(visitId))}
                  >
                    {printingDoc === "rujuk" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Printer className="h-3.5 w-3.5" />}
                    Cetak Surat Rujukan
                  </Button>
                  {!readOnly && !isEditingReferral && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8 rounded-none text-xs gap-1.5"
                      onClick={() => {
                        if (hasSavedBPJSReferral) {
                          setReferralMode(bpjsReferral?.version === "v1" ? "bpjs_v1" : "bpjs_v2");
                        } else {
                          setReferralMode("manual");
                        }
                        setIsEditingReferral(true);
                      }}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </Button>
                  )}
                  {!readOnly && isEditingReferral && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8 rounded-none text-xs"
                      onClick={() => setIsEditingReferral(false)}
                    >
                      Batal Edit
                    </Button>
                  )}
                  {!readOnly && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-8 rounded-none text-xs text-destructive hover:text-destructive gap-1.5"
                      onClick={hasSavedBPJSReferral ? deleteBPJSReferral : handleDeleteManualReferral}
                      disabled={deletingManualReferral || bpjsSubmitting}
                    >
                      {deletingManualReferral || bpjsSubmitting ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                      Hapus Rujukan
                    </Button>
                  )}
                </div>
              )}
            </div>

            {canPrintReferral && !isEditingReferral ? (
              <div className="space-y-3">
                <div className="border-l-4 border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 px-4 py-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                      <span className="text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                        {hasSavedBPJSReferral ? "Rujukan BPJS Terbit" : "Surat Rujukan Manual Tersimpan"}
                      </span>
                      {bpjsReferral?.no_rujukan && (
                        <Badge variant="outline" className="rounded-none font-mono text-[11px]">
                          {bpjsReferral.no_rujukan}
                        </Badge>
                      )}
                      {hasSavedBPJSReferral && (
                        <Badge variant="secondary" className="rounded-none text-[10px]">
                          {bpjsReferral?.version === "v1" ? "BPJS V1" : "BPJS V2"}
                        </Badge>
                      )}
                      {bpjsReferral?.is_khusus && (
                        <Badge variant="secondary" className="rounded-none text-[10px]">
                          Rujukan Khusus
                        </Badge>
                      )}
                    </div>
                    {!readOnly && hasSavedBPJSReferral && !bpjsReferral?.is_khusus && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 rounded-none text-xs"
                        onClick={() => {
                          setReferralMode("bpjs_khusus");
                          setIsEditingReferral(true);
                        }}
                      >
                        Buat Rujukan Khusus
                      </Button>
                    )}
                  </div>

                  {hasSavedBPJSReferral && bpjsReferral ? (
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-x-4 gap-y-2 text-xs pt-1">
                      <div>
                        <span className="text-[10px] uppercase tracking-wider text-muted-foreground">No. SEP</span>
                        <div className="font-mono font-medium text-foreground">{bpjsReferral.no_sep || "-"}</div>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Tgl Rujukan</span>
                        <div className="font-medium text-foreground">
                          {bpjsReferral.tgl_rujukan || "-"}
                          {bpjsReferral.tgl_rencana_kunjungan ? ` · Rencana: ${bpjsReferral.tgl_rencana_kunjungan}` : ""}
                        </div>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Faskes Dirujuk</span>
                        <div className="font-medium text-foreground">
                          {bpjsReferral.nama_ppk_dirujuk || bpjsReferral.ppk_dirujuk || "-"}
                        </div>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Spesialis</span>
                        <div className="font-medium text-foreground">
                          {bpjsReferral.poli_rujukan_nama || bpjsReferral.poli_rujukan || "-"}
                        </div>
                      </div>
                      <div className="col-span-2">
                        <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Diagnosa</span>
                        <div className="font-medium text-foreground">
                          {bpjsReferral.diag_rujukan
                            ? `${bpjsReferral.diag_rujukan}${bpjsReferral.diag_rujukan_nama ? ` - ${bpjsReferral.diag_rujukan_nama}` : ""}`
                            : "-"}
                        </div>
                      </div>
                      <div className="col-span-2">
                        <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Catatan</span>
                        <div className="font-medium text-foreground">
                          {bpjsReferral.catatan || disposition?.referral_reason || "-"}
                        </div>
                      </div>
                      {bpjsReferral.is_khusus && (
                        <div className="col-span-2 md:col-span-4 flex flex-wrap items-center justify-between gap-2 border-t border-emerald-200/70 dark:border-emerald-800/70 pt-2">
                          <div className="text-xs text-muted-foreground">
                            Rujukan Khusus · ID:{" "}
                            <span className="font-mono font-medium text-foreground">{bpjsReferral.khusus_id_rujukan || "-"}</span>
                            {bpjsReferral.khusus_diagnosa_codes && (
                              <> · Dx: <span className="font-mono text-foreground">{bpjsReferral.khusus_diagnosa_codes}</span></>
                            )}
                            {bpjsReferral.khusus_procedure_codes && (
                              <> · Proc: <span className="font-mono text-foreground">{bpjsReferral.khusus_procedure_codes}</span></>
                            )}
                          </div>
                          {!readOnly && bpjsReferral.khusus_id_rujukan && (
                            <Button
                              type="button"
                              size="sm"
                              variant="destructive"
                              className="h-7 rounded-none text-xs"
                              onClick={deleteRujukanKhusus}
                              disabled={bpjsSubmitting}
                            >
                              Hapus Rujukan Khusus
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-x-4 gap-y-2 text-xs pt-1">
                      <div>
                        <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Fasilitas Tujuan</span>
                        <div className="font-medium text-foreground">{disposition?.referral_facility || "-"}</div>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Spesialis / Urgensi</span>
                        <div className="font-medium text-foreground">
                          {disposition?.referral_specialist || "-"} · {disposition?.referral_urgency || "elektif"}
                        </div>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Alasan Rujukan</span>
                        <div className="font-medium text-foreground">{disposition?.referral_reason || "-"}</div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <>
                {referralMode === "manual" && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <Label className="text-xs font-medium">
                          Fasilitas Tujuan <span className="text-destructive">*</span>
                        </Label>
                        <Input
                          placeholder="Nama fasilitas kesehatan tujuan"
                          value={referralForm.referral_facility}
                          onChange={(e) => setRefField("referral_facility", e.target.value)}
                          disabled={readOnly}
                          className="h-8 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs font-medium">Spesialis Tujuan</Label>
                        <Input
                          placeholder="Contoh: Sp.PD, Sp.JP, Sp.B, dll"
                          value={referralForm.referral_specialist}
                          onChange={(e) => setRefField("referral_specialist", e.target.value)}
                          disabled={readOnly}
                          className="h-8 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs font-medium">Urgensi Rujukan</Label>
                        <Combobox
                          options={[
                            { value: "cito", label: "CITO" },
                            { value: "urgent", label: "Urgent" },
                            { value: "elektif", label: "Elektif" },
                          ]}
                          value={referralForm.referral_urgency}
                          onValueChange={(value) => setRefField("referral_urgency", value)}
                          placeholder="Pilih urgensi..."
                          searchPlaceholder="Cari..."
                          emptyText="Tidak ditemukan"
                          disabled={readOnly}
                          className="h-8 rounded-none text-xs"
                        />
                      </div>
                      <div className="space-y-1 md:col-span-2">
                        <Label className="text-xs font-medium">Alamat Fasilitas</Label>
                        <Input
                          placeholder="Alamat lengkap fasilitas tujuan"
                          value={referralForm.referral_address}
                          onChange={(e) => setRefField("referral_address", e.target.value)}
                          disabled={readOnly}
                          className="h-8 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs font-medium">Telepon Fasilitas</Label>
                        <Input
                          placeholder="Nomor telepon fasilitas"
                          value={referralForm.referral_phone}
                          onChange={(e) => setRefField("referral_phone", e.target.value)}
                          disabled={readOnly}
                          className="h-8 text-xs"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <Label className="text-xs font-medium">Alasan Rujukan</Label>
                        <Textarea
                          placeholder="Alasan pasien dirujuk ke fasilitas lain..."
                          value={referralForm.referral_reason}
                          onChange={(e) => setRefField("referral_reason", e.target.value)}
                          disabled={readOnly}
                          className="min-h-[68px] text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs font-medium">Diagnosis / Ringkasan Klinis</Label>
                        <Textarea
                          placeholder="Diagnosis sementara / ringkasan kondisi klinis..."
                          value={referralForm.referral_diagnosis}
                          onChange={(e) => setRefField("referral_diagnosis", e.target.value)}
                          disabled={readOnly}
                          className="min-h-[68px] text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs font-medium">Terapi yang Sudah Diberikan</Label>
                        <Textarea
                          placeholder="Terapi dan tindakan yang sudah dilakukan..."
                          value={referralForm.referral_therapy}
                          onChange={(e) => setRefField("referral_therapy", e.target.value)}
                          disabled={readOnly}
                          className="min-h-[68px] text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs font-medium">Hasil Pemeriksaan Penunjang</Label>
                        <Textarea
                          placeholder="Hasil lab, radiologi, atau penunjang lainnya..."
                          value={referralForm.referral_lab_result}
                          onChange={(e) => setRefField("referral_lab_result", e.target.value)}
                          disabled={readOnly}
                          className="min-h-[68px] text-xs"
                        />
                      </div>
                      <div className="space-y-1 md:col-span-2">
                        <Label className="text-xs font-medium">Catatan Tambahan</Label>
                        <Textarea
                          placeholder="Catatan tambahan..."
                          value={referralForm.referral_notes}
                          onChange={(e) => setRefField("referral_notes", e.target.value)}
                          disabled={readOnly}
                          className="min-h-[56px] text-xs"
                        />
                      </div>
                    </div>

                    {!readOnly && (
                      <div className="flex justify-end">
                        <Button
                          type="button"
                          size="sm"
                          className="h-8 rounded-none text-xs gap-1.5"
                          onClick={handleSaveManualReferral}
                          disabled={savingReferral}
                        >
                          {savingReferral ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                          Simpan Surat Rujukan
                        </Button>
                      </div>
                    )}
                  </div>
                )}

                {(referralMode === "bpjs_v1" || referralMode === "bpjs_v2") && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <Label className="text-xs font-medium">Nomor SEP</Label>
                        <Input
                          value={referralForm.referral_no_sep}
                          onChange={(e) => setRefField("referral_no_sep", e.target.value)}
                          disabled={readOnly}
                          placeholder="Nomor SEP"
                          className="h-8 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs font-medium">Nomor Rujukan</Label>
                        <Input
                          value={referralForm.referral_no_rujukan}
                          onChange={(e) => setRefField("referral_no_rujukan", e.target.value)}
                          disabled={readOnly}
                          placeholder="Terisi setelah diterbitkan"
                          className="h-8 text-xs"
                        />
                      </div>
                      <div className={cn("space-y-1", referralMode !== "bpjs_v2" && "md:col-span-2")}>
                        <Label className="text-xs font-medium">Tanggal Rujukan</Label>
                        <Input
                          type="date"
                          value={referralForm.referral_tgl_rujukan}
                          onChange={(e) => setRefField("referral_tgl_rujukan", e.target.value)}
                          disabled={readOnly}
                          className="h-8 text-xs"
                        />
                      </div>
                      {referralMode === "bpjs_v2" && (
                        <div className="space-y-1">
                          <Label className="text-xs font-medium">Tgl Rencana Kunjungan</Label>
                          <Input
                            type="date"
                            value={referralForm.referral_tgl_rencana_kunjungan}
                            onChange={(e) => setRefField("referral_tgl_rencana_kunjungan", e.target.value)}
                            disabled={readOnly}
                            className="h-8 text-xs"
                          />
                        </div>
                      )}
                      <div className="space-y-1">
                        <div className="flex h-5 items-center justify-between gap-2">
                          <Label className="text-xs font-medium">Tingkat Faskes Tujuan</Label>
                        </div>
                        <Combobox
                          options={[
                            { value: "1", label: "Faskes Tingkat 1 (Puskesmas/Klinik)" },
                            { value: "2", label: "Faskes Tingkat 2 (Rumah Sakit)" },
                          ]}
                          value={referralForm.referral_faskes}
                          onValueChange={(value) => {
                            setRefField("referral_faskes", value);
                            setRefField("referral_ppk_code", "");
                            setRefField("referral_facility", "");
                          }}
                          placeholder="Pilih tingkat faskes"
                          disabled={readOnly}
                          className="h-8 rounded-none text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <div className="flex h-5 items-center justify-between gap-2">
                          <Label className="text-xs font-medium">PPK Dirujuk</Label>
                          {!readOnly && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-5 px-1.5 text-[11px]"
                              onClick={() => setPpkDialogOpen(true)}
                            >
                              <Plus className="h-3 w-3 mr-0.5" />
                              PPK Baru
                            </Button>
                          )}
                        </div>
                        <div className="relative w-full">
                          <Input
                            value={
                              referralForm.referral_facility
                                ? `${referralForm.referral_ppk_code || ""} - ${referralForm.referral_facility}`
                                : referralForm.referral_ppk_code
                            }
                            readOnly
                            disabled={readOnly}
                            placeholder={`Pilih dari master BPJS (Faskes ${referralForm.referral_faskes})`}
                            className={cn("h-8 pr-8 text-xs cursor-pointer", readOnly ? "bg-muted" : "bg-background")}
                            onClick={() => {
                              if (!readOnly) setPpkSearchModalOpen(true);
                            }}
                          />
                          <Search className="pointer-events-none absolute right-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <Label className="text-xs font-medium">Jenis Pelayanan</Label>
                        <Combobox
                          options={[
                            { value: "1", label: "Rawat Inap" },
                            { value: "2", label: "Rawat Jalan" },
                          ]}
                          value={referralForm.referral_jns_pelayanan}
                          onValueChange={(value) => setRefField("referral_jns_pelayanan", value)}
                          placeholder="Pilih jenis pelayanan"
                          disabled={readOnly}
                          className="h-8 rounded-none text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs font-medium">Tipe Rujukan</Label>
                        <Combobox
                          options={[
                            { value: "0", label: "Penuh" },
                            { value: "1", label: "Partial" },
                            { value: "2", label: "Rujuk Balik" },
                          ]}
                          value={referralForm.referral_tipe_rujukan}
                          onValueChange={(value) => setRefField("referral_tipe_rujukan", value)}
                          placeholder="Pilih tipe"
                          disabled={readOnly}
                          className="h-8 rounded-none text-xs"
                        />
                      </div>

                      <div className="space-y-1">
                        <Label className="text-xs font-medium">Kode Diagnosa Rujukan</Label>
                        <div className="relative w-full">
                          <Input
                            value={
                              selectedDiagnosaNama
                                ? `${referralForm.referral_diag_code || ""} - ${selectedDiagnosaNama}`
                                : referralForm.referral_diag_code
                            }
                            readOnly
                            disabled={readOnly}
                            placeholder="Pilih kode diagnosa dari master SIMRS"
                            className={cn("h-8 pr-8 text-xs cursor-pointer", readOnly ? "bg-muted" : "bg-background")}
                            onClick={() => {
                              if (!readOnly) setDiagnosaModalOpen(true);
                            }}
                          />
                          <Search className="pointer-events-none absolute right-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
                        </div>
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs font-medium">Kode Poli Rujukan</Label>
                        <div className="relative w-full">
                          <Input
                            value={
                              selectedPoliNama
                                ? `${referralForm.referral_poli_code || ""} - ${selectedPoliNama}`
                                : referralForm.referral_poli_code
                            }
                            readOnly
                            disabled={readOnly || referralForm.referral_tipe_rujukan === "2"}
                            placeholder={
                              referralForm.referral_tipe_rujukan === "2"
                                ? "Kosong untuk tipe 2"
                                : "Pilih dari list spesialistik BPJS"
                            }
                            className={cn(
                              "h-8 pr-8 text-xs cursor-pointer",
                              readOnly || referralForm.referral_tipe_rujukan === "2" ? "bg-muted" : "bg-background"
                            )}
                            onClick={() => {
                              if (!(readOnly || referralForm.referral_tipe_rujukan === "2")) setPoliModalOpen(true);
                            }}
                          />
                          <Search className="pointer-events-none absolute right-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
                        </div>
                      </div>

                      <div className="space-y-1 md:col-span-2">
                        <Label className="text-xs font-medium">Catatan Rujukan</Label>
                        <Textarea
                          value={referralForm.referral_reason}
                          onChange={(e) => setRefField("referral_reason", e.target.value)}
                          className="min-h-[60px] text-xs"
                          placeholder="Catatan klinis rujukan"
                          disabled={readOnly}
                        />
                      </div>
                    </div>

                    {!readOnly && (
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        {referralForm.referral_no_rujukan && (
                          <Button
                            type="button"
                            variant="destructive"
                            size="sm"
                            className="h-8 rounded-none text-xs gap-1.5"
                            onClick={deleteBPJSReferral}
                            disabled={bpjsSubmitting}
                          >
                            {bpjsSubmitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                            Hapus Rujukan BPJS
                          </Button>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          className="h-8 rounded-none text-xs gap-1.5"
                          onClick={createOrUpdateBPJSReferral}
                          disabled={bpjsSubmitting}
                        >
                          {bpjsSubmitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                          {referralForm.referral_no_rujukan ? "Update Rujukan BPJS" : "Terbitkan Rujukan BPJS"}
                        </Button>
                      </div>
                    )}
                  </div>
                )}

                {referralMode === "bpjs_khusus" && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <Label className="text-xs font-medium">Nomor Rujukan Dasar</Label>
                        <Input
                          value={referralForm.referral_no_rujukan}
                          onChange={(e) => setRefField("referral_no_rujukan", e.target.value)}
                          disabled={readOnly}
                          placeholder="No rujukan dari V1/V2"
                          className="h-8 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs font-medium">Kode Diagnosis Khusus</Label>
                        <Input
                          value={referralForm.referral_khusus_diagnosa_codes}
                          onChange={(e) => setRefField("referral_khusus_diagnosa_codes", e.target.value)}
                          disabled={readOnly}
                          placeholder="Contoh: primer;Z49.1,sekunder;I10"
                          className="h-8 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs font-medium">Kode Prosedur Khusus</Label>
                        <Input
                          value={referralForm.referral_khusus_procedure_codes}
                          onChange={(e) => setRefField("referral_khusus_procedure_codes", e.target.value)}
                          disabled={readOnly}
                          placeholder="Contoh: 95.04,89.12"
                          className="h-8 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs font-medium">ID Rujukan Khusus</Label>
                        <Input
                          value={referralForm.referral_khusus_id || bpjsReferral?.khusus_id_rujukan || ""}
                          onChange={(e) => setRefField("referral_khusus_id", e.target.value)}
                          disabled={readOnly}
                          placeholder="Terisi setelah diterbitkan"
                          className="h-8 text-xs"
                        />
                      </div>
                    </div>

                    {!readOnly && (
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        {referralForm.referral_khusus_id && referralForm.referral_no_rujukan && (
                          <Button
                            type="button"
                            variant="destructive"
                            size="sm"
                            className="h-8 rounded-none text-xs gap-1.5"
                            onClick={deleteRujukanKhusus}
                            disabled={bpjsSubmitting}
                          >
                            {bpjsSubmitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                            Hapus Rujukan Khusus
                          </Button>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          className="h-8 rounded-none text-xs"
                          onClick={createRujukanKhusus}
                          disabled={bpjsSubmitting}
                        >
                          {bpjsSubmitting ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : null}
                          Terbitkan Rujukan Khusus
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {/* Search & PPK Modals */}
      <SearchModal
        open={diagnosaModalOpen}
        onOpenChange={setDiagnosaModalOpen}
        title="Cari Diagnosa Rujukan (SIMRS ICD-10)"
        placeholder="Ketik kode atau nama diagnosa..."
        columns={[
          { key: "kode", label: "Kode", width: "120px" },
          { key: "nama", label: "Nama Diagnosa" },
        ]}
        onSearch={searchReferralDiagnosa}
        onSelect={(item) => {
          setSelectedDiagnosaNama(item.nama || "");
          setRefField("referral_diag_code", item.kode || "");
          setRefField(
            "referral_diagnosis",
            item.kode && item.nama ? `${item.kode} - ${item.nama}` : item.kode || ""
          );
        }}
      />

      <SearchModal
        open={poliModalOpen}
        onOpenChange={setPoliModalOpen}
        title="Cari Kode Poli Rujukan (List Spesialistik BPJS)"
        placeholder="Ketik kode/nama spesialistik (opsional)..."
        columns={[
          { key: "kode", label: "Kode", width: "120px" },
          { key: "nama", label: "Nama Spesialistik" },
          { key: "kapasitas", label: "Kapasitas", width: "120px" },
          { key: "jumlah_rujukan", label: "Jml Rujukan", width: "140px" },
          { key: "persentase", label: "Persentase", width: "120px" },
        ]}
        minSearchLength={0}
        onSearch={searchReferralPoliSpesialistik}
        onSelect={(item) => {
          setSelectedPoliNama(item.nama || "");
          setRefField("referral_poli_code", item.kode || "");
          setRefField("referral_specialist", item.nama || "");
        }}
      />

      <SearchModal
        open={ppkSearchModalOpen}
        onOpenChange={setPpkSearchModalOpen}
        title="Cari Fasilitas Kesehatan (PPK BPJS)"
        placeholder="Ketik kode atau nama faskes..."
        columns={[
          { key: "kode", label: "Kode", width: "120px" },
          { key: "nama", label: "Nama Faskes" },
        ]}
        onSearch={async (keyword) => {
          try {
            const res = await vclaimApi.searchFaskes(keyword, referralForm.referral_faskes || "2");
            return res.data.data || [];
          } catch {
            return [];
          }
        }}
        onSelect={(item) => {
          setRefField("referral_ppk_code", item.kode || "");
          setRefField("referral_facility", item.nama || "");
        }}
      />

      <Dialog open={ppkDialogOpen} onOpenChange={setPpkDialogOpen}>
        <DialogContent className="sm:max-w-lg rounded-none">
          <DialogHeader>
            <DialogTitle>Tambah PPK Baru</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-3 py-2">
            <div className="space-y-2">
              <Label>Kode BPJS</Label>
              <Input value={ppkForm.kode_bpjs} onChange={(e) => setPpkForm((p) => ({ ...p, kode_bpjs: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <Label>Nama PPK</Label>
              <Input value={ppkForm.nama} onChange={(e) => setPpkForm((p) => ({ ...p, nama: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <Label>Alamat</Label>
              <Input value={ppkForm.alamat} onChange={(e) => setPpkForm((p) => ({ ...p, alamat: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <Label>Telepon</Label>
              <Input value={ppkForm.telepon} onChange={(e) => setPpkForm((p) => ({ ...p, telepon: e.target.value }))} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" className="rounded-none" onClick={() => setPpkDialogOpen(false)} disabled={ppkSaving}>
              Batal
            </Button>
            <Button className="rounded-none" onClick={savePPK} disabled={ppkSaving}>
              {ppkSaving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
              Simpan PPK
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {signDoc && (
        <SignOnBehalfDialog
          open={showSignDialog}
          onOpenChange={setShowSignDialog}
          documentType={signDoc.type}
          documentId={signDoc.id}
          documentTitle={signDoc.title}
          signerHint={`Tanda Tangan ${signDoc.title}`}
          requiredSignatures={2}
          slotLabels={{ left: "Pasien / Keluarga", right: "Mengetahui DPJP" }}
          fixedRoles={{ left: "pasien", right: "dpjp" }}
          onSuccess={() => { }}
        />
      )}

      <ConfirmDialog
        open={confirmAction !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmAction(null);
        }}
        onConfirm={() => {
          if (confirmAction === "cancel-followup") {
            executeCancelFollowUpSIMRS();
          } else if (confirmAction === "delete-manual-referral") {
            executeDeleteManualReferral();
          } else if (confirmAction === "delete-bpjs-referral") {
            executeDeleteBPJSReferral();
          }
        }}
        title={
          confirmAction === "cancel-followup"
            ? "Batalkan Jadwal Kontrol?"
            : confirmAction === "delete-manual-referral"
              ? "Hapus Surat Rujukan Manual?"
              : "Hapus Rujukan BPJS?"
        }
        description={
          confirmAction === "cancel-followup" ? (
            "Batalkan jadwal kontrol SIMRS ini?"
          ) : confirmAction === "delete-manual-referral" ? (
            "Hapus data surat rujukan manual untuk kunjungan ini?"
          ) : (
            <>
              Hapus rujukan BPJS <strong className="font-mono">{referralForm.referral_no_rujukan || bpjsReferral?.no_rujukan}</strong>?
            </>
          )
        }
        confirmText={confirmAction === "cancel-followup" ? "Ya, Batalkan" : "Hapus"}
        cancelText="Batal"
        variant="destructive"
        loading={
          confirmAction === "cancel-followup"
            ? cancelingFollowUp
            : confirmAction === "delete-manual-referral"
              ? deletingManualReferral
              : bpjsSubmitting
        }
      />
    </>
  );
}
