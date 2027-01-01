/**
 * rm-casemix-page.tsx
 * Halaman Rekam Medis Casemix — identik 100% dengan visits/show.tsx.
 * Di-render langsung dari router tanpa wrapper eklaim-detail.
 */
import { useState, useEffect, useMemo, useRef } from "react";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import { Loader2, Save, X, Download, Printer, Plus, Stethoscope } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/layout/page-shell";
import { formatPatientName } from "@/lib/print-utils";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { setCasemixContext } from "@/lib/api/client";
import { eklaimApi } from "@/lib/api/eklaim";
import type { EKlaim, OriginalRM } from "@/lib/api/eklaim";
import { medicalRecordsApi } from "@/lib/api/medical-records";
import {
  cpptApi,
  fallRiskApi,
  fluidBalanceApi,
  nursingCareApi,
  o2UsageApi,
  visitProceduresApi,
  visitsApi,
} from "@/lib/api";
import { emitMedicalRecordTabSaved } from "@/components/medical-record/tab-indicator";

import { PatientInfo } from "@/components/medical-record/patient-info";
import { MedicalRecordTabs } from "@/components/medical-record/medical-record-tabs";
import { BersalinForm } from "@/components/medical-record/bersalin-form";
import { TriageForm } from "@/components/medical-record/triage-form";
import { AnamnesisForm } from "@/components/medical-record/anamnesis-form";
import { PhysicalExamForm } from "@/components/medical-record/physical-exam-form";
import { BodyMarkerForm } from "@/components/medical-record/body-marker-form";
import { DiagnosisForm } from "@/components/medical-record/diagnosis-form";
import { AssessmentPlanForm } from "@/components/medical-record/assessment-plan-form";
import { DispositionForm } from "@/components/medical-record/disposition-form";
import { FollowUpLettersForm } from "@/components/medical-record/followup-letters-form";
import { MedicineOrderForm } from "@/components/medical-record/medicine-order-form";
import { MedicineTimesheetForm } from "@/components/medical-record/medicine-timesheet-form";
import { InformedConsentContainer } from "@/components/medical-record/informed-consent-container";
import { RadiologyOrderForm } from "@/components/medical-record/radiology-order-form";
import { LaboratoryOrderForm } from "@/components/medical-record/laboratory-order-form";
import { ConsultationOrderForm } from "@/components/medical-record/consultation-order-form";
import { LaboratoryWorkstation } from "@/components/medical-record/laboratory-workstation";
import { RadiologyWorkstation } from "@/components/medical-record/radiology-workstation";
import { PharmacyEditPrescription } from "@/components/medical-record/pharmacy-edit-prescription";
import { ProcedureForm } from "@/components/medical-record/procedure-form";
import { BHPUsageForm } from "@/components/medical-record/bhp-usage-form";
import { CPPTForm } from "@/components/medical-record/cppt-form";
import { FluidBalanceForm } from "@/components/medical-record/fluid-balance-form";
import { NursingCareForm } from "@/components/medical-record/nursing-care-form";
import { FallRiskForm } from "@/components/medical-record/fall-risk-form";
import { O2UsageForm } from "@/components/medical-record/o2-usage-form";
import { DischargePlanningForm } from "@/components/medical-record/discharge-planning-form";
import { BedTransferForm } from "@/components/medical-record/bed-transfer-form";
import { UnitTransferForm } from "@/components/medical-record/unit-transfer-form";
import { NutritionOrderForm } from "@/components/medical-record/nutrition-order-form";
import { ConsultationForm } from "@/components/medical-record/consultation-form";
import { SurgeryOrderForm } from "@/components/medical-record/surgery-order-form";
import { SurgeryWorkstation } from "@/components/medical-record/surgery-workstation";
import { SuratForm } from "@/components/medical-record/surat-form";
import { CasemixBillingEditor } from "./casemix-billing-editor";
import CetakanTab from "./cetakan-tab";

const FOOTER_ACTION_EVENT = "medical-record-footer-action";

const importableTabLabels: Record<string, string> = {
  triage: "Triase",
  anamnesis: "Anamnesis",
  "physical-exam": "Pemeriksaan Fisik",
  "body-marker": "Marker Tubuh",
  diagnosis: "Diagnosis",
  "assessment-plan": "Assessment & Plan",
  "prescription-edit": "Resep Obat",
  "laboratory-edit": "Laboratorium",
  "radiology-edit": "Radiologi",
  "surgery-edit": "Operasi",
  consultation: "Konsultasi",
  procedure: "Tindakan",
  cppt: "CPPT",
  "nursing-care": "Asuhan Keperawatan",
  "fall-risk": "Risiko Jatuh",
  "o2-usage": "Oksigen",
  "fluid-balance": "Balance Cairan",
  "discharge-planning": "Discharge Planning",
  disposition: "Pasien Pulang",
  billing: "Billing & Tagihan",
};

const normalizeDiagnosisImport = (diagnoses: any[]) => ({
  items: diagnoses.map((item) => ({
    icd10_code: item.icd10_code || "",
    icd10_name: item.icd10_name || "",
    diagnosis_type: item.diagnosis_type || (item.type === "primary" ? "primary" : "secondary"),
    clinical_status: item.clinical_status || "active",
    verification_status: item.verification_status || "confirmed",
    severity: item.severity || "",
    body_site: item.body_site || "",
    onset_date: item.onset_date || "",
    differential_diagnosis: item.differential_diagnosis || "",
    note: item.note || "",
  })),
});

const pickOriginalVisitProcedures = (originalRM: any, procedureType?: "laboratory" | "radiology") => {
  const procedures = Array.isArray(originalRM?.visit_procedures) ? originalRM.visit_procedures : [];
  if (!procedureType) return procedures;
  return procedures.filter((item: any) => {
    const type = item?.procedure?.procedure_type || item?.procedure_type;
    return type === procedureType;
  });
};

const pickOriginalTabData = (originalRM: any, tabId: string) => {
  switch (tabId) {
    case "triage":
      return originalRM?.triage;
    case "anamnesis":
      return originalRM?.anamnesis;
    case "physical-exam":
      return originalRM?.physical_examination;
    case "body-marker":
      return Array.isArray(originalRM?.body_marker?.items) && originalRM.body_marker.items.length > 0 ? originalRM.body_marker : null;
    case "diagnosis":
      return Array.isArray(originalRM?.diagnoses) && originalRM.diagnoses.length > 0
        ? normalizeDiagnosisImport(originalRM.diagnoses)
        : null;
    case "assessment-plan":
      return originalRM?.assessment_plan;
    case "disposition":
      return originalRM?.disposition;
    case "discharge-planning":
      return Array.isArray(originalRM?.discharge_planning?.items) && originalRM.discharge_planning.items.length > 0 ? originalRM.discharge_planning : null;
    case "procedure":
      return pickOriginalVisitProcedures(originalRM).length > 0 ? pickOriginalVisitProcedures(originalRM) : null;
    case "laboratory-edit":
      return pickOriginalVisitProcedures(originalRM, "laboratory").length > 0
        ? pickOriginalVisitProcedures(originalRM, "laboratory")
        : null;
    case "radiology-edit":
      return pickOriginalVisitProcedures(originalRM, "radiology").length > 0
        ? pickOriginalVisitProcedures(originalRM, "radiology")
        : null;
    case "prescription-edit":
      return Array.isArray(originalRM?.medicine_orders) && originalRM.medicine_orders.length > 0 ? originalRM.medicine_orders : null;
    case "cppt":
      return Array.isArray(originalRM?.cppts) && originalRM.cppts.length > 0 ? originalRM.cppts : null;
    case "nursing-care":
      return Array.isArray(originalRM?.nursing_cares) && originalRM.nursing_cares.length > 0 ? originalRM.nursing_cares : null;
    case "fall-risk":
      return Array.isArray(originalRM?.fall_risks) && originalRM.fall_risks.length > 0 ? originalRM.fall_risks : null;
    case "o2-usage":
      return Array.isArray(originalRM?.o2_usages) && originalRM.o2_usages.length > 0 ? originalRM.o2_usages : null;
    case "fluid-balance":
      return Array.isArray(originalRM?.fluid_balances) && originalRM.fluid_balances.length > 0 ? originalRM.fluid_balances : null;
    default:
      return null;
  }
};

const toRecordDate = (value: any) => value || new Date().toISOString();

const cpptPayload = (item: any) => ({
  record_date: toRecordDate(item.record_date),
  profession: item.profession || "dokter",
  cppt_format: item.cppt_format || "soap",
  subjective: item.subjective || "",
  objective: item.objective || "",
  assessment: item.assessment || "",
  plan: item.plan || "",
  instruction: item.instruction || "",
  blood_pressure: item.blood_pressure || "",
  heart_rate: Number(item.heart_rate || 0),
  respiratory_rate: Number(item.respiratory_rate || 0),
  temperature: item.temperature || "",
  oxygen_saturation: Number(item.oxygen_saturation || 0),
  pain_scale: Number(item.pain_scale || 0),
});

const nursingPayload = (item: any) => ({
  record_date: toRecordDate(item.record_date),
  shift_type: item.shift_type || "",
  chief_complaint: item.chief_complaint || "",
  pain_assessment: item.pain_assessment || "",
  pain_scale: Number(item.pain_scale || 0),
  consciousness_level: item.consciousness_level || "",
  functional_status: item.functional_status || "",
  fall_risk_assessment: item.fall_risk_assessment || "",
  fall_risk_score: Number(item.fall_risk_score || 0),
  nutrition_assessment: item.nutrition_assessment || "",
  skin_assessment: item.skin_assessment || "",
  pressure_ulcer_risk: item.pressure_ulcer_risk || "",
  blood_pressure: item.blood_pressure || "",
  heart_rate: Number(item.heart_rate || 0),
  respiratory_rate: Number(item.respiratory_rate || 0),
  temperature: item.temperature || "",
  oxygen_saturation: Number(item.oxygen_saturation || 0),
  nursing_diagnosis: item.nursing_diagnosis || "",
  nursing_diagnosis_code: item.nursing_diagnosis_code || "",
  problem_etiology: item.problem_etiology || "",
  signs_symptoms: item.signs_symptoms || "",
  nursing_outcome: item.nursing_outcome || "",
  nursing_intervention: item.nursing_intervention || "",
  implementation: item.implementation || "",
  patient_response: item.patient_response || "",
  evaluation_subjective: item.evaluation_subjective || "",
  evaluation_objective: item.evaluation_objective || "",
  evaluation_analysis: item.evaluation_analysis || "",
  evaluation_planning: item.evaluation_planning || "",
  problem_status: item.problem_status || "",
  notes: item.notes || "",
});

const fluidPayload = (item: any) => ({
  record_date: toRecordDate(item.record_date),
  shift_type: item.shift_type || "pagi",
  oral_drink: Number(item.oral_drink || 0),
  oral_food: Number(item.oral_food || 0),
  oral_medicine: Number(item.oral_medicine || 0),
  iv_fluid: Number(item.iv_fluid || 0),
  iv_medicine: Number(item.iv_medicine || 0),
  blood_product: Number(item.blood_product || 0),
  enteral_feed: Number(item.enteral_feed || 0),
  other_intake: Number(item.other_intake || 0),
  other_intake_note: item.other_intake_note || "",
  urine_amount: Number(item.urine_amount || 0),
  urine_color: item.urine_color || "",
  urine_catheter: Boolean(item.urine_catheter),
  feces_amount: Number(item.feces_amount || 0),
  feces_freq: Number(item.feces_freq || 0),
  feces_type: item.feces_type || "",
  vomit_amount: Number(item.vomit_amount || 0),
  vomit_freq: Number(item.vomit_freq || 0),
  drain_amount: Number(item.drain_amount || 0),
  drain_type: item.drain_type || "",
  drain_color: item.drain_color || "",
  blood_loss: Number(item.blood_loss || 0),
  blood_loss_note: item.blood_loss_note || "",
  iwl: Number(item.iwl || 0),
  other_output: Number(item.other_output || 0),
  other_output_note: item.other_output_note || "",
  notes: item.notes || "",
});

export default function RMCasemixPage() {
  // Route: /eklaim/data-klaim/:id/rekam-medis
  // :id = eklaimId
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { toast } = useToast();

  const eklaimId = Number(id);

  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<EKlaim | null>(null);
  const [originalRM, setOriginalRM] = useState<OriginalRM>({});
  const [visit, setVisit] = useState<any>(null);
  const [activeTab, setActiveTab] = useState("anamnesis");
  const [suratInitialType, setSuratInitialType] = useState<React.ComponentProps<typeof SuratForm>["initialType"]>(undefined);
  const containerRef = useRef<HTMLDivElement>(null);
  const [downloadConfirmOpen, setDownloadConfirmOpen] = useState(false);
  const [downloadingOriginal, setDownloadingOriginal] = useState(false);
  const [pharmacySourceDialogOpen, setPharmacySourceDialogOpen] = useState(false);
  const [selectedOriginalPharmacyOrderId, setSelectedOriginalPharmacyOrderId] = useState<number | null>(null);
  const [pharmacyRefreshKey, setPharmacyRefreshKey] = useState(0);
  const [printDrawerOpen, setPrintDrawerOpen] = useState(() => searchParams.get("cetakan") === "1");
  const [frontendImportedData, setFrontendImportedData] = useState<Record<string, any>>({});

  const clearFrontendImportedTab = (tabId: string) => {
    setFrontendImportedData((prev) => {
      const next = { ...prev };
      delete next[tabId];
      return next;
    });
  };

  // Activate casemix context immediately
  useEffect(() => {
    setCasemixContext(true, eklaimId);
    return () => setCasemixContext(false);
  }, [eklaimId]);

  useEffect(() => {
    setPrintDrawerOpen(searchParams.get("cetakan") === "1");
  }, [searchParams]);

  const handlePrintDrawerOpenChange = (open: boolean) => {
    setPrintDrawerOpen(open);
    const next = new URLSearchParams(searchParams);
    if (open) {
      next.set("cetakan", "1");
    } else {
      next.delete("cetakan");
    }
    setSearchParams(next, { replace: true });
  };

  // Load eklaim detail to get the linked visit object
  const loadCasemixVisitAndDetail = async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const res = await eklaimApi.getDetail(eklaimId);
      const eklaimData = res.data || res; // Fallback in case api interceptor unwraps it

      // Backend preloads Visit, but Visit.Registration.Patient might be empty in the EKlaim context.
      // Or if visit_id is 0, visit is null. We polyfill it from eklaimData.patient so PatientInfo component renders correctly.
      let eklaimVisit = eklaimData.visit;
      const targetVisitId = Number(
        eklaimData.visit_id ||
        eklaimData.visit?.id ||
        eklaimData.sep?.visit_id ||
        0
      );
      if (targetVisitId > 0) {
        const fullVisitRes = await visitsApi.getById(targetVisitId).catch(() => null);
        if (fullVisitRes?.data) {
          eklaimVisit = fullVisitRes.data;
        }
      }

      const fallbackPatient = eklaimData.patient || eklaimData.sep?.patient || {
        id: eklaimData.patient_id || 0,
        nama_lengkap: eklaimData.nama_pasien || "Pasien Tidak Diketahui",
        no_rm: eklaimData.no_rm || "-",
        bpjs_number: eklaimData.no_kartu || "-"
      };

      if (!eklaimVisit) {
        // If there is no visit, construct a synthetic visit object
        eklaimVisit = {
          id: eklaimData.visit_id || 0,
          visit_number: "-",
          visit_type: eklaimData.jenis_rawat === "1" ? "inpatient" : "outpatient",
          status: "completed",
          registration: {
            registration_number: eklaimData.sep?.no_sep || eklaimData.no_sep || "-",
            payment_method: "bpjs",
            patient: fallbackPatient
          }
        };
      } else if (eklaimVisit) {
        if (!eklaimVisit.registration?.patient) {
          eklaimVisit.registration = {
            ...(eklaimVisit.registration || {}),
            patient: fallbackPatient
          };
        }
      }

      setDetail({ ...eklaimData, visit: eklaimVisit });
      setOriginalRM(res?.original_rm || {});
      setVisit(eklaimVisit);
    } catch {
      toast({ title: "Gagal memuat data kunjungan", variant: "destructive" });
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    void loadCasemixVisitAndDetail(false);
  }, [eklaimId]);

  const resolvedVisitId = useMemo(() => {
    const candidates = [
      visit?.id,
      visit?.visit_id,
      visit?.registration?.visit_id,
      visit?.sep?.visit_id,
      visit?.sep?.visit?.id,
    ];
    for (const value of candidates) {
      const n = Number(value);
      if (Number.isFinite(n) && n > 0) return n;
    }
    return 0;
  }, [visit]);

  if (loading) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const visitId = resolvedVisitId;
  const patientId = visit?.registration?.patient?.id || 0;

  // Flags — identical logic to visits/show.tsx
  const isEmergency = visit?.room?.service_type === "gawat_darurat";
  const isInpatient = visit?.room?.service_type === "rawat_inap";
  const isPharmacy = visit?.visit_type === "pharmacy";
  const isRadiology = visit?.visit_type === "radiology";
  const isLaboratory = visit?.visit_type === "lab";
  const isConsultation = visit?.visit_type === "consultation" && !!visit?.referral_from;
  const isSurgery = visit?.visit_type === "surgery";
  const isFemale = visit?.registration?.patient?.jenis_kelamin === "P";
  const allowedServiceTypes = ["rawat_jalan", "rawat_inap", "gawat_darurat"];
  const showProcedureTab = allowedServiceTypes.includes(visit?.room?.service_type || "");
  const activeTabLabel = importableTabLabels[activeTab] || activeTab;
  const canDownloadOriginalForActiveTab = Boolean(importableTabLabels[activeTab]);
  const canQuickAddAction =
    visitId > 0 &&
    (activeTab === "prescription-edit" ||
      activeTab === "laboratory-edit" ||
      activeTab === "radiology-edit" ||
      activeTab === "surgery-edit" ||
      activeTab === "consultation");
  const originalPharmacyOrders = Array.isArray(originalRM?.medicine_orders) ? originalRM.medicine_orders : [];

  const handleQuickAddClick = async () => {
    if (activeTab === "prescription-edit") {
      window.dispatchEvent(new CustomEvent("rm-duplicate-add-pharmacy-medicine"));
      return;
    }
    if (activeTab === "laboratory-edit") {
      window.dispatchEvent(new CustomEvent("rm-duplicate-add-lab-order"));
      return;
    }
    if (activeTab === "radiology-edit") {
      window.dispatchEvent(new CustomEvent("rm-duplicate-add-radiology-order"));
      return;
    }
    if (activeTab === "surgery-edit" || activeTab === "consultation") {
      const orderType = activeTab === "surgery-edit" ? "surgery" : "consultation";
      try {
        await eklaimApi.createProcedureOrder(eklaimId, {
          order_type: orderType,
          ordered_by_id: visit?.doctor?.id ? Number(visit.doctor.id) : undefined,
        });
        window.dispatchEvent(new CustomEvent("refresh-final-visit"));
        toast({
          variant: "success",
          title: "Order duplikat dibuat",
          description: `Order ${orderType === "surgery" ? "operasi" : "konsultasi"} casemix baru berhasil ditambahkan.`,
        });
      } catch (err: any) {
        toast({
          variant: "destructive",
          title: "Gagal menambah order",
          description: err?.response?.data?.error || "Tidak dapat membuat order duplikat.",
        });
      }
    }
  };

  const handleSaveTriage = async (data: any) => {
    try {
      await medicalRecordsApi.saveTriage(visitId, data);
      clearFrontendImportedTab("triage");
      emitMedicalRecordTabSaved("triage", true);
      toast({ title: "Berhasil", description: "Data triase casemix berhasil disimpan" });
    } catch (error: any) {
      toast({ variant: "destructive", title: "Error", description: error.response?.data?.error || "Gagal menyimpan triase casemix" });
    }
  };

  const handleSaveAnamnesis = async (data: any) => {
    try {
      await medicalRecordsApi.saveAnamnesis(visitId, data);
      clearFrontendImportedTab("anamnesis");
      emitMedicalRecordTabSaved("anamnesis", true);
      toast({ title: "Berhasil", description: "Data anamnesis casemix berhasil disimpan" });
    } catch (error: any) {
      toast({ variant: "destructive", title: "Error", description: error.response?.data?.error || "Gagal menyimpan anamnesis casemix" });
    }
  };

  const handleSavePhysicalExam = async (data: any) => {
    try {
      await medicalRecordsApi.savePhysicalExam(visitId, data);
      clearFrontendImportedTab("physical-exam");
      emitMedicalRecordTabSaved("physical-exam", true);
      toast({ title: "Berhasil", description: "Data pemeriksaan fisik casemix berhasil disimpan" });
    } catch (error: any) {
      toast({ variant: "destructive", title: "Error", description: error.response?.data?.error || "Gagal menyimpan pemeriksaan fisik casemix" });
    }
  };

  const handleSaveDiagnosis = async (data: any) => {
    try {
      await medicalRecordsApi.saveDiagnosis(visitId, data);
      clearFrontendImportedTab("diagnosis");
      emitMedicalRecordTabSaved("diagnosis", true);
      toast({ title: "Berhasil", description: "Data diagnosis casemix berhasil disimpan" });
    } catch (error: any) {
      toast({ variant: "destructive", title: "Error", description: error.response?.data?.error || "Gagal menyimpan diagnosis casemix" });
    }
  };

  const handleSaveAssessmentPlan = async (data: any) => {
    try {
      await medicalRecordsApi.saveAssessmentPlan(visitId, data);
      clearFrontendImportedTab("assessment-plan");
      emitMedicalRecordTabSaved("assessment-plan", true);
      toast({ title: "Berhasil", description: "Data assessment & plan casemix berhasil disimpan" });
    } catch (error: any) {
      toast({ variant: "destructive", title: "Error", description: error.response?.data?.error || "Gagal menyimpan assessment & plan casemix" });
    }
  };

  const handleConfirmDownloadOriginal = async () => {
    if (!canDownloadOriginalForActiveTab) {
      toast({
        title: "Belum tersedia",
        description: `Unduh data RM asli untuk tab ${activeTabLabel} belum tersedia.`,
        variant: "destructive",
      });
      setDownloadConfirmOpen(false);
      return;
    }

    try {
      setDownloadingOriginal(true);

      if (activeTab === "prescription-edit") return;

      const response = await eklaimApi.getDetail(eklaimId);
      const originalRM = response?.original_rm || {};
      const importedData = pickOriginalTabData(originalRM, activeTab);

      if (!importedData) {
        toast({
          title: "Data RM asli tidak ditemukan",
          description: `Tidak ada data ${activeTabLabel} pada rekam medis asli.`,
          variant: "destructive",
        });
        return;
      }

      setFrontendImportedData((prev) => ({
        ...prev,
        [activeTab]: Array.isArray(importedData) ? [...importedData] : { ...importedData, __imported_at: Date.now() },
      }));
      emitMedicalRecordTabSaved(activeTab, false);
      toast({
        title: "Data dimuat ke form",
        description: `Data ${activeTabLabel} dari RM asli sudah ditempel di layar. Tekan Simpan untuk menyimpan ke RM duplicate.`,
      });
    } catch (error: any) {
      toast({
        title: "Gagal mengunduh data RM asli",
        description: error.response?.data?.error || "Data RM asli gagal diambil.",
        variant: "destructive",
      });
    } finally {
      setDownloadingOriginal(false);
      setDownloadConfirmOpen(false);
    }
  };

  const saveImportedOriginalTab = async (tabId: string, importedData: any) => {
    const list = Array.isArray(importedData) ? importedData : [];
    if (tabId === "body-marker") {
      const items = Array.isArray(importedData) ? importedData : importedData?.items;
      if (!Array.isArray(items) || items.length === 0) return false;
      await medicalRecordsApi.saveBodyMarkers(visitId, { items });
      clearFrontendImportedTab(tabId);
      emitMedicalRecordTabSaved(tabId, true);
      toast({ title: "Berhasil", description: `Data ${importableTabLabels[tabId]} berhasil disimpan ke RM duplicate.` });
      return true;
    }
    if (tabId === "discharge-planning") {
      const items = Array.isArray(importedData) ? importedData : importedData?.items;
      if (!Array.isArray(items) || items.length === 0) return false;
      await medicalRecordsApi.saveDischargePlanning(visitId, { items });
      clearFrontendImportedTab(tabId);
      emitMedicalRecordTabSaved(tabId, true);
      toast({ title: "Berhasil", description: `Data ${importableTabLabels[tabId]} berhasil disimpan ke RM duplicate.` });
      return true;
    }

    if (list.length === 0) return false;

    switch (tabId) {
      case "procedure":
      case "laboratory-edit":
      case "radiology-edit": {
        const procedureTypeFilter =
          tabId === "laboratory-edit" ? "laboratory" : tabId === "radiology-edit" ? "radiology" : null;
        const filteredList = procedureTypeFilter
          ? list.filter((item: any) => (item?.procedure?.procedure_type || item?.procedure_type) === procedureTypeFilter)
          : list;
        const existing = await visitProceduresApi.getAll(visitId);
        const existingItems = existing.data?.data || [];
        const deletableItems = procedureTypeFilter
          ? existingItems.filter((item: any) => (item?.procedure?.procedure_type || item?.procedure_type) === procedureTypeFilter)
          : existingItems;
        await Promise.all(deletableItems.map((item: any) => visitProceduresApi.delete(visitId, item.id)));
        for (const item of filteredList) {
          const created = await visitProceduresApi.create(visitId, {
            procedure_id: Number(item.procedure_id || item.procedure?.id || 0),
            notes: item.notes || "",
          });
          const createdId = created.data?.data?.id;
          if (createdId) {
            await visitProceduresApi.saveResults(visitId, createdId, {
              status: item.status || "completed",
              notes: item.notes || "",
              results: (item.results || []).map((result: any) => ({
                parameter_id: Number(result.parameter_id || result.parameter?.id || 0),
                value: result.value || "",
                num_value: Number(result.num_value || 0),
                is_abnormal: Boolean(result.is_abnormal),
                is_critical: Boolean(result.is_critical),
              })).filter((result: any) => result.parameter_id > 0),
            });
          }
        }
        break;
      }
      case "cppt": {
        const existing = await cpptApi.getAll(visitId);
        await Promise.all((existing.data?.data || []).map((item: any) => cpptApi.delete(visitId, item.id)));
        for (const item of list) await cpptApi.create(visitId, cpptPayload(item) as any);
        break;
      }
      case "nursing-care": {
        const existing = await nursingCareApi.getAll(visitId);
        await Promise.all((existing.data?.data || []).map((item: any) => nursingCareApi.delete(visitId, item.id)));
        for (const item of list) await nursingCareApi.create(visitId, nursingPayload(item) as any);
        break;
      }
      case "fluid-balance": {
        const existing = await fluidBalanceApi.getAll(visitId);
        await Promise.all((existing.data?.data || []).map((item: any) => fluidBalanceApi.delete(visitId, item.id)));
        for (const item of list) await fluidBalanceApi.create(visitId, fluidPayload(item) as any);
        break;
      }
      case "fall-risk": {
        const existing = await fallRiskApi.getAll(visitId);
        await Promise.all((existing.data?.data || []).map((item: any) => fallRiskApi.delete(visitId, item.id)));
        for (const item of list) {
          await fallRiskApi.create(visitId, {
            record_date: toRecordDate(item.record_date),
            scale_type: item.scale_type || "morse",
            items_json: item.items_json || "{}",
            total_score: Number(item.total_score || 0),
            risk_level: item.risk_level || "",
            risk_action: item.risk_action || "",
            notes: item.notes || "",
          });
        }
        break;
      }
      case "o2-usage": {
        const existing = await o2UsageApi.getAll(visitId);
        await Promise.all((existing.data?.data || []).map((item: any) => o2UsageApi.delete(visitId, item.id)));
        for (const item of list) {
          const created = await o2UsageApi.start(visitId, {
            tank_type: item.tank_type || "",
            flow_rate: Number(item.flow_rate || 0),
            delivery_method: item.delivery_method || "",
            started_at: item.started_at,
            base_price: Number(item.base_price || 0),
            notes: item.notes || "",
          });
          const createdId = created.data?.data?.id;
          if (createdId && item.stopped_at) {
            await o2UsageApi.stop(visitId, createdId, {
              stopped_at: item.stopped_at,
              base_price: Number(item.base_price || 0),
            });
          }
        }
        break;
      }
      default:
        return false;
    }

    clearFrontendImportedTab(tabId);
    emitMedicalRecordTabSaved(tabId, true);
    toast({ title: "Berhasil", description: `Data ${importableTabLabels[tabId]} berhasil disimpan ke RM duplicate.` });
    return true;
  };

  const triggerActiveTabSave = (): boolean => {
    if (!activeTab || !containerRef.current) return false;

    const activePane = containerRef.current.querySelector<HTMLElement>(`[data-mr-tab-pane="${activeTab}"]`);
    if (!activePane) return false;

    const activeForm = activePane.querySelector<HTMLFormElement>("form");
    if (activeForm) {
      activeForm.requestSubmit();
      return true;
    }

    const inlineSavePattern = /^(simpan|final|kirim|tambah|tambahkan|selesai|simpan (triage|anamnesis|pemeriksaan|diagnosa|assessment|disposisi|order|cppt|balance|asuhan))/i;
    const candidate = Array.from(activePane.querySelectorAll<HTMLButtonElement>("button")).find((button) => {
      if (button.disabled) return false;
      const label = (button.textContent || "").trim().toLowerCase();
      return inlineSavePattern.test(label);
    });

    if (candidate) {
      candidate.click();
      return true;
    }

    return false;
  };

  const handleSaveActiveTabFromFooter = () => {
    if (
      activeTab === "laboratory-edit" ||
      activeTab === "radiology-edit" ||
      activeTab === "surgery-edit" ||
      activeTab === "billing"
    ) {
      const targetTabId =
        activeTab === "laboratory-edit"
          ? "laboratory-workstation"
          : activeTab === "radiology-edit"
            ? "radiology-workstation"
            : activeTab === "surgery-edit"
              ? "surgery-workstation"
              : "billing";
      const detail = {
        tabId: targetTabId,
        action: "save" as const,
        handled: false,
      };
      window.dispatchEvent(new CustomEvent(FOOTER_ACTION_EVENT, { detail }));
      if (!detail.handled) {
        toast({
          title: "Simpan tidak tersedia",
          description: "Aksi simpan workstation belum tersedia.",
          variant: "destructive",
        });
      }
      return;
    }

    const importedData = frontendImportedData[activeTab];
    if (
      (Array.isArray(importedData) && importedData.length > 0) ||
      (["body-marker", "discharge-planning"].includes(activeTab) && Array.isArray(importedData?.items) && importedData.items.length > 0)
    ) {
      saveImportedOriginalTab(activeTab, importedData).catch((error: any) => {
        toast({
          title: "Gagal menyimpan data unduhan",
          description: error.response?.data?.error || "Data RM asli gagal disimpan ke RM duplicate.",
          variant: "destructive",
        });
      });
      return;
    }

    const saved = triggerActiveTabSave();
    if (!saved) {
      toast({
        title: "Simpan tidak tersedia",
        description: "Tab aktif tidak memiliki aksi simpan.",
        variant: "destructive",
      });
    }
  };

  const renderContent = () => {
    const importedData = frontendImportedData[activeTab];
    const usesImportedData = Boolean(importedData);

    switch (activeTab) {
      case "triage": return <TriageForm visitId={visitId} onSave={handleSaveTriage} externalData={importedData} useExternalData={usesImportedData} />;
      case "anamnesis": return <AnamnesisForm visitId={visitId} patientId={patientId || undefined} onSave={handleSaveAnamnesis} externalData={importedData} useExternalData={usesImportedData} />;
      case "physical-exam": return <PhysicalExamForm visitId={visitId} onSave={handleSavePhysicalExam} isEmergency={isEmergency} externalData={importedData} useExternalData={usesImportedData} />;
      case "bersalin":
      case "bersalin-asesmen":
      case "bersalin-skrining":
      case "bersalin-medis":
      case "bersalin-observasi":
      case "bersalin-partograf":
      case "bersalin-catatan":
      case "bersalin-bayi":
        return (
          <BersalinForm
            visitId={visitId}
            patientId={patientId || undefined}
            motherContext={{
              visitId,
              patientName: visit?.registration?.patient?.nama_lengkap || "",
              noRm: visit?.registration?.patient?.no_rm || "",
              roomId: visit?.room_id,
              roomName: visit?.room?.name,
              bedLabel: visit?.bed
                ? `${visit.bed.room_unit?.name ? `${visit.bed.room_unit.name} · ` : ""}Bed ${visit.bed.bed_number}`
                : undefined,
              doctorId: visit?.doctor_id,
              doctorName: visit?.doctor?.nama_lengkap,
              paymentMethod: visit?.registration?.payment_method,
            }}
            onSave={() => void loadCasemixVisitAndDetail(true)}
            initialTab={activeTab.replace("bersalin-", "") === "bersalin" ? "asesmen" : activeTab.replace("bersalin-", "")}
          />
        );
      case "body-marker": return <BodyMarkerForm visitId={visitId} externalData={importedData} useExternalData={usesImportedData} />;
      case "diagnosis": return <DiagnosisForm visitId={visitId} onSave={handleSaveDiagnosis} externalData={importedData} useExternalData={usesImportedData} />;
      case "procedure": return <ProcedureForm visitId={visitId} externalData={importedData} useExternalData={usesImportedData} />;
      case "bhp-usage": return <BHPUsageForm visitId={visitId} />;
      case "assessment-plan": return <AssessmentPlanForm visitId={visitId} onSave={handleSaveAssessmentPlan} externalData={importedData} useExternalData={usesImportedData} />;
      case "disposition":
        return (
          <DispositionForm
            visitId={visitId}
            isEmergency={isEmergency}
            onSave={() => void loadCasemixVisitAndDetail(true)}
            onNavigateToDeathCertificate={() => {
              setSuratInitialType("death-certificate");
              setActiveTab("surat");
            }}
          />
        );
      case "discharge-planning": return <DischargePlanningForm visitId={visitId} externalData={importedData} useExternalData={usesImportedData} />;
      case "followup-letters":
        return (
          <FollowUpLettersForm
            visitId={visitId}
            isEmergency={isEmergency}
            isInpatient={isInpatient}
            onUpdate={() => void loadCasemixVisitAndDetail(true)}
          />
        );
      case "informed-consent": return <InformedConsentContainer visitId={visitId} />;
      case "surat": return <SuratForm visitId={visitId} initialType={suratInitialType} />;
      case "bed-transfer":
        return (
          <BedTransferForm
            visitId={visitId}
            currentRoomId={visit?.room_id}
            currentBedId={visit?.bed_id}
            onTransferComplete={() => void loadCasemixVisitAndDetail(true)}
          />
        );
      case "unit-transfer":
        return (
          <UnitTransferForm
            visitId={visitId}
            currentRoomId={visit?.room_id}
            serviceType={visit?.room?.service_type || "rawat_jalan"}
            onTransferComplete={() => void loadCasemixVisitAndDetail(true)}
          />
        );
      case "cppt": return <CPPTForm visitId={visitId} externalData={importedData} useExternalData={usesImportedData} />;
      case "fluid-balance": return <FluidBalanceForm visitId={visitId} externalData={importedData} useExternalData={usesImportedData} />;
      case "nursing-care": return <NursingCareForm visitId={visitId} externalData={importedData} useExternalData={usesImportedData} />;
      case "fall-risk": return <FallRiskForm visitId={visitId} externalData={importedData} useExternalData={usesImportedData} />;
      case "o2-usage": return <O2UsageForm visitId={visitId} externalData={importedData} useExternalData={usesImportedData} />;
      case "medicine-order": return <MedicineOrderForm visitId={visitId} registrationId={visit?.registration_id} sourceRoomId={visit?.room_id} sourceServiceType={visit?.room?.service_type} />;
      case "medicine-timesheet": return <MedicineTimesheetForm visitId={visitId} />;
      case "laboratory-order": return <LaboratoryOrderForm visitId={visitId} registrationId={visit?.registration_id} sourceRoomId={visit?.room_id} />;
      case "radiology-order": return <RadiologyOrderForm visitId={visitId} registrationId={visit?.registration_id} sourceRoomId={visit?.room_id} />;
      case "consultation-order": return <ConsultationOrderForm visitId={visitId} registrationId={visit?.registration_id} sourceRoomId={visit?.room_id} />;
      case "surgery-order": return <SurgeryOrderForm visitId={visitId} registrationId={visit?.registration_id} sourceRoomId={visit?.room_id} />;
      case "nutrition-order": return <NutritionOrderForm visitId={visitId} />;
      case "laboratory-edit":
        return (
          <LaboratoryWorkstation
            visitId={visitId}
            rmDuplicateMode
            duplicateDoctorOptions={visit?.doctor ? [{ id: Number(visit.doctor.id), name: visit.doctor.nama_lengkap || "-" }] : []}
            onCreateDuplicateOrder={async (payload) => {
              const res = await eklaimApi.createProcedureOrder(eklaimId, {
                order_type: "laboratory",
                ordered_by_id: payload?.ordered_by_id,
                order_date: payload?.order_date,
              });
              return res.data;
            }}
          />
        );
      case "radiology-edit":
        return (
          <RadiologyWorkstation
            visitId={visitId}
            rmDuplicateMode
            duplicateDoctorOptions={visit?.doctor ? [{ id: Number(visit.doctor.id), name: visit.doctor.nama_lengkap || "-" }] : []}
            onCreateDuplicateOrder={async (payload) => {
              const res = await eklaimApi.createProcedureOrder(eklaimId, {
                order_type: "radiology",
                ordered_by_id: payload?.ordered_by_id,
                order_date: payload?.order_date,
              });
              return res.data;
            }}
          />
        );
      case "surgery-edit": return <SurgeryWorkstation visitId={visitId} rmDuplicateMode />;
      case "consultation": return <ConsultationForm visitId={visitId} rmDuplicateMode />;
      case "billing":
        return (
          <CasemixBillingEditor
            eklaimId={eklaimId}
            onSaved={() => void loadCasemixVisitAndDetail(true)}
          />
        );
      case "prescription-edit":
        return (
          <PharmacyEditPrescription
            key={`rx-cmx-${pharmacyRefreshKey}`}
            visitId={visitId}
            rmDuplicateMode
            duplicateDoctorOptions={visit?.doctor ? [{ id: Number(visit.doctor.id), name: visit.doctor.nama_lengkap || "-" }] : []}
            onCreateDuplicateOrder={async (payload) => {
              const res = await eklaimApi.createPharmacyOrder(eklaimId, payload);
              return res.data;
            }}
          />
        );
      default: return null;
    }
  };

  const handleDownloadOriginalClick = async () => {
    if (activeTab === "prescription-edit") {
      if (originalPharmacyOrders.length === 0) {
        toast({
          title: "Data farmasi asli kosong",
          description: "Belum ada order farmasi pada rekam medis asli untuk disalin.",
          variant: "destructive",
        });
        return;
      }
      setSelectedOriginalPharmacyOrderId(Number(originalPharmacyOrders[0]?.id || 0));
      setPharmacySourceDialogOpen(true);
      return;
    }
    if (activeTab === "billing") {
      try {
        setDownloadingOriginal(true);
        const res = await eklaimApi.syncCasemixBilling(eklaimId, "original_billing");
        emitMedicalRecordTabSaved("billing", true);
        void loadCasemixVisitAndDetail(true);
        toast({
          variant: "success",
          title: "Billing asli disalin",
          description: res?.message || "Billing asli berhasil disalin ke Casemix.",
        });
      } catch (error: any) {
        toast({
          title: "Gagal menarik billing asli",
          description: error.response?.data?.error || "Billing asli belum tersedia.",
          variant: "destructive",
        });
      } finally {
        setDownloadingOriginal(false);
      }
      return;
    }
    if (
      activeTab === "laboratory-edit" ||
      activeTab === "radiology-edit" ||
      activeTab === "surgery-edit" ||
      activeTab === "consultation"
    ) {
      try {
        setDownloadingOriginal(true);
        const response = await eklaimApi.getDetail(eklaimId);
        const sourceRM = response?.original_rm || {};
        setOriginalRM(sourceRM);
        const sourceOrders =
          activeTab === "laboratory-edit"
            ? Array.isArray(sourceRM?.lab_orders)
              ? sourceRM.lab_orders
              : []
            : activeTab === "radiology-edit"
              ? Array.isArray(sourceRM?.radiology_orders)
                ? sourceRM.radiology_orders
                : []
              : activeTab === "surgery-edit"
                ? Array.isArray(sourceRM?.surgery_orders)
                  ? sourceRM.surgery_orders
                  : []
                : Array.isArray(sourceRM?.consultation_orders)
                  ? sourceRM.consultation_orders
                  : [];
        const label =
          activeTab === "laboratory-edit"
            ? "laboratorium"
            : activeTab === "radiology-edit"
              ? "radiologi"
              : activeTab === "surgery-edit"
                ? "operasi"
                : "konsultasi";
        if (sourceOrders.length === 0) {
          toast({
            title: `Data ${label} asli kosong`,
            description: "Belum ada order pada rekam medis asli untuk disalin.",
            variant: "destructive",
          });
          return;
        }
        for (const order of sourceOrders) {
          if (order?.id) {
            await eklaimApi.syncProcedureOrderFromVisit(eklaimId, Number(order.id));
          }
        }
        emitMedicalRecordTabSaved(activeTab, true);
        window.dispatchEvent(new CustomEvent("refresh-print-options"));
        window.dispatchEvent(new CustomEvent("refresh-final-visit"));
        toast({
          title: "Order berhasil diunduh",
          description: `${sourceOrders.length} order ${label} asli berhasil disalin.`,
        });
        return;
      } catch (error: any) {
        toast({
          title: "Gagal mengunduh order",
          description: error.response?.data?.error || "Order asli gagal disalin.",
          variant: "destructive",
        });
      } finally {
        setDownloadingOriginal(false);
      }
      return;
    }
    setDownloadConfirmOpen(true);
  };

  const handleImportSinglePharmacyOrder = async () => {
    if (!selectedOriginalPharmacyOrderId || selectedOriginalPharmacyOrderId <= 0) {
      toast({ title: "Pilih resep dulu", description: "Pilih resep asli yang ingin diunduh.", variant: "destructive" });
      return;
    }
    try {
      setDownloadingOriginal(true);
      const syncRes = await eklaimApi.syncPharmacyOrderFromVisit(eklaimId, selectedOriginalPharmacyOrderId);
      setPharmacyRefreshKey((prev) => prev + 1);
      emitMedicalRecordTabSaved("prescription-edit", true);
      toast({
        title: "Resep farmasi berhasil diunduh",
        description: syncRes?.message || "Resep farmasi asli berhasil ditambahkan ke casemix.",
      });
      setPharmacySourceDialogOpen(false);
    } catch (error: any) {
      toast({
        title: "Gagal mengunduh resep farmasi",
        description: error.response?.data?.error || "Resep farmasi asli gagal diambil.",
        variant: "destructive",
      });
    } finally {
      setDownloadingOriginal(false);
    }
  };

  const patient = visit?.registration?.patient;
  const formattedPatientName = patient
    ? formatPatientName(
      patient.nama_lengkap,
      patient.jenis_kelamin,
      patient.status_perkawinan,
      patient.tanggal_lahir
    ) ||
    patient.nama_lengkap ||
    "Pasien"
    : detail?.nama_pasien || "Pasien";
  const patientNoRm = patient?.no_rm || detail?.sep?.no_mr || "-";
  const roomName = visit?.room?.name || "-";
  const doctorName = visit?.doctor?.nama_lengkap || detail?.nama_dokter || "-";
  const genderLabel =
    patient?.jenis_kelamin === "L"
      ? "Laki-laki"
      : patient?.jenis_kelamin === "P"
        ? "Perempuan"
        : patient?.jenis_kelamin || "";
  const ageLabel = (() => {
    if (!patient?.tanggal_lahir) return "";
    const birth = new Date(patient.tanggal_lahir);
    if (Number.isNaN(birth.getTime())) return "";
    const today = new Date();
    let age = today.getFullYear() - birth.getFullYear();
    const m = today.getMonth() - birth.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
    return `${age} thn`;
  })();
  const visitStatusLabel = (() => {
    switch (visit?.status) {
      case "waiting":
        return "Menunggu";
      case "in_queue":
        return "Dalam Antrian";
      case "in_progress":
        return "Sedang Dilayani";
      case "completed":
        return "Selesai";
      case "cancelled":
        return "Dibatalkan";
      default:
        return visit?.status || "-";
    }
  })();

  return (
    <>
      <div
        className="medical-record-workspace flex h-full min-h-0 flex-col bg-white dark:bg-neutral-950 p-3 sm:p-4"
        ref={containerRef}
      >
        <div className="flex min-h-0 flex-1 flex-col border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950">
          <PageHeader
            icon={Stethoscope}
            title={formattedPatientName}
            badges={
              <>
                <Badge
                  variant={
                    visit?.status === "cancelled"
                      ? "destructive"
                      : visit?.status === "completed"
                        ? "outline"
                        : "default"
                  }
                  className="h-5 rounded-none px-1.5 text-[10px]"
                >
                  {visitStatusLabel}
                </Badge>
                {(genderLabel || ageLabel) && (
                  <Badge variant="secondary" className="h-5 rounded-none px-1.5 text-[10px]">
                    {[genderLabel, ageLabel].filter(Boolean).join(" • ")}
                  </Badge>
                )}
                <Badge className="h-5 rounded-none bg-indigo-600 px-1.5 text-[10px] text-white hover:bg-indigo-600">
                  Casemix
                </Badge>
              </>
            }
            description={`No. RM: ${patientNoRm} • ${roomName} • ${doctorName} • ${visit?.visit_number || "-"}`}
            onBack={() => navigate(`/eklaim/data-klaim/${eklaimId}`)}
            actions={
              <div className="flex flex-wrap items-center gap-1.5">
                {visit && (
                  <PatientInfo
                    visit={visit}
                    variant="header-trigger"
                    onVisitRefresh={() => void loadCasemixVisitAndDetail(true)}
                  />
                )}
                <TooltipProvider delayDuration={200}>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="outline"
                        size="icon"
                        className="h-8 w-8 rounded-none"
                        disabled={!canQuickAddAction}
                        onClick={handleQuickAddClick}
                      >
                        <Plus className="h-4 w-4" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>
                      {!canQuickAddAction
                        ? "Tambah data hanya tersedia di tab Farmasi/Lab/Radiologi/Operasi/Konsultasi"
                        : activeTab === "prescription-edit"
                          ? "Tambah resep farmasi"
                          : activeTab === "laboratory-edit"
                            ? "Tambah order laboratorium"
                            : activeTab === "radiology-edit"
                              ? "Tambah order radiologi"
                              : activeTab === "surgery-edit"
                                ? "Tambah order operasi"
                                : "Tambah order konsultasi"}
                    </TooltipContent>
                  </Tooltip>

                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="outline"
                        size="icon"
                        className="h-8 w-8 rounded-none"
                        disabled={!detail}
                        onClick={() => handlePrintDrawerOpenChange(true)}
                      >
                        <Printer className="h-4 w-4" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Cetakan Rekam Medis</TooltipContent>
                  </Tooltip>

                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="outline"
                        size="icon"
                        className="h-8 w-8 rounded-none"
                        disabled={visitId <= 0 || downloadingOriginal || !canDownloadOriginalForActiveTab}
                        onClick={handleDownloadOriginalClick}
                      >
                        {downloadingOriginal ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>
                      {canDownloadOriginalForActiveTab
                        ? `Unduh data ${activeTabLabel} dari RM asli`
                        : "Unduh RM asli belum tersedia untuk tab ini"}
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              </div>
            }
          />

          <div className="mr-shell grid min-h-0 flex-1 gap-0 lg:grid-cols-[248px_minmax(0,1fr)]">
            {/* LEFT SIDEBAR */}
            <aside className="mr-sidebar min-h-0 min-w-0 border-r border-neutral-200 dark:border-neutral-800 flex flex-col overflow-hidden">
              <div className="min-h-0 flex-1">
                <MedicalRecordTabs
                  activeTab={activeTab}
                  onTabChange={setActiveTab}
                  layout="vertical"
                  isEmergency={isEmergency}
                  isInpatient={isInpatient}
                  showProcedureTab={showProcedureTab}
                  isLaboratory={isLaboratory}
                  isRadiology={isRadiology}
                  isSurgery={isSurgery}
                  isPharmacy={isPharmacy}
                  isConsultation={isConsultation}
                  isFemale={isFemale}
                  casemixMode
                />
              </div>
            </aside>

            {/* MAIN CONTENT */}
            <main className="mr-main flex min-h-0 min-w-0 flex-col overflow-hidden bg-[var(--canvas)]">

              {/* Form Content */}
              <div className="mr-content relative min-h-0 min-w-0 flex-1 overflow-y-auto p-4 sm:p-5" data-mr-tab-pane={activeTab}>
                {visitId > 0 ? (
                  renderContent()
                ) : (
                  <div className="rounded-[6px] border border-[var(--line)] bg-[var(--canvas)] p-4 text-sm text-muted-foreground">
                    Visit untuk data klaim ini belum terhubung, jadi komponen Rekam Medis belum bisa mengambil data.
                  </div>
                )}
              </div>

              <div className="mr-footer shrink-0 border-t border-[var(--line)] bg-[var(--canvas)] px-4 py-2.5">
                <div className="flex items-center justify-end gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 rounded-[5px] px-3.5 text-xs font-medium"
                    onClick={() => window.location.reload()}
                  >
                    <X className="mr-1.5 h-3.5 w-3.5" />
                    Batal
                  </Button>
                  <Button
                    variant="brand"
                    size="sm"
                    className="h-8 rounded-[5px] px-4 text-xs font-semibold"
                    onClick={handleSaveActiveTabFromFooter}
                    disabled={visitId <= 0}
                  >
                    <Save className="mr-1.5 h-3.5 w-3.5" />
                    Simpan {/*JANGAN DIGANTI!*/}
                  </Button>
                </div>
              </div>

            </main>
          </div>
        </div>
      </div>

      <Dialog open={pharmacySourceDialogOpen} onOpenChange={setPharmacySourceDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Unduh Resep Farmasi Asli</DialogTitle>
            <DialogDescription>
              Pilih satu resep untuk ditambahkan.
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-72 space-y-2 overflow-y-auto">
            {originalPharmacyOrders.map((order: any) => {
              const isSelected = Number(selectedOriginalPharmacyOrderId) === Number(order.id);
              const items = Array.isArray(order.items) ? order.items.filter((it: any) => it.status !== "cancelled") : [];
              return (
                <button
                  key={order.id}
                  type="button"
                  onClick={() => setSelectedOriginalPharmacyOrderId(Number(order.id))}
                  className={`w-full rounded-none border px-3 py-2 text-left text-sm ${isSelected ? "border-primary bg-primary/10" : "border-border"}`}
                >
                  <div className="font-medium">{order.order_number || `Resep #${order.id}`}</div>
                  <div className="text-xs text-muted-foreground">
                    {(order.created_at ? new Date(order.created_at).toLocaleString("id-ID") : "-")} - {items.length} item
                  </div>
                </button>
              );
            })}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPharmacySourceDialogOpen(false)}>
              Batal
            </Button>
            <Button type="button" onClick={handleImportSinglePharmacyOrder} disabled={downloadingOriginal}>
              {downloadingOriginal && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Unduh Resep
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {/*

      
                  <div className="text-xs text-muted-foreground">
                    {(order.created_at ? new Date(order.created_at).toLocaleString("id-ID") : "-")} • {items.length} item
                  </div>
                </button>
              );
            })}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setProcedureSourceDialogOpen(false)}>
              Batal
            </Button>
            <Button type="button" onClick={handleImportSingleProcedureOrder} disabled={downloadingOriginal}>
              {downloadingOriginal && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Unduh Order
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      */}
      <AlertDialog open={downloadConfirmOpen} onOpenChange={setDownloadConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Unduh data {activeTabLabel} dari RM asli?</AlertDialogTitle>
            <AlertDialogDescription>
              Data pada form {activeTabLabel} yang sedang tampil akan diganti di layar saja. Data belum disimpan ke database sampai tombol Simpan di footer ditekan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={downloadingOriginal}>Batal</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmDownloadOriginal} disabled={downloadingOriginal}>
              {downloadingOriginal && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Unduh
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Sheet open={printDrawerOpen} onOpenChange={handlePrintDrawerOpenChange}>
        <SheetContent side="right" className="w-full p-0 gap-0 flex flex-col sm:max-w-4xl">
          <SheetHeader className="border-b bg-muted/30 px-4 py-3">
            <SheetTitle className="flex items-center gap-2 text-base">
              <Printer className="h-4 w-4" />
              Cetakan Rekam Medis
            </SheetTitle>
            <SheetDescription>
              Pilih PDF, atur TTD kanan/kiri, urutkan, merge, preview, lalu download.
            </SheetDescription>
          </SheetHeader>
          <div className="h-[calc(100dvh-73px)] overflow-y-auto p-4">
            {detail ? (
              <CetakanTab detail={detail} originalRM={originalRM} hideTitle />
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                Data cetakan belum siap.
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>

    </>
  );
}
