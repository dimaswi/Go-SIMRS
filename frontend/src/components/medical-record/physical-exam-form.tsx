import { useState, useEffect, useMemo, Fragment } from "react";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Combobox } from "@/components/ui/combobox";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Save,
  Loader2,
  Heart,
  FileText,
  Sparkles,
  ChevronDown,
  ChevronUp,
  X,
  Activity,
  Stethoscope,
  CheckCircle2,
  Plus,
  Trash2,
  Pencil,
  Clock,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { medicalRecordsApi } from "@/lib/api";
import { medicalRecordEditLogApi } from "@/lib/api/visits";
import { useMultipleMasterData } from "@/hooks/useMasterData";
import type { PhysicalExam } from "@/lib/api";
import type { VitalSignEntry } from "@/lib/api/medical-records";
import { cn } from "@/lib/utils";
import {
  useEditMode,
  EditModeBanner,
  EditConfirmDialog,
  PINVerificationDialog,
} from "./edit-mode-controller";
import {
  emitMedicalRecordTabIndicator,
  emitMedicalRecordTabSaved,
  MEDICAL_RECORD_TAB_SAVED_EVENT,
} from "./tab-indicator";
import {
  saveFormDraft,
  loadFormDraft,
  clearFormDraft,
} from "@/lib/form-persistence";
import { useToast } from "@/hooks/use-toast";

interface PhysicalExamFormProps {
  visitId: number;
  onSave?: (data: any) => void;
  isEmergency?: boolean;
  readOnly?: boolean;
  isPatientDischarged?: boolean;
  externalData?: Partial<PhysicalExam>;
  useExternalData?: boolean;
  footerSaveOnly?: boolean;
}

// Physical exam sections
const physicalExamSections = [
  {
    id: "head",
    label: "Kepala",
    defaultNormal:
      "Normocephal, tidak ada deformitas, rambut distribusi merata",
  },
  {
    id: "eyes",
    label: "Mata",
    defaultNormal:
      "Konjungtiva anemis (-/-), sklera ikterik (-/-), pupil isokor 3mm/3mm, refleks cahaya (+/+)",
  },
  {
    id: "ears",
    label: "Telinga",
    defaultNormal:
      "Serumen minimal, membran timpani intak bilateral, nyeri tekan tragus (-/-)",
  },
  {
    id: "nose",
    label: "Hidung",
    defaultNormal:
      "Septum deviasi (-), sekret (-/-), pernapasan cuping hidung (-)",
  },
  {
    id: "throat",
    label: "Tenggorokan",
    defaultNormal: "Faring tidak hiperemis, tonsil T1/T1, uvula di tengah",
  },
  {
    id: "neck",
    label: "Leher",
    defaultNormal:
      "JVP tidak meningkat, pembesaran KGB (-), kaku kuduk (-), tiroid tidak teraba membesar",
  },
  {
    id: "chest",
    label: "Dada/Thorax",
    defaultNormal:
      "Bentuk dan pergerakan simetris, retraksi (-), fremitus taktil simetris",
  },
  {
    id: "heart",
    label: "Jantung",
    defaultNormal:
      "BJ I-II reguler, murmur (-), gallop (-), batas jantung dalam batas normal",
  },
  {
    id: "lungs",
    label: "Paru",
    defaultNormal: "Suara napas vesikuler (+/+), ronkhi (-/-), wheezing (-/-)",
  },
  {
    id: "abdomen",
    label: "Abdomen",
    defaultNormal:
      "Datar, supel, bising usus (+) normal, hepar/lien tidak teraba, nyeri tekan (-)",
  },
  {
    id: "extremities",
    label: "Ekstremitas",
    defaultNormal:
      "Akral hangat, CRT <2 detik, edema (-/-), kekuatan motorik 5/5",
  },
  {
    id: "skin",
    label: "Kulit",
    defaultNormal:
      "Warna sawo matang, turgor baik, tidak pucat, tidak ikterik, ruam (-)",
  },
  {
    id: "neurological",
    label: "Neurologis",
    defaultNormal:
      "GCS E4V5M6 (15), refleks fisiologis (+) normal, refleks patologis (-), meningeal sign (-)",
  },
];

const calculateBMI = (weight: number, height: number): number => {
  const h = height / 100;
  if (weight > 0 && h > 0) {
    return Math.round((weight / (h * h)) * 10) / 10;
  }
  return 0;
};

const getBMICategory = (bmi: number): { label: string; color: string } => {
  if (bmi === 0) return { label: "-", color: "text-muted-foreground" };
  if (bmi < 18.5) return { label: "Underweight", color: "text-yellow-600" };
  if (bmi < 25) return { label: "Normal", color: "text-green-600" };
  if (bmi < 30) return { label: "Overweight", color: "text-orange-600" };
  return { label: "Obese", color: "text-red-600" };
};

type VitalStatus = "none" | "low" | "high" | "borderline" | "normal";

const getVitalStatus = (
  value: number,
  normalMin: number,
  normalMax: number,
  warningMin?: number,
  warningMax?: number,
): VitalStatus => {
  if (!value || value <= 0) return "none";

  if (value < normalMin) {
    if (warningMin !== undefined && value >= warningMin) return "borderline";
    return "low";
  }

  if (value > normalMax) {
    if (warningMax !== undefined && value <= warningMax) return "borderline";
    return "high";
  }

  return "normal";
};

const getVitalStatusLabel = (status: VitalStatus) => {
  switch (status) {
    case "low":
      return "Di bawah";
    case "high":
      return "Di atas";
    case "borderline":
      return "Batas";
    case "normal":
      return "Normal";
    default:
      return null;
  }
};

const getVitalStatusBadgeClass = (status: VitalStatus) => {
  switch (status) {
    case "normal":
      return "bg-green-50 text-green-700 border-green-200";
    case "borderline":
      return "bg-yellow-50 text-yellow-700 border-yellow-200";
    case "low":
    case "high":
      return "bg-red-50 text-red-700 border-red-200";
    default:
      return "";
  }
};

const getVitalStatusInputClass = (status: VitalStatus) => {
  switch (status) {
    case "normal":
      return "border-green-300 focus-visible:ring-green-500";
    case "borderline":
      return "border-yellow-300 focus-visible:ring-yellow-500";
    case "low":
    case "high":
      return "border-red-300 focus-visible:ring-red-500";
    default:
      return "";
  }
};

const defaultFormData = {
  general_condition: "",
  consciousness: "",
  blood_pressure_systolic: "",
  blood_pressure_diastolic: "",
  heart_rate: "",
  respiratory_rate: "",
  temperature: "",
  oxygen_saturation: "",
  weight: "",
  height: "",
  bmi: 0,
  upper_arm_circum: "",
  head_circum: "",
  waist: "",
  head: "",
  eyes: "",
  ears: "",
  nose: "",
  throat: "",
  neck: "",
  chest: "",
  heart: "",
  lungs: "",
  abdomen: "",
  extremities: "",
  skin: "",
  neurological: "",
  other_findings: "",
  ecg_performed: false,
  ecg_result: "",
  ecg_interpretation: "",
  ecg_notes: "",
  ctg_performed: false,
  ctg_result: "",
  ctg_interpretation: "",
  ctg_notes: "",
  pelvic_performed: false,
  pelvic_result: "",
  pelvic_notes: "",
  pain_method: "nrs",
  pain_scale: 0,
  pain_location: "Tidak ada nyeri",
};

const parseBloodPressure = (
  value: string | null | undefined,
): { systolic: number; diastolic: number } => {
  if (!value) return { systolic: 0, diastolic: 0 };
  const match = value.match(/(\d{2,3})\s*\/?\s*(\d{2,3})/);
  if (!match) return { systolic: 0, diastolic: 0 };
  return {
    systolic: Number(match[1]) || 0,
    diastolic: Number(match[2]) || 0,
  };
};

const painLocationOptionsBase = [
  { value: "kepala", label: "Kepala" },
  { value: "wajah", label: "Wajah" },
  { value: "mata", label: "Mata" },
  { value: "telinga", label: "Telinga" },
  { value: "hidung", label: "Hidung" },
  { value: "mulut", label: "Mulut" },
  { value: "gigi", label: "Gigi" },
  { value: "rahang", label: "Rahang" },
  { value: "leher", label: "Leher" },
  { value: "bahu_kanan", label: "Bahu Kanan" },
  { value: "bahu_kiri", label: "Bahu Kiri" },
  { value: "lengan_atas_kanan", label: "Lengan Atas Kanan" },
  { value: "lengan_atas_kiri", label: "Lengan Atas Kiri" },
  { value: "siku_kanan", label: "Siku Kanan" },
  { value: "siku_kiri", label: "Siku Kiri" },
  { value: "lengan_bawah_kanan", label: "Lengan Bawah Kanan" },
  { value: "lengan_bawah_kiri", label: "Lengan Bawah Kiri" },
  { value: "pergelangan_tangan_kanan", label: "Pergelangan Tangan Kanan" },
  { value: "pergelangan_tangan_kiri", label: "Pergelangan Tangan Kiri" },
  { value: "tangan_kanan", label: "Tangan Kanan" },
  { value: "tangan_kiri", label: "Tangan Kiri" },
  { value: "jari_tangan", label: "Jari Tangan" },
  { value: "dada", label: "Dada" },
  { value: "payudara", label: "Payudara" },
  { value: "ulu_hati", label: "Ulu Hati / Epigastrium" },
  { value: "perut_atas", label: "Perut Atas" },
  { value: "perut_bawah", label: "Perut Bawah" },
  { value: "perut_kanan_atas", label: "Perut Kanan Atas" },
  { value: "perut_kiri_atas", label: "Perut Kiri Atas" },
  { value: "perut_kanan_bawah", label: "Perut Kanan Bawah" },
  { value: "perut_kiri_bawah", label: "Perut Kiri Bawah" },
  { value: "pinggang_kanan", label: "Pinggang Kanan" },
  { value: "pinggang_kiri", label: "Pinggang Kiri" },
  { value: "punggung_atas", label: "Punggung Atas" },
  { value: "punggung_tengah", label: "Punggung Tengah" },
  { value: "punggung_bawah", label: "Punggung Bawah" },
  { value: "bokong", label: "Bokong" },
  { value: "selangkangan", label: "Selangkangan" },
  { value: "genital", label: "Area Genital" },
  { value: "panggul", label: "Panggul" },
  { value: "paha_kanan", label: "Paha Kanan" },
  { value: "paha_kiri", label: "Paha Kiri" },
  { value: "lutut_kanan", label: "Lutut Kanan" },
  { value: "lutut_kiri", label: "Lutut Kiri" },
  { value: "betis_kanan", label: "Betis Kanan" },
  { value: "betis_kiri", label: "Betis Kiri" },
  { value: "tulang_kering", label: "Tulang Kering" },
  { value: "pergelangan_kaki_kanan", label: "Pergelangan Kaki Kanan" },
  { value: "pergelangan_kaki_kiri", label: "Pergelangan Kaki Kiri" },
  { value: "kaki_kanan", label: "Kaki Kanan" },
  { value: "kaki_kiri", label: "Kaki Kiri" },
  { value: "jari_kaki", label: "Jari Kaki" },
  { value: "seluruh_tubuh", label: "Seluruh Tubuh" },
  { value: "multi_lokasi", label: "Multi Lokasi" },
];

export function PhysicalExamForm({
  visitId,
  onSave,
  isEmergency = false,
  readOnly = false,
  isPatientDischarged = false,
  externalData,
  useExternalData = false,
  footerSaveOnly = false,
}: PhysicalExamFormProps) {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [formData, setFormData] = useState(defaultFormData);
  const [checkedSections, setCheckedSections] = useState<
    Record<string, boolean>
  >({});
  const [expandedRows, setExpandedRows] = useState<Record<string, boolean>>({});
  const [physicalExamId, setPhysicalExamId] = useState<number | undefined>();
  const [vitalSigns, setVitalSigns] = useState<VitalSignEntry[]>([]);
  const [savingVital, setSavingVital] = useState(false);
  const [editingVitalId, setEditingVitalId] = useState<number | null>(null);
  const [deleteVitalTarget, setDeleteVitalTarget] = useState<VitalSignEntry | null>(null);

  // Fetch master data for general condition and consciousness
  const { getOptions } = useMultipleMasterData([
    "general_condition",
    "consciousness_level",
  ]);

  // Edit mode controller for post-discharge edits
  const {
    isEditing,
    editReason,
    showEditDialog,
    showPINDialog,
    setShowEditDialog,
    setShowPINDialog,
    setEditReason,
    handleRequestEdit,
    handleConfirmEdit,
    resetEditMode,
    requestPINVerification,
    // PIN related
    pin,
    verifyingPIN,
    pinInputRefs,
    handlePINChange,
    handlePINKeyDown,
    handleVerifyPIN,
  } = useEditMode({
    isPatientDischarged,
    recordType: "physical_exam",
  });

  // Determine if form should be disabled
  const isFormDisabled =
    readOnly || (!useExternalData && isPatientDischarged && !isEditing);

  const applyLoadedData = (loadedData: typeof defaultFormData) => {
    setFormData(loadedData);
    const checked: Record<string, boolean> = {};
    physicalExamSections.forEach((section) => {
      const value = loadedData[section.id as keyof typeof loadedData];
      if (value && typeof value === "string" && value.trim() !== "") {
        checked[section.id] = true;
      }
    });
    setCheckedSections(checked);
  };

  useEffect(() => {
    if (useExternalData) {
      const d = externalData || {};
      const bp = parseBloodPressure((d as any).blood_pressure);
      const loadedData = {
        general_condition: d.general_condition || "",
        consciousness: d.consciousness || "",
        blood_pressure_systolic: String(
          (d as any).systolic ||
          (d as any).blood_pressure_systolic ||
          bp.systolic ||
          ""
        ),
        blood_pressure_diastolic: String(
          (d as any).diastolic ||
          (d as any).blood_pressure_diastolic ||
          bp.diastolic ||
          ""
        ),
        heart_rate: Number(d.heart_rate) ? String(Number(d.heart_rate)) : "",
        respiratory_rate: Number(d.respiratory_rate) ? String(Number(d.respiratory_rate)) : "",
        temperature: Number(d.temperature) ? String(Number(d.temperature)) : "",
        oxygen_saturation: Number(d.oxygen_saturation) ? String(Number(d.oxygen_saturation)) : "",
        weight: Number(d.weight) ? String(Number(d.weight)) : "",
        height: Number(d.height) ? String(Number(d.height)) : "",
        bmi: Number(d.bmi) || 0,
        upper_arm_circum: (d as any).upper_arm_circum || "",
        head_circum: d.head_circum || "",
        waist: d.waist || "",
        head: d.head || "",
        eyes: d.eyes || "",
        ears: d.ears || "",
        nose: d.nose || "",
        throat: d.throat || "",
        neck: d.neck || "",
        chest: d.chest || (d as any).thorax || "",
        heart: d.heart || (d as any).cardiac || "",
        lungs: d.lungs || (d as any).pulmonary || "",
        abdomen: d.abdomen || "",
        extremities: d.extremities || "",
        skin: d.skin || "",
        neurological: d.neurological || "",
        other_findings: d.other_findings || "",
        ecg_performed: (d as any).ecg_performed || false,
        ecg_result: (d as any).ecg_result || "",
        ecg_interpretation: (d as any).ecg_interpretation || "",
        ecg_notes: (d as any).ecg_notes || "",
        ctg_performed: (d as any).ctg_performed || false,
        ctg_result: (d as any).ctg_result || "",
        ctg_interpretation: (d as any).ctg_interpretation || "",
        ctg_notes: (d as any).ctg_notes || "",
        pelvic_performed: (d as any).pelvic_performed || false,
        pelvic_result: (d as any).pelvic_result || "",
        pelvic_notes: (d as any).pelvic_notes || "",
        pain_method: (d as any).pain_method || "nrs",
        pain_scale: Number((d as any).pain_scale) || 0,
        pain_location: (d as any).pain_location || "Tidak ada nyeri",
      };
      applyLoadedData(loadedData);
      setLoading(false);
      return;
    }

    const loadPhysicalExam = async () => {
      let hasExistingPhysicalExam = false;
      try {
        setLoading(true);
        const response = await medicalRecordsApi.getPhysicalExam(visitId);
        const data = response.data as PhysicalExam & {
          ecg_performed?: boolean;
          ecg_result?: string;
          ecg_interpretation?: string;
          ecg_notes?: string;
          ctg_performed?: boolean;
          ctg_result?: string;
          ctg_interpretation?: string;
          ctg_notes?: string;
          pelvic_performed?: boolean;
          pelvic_result?: string;
          pelvic_notes?: string;
        };
        if (data && data.id) {
          hasExistingPhysicalExam = true;
          const parseNum = (val: string | number | undefined): number => {
            if (typeof val === "number") return val;
            if (typeof val === "string") return parseFloat(val) || 0;
            return 0;
          };

          const loadedData = {
            general_condition: data.general_condition || "",
            consciousness: data.consciousness || "",
            blood_pressure_systolic:
              data.systolic !== undefined ? String(data.systolic) : (data.blood_pressure_systolic !== undefined ? String(data.blood_pressure_systolic) : ""),
            blood_pressure_diastolic:
              data.diastolic !== undefined ? String(data.diastolic) : (data.blood_pressure_diastolic !== undefined ? String(data.blood_pressure_diastolic) : ""),
            heart_rate: parseNum(data.heart_rate) !== 0 ? String(parseNum(data.heart_rate)) : "",
            respiratory_rate: parseNum(data.respiratory_rate) !== 0 ? String(parseNum(data.respiratory_rate)) : "",
            temperature: parseNum(data.temperature) !== 0 ? String(parseNum(data.temperature)) : "",
            oxygen_saturation: parseNum(data.oxygen_saturation) !== 0 ? String(parseNum(data.oxygen_saturation)) : "",
            weight: parseNum(data.weight) !== 0 ? String(parseNum(data.weight)) : "",
            height: parseNum(data.height) !== 0 ? String(parseNum(data.height)) : "",
            bmi: data.bmi || 0,
            upper_arm_circum: data.upper_arm_circum || "",
            head_circum: data.head_circum || "",
            waist: data.waist || "",
            head: data.head || "",
            eyes: data.eyes || "",
            ears: data.ears || "",
            nose: data.nose || "",
            throat: data.throat || "",
            neck: data.neck || "",
            chest: data.chest || data.thorax || "",
            heart: data.heart || data.cardiac || "",
            lungs: data.lungs || data.pulmonary || "",
            abdomen: data.abdomen || "",
            extremities: data.extremities || "",
            skin: data.skin || "",
            neurological: data.neurological || "",
            other_findings: data.other_findings || "",
            ecg_performed: data.ecg_performed || false,
            ecg_result: data.ecg_result || "",
            ecg_interpretation: data.ecg_interpretation || "",
            ecg_notes: data.ecg_notes || "",
            ctg_performed: data.ctg_performed || false,
            ctg_result: data.ctg_result || "",
            ctg_interpretation: data.ctg_interpretation || "",
            ctg_notes: data.ctg_notes || "",
            pelvic_performed: data.pelvic_performed || false,
            pelvic_result: data.pelvic_result || "",
            pelvic_notes: data.pelvic_notes || "",
            pain_method: data.pain_method || "nrs",
            pain_scale: data.pain_scale || 0,
            pain_location: data.pain_location || "Tidak ada nyeri",
          };

          applyLoadedData(loadedData);
          setPhysicalExamId(data.id);
          emitMedicalRecordTabSaved("physical-exam", true);
        }
      } catch {
        // No existing data
      } finally {
        setLoading(false);
        // Apply local draft if exists — overrides server data if user had unsaved changes
        const draft = loadFormDraft<{
          formData: typeof defaultFormData;
          checkedSections: Record<string, boolean>;
        }>(`mr-draft-physical-exam-${visitId}`);
        if (draft) {
          if (!draft.formData.pain_location) draft.formData.pain_location = "Tidak ada nyeri";
          setFormData(draft.formData);
          setCheckedSections(draft.checkedSections);
          emitMedicalRecordTabSaved("physical-exam", false);
        }

        // Auto-load from triage when physical exam does not exist yet.
        if (!hasExistingPhysicalExam && !draft) {
          try {
            const triageRes = await medicalRecordsApi.getTriage(visitId);
            const triage = triageRes.data as any;
            if (triage?.id) {
              const bp = parseBloodPressure(triage.blood_pressure || "");
              setFormData((prev) => ({
                ...prev,
                consciousness: prev.consciousness || triage.consciousness || "",
                blood_pressure_systolic:
                  prev.blood_pressure_systolic ||
                  (bp.systolic ? String(bp.systolic) : ""),
                blood_pressure_diastolic:
                  prev.blood_pressure_diastolic ||
                  (bp.diastolic ? String(bp.diastolic) : ""),
                heart_rate:
                  prev.heart_rate ||
                  (triage.heart_rate ? String(triage.heart_rate) : ""),
                respiratory_rate:
                  prev.respiratory_rate ||
                  (triage.breathing_rate
                    ? String(triage.breathing_rate)
                    : triage.respiratory_rate
                    ? String(triage.respiratory_rate)
                    : ""),
                temperature:
                  prev.temperature ||
                  (triage.temperature ? String(triage.temperature) : ""),
                oxygen_saturation:
                  prev.oxygen_saturation ||
                  (triage.oxygen_saturation
                    ? String(triage.oxygen_saturation)
                    : ""),
                pain_method: triage.pain_method || prev.pain_method || "nrs",
                pain_scale: prev.pain_scale || Number(triage.pain_scale) || 0,
                pain_location: prev.pain_location || triage.pain_location || "",
              }));
              emitMedicalRecordTabSaved("physical-exam", false);
            }
          } catch {
            // Triage may not exist; ignore.
          }
        }
      }
    };

    loadPhysicalExam();
  }, [visitId, useExternalData, externalData]);

  const loadVitalSigns = async (emitSaved = false) => {
    if (useExternalData || !visitId) return;
    try {
      const res = await medicalRecordsApi.getVitalSigns(visitId);
      const list = Array.isArray(res.data) ? res.data : [];
      setVitalSigns(list);
      if (emitSaved && list.length > 0) {
        emitMedicalRecordTabSaved("physical-exam", true);
      }
    } catch {
      // Ignore if unavailable
    }
  };

  useEffect(() => {
    let ignoreSelfEvent = false;
    const initialLoad = async () => {
      ignoreSelfEvent = true;
      await loadVitalSigns(true);
      ignoreSelfEvent = false;
    };
    void initialLoad();

    const handleTabSaved = (event: Event) => {
      if (ignoreSelfEvent) return;
      const customEvent = event as CustomEvent<{ tabId?: string; saved?: boolean }>;
      if (customEvent.detail?.tabId === "physical-exam" && customEvent.detail?.saved !== false) {
        void loadVitalSigns(false);
      }
    };
    window.addEventListener(MEDICAL_RECORD_TAB_SAVED_EVENT, handleTabSaved);
    return () => window.removeEventListener(MEDICAL_RECORD_TAB_SAVED_EVENT, handleTabSaved);
  }, [visitId, useExternalData]);

  const clearVitalInputs = () => {
    setFormData((prev) => ({
      ...prev,
      blood_pressure_systolic: "",
      blood_pressure_diastolic: "",
      heart_rate: "",
      respiratory_rate: "",
      temperature: "",
      oxygen_saturation: "",
    }));
  };

  const formatVitalDateTime = (isoString?: string) => {
    if (!isoString) return "-";
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return isoString;
    return d.toLocaleString("id-ID", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const handleSaveVitalEntry = async () => {
    const systolic = Number(formData.blood_pressure_systolic) || 0;
    const diastolic = Number(formData.blood_pressure_diastolic) || 0;
    const heartRate = Number(formData.heart_rate) || 0;
    const respiratoryRate = Number(formData.respiratory_rate) || 0;
    const temperature = Number(formData.temperature) || 0;
    const oxygenSaturation = Number(formData.oxygen_saturation) || 0;

    if (!systolic && !diastolic && !heartRate && !respiratoryRate && !temperature && !oxygenSaturation) {
      toast({
        variant: "destructive",
        title: "Data TTV kosong",
        description: "Isi minimal satu nilai TTV (TD, Nadi, RR, Suhu, atau SpO2) terlebih dahulu.",
      });
      return;
    }

    setSavingVital(true);
    try {
      const payload = {
        blood_pressure_systolic: systolic,
        blood_pressure_diastolic: diastolic,
        heart_rate: heartRate,
        respiratory_rate: respiratoryRate,
        temperature,
        oxygen_saturation: oxygenSaturation,
        pain_scale: Number(formData.pain_scale) || 0,
      };

      if (editingVitalId) {
        await medicalRecordsApi.updateVitalSign(visitId, editingVitalId, payload);
        toast({ title: "Berhasil", description: "Pengukuran TTV berhasil diperbarui." });
      } else {
        await medicalRecordsApi.createVitalSign(visitId, payload);
        toast({ title: "Berhasil", description: "Pengukuran TTV baru berhasil ditambahkan." });
      }
      setEditingVitalId(null);
      clearVitalInputs();
      await loadVitalSigns();
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Gagal menyimpan TTV",
        description: error?.response?.data?.error || "Terjadi kesalahan saat menyimpan pengukuran TTV.",
      });
    } finally {
      setSavingVital(false);
    }
  };

  const handleEditVitalEntry = (entry: VitalSignEntry) => {
    setEditingVitalId(entry.id);
    setFormData((prev) => ({
      ...prev,
      blood_pressure_systolic: entry.systolic ? String(entry.systolic) : "",
      blood_pressure_diastolic: entry.diastolic ? String(entry.diastolic) : "",
      heart_rate: entry.heart_rate ? String(entry.heart_rate) : "",
      respiratory_rate: entry.respiratory_rate ? String(entry.respiratory_rate) : "",
      temperature: entry.temperature ? String(entry.temperature) : "",
      oxygen_saturation: entry.oxygen_saturation ? String(entry.oxygen_saturation) : "",
    }));
  };

  const handleCancelEditVital = () => {
    setEditingVitalId(null);
    clearVitalInputs();
  };

  const handleConfirmDeleteVital = async () => {
    if (!deleteVitalTarget) return;
    try {
      await medicalRecordsApi.deleteVitalSign(visitId, deleteVitalTarget.id);
      toast({ title: "Berhasil", description: "Pengukuran TTV berhasil dihapus." });
      if (editingVitalId === deleteVitalTarget.id) {
        handleCancelEditVital();
      }
      await loadVitalSigns();
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Gagal menghapus TTV",
        description: error?.response?.data?.error || "Terjadi kesalahan saat menghapus pengukuran TTV.",
      });
    } finally {
      setDeleteVitalTarget(null);
    }
  };

  const handleChange = (field: string, value: string | number | boolean) => {
    setFormData((prev) => {
      const updated = { ...prev, [field]: value };
      if (field === "weight" || field === "height") {
        const weight = field === "weight" ? Number(value) : Number(prev.weight);
        const height = field === "height" ? Number(value) : Number(prev.height);
        updated.bmi = calculateBMI(weight, height);
      }
      return updated;
    });
    emitMedicalRecordTabSaved("physical-exam", false);
  };

  const handleCheckSection = (sectionId: string, checked: boolean) => {
    setCheckedSections((prev) => ({ ...prev, [sectionId]: checked }));

    if (checked) {
      // When checked, set normal value and expand row
      const section = physicalExamSections.find((s) => s.id === sectionId);
      if (section) {
        handleChange(sectionId, section.defaultNormal);
      }
      setExpandedRows((prev) => ({ ...prev, [sectionId]: true }));
    } else {
      // When unchecked, clear value and collapse
      handleChange(sectionId, "");
      setExpandedRows((prev) => ({ ...prev, [sectionId]: false }));
    }
  };

  const toggleRowExpand = (sectionId: string) => {
    setExpandedRows((prev) => ({ ...prev, [sectionId]: !prev[sectionId] }));
  };

  const handleSetAllNormal = () => {
    const allChecked = physicalExamSections.every((s) => checkedSections[s.id]);

    if (allChecked) {
      // Uncheck all
      setCheckedSections({});
      setExpandedRows({});
      physicalExamSections.forEach((section) => {
        handleChange(section.id, "");
      });
    } else {
      // Check all with normal values
      const newChecked: Record<string, boolean> = {};
      physicalExamSections.forEach((section) => {
        newChecked[section.id] = true;
        handleChange(section.id, section.defaultNormal);
      });
      setCheckedSections(newChecked);
    }
  };

  const handleLoadFromTriage = async () => {
    try {
      const triageRes = await medicalRecordsApi.getTriage(visitId);
      const triage = triageRes.data as any;
      if (!triage?.id) {
        toast({
          variant: "destructive",
          title: "Data triase tidak ditemukan",
          description:
            "Belum ada data triase yang bisa dimuat ke pemeriksaan fisik.",
        });
        return;
      }

      const bp = parseBloodPressure(triage.blood_pressure || "");
      setFormData((prev) => ({
        ...prev,
        consciousness: triage.consciousness || prev.consciousness || "",
        blood_pressure_systolic:
          (bp.systolic ? String(bp.systolic) : "") || prev.blood_pressure_systolic,
        blood_pressure_diastolic:
          (bp.diastolic ? String(bp.diastolic) : "") || prev.blood_pressure_diastolic,
        heart_rate:
          (triage.heart_rate ? String(triage.heart_rate) : "") || prev.heart_rate,
        respiratory_rate:
          (triage.breathing_rate
            ? String(triage.breathing_rate)
            : triage.respiratory_rate
            ? String(triage.respiratory_rate)
            : "") || prev.respiratory_rate,
        temperature:
          (triage.temperature ? String(triage.temperature) : "") || prev.temperature,
        oxygen_saturation:
          (triage.oxygen_saturation
            ? String(triage.oxygen_saturation)
            : "") || prev.oxygen_saturation,
        pain_method: triage.pain_method || prev.pain_method || "nrs",
        pain_scale: Number(triage.pain_scale) || prev.pain_scale,
        pain_location: triage.pain_location || prev.pain_location || "",
      }));
      emitMedicalRecordTabSaved("physical-exam", false);
      toast({
        title: "Berhasil",
        description: "Data triase berhasil dimuat ke pemeriksaan fisik.",
      });
    } catch {
      toast({
        variant: "destructive",
        title: "Gagal memuat triase",
        description: "Terjadi kesalahan saat mengambil data triase.",
      });
    }
  };

  const doSave = async () => {
    // Parse numeric fields to numbers to prevent JSON unmarshal errors when empty
    const payload = {
      ...formData,
      blood_pressure_systolic: formData.blood_pressure_systolic ? Number(formData.blood_pressure_systolic) : 0,
      blood_pressure_diastolic: formData.blood_pressure_diastolic ? Number(formData.blood_pressure_diastolic) : 0,
      systolic: formData.blood_pressure_systolic ? Number(formData.blood_pressure_systolic) : 0,
      diastolic: formData.blood_pressure_diastolic ? Number(formData.blood_pressure_diastolic) : 0,
      heart_rate: formData.heart_rate ? Number(formData.heart_rate) : 0,
      respiratory_rate: formData.respiratory_rate ? Number(formData.respiratory_rate) : 0,
      temperature: formData.temperature ? Number(formData.temperature) : 0,
      oxygen_saturation: formData.oxygen_saturation ? Number(formData.oxygen_saturation) : 0,
      weight: formData.weight ? Number(formData.weight) : 0,
      height: formData.height ? Number(formData.height) : 0,
      bmi: formData.bmi ? Number(formData.bmi) : 0,
    };

    if (useExternalData) {
      onSave?.(payload);
      return;
    }

    // Log edit if patient is discharged
    if (isPatientDischarged && physicalExamId) {
      try {
        await medicalRecordEditLogApi.create(visitId, {
          record_type: "physical_exam",
          record_id: physicalExamId,
          action: "edit",
          reason: editReason || "Edit setelah pasien pulang",
        });
      } catch (error) {
        console.error("Failed to log edit:", error);
      }
    }

    onSave?.(payload);
    resetEditMode();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    // If patient is discharged, verify PIN before saving
    if (!useExternalData && isPatientDischarged) {
      requestPINVerification(doSave);
      return;
    }

    doSave();
  };

  const bmiCategory = getBMICategory(formData.bmi);
  const painLocationOptions = useMemo(() => {
    const selected = (formData.pain_location || "").trim();
    if (!selected) return painLocationOptionsBase;
    if (painLocationOptionsBase.some((option) => option.value === selected))
      return painLocationOptionsBase;

    return [
      { value: selected, label: `${selected} (custom)` },
      ...painLocationOptionsBase,
    ];
  }, [formData.pain_location]);
  const systolicStatus = getVitalStatus(
    Number(formData.blood_pressure_systolic),
    90,
    120,
    80,
    129,
  );
  const diastolicStatus = getVitalStatus(
    Number(formData.blood_pressure_diastolic),
    60,
    80,
    50,
    89,
  );
  const heartRateStatus = getVitalStatus(Number(formData.heart_rate), 60, 100, 50, 110);
  const respiratoryStatus = getVitalStatus(
    Number(formData.respiratory_rate),
    12,
    20,
    10,
    24,
  );
  const temperatureStatus = getVitalStatus(
    Number(formData.temperature),
    36.1,
    37.2,
    35.5,
    37.9,
  );
  const spo2Status = getVitalStatus(
    Number(formData.oxygen_saturation),
    95,
    100,
    90,
    100,
  );
  const filledBodySections = Object.keys(checkedSections).filter(
    (k) => checkedSections[k],
  ).length;
  const isNoPain = formData.pain_location === "Tidak ada nyeri";
  const filledVitalSigns = [
    formData.general_condition ? 1 : 0,
    formData.consciousness ? 1 : 0,
    formData.upper_arm_circum ? 1 : 0,
    formData.head_circum ? 1 : 0,
    formData.waist ? 1 : 0,
  ].reduce((a, b) => a + b, 0) + (isNoPain ? 3 : (
    (formData.pain_method ? 1 : 0) +
    (Number(formData.pain_scale) > 0 ? 1 : 0) +
    (formData.pain_location ? 1 : 0)
  ));
  const filledPhysicalExam = filledBodySections + filledVitalSigns;
  const totalPhysicalExam = physicalExamSections.length + 8; // 13 body sections + 8 non-TTV core fields = 21
  const allPhysicalChecked = filledBodySections === physicalExamSections.length;

  useEffect(() => {
    if (loading) return;
    emitMedicalRecordTabIndicator(
      "physical-exam",
      `${filledPhysicalExam}/${totalPhysicalExam}`,
    );
  }, [filledPhysicalExam, loading]);

  // Auto-save draft to localStorage on every form change
  useEffect(() => {
    if (useExternalData) return;
    if (loading) return;
    saveFormDraft(`mr-draft-physical-exam-${visitId}`, {
      formData,
      checkedSections,
    });
  }, [formData, checkedSections, loading, visitId, useExternalData]);

  // Clear draft when save is confirmed by server
  useEffect(() => {
    if (useExternalData) return;
    const handler = (e: Event) => {
      const ev = e as CustomEvent<{ tabId: string; saved: boolean }>;
      if (ev.detail?.tabId === "physical-exam" && ev.detail.saved === true) {
        clearFormDraft(`mr-draft-physical-exam-${visitId}`);
      }
    };
    window.addEventListener(
      MEDICAL_RECORD_TAB_SAVED_EVENT,
      handler as EventListener,
    );
    return () =>
      window.removeEventListener(
        MEDICAL_RECORD_TAB_SAVED_EVENT,
        handler as EventListener,
      );
  }, [visitId, useExternalData]);

  if (loading) {
    return (
      <div>
        <div className="p-6">
          <div className="flex items-center justify-center py-8 gap-2">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span className="text-muted-foreground">Memuat data...</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="-mx-4 sm:-mx-5 -my-4 sm:-my-5">
      <div>
        {!useExternalData && (
          <div className="px-4 sm:px-5 pt-3 empty:hidden">
            <EditModeBanner
              isPatientDischarged={isPatientDischarged}
              isEditing={isEditing}
              onRequestEdit={handleRequestEdit}
              recordTypeLabel="Pemeriksaan Fisik"
            />
          </div>
        )}
        <form onSubmit={handleSubmit}>
          <fieldset
            disabled={isFormDisabled}
            className="divide-y divide-neutral-200 dark:divide-neutral-800 border-b border-neutral-200 dark:border-neutral-800 [&_input]:h-9 [&_[role=combobox]]:h-9 [&_input]:rounded-none [&_textarea]:rounded-none [&_[role=combobox]]:rounded-none [&_input]:text-xs [&_[role=combobox]]:text-xs"
          >
            {/* Section 1: Kondisi Umum & Tanda Vital */}
            <section className="px-4 sm:px-5 py-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
                  Kondisi Umum &amp; Tanda Vital
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {!useExternalData && !isFormDisabled && (
                    <>
                      {editingVitalId && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-8 rounded-none px-2.5 text-xs"
                          onClick={handleCancelEditVital}
                          disabled={savingVital}
                        >
                          Batal
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant={editingVitalId ? "default" : "outline"}
                        size="sm"
                        className="h-8 rounded-none px-3 text-xs"
                        onClick={handleSaveVitalEntry}
                        disabled={savingVital}
                      >
                        {savingVital ? (
                          <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                        ) : (
                          <Plus className="h-3.5 w-3.5 mr-1.5" />
                        )}
                        {editingVitalId ? "Simpan TTV" : "Tambah TTV"}
                      </Button>
                    </>
                  )}
                  {isEmergency && !isFormDisabled && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 rounded-none px-3 text-xs"
                      onClick={handleLoadFromTriage}
                    >
                      Ambil Data Triase
                    </Button>
                  )}
                </div>
              </div>

              {/* Kondisi Umum & Kesadaran */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="general_condition" className="text-xs font-medium">
                    Keadaan Umum
                  </Label>
                  <Combobox
                    allowCustomValue
                    options={getOptions("general_condition")}
                    value={formData.general_condition}
                    onValueChange={(v) => handleChange("general_condition", v)}
                    placeholder="Pilih keadaan umum"
                    searchPlaceholder="Cari keadaan umum..."
                    disabled={isFormDisabled}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="consciousness" className="text-xs font-medium">
                    Tingkat Kesadaran
                  </Label>
                  <Combobox
                    allowCustomValue
                    options={getOptions("consciousness_level")}
                    value={formData.consciousness}
                    onValueChange={(v) => handleChange("consciousness", v)}
                    placeholder="Pilih tingkat kesadaran"
                    searchPlaceholder="Cari tingkat kesadaran..."
                    disabled={isFormDisabled}
                  />
                </div>
              </div>

              {/* Tanda Vital (6 Kolom Sejajar) */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-1 min-h-[20px]">
                    <Label htmlFor="blood_pressure_systolic" className="text-xs font-medium">
                      Sistolik {isEmergency && <span className="text-destructive">*</span>}
                    </Label>
                    <div className="flex items-center gap-1">
                      {getVitalStatusLabel(systolicStatus) ? (
                        <Badge
                          variant="outline"
                          className={cn(
                            "rounded-none text-[9px] px-1 py-0 h-4",
                            getVitalStatusBadgeClass(systolicStatus),
                          )}
                        >
                          {getVitalStatusLabel(systolicStatus)}
                        </Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          className="hidden sm:inline-flex rounded-none text-[9px] px-1 py-0 h-4 bg-blue-50 text-blue-700 border-blue-200"
                        >
                          SatuSehat
                        </Badge>
                      )}
                    </div>
                  </div>
                  <div className="relative">
                    <Input
                      id="blood_pressure_systolic"
                      type="number"
                      placeholder="120"
                      value={formData.blood_pressure_systolic === "" ? "" : formData.blood_pressure_systolic}
                      onChange={(e) =>
                        handleChange(
                          "blood_pressure_systolic",
                          e.target.value === "" ? "" : Number(e.target.value),
                        )
                      }
                      required={isEmergency && vitalSigns.length === 0}
                      className={cn("pr-11", getVitalStatusInputClass(systolicStatus))}
                    />
                    <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-muted-foreground">
                      mmHg
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-1 min-h-[20px]">
                    <Label htmlFor="blood_pressure_diastolic" className="text-xs font-medium">
                      Diastolik {isEmergency && <span className="text-destructive">*</span>}
                    </Label>
                    <div className="flex items-center gap-1">
                      {getVitalStatusLabel(diastolicStatus) ? (
                        <Badge
                          variant="outline"
                          className={cn(
                            "rounded-none text-[9px] px-1 py-0 h-4",
                            getVitalStatusBadgeClass(diastolicStatus),
                          )}
                        >
                          {getVitalStatusLabel(diastolicStatus)}
                        </Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          className="hidden sm:inline-flex rounded-none text-[9px] px-1 py-0 h-4 bg-blue-50 text-blue-700 border-blue-200"
                        >
                          SatuSehat
                        </Badge>
                      )}
                    </div>
                  </div>
                  <div className="relative">
                    <Input
                      id="blood_pressure_diastolic"
                      type="number"
                      placeholder="80"
                      value={formData.blood_pressure_diastolic === "" ? "" : formData.blood_pressure_diastolic}
                      onChange={(e) =>
                        handleChange(
                          "blood_pressure_diastolic",
                          e.target.value === "" ? "" : Number(e.target.value),
                        )
                      }
                      required={isEmergency && vitalSigns.length === 0}
                      className={cn("pr-11", getVitalStatusInputClass(diastolicStatus))}
                    />
                    <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-muted-foreground">
                      mmHg
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-1 min-h-[20px]">
                    <Label htmlFor="heart_rate" className="text-xs font-medium">
                      Nadi {isEmergency && <span className="text-destructive">*</span>}
                    </Label>
                    <div className="flex items-center gap-1">
                      {getVitalStatusLabel(heartRateStatus) ? (
                        <Badge
                          variant="outline"
                          className={cn(
                            "rounded-none text-[9px] px-1 py-0 h-4",
                            getVitalStatusBadgeClass(heartRateStatus),
                          )}
                        >
                          {getVitalStatusLabel(heartRateStatus)}
                        </Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          className="hidden sm:inline-flex rounded-none text-[9px] px-1 py-0 h-4 bg-blue-50 text-blue-700 border-blue-200"
                        >
                          SatuSehat
                        </Badge>
                      )}
                    </div>
                  </div>
                  <div className="relative">
                    <Input
                      id="heart_rate"
                      type="number"
                      placeholder="80"
                      value={formData.heart_rate === "" ? "" : formData.heart_rate}
                      onChange={(e) =>
                        handleChange(
                          "heart_rate",
                          e.target.value === "" ? "" : Number(e.target.value),
                        )
                      }
                      required={isEmergency && vitalSigns.length === 0}
                      className={cn("pr-9", getVitalStatusInputClass(heartRateStatus))}
                    />
                    <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-muted-foreground">
                      x/m
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-1 min-h-[20px]">
                    <Label htmlFor="respiratory_rate" className="text-xs font-medium">
                      Napas {isEmergency && <span className="text-destructive">*</span>}
                    </Label>
                    <div className="flex items-center gap-1">
                      {getVitalStatusLabel(respiratoryStatus) ? (
                        <Badge
                          variant="outline"
                          className={cn(
                            "rounded-none text-[9px] px-1 py-0 h-4",
                            getVitalStatusBadgeClass(respiratoryStatus),
                          )}
                        >
                          {getVitalStatusLabel(respiratoryStatus)}
                        </Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          className="hidden sm:inline-flex rounded-none text-[9px] px-1 py-0 h-4 bg-blue-50 text-blue-700 border-blue-200"
                        >
                          SatuSehat
                        </Badge>
                      )}
                    </div>
                  </div>
                  <div className="relative">
                    <Input
                      id="respiratory_rate"
                      type="number"
                      placeholder="20"
                      value={formData.respiratory_rate === "" ? "" : formData.respiratory_rate}
                      onChange={(e) =>
                        handleChange(
                          "respiratory_rate",
                          e.target.value === "" ? "" : Number(e.target.value),
                        )
                      }
                      required={isEmergency && vitalSigns.length === 0}
                      className={cn("pr-9", getVitalStatusInputClass(respiratoryStatus))}
                    />
                    <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-muted-foreground">
                      x/m
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-1 min-h-[20px]">
                    <Label htmlFor="temperature" className="text-xs font-medium">
                      Suhu {isEmergency && <span className="text-destructive">*</span>}
                    </Label>
                    <div className="flex items-center gap-1">
                      {getVitalStatusLabel(temperatureStatus) ? (
                        <Badge
                          variant="outline"
                          className={cn(
                            "rounded-none text-[9px] px-1 py-0 h-4",
                            getVitalStatusBadgeClass(temperatureStatus),
                          )}
                        >
                          {getVitalStatusLabel(temperatureStatus)}
                        </Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          className="hidden sm:inline-flex rounded-none text-[9px] px-1 py-0 h-4 bg-blue-50 text-blue-700 border-blue-200"
                        >
                          SatuSehat
                        </Badge>
                      )}
                    </div>
                  </div>
                  <div className="relative">
                    <Input
                      id="temperature"
                      type="number"
                      step="0.1"
                      placeholder="36.5"
                      value={formData.temperature === "" ? "" : formData.temperature}
                      onChange={(e) =>
                        handleChange(
                          "temperature",
                          e.target.value === "" ? "" : Number(e.target.value),
                        )
                      }
                      required={isEmergency && vitalSigns.length === 0}
                      className={cn("pr-8", getVitalStatusInputClass(temperatureStatus))}
                    />
                    <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-muted-foreground">
                      °C
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-1 min-h-[20px]">
                    <Label htmlFor="oxygen_saturation" className="text-xs font-medium">
                      SpO2 {isEmergency && <span className="text-destructive">*</span>}
                    </Label>
                    <div className="flex items-center gap-1">
                      {getVitalStatusLabel(spo2Status) ? (
                        <Badge
                          variant="outline"
                          className={cn(
                            "rounded-none text-[9px] px-1 py-0 h-4",
                            getVitalStatusBadgeClass(spo2Status),
                          )}
                        >
                          {getVitalStatusLabel(spo2Status)}
                        </Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          className="hidden sm:inline-flex rounded-none text-[9px] px-1 py-0 h-4 bg-blue-50 text-blue-700 border-blue-200"
                        >
                          SatuSehat
                        </Badge>
                      )}
                    </div>
                  </div>
                  <div className="relative">
                    <Input
                      id="oxygen_saturation"
                      type="number"
                      placeholder="98"
                      value={formData.oxygen_saturation === "" ? "" : formData.oxygen_saturation}
                      onChange={(e) =>
                        handleChange(
                          "oxygen_saturation",
                          e.target.value === "" ? "" : Number(e.target.value),
                        )
                      }
                      required={isEmergency && vitalSigns.length === 0}
                      className={cn("pr-7", getVitalStatusInputClass(spo2Status))}
                    />
                    <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-muted-foreground">
                      %
                    </span>
                  </div>
                </div>
              </div>

              {/* Multi-input TTV: Riwayat Pengukuran TTV */}
              {!useExternalData && (
                <div className="border border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-900/40 p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-neutral-800 dark:text-neutral-200">
                      <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                      <span>Riwayat Pengukuran TTV</span>
                      <Badge
                        variant={vitalSigns.length > 0 ? "default" : "secondary"}
                        className="rounded-none text-[10px] px-1.5 py-0 h-4"
                      >
                        {vitalSigns.length > 0 ? "1/1" : "0/1"}
                      </Badge>
                      {vitalSigns.length > 0 && (
                        <span className="text-[11px] font-normal text-muted-foreground">
                          ({vitalSigns.length} entri)
                        </span>
                      )}
                    </div>
                    {editingVitalId && (
                      <Badge variant="outline" className="rounded-none text-[10px] bg-amber-50 text-amber-800 border-amber-300">
                        Mode Edit Entri TTV
                      </Badge>
                    )}
                  </div>

                  {vitalSigns.length > 0 ? (
                    <div className="overflow-x-auto border border-neutral-200 dark:border-neutral-800 bg-background">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-100/70 dark:bg-neutral-900 text-left text-[11px] text-muted-foreground">
                            <th className="px-2.5 py-1.5 font-medium">Waktu</th>
                            <th className="px-2.5 py-1.5 font-medium">TD (mmHg)</th>
                            <th className="px-2.5 py-1.5 font-medium">Nadi</th>
                            <th className="px-2.5 py-1.5 font-medium">RR</th>
                            <th className="px-2.5 py-1.5 font-medium">Suhu</th>
                            <th className="px-2.5 py-1.5 font-medium">SpO2</th>
                            <th className="px-2.5 py-1.5 font-medium">Petugas</th>
                            {!isFormDisabled && (
                              <th className="px-2.5 py-1.5 font-medium text-right">Aksi</th>
                            )}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                          {vitalSigns.map((entry) => (
                            <tr
                              key={entry.id}
                              className={cn(
                                "hover:bg-neutral-50 dark:hover:bg-neutral-900/50",
                                editingVitalId === entry.id && "bg-amber-50/70 dark:bg-amber-950/20",
                              )}
                            >
                              <td className="px-2.5 py-1.5 whitespace-nowrap">
                                {formatVitalDateTime(entry.measured_at)}
                              </td>
                              <td className="px-2.5 py-1.5 whitespace-nowrap font-medium">
                                {entry.blood_pressure || (entry.systolic || entry.diastolic ? `${entry.systolic || "-"}/${entry.diastolic || "-"}` : "-")}
                              </td>
                              <td className="px-2.5 py-1.5 whitespace-nowrap">
                                {entry.heart_rate ? `${entry.heart_rate} x/m` : "-"}
                              </td>
                              <td className="px-2.5 py-1.5 whitespace-nowrap">
                                {entry.respiratory_rate ? `${entry.respiratory_rate} x/m` : "-"}
                              </td>
                              <td className="px-2.5 py-1.5 whitespace-nowrap">
                                {entry.temperature ? `${entry.temperature} °C` : "-"}
                              </td>
                              <td className="px-2.5 py-1.5 whitespace-nowrap">
                                {entry.oxygen_saturation ? `${entry.oxygen_saturation}%` : "-"}
                              </td>
                              <td className="px-2.5 py-1.5 whitespace-nowrap text-muted-foreground">
                                {entry.measured_by?.full_name || entry.measured_by?.name || "-"}
                              </td>
                              {!isFormDisabled && (
                                <td className="px-2.5 py-1.5 whitespace-nowrap text-right">
                                  <div className="inline-flex items-center gap-1">
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      className="h-6 w-6 rounded-none"
                                      title="Edit TTV ini"
                                      onClick={() => handleEditVitalEntry(entry)}
                                    >
                                      <Pencil className="h-3 w-3" />
                                    </Button>
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      className="h-6 w-6 rounded-none text-destructive hover:text-destructive"
                                      title="Hapus TTV ini"
                                      onClick={() => setDeleteVitalTarget(entry)}
                                    >
                                      <Trash2 className="h-3 w-3" />
                                    </Button>
                                  </div>
                                </td>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="text-[11px] text-muted-foreground">
                      Belum ada riwayat pengukuran TTV. Isi nilai TTV di atas lalu klik <strong>Tambah TTV</strong> di kanan atas untuk mencatat pengukuran (waktu otomatis sesuai timestamp saat simpan).
                    </p>
                  )}
                </div>
              )}
            </section>

            {/* Section 2: Penilaian Skala Nyeri */}
            <section className="px-4 sm:px-5 py-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
                  Penilaian Skala Nyeri
                </div>
                <label
                  htmlFor="no_pain"
                  className="flex items-center gap-2.5 border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/50 px-2.5 h-8 cursor-pointer select-none"
                >
                  <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                    Tidak Ada Nyeri
                  </span>
                  <Switch
                    id="no_pain"
                    checked={formData.pain_location === "Tidak ada nyeri"}
                    onCheckedChange={(checked) => {
                      if (checked) {
                        handleChange("pain_location", "Tidak ada nyeri");
                        handleChange("pain_scale", 0);
                      } else {
                        handleChange("pain_location", "");
                      }
                    }}
                    disabled={isFormDisabled}
                  />
                </label>
              </div>

              {formData.pain_location === "Tidak ada nyeri" ? (
                <div className="flex items-center gap-2 border border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-900/30 px-3.5 py-2.5 text-xs text-muted-foreground">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span>
                    Pasien dikonfirmasi <strong className="text-foreground">tidak mengalami keluhan nyeri</strong> (Skala Nyeri: 0).
                  </span>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-4 items-start">
                  <div className="lg:col-span-3 space-y-1.5">
                    <Label htmlFor="pain_method" className="text-xs font-medium">
                      Metode Penilaian Nyeri
                    </Label>
                    <Select
                      value={formData.pain_method}
                      onValueChange={(value) => handleChange("pain_method", value)}
                      disabled={isFormDisabled}
                    >
                      <SelectTrigger id="pain_method" className="h-9 text-xs rounded-none">
                        <SelectValue placeholder="Pilih metode" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="nrs" className="text-xs">NRS (Numeric Rating Scale)</SelectItem>
                        <SelectItem value="wong_baker" className="text-xs">Wong-Baker FACES</SelectItem>
                        <SelectItem value="vas" className="text-xs">VAS (Visual Analog Scale)</SelectItem>
                        <SelectItem value="flacc" className="text-xs">FLACC (bayi/anak non-verbal)</SelectItem>
                        <SelectItem value="bps" className="text-xs">BPS (pasien ICU/ventilator)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="lg:col-span-4 space-y-1.5">
                    <Label htmlFor="pain_location" className="text-xs font-medium">
                      Lokasi Nyeri
                    </Label>
                    <Combobox
                      allowCustomValue
                      options={painLocationOptions}
                      value={formData.pain_location || ""}
                      onValueChange={(value) => handleChange("pain_location", value)}
                      placeholder="Pilih lokasi nyeri"
                      searchPlaceholder="Cari lokasi nyeri..."
                      emptyText="Lokasi tidak ditemukan"
                      disabled={isFormDisabled}
                    />
                  </div>

                  <div className="sm:col-span-2 lg:col-span-5 space-y-1.5">
                    <Label htmlFor="pain_scale" className="text-xs font-medium">
                      Skala Nyeri (0-10)
                    </Label>
                    {formData.pain_method === "wong_baker" ? (
                      <div className="grid grid-cols-6 gap-1.5">
                        {[0, 2, 4, 6, 8, 10].map((v) => (
                          <TooltipProvider key={v}>
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <button
                                  type="button"
                                  disabled={isFormDisabled}
                                  onClick={() => handleChange("pain_scale", v)}
                                  className={cn(
                                    "h-9 w-full text-lg cursor-pointer rounded-none border border-neutral-200 dark:border-neutral-800 transition-all",
                                    formData.pain_scale === v
                                      ? "bg-primary/10 ring-1 ring-primary border-primary"
                                      : "hover:bg-muted",
                                  )}
                                >
                                  {v === 0
                                    ? "😊"
                                    : v === 2
                                      ? "🙂"
                                      : v === 4
                                        ? "😐"
                                        : v === 6
                                          ? "🙁"
                                          : v === 8
                                            ? "😢"
                                            : "😭"}
                                </button>
                              </TooltipTrigger>
                              <TooltipContent>
                                <p className="text-xs">
                                  {v === 0
                                    ? "Tidak nyeri"
                                    : v === 2
                                      ? "Nyeri ringan"
                                      : v === 4
                                        ? "Nyeri sedang"
                                        : v === 6
                                          ? "Nyeri cukup berat"
                                          : v === 8
                                            ? "Nyeri berat"
                                            : "Nyeri sangat berat"}
                                </p>
                              </TooltipContent>
                            </Tooltip>
                          </TooltipProvider>
                        ))}
                      </div>
                    ) : (
                      <div className="grid grid-cols-11 gap-1">
                        {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => (
                          <button
                            key={v}
                            type="button"
                            disabled={isFormDisabled}
                            onClick={() => handleChange("pain_scale", v)}
                            className={cn(
                              "h-9 w-full text-xs font-semibold rounded-none transition-all",
                              formData.pain_scale === v
                                ? "ring-1 ring-neutral-900 dark:ring-white text-white " +
                                    (v <= 3
                                      ? "bg-green-600"
                                      : v <= 6
                                        ? "bg-yellow-500"
                                        : "bg-red-600")
                                : v <= 3
                                  ? "bg-green-100 hover:bg-green-200 text-green-800"
                                  : v <= 6
                                    ? "bg-yellow-100 hover:bg-yellow-200 text-yellow-800"
                                    : "bg-red-100 hover:bg-red-200 text-red-800",
                            )}
                          >
                            {v}
                          </button>
                        ))}
                      </div>
                    )}
                    <p className="text-[11px] text-muted-foreground">
                      {formData.pain_method === "flacc"
                        ? "FLACC: Face, Legs, Activity, Cry, Consolability"
                        : formData.pain_method === "bps"
                          ? "BPS: Behavioral Pain Scale (pasien sedasi/ventilator)"
                          : formData.pain_method === "wong_baker"
                            ? "Pilih ekspresi wajah yang sesuai dengan nyeri pasien"
                            : "0 = Tidak nyeri • 1-3 = Ringan • 4-6 = Sedang • 7-10 = Berat"}
                    </p>
                  </div>
                </div>
              )}
            </section>

            {/* Section 3: Antropometri & Status Gizi */}
            <section className="px-4 sm:px-5 py-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
                  Antropometri &amp; Status Gizi
                </div>
                <span className="text-[11px] text-muted-foreground">
                  Input ukuran dalam satuan kg dan cm
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-1 min-h-[20px]">
                    <Label htmlFor="weight" className="text-xs font-medium">
                      Berat Badan
                    </Label>
                    <Badge
                      variant="outline"
                      className="hidden sm:inline-flex rounded-none text-[9px] px-1 py-0 h-4 bg-blue-50 text-blue-700 border-blue-200"
                    >
                      SatuSehat
                    </Badge>
                  </div>
                  <div className="relative">
                    <Input
                      id="weight"
                      type="number"
                      step="0.1"
                      placeholder="70"
                      value={formData.weight === "" ? "" : formData.weight}
                      onChange={(e) =>
                        handleChange(
                          "weight",
                          e.target.value === "" ? "" : Number(e.target.value),
                        )
                      }
                      className="pr-8"
                    />
                    <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-muted-foreground">
                      kg
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-1 min-h-[20px]">
                    <Label htmlFor="height" className="text-xs font-medium">
                      Tinggi Badan
                    </Label>
                    <Badge
                      variant="outline"
                      className="hidden sm:inline-flex rounded-none text-[9px] px-1 py-0 h-4 bg-blue-50 text-blue-700 border-blue-200"
                    >
                      SatuSehat
                    </Badge>
                  </div>
                  <div className="relative">
                    <Input
                      id="height"
                      type="number"
                      step="0.1"
                      placeholder="170"
                      value={formData.height === "" ? "" : formData.height}
                      onChange={(e) =>
                        handleChange(
                          "height",
                          e.target.value === "" ? "" : Number(e.target.value),
                        )
                      }
                      className="pr-8"
                    />
                    <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-muted-foreground">
                      cm
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center min-h-[20px]">
                    <Label htmlFor="upper_arm_circum" className="text-xs font-medium">
                      Lingkar Lengan Atas
                    </Label>
                  </div>
                  <div className="relative">
                    <Input
                      id="upper_arm_circum"
                      type="number"
                      step="0.1"
                      placeholder="24"
                      value={formData.upper_arm_circum || ""}
                      onChange={(e) => handleChange("upper_arm_circum", e.target.value)}
                      className="pr-8"
                    />
                    <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-muted-foreground">
                      cm
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center min-h-[20px]">
                    <Label htmlFor="head_circum" className="text-xs font-medium">
                      Lingkar Kepala
                    </Label>
                  </div>
                  <div className="relative">
                    <Input
                      id="head_circum"
                      type="number"
                      step="0.1"
                      placeholder="52"
                      value={formData.head_circum || ""}
                      onChange={(e) => handleChange("head_circum", e.target.value)}
                      className="pr-8"
                    />
                    <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-muted-foreground">
                      cm
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center min-h-[20px]">
                    <Label htmlFor="waist" className="text-xs font-medium">
                      Lingkar Perut
                    </Label>
                  </div>
                  <div className="relative">
                    <Input
                      id="waist"
                      type="number"
                      step="0.1"
                      placeholder="80"
                      value={formData.waist || ""}
                      onChange={(e) => handleChange("waist", e.target.value)}
                      className="pr-8"
                    />
                    <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-muted-foreground">
                      cm
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-1 min-h-[20px]">
                    <Label className="text-xs font-medium">IMT / BMI</Label>
                    {formData.bmi > 0 && (
                      <Badge
                        variant="outline"
                        className={cn("rounded-none text-[9px] px-1 py-0 h-4", bmiCategory.color)}
                      >
                        {bmiCategory.label}
                      </Badge>
                    )}
                  </div>
                  <div className="flex items-center justify-between h-9 px-3 border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/50 rounded-none">
                    <span className="font-mono text-xs font-bold">
                      {formData.bmi || "-"}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      kg/m²
                    </span>
                  </div>
                </div>
              </div>
            </section>

            {/* Section 4: Pemeriksaan Fisik Sistem Organ */}
            <section className="px-4 sm:px-5 py-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
                    Pemeriksaan Fisik Sistem Organ
                  </div>
                  <Badge variant="secondary" className="rounded-none h-5 px-1.5 text-[10px] font-mono">
                    {filledBodySections}/{physicalExamSections.length} Diperiksa
                  </Badge>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleSetAllNormal}
                  disabled={isFormDisabled}
                  className="h-8 rounded-none px-3 text-xs gap-1.5"
                >
                  {allPhysicalChecked ? (
                    <>
                      <X className="h-3.5 w-3.5" />
                      Hapus Semua
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3.5 w-3.5" />
                      Semua Normal
                    </>
                  )}
                </Button>
              </div>

              <div className="w-full overflow-x-auto">
                {/* Mobile View */}
                <div className="space-y-2 md:hidden">
                  {physicalExamSections.map((section) => {
                    const isChecked = checkedSections[section.id] || false;
                    const value = formData[
                      section.id as keyof typeof formData
                    ] as string;

                    return (
                      <div
                        key={`mobile-${section.id}`}
                        className={cn(
                          "border border-neutral-200 dark:border-neutral-800 p-2.5",
                          isChecked && "bg-green-50/40 dark:bg-green-950/10",
                        )}
                      >
                        <div className="flex items-start gap-2">
                          <Checkbox
                            id={`mobile-check-${section.id}`}
                            checked={isChecked}
                            onCheckedChange={(checked) =>
                              handleCheckSection(section.id, checked as boolean)
                            }
                            disabled={isFormDisabled}
                            className="mt-0.5 rounded-none"
                          />
                          <div className="flex-1 min-w-0">
                            <Label
                              htmlFor={`mobile-check-${section.id}`}
                              className="text-xs font-semibold cursor-pointer"
                            >
                              {section.label}
                            </Label>
                            {isChecked ? (
                              <Textarea
                                id={`mobile-field-${section.id}`}
                                placeholder={`Hasil pemeriksaan ${section.label.toLowerCase()}...`}
                                value={value || ""}
                                onChange={(e) =>
                                  handleChange(section.id, e.target.value)
                                }
                                className="mt-1.5 min-h-[72px] resize-none text-xs rounded-none"
                                disabled={isFormDisabled}
                              />
                            ) : (
                              <p className="mt-0.5 text-[11px] text-muted-foreground italic">
                                Belum diperiksa
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table View */}
                <div className="hidden md:block w-full overflow-x-auto border border-neutral-200 dark:border-neutral-800">
                  <table className="w-full min-w-[680px] caption-bottom text-xs">
                    <thead>
                      <tr className="bg-neutral-50 dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800">
                        <th className="h-9 px-2 text-center align-middle font-bold uppercase tracking-wider text-muted-foreground w-[44px]">
                          ✓
                        </th>
                        <th className="h-9 px-3 text-left align-middle font-bold uppercase tracking-wider text-muted-foreground w-[150px]">
                          Bagian
                        </th>
                        <th className="h-9 px-3 text-left align-middle font-bold uppercase tracking-wider text-muted-foreground">
                          Hasil Pemeriksaan
                        </th>
                        <th className="h-9 px-2 text-center align-middle font-bold uppercase tracking-wider text-muted-foreground w-[44px]"></th>
                      </tr>
                    </thead>
                    <tbody className="[&_tr:last-child]:border-0">
                      {physicalExamSections.map((section) => {
                        const isChecked = checkedSections[section.id] || false;
                        const isExpanded = expandedRows[section.id] || false;
                        const value = formData[
                          section.id as keyof typeof formData
                        ] as string;

                        return (
                          <Fragment key={section.id}>
                            <tr
                              className={cn(
                                "border-b border-neutral-200 dark:border-neutral-800 transition-colors hover:bg-muted/40",
                                isChecked &&
                                  "bg-green-50/40 dark:bg-green-950/10 cursor-pointer hover:bg-green-100/40 dark:hover:bg-green-950/20",
                              )}
                              onClick={() =>
                                isChecked && toggleRowExpand(section.id)
                              }
                            >
                              <td
                                className="px-2 py-2 align-middle text-center"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <Checkbox
                                  id={`check-${section.id}`}
                                  checked={isChecked}
                                  onCheckedChange={(checked) =>
                                    handleCheckSection(
                                      section.id,
                                      checked as boolean,
                                    )
                                  }
                                  disabled={isFormDisabled}
                                  className="rounded-none"
                                />
                              </td>
                              <td className="px-3 py-2 align-middle font-semibold text-foreground">
                                {section.label}
                              </td>
                              <td className="px-3 py-2 align-middle">
                                {isChecked ? (
                                  <span className="text-xs text-muted-foreground line-clamp-1">
                                    {value || "-"}
                                  </span>
                                ) : (
                                  <span className="text-xs text-muted-foreground/50 italic">
                                    Belum diperiksa
                                  </span>
                                )}
                              </td>
                              <td className="px-2 py-1.5 align-middle text-center">
                                {isChecked && (
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    className="h-7 w-7 p-0 rounded-none"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      toggleRowExpand(section.id);
                                    }}
                                  >
                                    {isExpanded ? (
                                      <ChevronUp className="h-3.5 w-3.5" />
                                    ) : (
                                      <ChevronDown className="h-3.5 w-3.5" />
                                    )}
                                  </Button>
                                )}
                              </td>
                            </tr>
                            {isExpanded && (
                              <tr className="border-b border-neutral-200 dark:border-neutral-800">
                                <td colSpan={4} className="p-0">
                                  <div className="px-3.5 py-2.5 bg-neutral-50/60 dark:bg-neutral-900/40">
                                    <Textarea
                                      id={section.id}
                                      placeholder={`Hasil pemeriksaan ${section.label.toLowerCase()}...`}
                                      value={value || ""}
                                      onChange={(e) =>
                                        handleChange(section.id, e.target.value)
                                      }
                                      className="min-h-[68px] resize-none text-xs rounded-none bg-white dark:bg-neutral-950"
                                      disabled={isFormDisabled}
                                    />
                                  </div>
                                </td>
                              </tr>
                            )}
                          </Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Temuan Lain */}
              <div className="space-y-1.5 pt-1">
                <Label htmlFor="other_findings" className="text-xs font-medium">
                  Temuan Pemeriksaan Fisik Lainnya
                </Label>
                <Textarea
                  id="other_findings"
                  placeholder="Catat temuan pemeriksaan fisik tambahan atau spesifik lainnya..."
                  value={formData.other_findings}
                  onChange={(e) => handleChange("other_findings", e.target.value)}
                  className="min-h-[68px] resize-none text-xs rounded-none"
                />
              </div>
            </section>

            {/* Section 5: Pemeriksaan Penunjang Terkait */}
            <section className="px-4 sm:px-5 py-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
                  Pemeriksaan Penunjang Terkait
                </div>
                <span className="text-[11px] text-muted-foreground">
                  Centang pemeriksaan yang dilakukan untuk mengisi hasil
                </span>
              </div>

              {/* Mobile View */}
              <div className="md:hidden space-y-2">
                <div
                  className={cn(
                    "border border-neutral-200 dark:border-neutral-800 p-2.5",
                    formData.ecg_performed &&
                      "bg-purple-50/40 dark:bg-purple-950/10",
                  )}
                >
                  <div className="flex items-center gap-2">
                    <Checkbox
                      id="mobile-ecg-performed"
                      checked={formData.ecg_performed}
                      onCheckedChange={(checked) => {
                        handleChange("ecg_performed", checked as boolean);
                        if (!checked) {
                          handleChange("ecg_result", "");
                          handleChange("ecg_interpretation", "");
                          handleChange("ecg_notes", "");
                        }
                      }}
                      disabled={isFormDisabled}
                      className="rounded-none"
                    />
                    <Label
                      htmlFor="mobile-ecg-performed"
                      className="text-xs font-semibold cursor-pointer"
                    >
                      EKG / ECG
                    </Label>
                  </div>
                  {formData.ecg_performed && (
                    <div className="mt-2.5 space-y-2">
                      <Input
                        placeholder="Hasil EKG"
                        value={formData.ecg_result}
                        onChange={(e) => handleChange("ecg_result", e.target.value)}
                        disabled={isFormDisabled}
                      />
                      <Input
                        placeholder="Interpretasi"
                        value={formData.ecg_interpretation}
                        onChange={(e) => handleChange("ecg_interpretation", e.target.value)}
                        disabled={isFormDisabled}
                      />
                      <Textarea
                        placeholder="Catatan detail EKG"
                        value={formData.ecg_notes}
                        onChange={(e) => handleChange("ecg_notes", e.target.value)}
                        className="min-h-[80px] resize-none text-xs rounded-none"
                        disabled={isFormDisabled}
                      />
                    </div>
                  )}
                </div>

                <div
                  className={cn(
                    "border border-neutral-200 dark:border-neutral-800 p-2.5",
                    formData.ctg_performed &&
                      "bg-blue-50/40 dark:bg-blue-950/10",
                  )}
                >
                  <div className="flex items-center gap-2">
                    <Checkbox
                      id="mobile-ctg-performed"
                      checked={formData.ctg_performed}
                      onCheckedChange={(checked) => {
                        handleChange("ctg_performed", checked as boolean);
                        if (!checked) {
                          handleChange("ctg_result", "");
                          handleChange("ctg_interpretation", "");
                          handleChange("ctg_notes", "");
                        }
                      }}
                      disabled={isFormDisabled}
                      className="rounded-none"
                    />
                    <Label
                      htmlFor="mobile-ctg-performed"
                      className="text-xs font-semibold cursor-pointer"
                    >
                      CTG
                    </Label>
                  </div>
                  {formData.ctg_performed && (
                    <div className="mt-2.5 space-y-2">
                      <Input
                        placeholder="Hasil CTG"
                        value={formData.ctg_result}
                        onChange={(e) => handleChange("ctg_result", e.target.value)}
                        disabled={isFormDisabled}
                      />
                      <Input
                        placeholder="Interpretasi"
                        value={formData.ctg_interpretation}
                        onChange={(e) => handleChange("ctg_interpretation", e.target.value)}
                        disabled={isFormDisabled}
                      />
                      <Textarea
                        placeholder="Catatan detail CTG"
                        value={formData.ctg_notes}
                        onChange={(e) => handleChange("ctg_notes", e.target.value)}
                        className="min-h-[80px] resize-none text-xs rounded-none"
                        disabled={isFormDisabled}
                      />
                    </div>
                  )}
                </div>

                <div
                  className={cn(
                    "border border-neutral-200 dark:border-neutral-800 p-2.5",
                    formData.pelvic_performed &&
                      "bg-orange-50/40 dark:bg-orange-950/10",
                  )}
                >
                  <div className="flex items-center gap-2">
                    <Checkbox
                      id="mobile-pelvic-performed"
                      checked={formData.pelvic_performed}
                      onCheckedChange={(checked) => {
                        handleChange("pelvic_performed", checked as boolean);
                        if (!checked) {
                          handleChange("pelvic_result", "");
                          handleChange("pelvic_notes", "");
                        }
                      }}
                      disabled={isFormDisabled}
                      className="rounded-none"
                    />
                    <Label
                      htmlFor="mobile-pelvic-performed"
                      className="text-xs font-semibold cursor-pointer"
                    >
                      Pemeriksaan Pelvis
                    </Label>
                  </div>
                  {formData.pelvic_performed && (
                    <div className="mt-2.5 space-y-2">
                      <Input
                        placeholder="Hasil pemeriksaan pelvis"
                        value={formData.pelvic_result}
                        onChange={(e) => handleChange("pelvic_result", e.target.value)}
                        disabled={isFormDisabled}
                      />
                      <Textarea
                        placeholder="Catatan detail pelvis"
                        value={formData.pelvic_notes}
                        onChange={(e) => handleChange("pelvic_notes", e.target.value)}
                        className="min-h-[80px] resize-none text-xs rounded-none"
                        disabled={isFormDisabled}
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Desktop Table View */}
              <div className="hidden md:block w-full overflow-x-auto border border-neutral-200 dark:border-neutral-800">
                <table className="w-full min-w-[760px] caption-bottom text-xs">
                  <thead>
                    <tr className="bg-neutral-50 dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800">
                      <th className="h-9 px-2 text-center align-middle font-bold uppercase tracking-wider text-muted-foreground w-[44px]">
                        ✓
                      </th>
                      <th className="h-9 px-3 text-left align-middle font-bold uppercase tracking-wider text-muted-foreground w-[210px]">
                        Pemeriksaan
                      </th>
                      <th className="h-9 px-3 text-left align-middle font-bold uppercase tracking-wider text-muted-foreground">
                        Hasil Pemeriksaan
                      </th>
                      <th className="h-9 px-2 text-center align-middle font-bold uppercase tracking-wider text-muted-foreground w-[44px]"></th>
                    </tr>
                  </thead>
                  <tbody className="[&_tr:last-child]:border-0">
                    {/* ECG Row */}
                    <>
                      <tr
                        className={cn(
                          "border-b border-neutral-200 dark:border-neutral-800 transition-colors hover:bg-muted/40",
                          formData.ecg_performed &&
                            "bg-purple-50/40 dark:bg-purple-950/10 cursor-pointer hover:bg-purple-100/40 dark:hover:bg-purple-950/20",
                        )}
                        onClick={() =>
                          formData.ecg_performed &&
                          setExpandedRows((prev) => ({
                            ...prev,
                            ecg: !prev.ecg,
                          }))
                        }
                      >
                        <td
                          className="px-2 py-2.5 align-middle text-center"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Checkbox
                            id="ecg_performed"
                            checked={formData.ecg_performed}
                            onCheckedChange={(checked) => {
                              handleChange("ecg_performed", checked as boolean);
                              if (checked) {
                                setExpandedRows((prev) => ({ ...prev, ecg: true }));
                              } else {
                                setExpandedRows((prev) => ({ ...prev, ecg: false }));
                                handleChange("ecg_result", "");
                                handleChange("ecg_interpretation", "");
                                handleChange("ecg_notes", "");
                              }
                            }}
                            disabled={isFormDisabled}
                            className="rounded-none"
                          />
                        </td>
                        <td className="px-3 py-2.5 align-middle">
                          <div className="flex items-center gap-2">
                            <Heart
                              className={cn(
                                "h-3.5 w-3.5 shrink-0",
                                formData.ecg_performed
                                  ? "text-red-500"
                                  : "text-muted-foreground",
                              )}
                            />
                            <div>
                              <span className="font-semibold text-foreground">EKG / ECG</span>
                              <p className="text-[11px] text-muted-foreground">
                                Elektrokardiogram
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 align-middle">
                          {formData.ecg_performed ? (
                            formData.ecg_result || formData.ecg_interpretation ? (
                              <div className="space-y-0.5 text-xs">
                                {formData.ecg_result && (
                                  <p className="text-muted-foreground line-clamp-1">
                                    <span className="font-semibold text-foreground">Hasil:</span>{" "}
                                    {formData.ecg_result}
                                  </p>
                                )}
                                {formData.ecg_interpretation && (
                                  <p className="text-muted-foreground line-clamp-1">
                                    <span className="font-semibold text-foreground">Interpretasi:</span>{" "}
                                    {formData.ecg_interpretation}
                                  </p>
                                )}
                              </div>
                            ) : (
                              <span className="text-xs text-muted-foreground/50 italic">
                                Klik untuk mengisi detail
                              </span>
                            )
                          ) : (
                            <span className="text-xs text-muted-foreground/50 italic">
                              Belum dilakukan
                            </span>
                          )}
                        </td>
                        <td className="px-2 py-2 align-middle text-center">
                          {formData.ecg_performed && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-7 w-7 p-0 rounded-none"
                              onClick={(e) => {
                                e.stopPropagation();
                                setExpandedRows((prev) => ({
                                  ...prev,
                                  ecg: !prev.ecg,
                                }));
                              }}
                            >
                              {expandedRows.ecg ? (
                                <ChevronUp className="h-3.5 w-3.5" />
                              ) : (
                                <ChevronDown className="h-3.5 w-3.5" />
                              )}
                            </Button>
                          )}
                        </td>
                      </tr>
                      {expandedRows.ecg && (
                        <tr className="border-b border-neutral-200 dark:border-neutral-800">
                          <td colSpan={4} className="p-0">
                            <div className="px-3.5 py-3 bg-neutral-50/60 dark:bg-neutral-900/40 space-y-3">
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                <div className="space-y-1.5">
                                  <Label htmlFor="ecg_result" className="text-xs font-medium">
                                    Hasil EKG
                                  </Label>
                                  <Input
                                    id="ecg_result"
                                    placeholder="Sinus rhythm, HR 80x/menit..."
                                    value={formData.ecg_result}
                                    onChange={(e) => handleChange("ecg_result", e.target.value)}
                                    disabled={isFormDisabled}
                                    className="bg-white dark:bg-neutral-950"
                                  />
                                </div>
                                <div className="space-y-1.5">
                                  <Label htmlFor="ecg_interpretation" className="text-xs font-medium">
                                    Interpretasi
                                  </Label>
                                  <Input
                                    id="ecg_interpretation"
                                    placeholder="Normal / Abnormal"
                                    value={formData.ecg_interpretation}
                                    onChange={(e) => handleChange("ecg_interpretation", e.target.value)}
                                    disabled={isFormDisabled}
                                    className="bg-white dark:bg-neutral-950"
                                  />
                                </div>
                              </div>
                              <div className="space-y-1.5">
                                <Label htmlFor="ecg_notes" className="text-xs font-medium flex items-center gap-1.5">
                                  <FileText className="h-3.5 w-3.5" />
                                  Catatan Detail EKG
                                </Label>
                                <Textarea
                                  id="ecg_notes"
                                  placeholder={`Irama: Sinus rhythm\nRate: 80x/menit\nAxis: Normal\nKesimpulan: EKG dalam batas normal`}
                                  value={formData.ecg_notes}
                                  onChange={(e) => handleChange("ecg_notes", e.target.value)}
                                  className="min-h-[88px] resize-none font-mono text-xs rounded-none bg-white dark:bg-neutral-950"
                                  disabled={isFormDisabled}
                                />
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </>

                    {/* Pelvis Row */}
                    <>
                      <tr
                        className={cn(
                          "border-b border-neutral-200 dark:border-neutral-800 transition-colors hover:bg-muted/40",
                          formData.pelvic_performed &&
                            "bg-pink-50/40 dark:bg-pink-950/10 cursor-pointer hover:bg-pink-100/40 dark:hover:bg-pink-950/20",
                        )}
                        onClick={() =>
                          formData.pelvic_performed &&
                          setExpandedRows((prev) => ({
                            ...prev,
                            pelvic: !prev.pelvic,
                          }))
                        }
                      >
                        <td
                          className="px-2 py-2.5 align-middle text-center"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Checkbox
                            id="pelvic_performed"
                            checked={formData.pelvic_performed}
                            onCheckedChange={(checked) => {
                              handleChange("pelvic_performed", checked as boolean);
                              if (checked) {
                                setExpandedRows((prev) => ({ ...prev, pelvic: true }));
                              } else {
                                setExpandedRows((prev) => ({ ...prev, pelvic: false }));
                                handleChange("pelvic_result", "");
                                handleChange("pelvic_notes", "");
                              }
                            }}
                            disabled={isFormDisabled}
                            className="rounded-none"
                          />
                        </td>
                        <td className="px-3 py-2.5 align-middle">
                          <div className="flex items-center gap-2">
                            <Stethoscope
                              className={cn(
                                "h-3.5 w-3.5 shrink-0",
                                formData.pelvic_performed
                                  ? "text-pink-500"
                                  : "text-muted-foreground",
                              )}
                            />
                            <div>
                              <span className="font-semibold text-foreground">
                                Pemeriksaan Pelvis
                              </span>
                              <p className="text-[11px] text-muted-foreground">
                                Pemeriksaan panggul / ginekologi
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 align-middle">
                          {formData.pelvic_performed ? (
                            formData.pelvic_result ? (
                              <p className="text-xs text-muted-foreground line-clamp-1">
                                {formData.pelvic_result}
                              </p>
                            ) : (
                              <span className="text-xs text-muted-foreground/50 italic">
                                Klik untuk mengisi detail
                              </span>
                            )
                          ) : (
                            <span className="text-xs text-muted-foreground/50 italic">
                              Belum dilakukan
                            </span>
                          )}
                        </td>
                        <td className="px-2 py-2 align-middle text-center">
                          {formData.pelvic_performed && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-7 w-7 p-0 rounded-none"
                              onClick={(e) => {
                                e.stopPropagation();
                                setExpandedRows((prev) => ({
                                  ...prev,
                                  pelvic: !prev.pelvic,
                                }));
                              }}
                            >
                              {expandedRows.pelvic ? (
                                <ChevronUp className="h-3.5 w-3.5" />
                              ) : (
                                <ChevronDown className="h-3.5 w-3.5" />
                              )}
                            </Button>
                          )}
                        </td>
                      </tr>
                      {expandedRows.pelvic && (
                        <tr className="border-b border-neutral-200 dark:border-neutral-800">
                          <td colSpan={4} className="p-0">
                            <div className="px-3.5 py-3 bg-neutral-50/60 dark:bg-neutral-900/40 space-y-3">
                              <div className="space-y-1.5">
                                <Label htmlFor="pelvic_result" className="text-xs font-medium">
                                  Hasil Pemeriksaan Pelvis
                                </Label>
                                <Input
                                  id="pelvic_result"
                                  placeholder="Inspekulo: portio livide, OUE tertutup..."
                                  value={formData.pelvic_result}
                                  onChange={(e) => handleChange("pelvic_result", e.target.value)}
                                  disabled={isFormDisabled}
                                  className="bg-white dark:bg-neutral-950"
                                />
                              </div>
                              <div className="space-y-1.5">
                                <Label htmlFor="pelvic_notes" className="text-xs font-medium flex items-center gap-1.5">
                                  <FileText className="h-3.5 w-3.5" />
                                  Catatan Detail Pelvis
                                </Label>
                                <Textarea
                                  id="pelvic_notes"
                                  placeholder={`Inspekulo: ...\nVaginal Toucher: ...\nKesimpulan: ...`}
                                  value={formData.pelvic_notes}
                                  onChange={(e) => handleChange("pelvic_notes", e.target.value)}
                                  className="min-h-[76px] resize-none font-mono text-xs rounded-none bg-white dark:bg-neutral-950"
                                  disabled={isFormDisabled}
                                />
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </>

                    {/* CTG Row */}
                    <>
                      <tr
                        className={cn(
                          "border-b border-neutral-200 dark:border-neutral-800 transition-colors hover:bg-muted/40",
                          formData.ctg_performed &&
                            "bg-blue-50/40 dark:bg-blue-950/10 cursor-pointer hover:bg-blue-100/40 dark:hover:bg-blue-950/20",
                        )}
                        onClick={() =>
                          formData.ctg_performed &&
                          setExpandedRows((prev) => ({
                            ...prev,
                            ctg: !prev.ctg,
                          }))
                        }
                      >
                        <td
                          className="px-2 py-2.5 align-middle text-center"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Checkbox
                            id="ctg_performed"
                            checked={formData.ctg_performed}
                            onCheckedChange={(checked) => {
                              handleChange("ctg_performed", checked as boolean);
                              if (checked) {
                                setExpandedRows((prev) => ({ ...prev, ctg: true }));
                              } else {
                                setExpandedRows((prev) => ({ ...prev, ctg: false }));
                                handleChange("ctg_result", "");
                                handleChange("ctg_interpretation", "");
                                handleChange("ctg_notes", "");
                              }
                            }}
                            disabled={isFormDisabled}
                            className="rounded-none"
                          />
                        </td>
                        <td className="px-3 py-2.5 align-middle">
                          <div className="flex items-center gap-2">
                            <Activity
                              className={cn(
                                "h-3.5 w-3.5 shrink-0",
                                formData.ctg_performed
                                  ? "text-blue-500"
                                  : "text-muted-foreground",
                              )}
                            />
                            <div>
                              <span className="font-semibold text-foreground">CTG</span>
                              <p className="text-[11px] text-muted-foreground">
                                Cardiotocography (monitoring janin)
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 align-middle">
                          {formData.ctg_performed ? (
                            formData.ctg_result || formData.ctg_interpretation ? (
                              <div className="space-y-0.5 text-xs">
                                {formData.ctg_result && (
                                  <p className="text-muted-foreground line-clamp-1">
                                    <span className="font-semibold text-foreground">Hasil:</span>{" "}
                                    {formData.ctg_result}
                                  </p>
                                )}
                                {formData.ctg_interpretation && (
                                  <p className="text-muted-foreground line-clamp-1">
                                    <span className="font-semibold text-foreground">Interpretasi:</span>{" "}
                                    {formData.ctg_interpretation}
                                  </p>
                                )}
                              </div>
                            ) : (
                              <span className="text-xs text-muted-foreground/50 italic">
                                Klik untuk mengisi detail
                              </span>
                            )
                          ) : (
                            <span className="text-xs text-muted-foreground/50 italic">
                              Belum dilakukan
                            </span>
                          )}
                        </td>
                        <td className="px-2 py-2 align-middle text-center">
                          {formData.ctg_performed && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-7 w-7 p-0 rounded-none"
                              onClick={(e) => {
                                e.stopPropagation();
                                setExpandedRows((prev) => ({
                                  ...prev,
                                  ctg: !prev.ctg,
                                }));
                              }}
                            >
                              {expandedRows.ctg ? (
                                <ChevronUp className="h-3.5 w-3.5" />
                              ) : (
                                <ChevronDown className="h-3.5 w-3.5" />
                              )}
                            </Button>
                          )}
                        </td>
                      </tr>
                      {expandedRows.ctg && (
                        <tr>
                          <td colSpan={4} className="p-0">
                            <div className="px-3.5 py-3 bg-neutral-50/60 dark:bg-neutral-900/40 space-y-3 border-t border-neutral-200 dark:border-neutral-800">
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                <div className="space-y-1.5">
                                  <Label htmlFor="ctg_result" className="text-xs font-medium">
                                    Hasil CTG
                                  </Label>
                                  <Input
                                    id="ctg_result"
                                    placeholder="Baseline FHR: 140 bpm, Variabilitas: moderate..."
                                    value={formData.ctg_result}
                                    onChange={(e) => handleChange("ctg_result", e.target.value)}
                                    disabled={isFormDisabled}
                                    className="bg-white dark:bg-neutral-950"
                                  />
                                </div>
                                <div className="space-y-1.5">
                                  <Label htmlFor="ctg_interpretation" className="text-xs font-medium">
                                    Interpretasi
                                  </Label>
                                  <Input
                                    id="ctg_interpretation"
                                    placeholder="Reaktif / Non-Reaktif"
                                    value={formData.ctg_interpretation}
                                    onChange={(e) => handleChange("ctg_interpretation", e.target.value)}
                                    disabled={isFormDisabled}
                                    className="bg-white dark:bg-neutral-950"
                                  />
                                </div>
                              </div>
                              <div className="space-y-1.5">
                                <Label htmlFor="ctg_notes" className="text-xs font-medium flex items-center gap-1.5">
                                  <FileText className="h-3.5 w-3.5" />
                                  Catatan Detail CTG
                                </Label>
                                <Textarea
                                  id="ctg_notes"
                                  placeholder={`Baseline FHR: ...\nVariabilitas: ...\nAkselerasi: ...\nDeselerasi: ...\nKontraksi: ...\nKesimpulan: ...`}
                                  value={formData.ctg_notes}
                                  onChange={(e) => handleChange("ctg_notes", e.target.value)}
                                  className="min-h-[88px] resize-none font-mono text-xs rounded-none bg-white dark:bg-neutral-950"
                                  disabled={isFormDisabled}
                                />
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </>
                  </tbody>
                </table>
              </div>
            </section>

            {/* Submit Button (only if not using footerSaveOnly) */}
            {!isFormDisabled && !footerSaveOnly && (
              <div className="flex flex-col sm:flex-row sm:justify-end gap-2 px-4 sm:px-5 py-3">
                <Button type="submit" size="sm" className="h-8 rounded-none text-xs gap-1.5 w-full sm:w-auto">
                  <Save className="h-3.5 w-3.5" />
                  Simpan Pemeriksaan Fisik
                </Button>
              </div>
            )}
          </fieldset>
        </form>
      </div>
      {!useExternalData && (
        <>
          <EditConfirmDialog
            open={showEditDialog}
            onOpenChange={setShowEditDialog}
            editReason={editReason}
            onEditReasonChange={setEditReason}
            onConfirm={handleConfirmEdit}
          />
          <PINVerificationDialog
            open={showPINDialog}
            onOpenChange={setShowPINDialog}
            pin={pin}
            verifying={verifyingPIN}
            pinInputRefs={pinInputRefs}
            onPINChange={handlePINChange}
            onPINKeyDown={handlePINKeyDown}
            onVerify={handleVerifyPIN}
          />
          <AlertDialog
            open={!!deleteVitalTarget}
            onOpenChange={(open) => {
              if (!open) setDeleteVitalTarget(null);
            }}
          >
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Hapus Pengukuran TTV?</AlertDialogTitle>
                <AlertDialogDescription>
                  Data pengukuran TTV pada{" "}
                  {deleteVitalTarget ? formatVitalDateTime(deleteVitalTarget.measured_at) : ""}{" "}
                  akan dihapus dari riwayat pengukuran rekam medis ini.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Batal</AlertDialogCancel>
                <AlertDialogAction
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  onClick={handleConfirmDeleteVital}
                >
                  Hapus
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </>
      )}
    </div>
  );
}

