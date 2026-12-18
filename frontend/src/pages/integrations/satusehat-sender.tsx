import { useState, useEffect } from "react";
import { PageShell, PageHeader, PageContent } from "@/components/layout/page-shell";

import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useToast } from "@/hooks/use-toast";
import {
  Loader2,
  RefreshCw,
  Building2,
  Users,
  MapPin,
  Stethoscope,
  Send,
  Pill,
  FlaskConical,
} from "lucide-react";
import { satuSehatApi, type SatuSehatReadinessResponse } from "@/lib/api/integrations";
import { api, clearMasterApiCache } from "@/lib/api/client";
import { TablePageSkeleton } from "@/components/ui/page-skeleton";
import {
  PatientsTab,
  PractitionersTab,
  LocationsTab,
  KfaMappingTab,
  LoincMappingTab,
  EncountersTab,
} from "@/components/integrations";
import { SatuSehatEncounterDrawer } from "@/components/integrations/satusehat-encounter-drawer";

// Interfaces
interface Patient {
  id: number;
  no_rm: string;
  nik: string;
  nama_lengkap: string;
  satusehat_id?: string;
}

interface Employee {
  id: number;
  nik: string;
  nama_lengkap: string;
  tipe_karyawan: string;
  satusehat_id?: string;
}

interface Room {
  id: number;
  code: string;
  name: string;
  room_type: string;
  satusehat_id?: string;
}

interface Diagnosis {
  id: number;
  visit_id: number;
  icd10_code: string;
  icd10_name: string;
  type: string;
  clinical_status?: string;
  verification_status?: string;
  satusehat_condition_id?: string;
  satusehat_sent_at?: string;
}

interface VisitDiagnosisInfo {
  diagnoses: Diagnosis[];
  total: number;
  has_primary: boolean;
  sent_count: number;
  ready_to_send: boolean;
}

interface Visit {
  id: number;
  visit_number: string;
  status: string;
  satusehat_encounter_id?: string;
  satusehat_sync_status?: string;
  registration?: {
    patient?: Patient;
  };
  room?: Room;
  doctor?: Employee;
  check_in_time?: string;
  diagnosisInfo?: VisitDiagnosisInfo;
}

interface SendResponse {
  type: 'location' | 'encounter' | 'patient' | 'practitioner' | 'condition';
  success: boolean;
  title: string;
  data: {
    message?: string;
    satusehat_id?: string;
    error?: string;
    status_code?: number;
    issue_details?: string[];
    satusehat_response?: Record<string, unknown>;
    response?: Record<string, unknown>;
    conditions_sent?: Array<{ diagnosis_id: number; icd10_code: string; condition_id: string; status: string }>;
    [key: string]: unknown;
  };
}

interface PreviewData {
  visit_number: string;
  patient_name: string;
  patient_ihs: string;
  doctor_name: string;
  doctor_ihs: string;
  room_name: string;
  room_id: string;
  diagnosis_count: number;
  flow_explanation?: string[];
  preview?: {
    step_1_encounter_arrived: Record<string, unknown>;
    step_2_conditions: Record<string, unknown>[];
    step_3_encounter_finished: Record<string, unknown>;
  };
  notes?: string[];
}

interface ResourceItem {
  id?: number;
  icd10_code?: string;
  icd10_name?: string;
  code?: string;
  name?: string;
  medicine_name?: string;
  quantity?: number;
  dispensed_qty?: number;
  unit?: string;
  dosage?: string;
  dispensed_by?: string;
  reviewed_by?: string;
  order_number?: string;
  type?: string;
  type_display?: string;
  data_exists?: boolean;
  can_send?: boolean;
  status?: string;
  sent?: boolean;
  value?: number | string;
  // AllergyIntolerance fields
  snomed_code?: string;
  snomed_display?: string;
  category?: string;
  criticality?: string;
  // Lab/Radiology fields
  procedure_type?: string;
  has_loinc_mapping?: boolean;
  loinc_code?: string;
  loinc_display?: string;
  has_specimen_mapping?: boolean;
  servicerequest_sent?: boolean;
  servicerequest_id?: string;
  specimen_sent?: boolean;
  specimen_id?: string;
  diagnosticreport_sent?: boolean;
  diagnosticreport_id?: string;
  can_send_servicerequest?: boolean;
  can_send_specimen?: boolean;
  can_send_diagnosticreport?: boolean;
  can_send_all?: boolean;
  // MedicationStatement fields
  source?: string;
  source_display?: string;
  description?: string;
  // CarePlan fields
  plan?: string;
  instruction?: string;
  profession?: string;
  record_date?: string;
  created_by?: string;
  follow_up_date?: string;
  disposition_type?: string;
  discharge_condition?: string;
}

interface Resource {
  resource: string;
  description: string;
  required?: boolean;
  category?: string;
  sent?: boolean;
  all_sent?: boolean;
  sent_count?: number;
  total?: number;
  available?: boolean;
  count?: number;
  prerequisites?: string[];
  note?: string;
  items?: string[] | ResourceItem[];
}

interface StatusData {
  summary: {
    visit_id?: number;
    visit_number: string;
    patient_name: string;
    status: string;
    completion_percentage: number;
    sent_required: number;
    required_resources: number;
    ready_to_send?: boolean;
  };
  prerequisites: {
    patient_ihs: boolean;
    practitioner_ihs: boolean;
    location_id: boolean;
  };
  resources: Resource[];
  next_steps?: string[];
}

export default function SatuSehatSenderPage() {
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState("encounters");

  // Response dialog
  const [responseDialogOpen, setResponseDialogOpen] = useState(false);
  const [lastResponse, setLastResponse] = useState<SendResponse | null>(null);

  // Preview dialog
  const [previewDialogOpen, setPreviewDialogOpen] = useState(false);
  const [previewData, setPreviewData] = useState<PreviewData | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);

  // Status dialog
  const [statusDialogOpen, setStatusDialogOpen] = useState(false);
  const [statusData, setStatusData] = useState<StatusData | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(false);

  // Data states
  const [_readiness, setReadiness] = useState<SatuSehatReadinessResponse | null>(null);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [visits, setVisits] = useState<Visit[]>([]);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async (silent = false) => {
    if (!silent) {
      setLoading(true);
    }
    try {
      const [readinessRes, patientsRes, employeesRes, roomsRes, visitsRes] = await Promise.all([
        satuSehatApi.getReadiness(),
        api.get<{ data: Patient[] }>('/patients', { params: { limit: 500 } }),
        api.get<{ data: Employee[] }>('/employees', { params: { limit: 200 } }),
        api.get<{ data: Room[] }>('/rooms', { params: { limit: 200, is_active: true } }),
        // Get recent visits - exclude supporting (lab, pharmacy, radiology)
        api.get<Visit[]>('/visits', { params: { limit: 50, exclude_supporting: 'true' } }),
      ]);

      setReadiness(readinessRes.data);
      setPatients(patientsRes.data.data || []);
      setEmployees(employeesRes.data.data || []);
      setRooms(roomsRes.data.data || []);

      // Load diagnosis info for visits
      const visitsWithDiagnosis = visitsRes.data || [];
      const diagnosisPromises = visitsWithDiagnosis.map(async (visit) => {
        try {
          const diagRes = await satuSehatApi.getVisitDiagnoses(visit.id);
          return { ...visit, diagnosisInfo: diagRes.data };
        } catch {
          return { ...visit, diagnosisInfo: { diagnoses: [], total: 0, has_primary: false, sent_count: 0, ready_to_send: false } };
        }
      });

      const visitsComplete = await Promise.all(diagnosisPromises);
      setVisits(visitsComplete);
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Gagal memuat data",
      });
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  };

  // Handle show response dialog
  const handleShowResponse = (response: SendResponse) => {
    setLastResponse(response);
    setResponseDialogOpen(true);
  };

  // Patient lookup
  const handleLookupPatient = async (patientId: number) => {
    setSending(`patient-${patientId}`);
    try {
      const response = await satuSehatApi.lookupPatientIHS(patientId);
      const responseData = response.data as unknown as Record<string, unknown>;

      setLastResponse({
        type: 'patient',
        success: true,
        title: `Pasien: ${responseData.nama_lokal || 'Unknown'}`,
        data: responseData,
      });
      setResponseDialogOpen(true);

      if (response.data.satusehat_id) {
        setPatients((prev) =>
          prev.map((p) =>
            p.id === patientId ? { ...p, satusehat_id: response.data.satusehat_id } : p
          )
        );
      }

      toast({
        variant: "success",
        title: "Berhasil!",
        description: `IHS Number: ${response.data.satusehat_id}`,
      });
      loadData(true);
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string; message?: string } } };

      setLastResponse({
        type: 'patient',
        success: false,
        title: 'Gagal Lookup Pasien',
        data: err.response?.data as Record<string, unknown> || { error: 'Unknown error' },
      });
      setResponseDialogOpen(true);

      toast({
        variant: "destructive",
        title: "Gagal",
        description: err.response?.data?.error || "Gagal lookup IHS Number",
      });
    } finally {
      setSending(null);
    }
  };

  // Practitioner lookup
  const handleLookupPractitioner = async (employeeId: number) => {
    setSending(`employee-${employeeId}`);
    try {
      const response = await satuSehatApi.lookupPractitionerIHS(employeeId);
      const responseData = response.data as unknown as Record<string, unknown>;

      setLastResponse({
        type: 'practitioner',
        success: true,
        title: `Karyawan: ${responseData.nama_lokal || 'Unknown'}`,
        data: responseData,
      });
      setResponseDialogOpen(true);

      if (response.data.satusehat_id) {
        setEmployees((prev) =>
          prev.map((e) =>
            e.id === employeeId ? { ...e, satusehat_id: response.data.satusehat_id } : e
          )
        );
      }

      toast({
        variant: "success",
        title: "Berhasil!",
        description: `IHS Number: ${response.data.satusehat_id}`,
      });
      loadData(true);
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string; message?: string } } };

      setLastResponse({
        type: 'practitioner',
        success: false,
        title: 'Gagal Lookup Karyawan',
        data: err.response?.data as Record<string, unknown> || { error: 'Unknown error' },
      });
      setResponseDialogOpen(true);

      toast({
        variant: "destructive",
        title: "Gagal",
        description: err.response?.data?.error || "Gagal lookup IHS Number",
      });
    } finally {
      setSending(null);
    }
  };

  // Send Location
  const handleSendLocation = async (roomId: number) => {
    setSending(`room-${roomId}`);
    try {
      const response = await satuSehatApi.sendLocation(roomId);
      const responseData = response.data as unknown as Record<string, unknown>;
      const isDuplicate = responseData.is_duplicate === true;

      setLastResponse({
        type: 'location',
        success: true,
        title: `Location: ${responseData.room_name || 'Unknown'}`,
        data: responseData,
      });
      setResponseDialogOpen(true);

      const returnedLocId = typeof responseData.satusehat_id === 'string' ? responseData.satusehat_id : undefined;
      if (returnedLocId) {
        setRooms((prev) =>
          prev.map((r) => (r.id === roomId ? { ...r, satusehat_id: returnedLocId } : r))
        );
      }

      toast({
        variant: "success",
        title: isDuplicate ? "Data Sudah Ada!" : "Berhasil!",
        description: isDuplicate
          ? `Location sudah ada di SatuSehat, ID: ${responseData.satusehat_id || 'N/A'}`
          : `Location ID: ${responseData.satusehat_id || 'N/A'}`,
      });
      loadData(true);
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string; response?: unknown; is_duplicate?: boolean; satusehat_id?: string; message?: string } } };
      const errData = err.response?.data;

      if (errData?.is_duplicate || errData?.satusehat_id) {
        setLastResponse({
          type: 'location',
          success: true,
          title: 'Location (Duplicate)',
          data: errData as Record<string, unknown>,
        });
        setResponseDialogOpen(true);

        if (errData?.satusehat_id) {
          setRooms((prev) =>
            prev.map((r) => (r.id === roomId ? { ...r, satusehat_id: errData.satusehat_id } : r))
          );
        }

        toast({
          variant: "success",
          title: "Data Sudah Ada!",
          description: errData?.message || `Location sudah ada di SatuSehat`,
        });
        loadData(true);
      } else {
        setLastResponse({
          type: 'location',
          success: false,
          title: 'Gagal Mengirim Location',
          data: errData as Record<string, unknown> || { error: 'Unknown error' },
        });
        setResponseDialogOpen(true);

        toast({
          variant: "destructive",
          title: "Gagal",
          description: errData?.error || "Gagal mengirim Location",
        });
      }
    } finally {
      setSending(null);
    }
  };

  // Send Encounter
  const handleSendEncounter = async (visitId: number) => {
    setSending(`visit-${visitId}`);
    try {
      const response = await satuSehatApi.sendEncounterWithDiagnosis(visitId);
      const responseData = response.data as unknown as Record<string, unknown>;

      setLastResponse({
        type: 'encounter',
        success: true,
        title: `Encounter: ${responseData.visit_number || visitId}`,
        data: responseData,
      });
      setResponseDialogOpen(true);

      const conditionsSent = response.data.conditions_sent || [];
      const conditionsMsg = conditionsSent.length > 0
        ? ` (${conditionsSent.length} diagnosis terkirim)`
        : '';

      if (response.data.satusehat_encounter_id) {
        setVisits((prev) =>
          prev.map((v) =>
            v.id === visitId
              ? { ...v, satusehat_encounter_id: response.data.satusehat_encounter_id }
              : v
          )
        );
      }

      toast({
        variant: "success",
        title: "Berhasil!",
        description: `Encounter ID: ${response.data.satusehat_encounter_id}${conditionsMsg}`,
      });
      loadData(true);
      if (statusDialogOpen) {
        handleViewStatus(visitId);
      }
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string; message?: string; response?: string; conditions_sent?: unknown[] } } };
      const errData = err.response?.data;

      let satuSehatError: Record<string, unknown> | undefined = undefined;
      if (errData?.response) {
        try {
          satuSehatError = JSON.parse(errData.response as string);
        } catch {
          satuSehatError = { raw_response: errData.response };
        }
      }

      setLastResponse({
        type: 'encounter',
        success: false,
        title: 'Gagal Mengirim Encounter',
        data: {
          error: errData?.error || 'Unknown error',
          message: errData?.message,
          satusehat_response: satuSehatError,
          conditions_sent: errData?.conditions_sent as Array<{ diagnosis_id: number; icd10_code: string; condition_id: string; status: string }>,
          ...errData as Record<string, unknown>,
        },
      });
      setResponseDialogOpen(true);

      toast({
        variant: "destructive",
        title: "Gagal",
        description: errData?.error || "Gagal mengirim Encounter",
      });
    } finally {
      setSending(null);
    }
  };

  // Preview Encounter
  const handlePreviewEncounter = async (visitId: number) => {
    setLoadingPreview(true);
    setPreviewDialogOpen(true);
    try {
      const response = await satuSehatApi.previewEncounterFHIR(visitId);
      setPreviewData(response.data);
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string } } };
      toast({
        variant: "destructive",
        title: "Gagal",
        description: err.response?.data?.error || "Gagal memuat preview",
      });
      setPreviewDialogOpen(false);
    } finally {
      setLoadingPreview(false);
    }
  };

  // View Status
  const handleViewStatus = async (visitId: number) => {
    setLoadingStatus(true);
    setStatusDialogOpen(true);
    try {
      const response = await satuSehatApi.getEncounterStatus(visitId);
      setStatusData(response.data);
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string } } };
      toast({
        variant: "destructive",
        title: "Gagal",
        description: err.response?.data?.error || "Gagal memuat status",
      });
      setStatusDialogOpen(false);
    } finally {
      setLoadingStatus(false);
    }
  };

  // Status dialog handlers
  const handleSendVitalSigns = async (visitId: number) => {
    setSending(`vitalsigns-${visitId}`);
    try {
      const response = await satuSehatApi.sendVitalSigns(visitId);
      toast({
        variant: "success",
        title: "Berhasil!",
        description: `${response.data.total_sent} vital signs terkirim ke SatuSehat`,
      });
      handleViewStatus(visitId);
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string } } };
      toast({
        variant: "destructive",
        title: "Gagal",
        description: err.response?.data?.error || "Gagal mengirim vital signs",
      });
    } finally {
      setSending(null);
    }
  };

  const handleSendProcedure = async (procedureId: number, visitId: number) => {
    if (sending) return;
    setSending(`procedure-${procedureId}`);
    try {
      const response = await satuSehatApi.sendProcedure(procedureId);
      toast({
        variant: "success",
        title: "Berhasil!",
        description: response.data.message || `Procedure ${response.data.procedure_name} terkirim`,
      });
      if (visitId) handleViewStatus(visitId);
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string } } };
      toast({
        variant: "destructive",
        title: "Gagal",
        description: err.response?.data?.error || "Gagal mengirim procedure",
      });
    } finally {
      setSending(null);
    }
  };

  const handleSendMedicationRequest = async (medicationItemId: number, visitId: number) => {
    if (sending) return;
    setSending(`medication-${medicationItemId}`);
    try {
      await satuSehatApi.sendMedicationRequest(medicationItemId);
      toast({
        variant: "success",
        title: "Berhasil!",
        description: "Resep terkirim ke SatuSehat",
      });
      if (visitId) handleViewStatus(visitId);
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string } } };
      toast({
        variant: "destructive",
        title: "Gagal",
        description: err.response?.data?.error || "Gagal mengirim medication request",
      });
    } finally {
      setSending(null);
    }
  };

  const handleSendMedicationDispense = async (medicationItemId: number, visitId: number) => {
    if (sending) return;
    setSending(`dispense-${medicationItemId}`);
    try {
      await satuSehatApi.sendMedicationDispense(medicationItemId);
      toast({
        variant: "success",
        title: "Berhasil!",
        description: "Pengeluaran obat terkirim ke SatuSehat",
      });
      if (visitId) handleViewStatus(visitId);
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string } } };
      toast({
        variant: "destructive",
        title: "Gagal",
        description: err.response?.data?.error || "Gagal mengirim medication dispense",
      });
    } finally {
      setSending(null);
    }
  };

  const handleSendQuestionnaireResponse = async (medicineOrderId: number, visitId: number) => {
    if (sending) return;
    setSending(`questionnaire-${medicineOrderId}`);
    try {
      await satuSehatApi.sendQuestionnaireResponse(medicineOrderId);
      toast({
        variant: "success",
        title: "Berhasil!",
        description: "Pengkajian resep terkirim ke SatuSehat",
      });
      if (visitId) handleViewStatus(visitId);
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string } } };
      toast({
        variant: "destructive",
        title: "Gagal",
        description: err.response?.data?.error || "Gagal mengirim questionnaire response",
      });
    } finally {
      setSending(null);
    }
  };

  const handleSendMedicationAdministration = async (itemId: number, visitId: number) => {
    if (sending) return;
    setSending(`administration-${itemId}`);
    try {
      await satuSehatApi.sendMedicationAdministration(itemId);
      toast({
        variant: "success",
        title: "Berhasil!",
        description: "Pemberian obat terkirim ke SatuSehat",
      });
      if (visitId) handleViewStatus(visitId);
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string } } };
      toast({
        variant: "destructive",
        title: "Gagal",
        description: err.response?.data?.error || "Gagal mengirim medication administration",
      });
    } finally {
      setSending(null);
    }
  };

  const handleSendComposition = async (visitId: number) => {
    if (sending) return;
    setSending(`composition-${visitId}`);
    try {
      await satuSehatApi.sendComposition(visitId);
      toast({
        variant: "success",
        title: "Berhasil!",
        description: "Resume Medis (Composition) terkirim ke SatuSehat",
      });
      handleViewStatus(visitId);
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string } } };
      toast({
        variant: "destructive",
        title: "Gagal",
        description: err.response?.data?.error || "Gagal mengirim composition",
      });
    } finally {
      setSending(null);
    }
  };

  const handleSendClinicalImpression = async (visitId: number, type: 'history' | 'rationale' | 'prognosis' | 'triage') => {
    if (sending) return;
    const typeDisplayMap = {
      'history': 'Riwayat Perjalanan Penyakit',
      'rationale': 'Rasional Klinis',
      'prognosis': 'Prognosis',
      'triage': 'Asesmen Triage',
    };
    setSending(`clinical-impression-${type}-${visitId}`);
    try {
      const response = await satuSehatApi.sendClinicalImpression(visitId, type);
      toast({
        variant: "success",
        title: "Berhasil!",
        description: `ClinicalImpression (${response.data.type_display || typeDisplayMap[type]}) terkirim ke SatuSehat`,
      });
      handleViewStatus(visitId);
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string } } };
      toast({
        variant: "destructive",
        title: "Gagal",
        description: err.response?.data?.error || `Gagal mengirim ClinicalImpression (${typeDisplayMap[type]})`,
      });
    } finally {
      setSending(null);
    }
  };

  const handleSendAllergy = async (allergyId: number, visitId: number) => {
    if (sending) return;
    setSending(`allergy-${allergyId}`);
    try {
      const response = await satuSehatApi.sendAllergyIntolerance(allergyId);
      toast({
        variant: "success",
        title: "Berhasil!",
        description: `Alergi "${response.data.snomed_display}" terkirim ke SatuSehat`,
      });
      if (visitId) handleViewStatus(visitId);
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string } } };
      toast({
        variant: "destructive",
        title: "Gagal",
        description: err.response?.data?.error || "Gagal mengirim AllergyIntolerance",
      });
    } finally {
      setSending(null);
    }
  };

  const handleSendAllAllergies = async (visitId: number) => {
    if (sending) return;
    setSending(`all-allergies-${visitId}`);
    try {
      const response = await satuSehatApi.sendVisitAllergies(visitId);
      toast({
        variant: "success",
        title: "Berhasil!",
        description: `${response.data.total_sent} alergi terkirim ke SatuSehat`,
      });
      handleViewStatus(visitId);
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string } } };
      toast({
        variant: "destructive",
        title: "Gagal",
        description: err.response?.data?.error || "Gagal mengirim semua alergi",
      });
    } finally {
      setSending(null);
    }
  };

  // ========== MedicationStatement Handlers ==========
  const handleSendMedicationStatement = async (anamnesisId: number, visitId: number) => {
    if (sending) return;
    setSending(`medicationstatement-${anamnesisId}`);
    try {
      const response = await satuSehatApi.sendMedicationStatement(anamnesisId);
      toast({
        variant: "success",
        title: "Berhasil!",
        description: response.data.message || "MedicationStatement terkirim ke SatuSehat",
      });
      if (visitId) handleViewStatus(visitId);
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string } } };
      toast({
        variant: "destructive",
        title: "Gagal",
        description: err.response?.data?.error || "Gagal mengirim MedicationStatement",
      });
    } finally {
      setSending(null);
    }
  };

  // ========== CarePlan Handlers ==========
  const handleSendCarePlan = async (id: number, source: 'cppt' | 'disposition' | 'assessment', visitId: number) => {
    if (sending) return;
    setSending(`careplan-${source}-${id}`);
    try {
      let response;
      if (source === 'cppt') {
        response = await satuSehatApi.sendCarePlanFromCPPT(id);
      } else if (source === 'disposition') {
        response = await satuSehatApi.sendCarePlanFromDisposition(id);
      } else {
        response = await satuSehatApi.sendCarePlanFromAssessmentPlan(id);
      }
      toast({
        variant: "success",
        title: "Berhasil!",
        description: response.data.message || "CarePlan terkirim ke SatuSehat",
      });
      // Refresh status
      if (visitId) handleViewStatus(visitId);
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string } } };
      toast({
        variant: "destructive",
        title: "Gagal",
        description: err.response?.data?.error || "Gagal mengirim CarePlan",
      });
    } finally {
      setSending(null);
    }
  };

  // ========== Lab/Radiology Handlers ==========

  // Individual handlers (for future use if needed)
  const _handleSendServiceRequest = async (visitProcedureId: number, visitId: number) => {
    if (sending) return;
    setSending(`servicerequest-${visitProcedureId}`);
    try {
      const response = await satuSehatApi.sendServiceRequest(visitProcedureId);
      toast({
        variant: "success",
        title: "Berhasil!",
        description: response.data.message || "ServiceRequest terkirim ke SatuSehat",
      });
      if (visitId) handleViewStatus(visitId);
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string } } };
      toast({
        variant: "destructive",
        title: "Gagal",
        description: err.response?.data?.error || "Gagal mengirim ServiceRequest",
      });
    } finally {
      setSending(null);
    }
  };

  const _handleSendSpecimen = async (visitProcedureId: number, visitId: number) => {
    if (sending) return;
    setSending(`specimen-${visitProcedureId}`);
    try {
      const response = await satuSehatApi.sendSpecimen(visitProcedureId);
      toast({
        variant: "success",
        title: "Berhasil!",
        description: response.data.message || "Specimen terkirim ke SatuSehat",
      });
      if (visitId) handleViewStatus(visitId);
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string } } };
      toast({
        variant: "destructive",
        title: "Gagal",
        description: err.response?.data?.error || "Gagal mengirim Specimen",
      });
    } finally {
      setSending(null);
    }
  };

  const _handleSendDiagnosticReport = async (visitProcedureId: number, visitId: number) => {
    if (sending) return;
    setSending(`diagnosticreport-${visitProcedureId}`);
    try {
      const response = await satuSehatApi.sendDiagnosticReport(visitProcedureId);
      toast({
        variant: "success",
        title: "Berhasil!",
        description: `DiagnosticReport terkirim (${response.data.observation_ids?.length || 0} Observation)`,
      });
      if (visitId) handleViewStatus(visitId);
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string } } };
      toast({
        variant: "destructive",
        title: "Gagal",
        description: err.response?.data?.error || "Gagal mengirim DiagnosticReport",
      });
    } finally {
      setSending(null);
    }
  };

  // Expose individual handlers for potential future use
  void _handleSendServiceRequest;
  void _handleSendSpecimen;
  void _handleSendDiagnosticReport;

  // Handler for Lab/Radiology resources from ProcedureOrder system
  const handleSendAllLabResources = async (orderItemId: number, visitId: number) => {
    if (sending) return;
    setSending(`lab-all-${orderItemId}`);
    try {
      // Use the new API for ProcedureOrderItem
      const response = await satuSehatApi.sendAllLabResourcesFromOrder(orderItemId);
      const results = response.data.results;
      const sentCount = [
        results.service_request_id,
        results.specimen_id,
        results.diagnostic_report_id
      ].filter(Boolean).length;
      toast({
        variant: "success",
        title: "Berhasil!",
        description: `${sentCount} resource Lab terkirim ke SatuSehat`,
      });
      if (visitId) handleViewStatus(visitId);
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string } } };
      toast({
        variant: "destructive",
        title: "Gagal",
        description: err.response?.data?.error || "Gagal mengirim Lab resources",
      });
    } finally {
      setSending(null);
    }
  };

  if (loading) {
    return <TablePageSkeleton rows={8} columns={5} />;
  }

  return (
    <PageShell>
      <PageHeader
        title="Kirim Data ke SatuSehat"
        description="Kirim dan sinkronisasi data Pasien, Karyawan, Lokasi, KFA, LOINC, dan Encounter ke SatuSehat"
        icon={Send}
        actions={
          <Button
            variant="outline"
            size="sm"
            className="rounded-none h-8 px-3 text-xs font-semibold shadow-none"
            onClick={() => {
              clearMasterApiCache();
              loadData();
            }}
          >
            <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
            Refresh
          </Button>
        }
      />
      <PageContent noPadding>
        <div>
          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
            <div className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/40 px-4 py-2 overflow-x-auto">
              <TabsList className="h-auto bg-transparent p-0 gap-1 rounded-none">
                <TabsTrigger
                  value="patients"
                  className="h-8 text-xs font-semibold px-3 rounded-none border border-transparent data-[state=active]:border-neutral-900 dark:data-[state=active]:border-white data-[state=active]:bg-neutral-900 data-[state=active]:text-white dark:data-[state=active]:bg-white dark:data-[state=active]:text-neutral-900 text-muted-foreground hover:text-foreground transition-colors"
                >
                  <Users className="h-3.5 w-3.5 mr-1.5" />
                  Pasien
                </TabsTrigger>
                <TabsTrigger
                  value="practitioners"
                  className="h-8 text-xs font-semibold px-3 rounded-none border border-transparent data-[state=active]:border-neutral-900 dark:data-[state=active]:border-white data-[state=active]:bg-neutral-900 data-[state=active]:text-white dark:data-[state=active]:bg-white dark:data-[state=active]:text-neutral-900 text-muted-foreground hover:text-foreground transition-colors"
                >
                  <Stethoscope className="h-3.5 w-3.5 mr-1.5" />
                  Karyawan
                </TabsTrigger>
                <TabsTrigger
                  value="locations"
                  className="h-8 text-xs font-semibold px-3 rounded-none border border-transparent data-[state=active]:border-neutral-900 dark:data-[state=active]:border-white data-[state=active]:bg-neutral-900 data-[state=active]:text-white dark:data-[state=active]:bg-white dark:data-[state=active]:text-neutral-900 text-muted-foreground hover:text-foreground transition-colors"
                >
                  <MapPin className="h-3.5 w-3.5 mr-1.5" />
                  Lokasi
                </TabsTrigger>
                <TabsTrigger
                  value="kfa"
                  className="h-8 text-xs font-semibold px-3 rounded-none border border-transparent data-[state=active]:border-neutral-900 dark:data-[state=active]:border-white data-[state=active]:bg-neutral-900 data-[state=active]:text-white dark:data-[state=active]:bg-white dark:data-[state=active]:text-neutral-900 text-muted-foreground hover:text-foreground transition-colors"
                >
                  <Pill className="h-3.5 w-3.5 mr-1.5" />
                  KFA Obat
                </TabsTrigger>
                <TabsTrigger
                  value="loinc"
                  className="h-8 text-xs font-semibold px-3 rounded-none border border-transparent data-[state=active]:border-neutral-900 dark:data-[state=active]:border-white data-[state=active]:bg-neutral-900 data-[state=active]:text-white dark:data-[state=active]:bg-white dark:data-[state=active]:text-neutral-900 text-muted-foreground hover:text-foreground transition-colors"
                >
                  <FlaskConical className="h-3.5 w-3.5 mr-1.5" />
                  LOINC Lab/Rad
                </TabsTrigger>
                <TabsTrigger
                  value="encounters"
                  className="h-8 text-xs font-semibold px-3 rounded-none border border-transparent data-[state=active]:border-neutral-900 dark:data-[state=active]:border-white data-[state=active]:bg-neutral-900 data-[state=active]:text-white dark:data-[state=active]:bg-white dark:data-[state=active]:text-neutral-900 text-muted-foreground hover:text-foreground transition-colors"
                >
                  <Building2 className="h-3.5 w-3.5 mr-1.5" />
                  Encounter
                </TabsTrigger>
              </TabsList>
            </div>

            <div>
              {/* Patients Tab */}
              <TabsContent value="patients" className="mt-0">
                <PatientsTab
                  patients={patients}
                  sending={sending}
                  onLookupPatient={handleLookupPatient}
                  onShowResponse={handleShowResponse}
                />
              </TabsContent>

              {/* Practitioners Tab */}
              <TabsContent value="practitioners" className="mt-0">
                <PractitionersTab
                  employees={employees}
                  sending={sending}
                  onLookupPractitioner={handleLookupPractitioner}
                  onShowResponse={handleShowResponse}
                />
              </TabsContent>

              {/* Locations Tab */}
              <TabsContent value="locations" className="mt-0">
                <LocationsTab
                  rooms={rooms}
                  sending={sending}
                  onSendLocation={handleSendLocation}
                  onShowResponse={handleShowResponse}
                />
              </TabsContent>

              {/* KFA Tab */}
              <TabsContent value="kfa" className="mt-0">
                <KfaMappingTab />
              </TabsContent>

              {/* LOINC Tab */}
              <TabsContent value="loinc" className="mt-0">
                <LoincMappingTab />
              </TabsContent>

              {/* Encounters Tab */}
              <TabsContent value="encounters" className="mt-0">
                <EncountersTab
                  visits={visits}
                  sending={sending}
                  onSendEncounter={handleSendEncounter}
                  onPreviewEncounter={handlePreviewEncounter}
                  onViewStatus={handleViewStatus}
                />
              </TabsContent>
            </div>
          </Tabs>
        </div>
      </PageContent>

      {/* Response Detail Drawer */}
      <Sheet open={responseDialogOpen} onOpenChange={setResponseDialogOpen}>
        <SheetContent
          side="right"
          className="w-full sm:w-[560px] sm:max-w-[560px] p-0 gap-0 flex flex-col rounded-none border-l border-neutral-200 dark:border-neutral-800"
        >
          <SheetHeader className="px-6 py-4 pr-12 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/80 dark:bg-neutral-900/60 space-y-1.5 text-left shrink-0">
            <div className="flex items-center gap-2">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-neutral-500">
                SATUSEHAT · {lastResponse?.type?.toUpperCase() || 'RESPONSE'}
              </p>
              <span
                className={`font-mono text-[10px] font-semibold uppercase px-1.5 py-0.5 border ${
                  lastResponse?.success
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-400'
                    : 'border-red-300 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-400'
                }`}
              >
                {lastResponse?.success ? 'Berhasil' : 'Gagal'}
              </span>
            </div>
            <SheetTitle className="text-base font-bold tracking-tight text-foreground">
              {lastResponse?.title || 'Detail Response'}
            </SheetTitle>
            <SheetDescription className="sr-only">
              Detail response pengiriman data ke SatuSehat
            </SheetDescription>
          </SheetHeader>

          <ScrollArea className="flex-1">
            <div className="px-6 py-5 space-y-5">
              {/* Success Info */}
              {lastResponse?.success && lastResponse?.data && (
                <div className="border border-neutral-200 dark:border-neutral-800 border-l-2 border-l-emerald-600 divide-y divide-neutral-200 dark:divide-neutral-800 bg-neutral-50/40 dark:bg-neutral-900/30">
                  {Boolean(lastResponse.data.satusehat_id || lastResponse.data.ihs_number) && (
                    <div className="px-4 py-3 space-y-1">
                      <p className="font-mono text-[10px] uppercase tracking-wider text-neutral-500">
                        SatuSehat ID
                      </p>
                      <code className="block font-mono text-sm font-semibold text-emerald-700 dark:text-emerald-400 break-all">
                        {String(lastResponse.data.satusehat_id || lastResponse.data.ihs_number)}
                      </code>
                    </div>
                  )}
                  {lastResponse.data.message && (
                    <div className="px-4 py-3 space-y-1">
                      <p className="font-mono text-[10px] uppercase tracking-wider text-neutral-500">
                        Pesan
                      </p>
                      <p className="text-sm text-foreground">{String(lastResponse.data.message)}</p>
                    </div>
                  )}
                </div>
              )}

              {/* Error Info */}
              {!lastResponse?.success && lastResponse?.data && (
                <div className="border border-red-200 dark:border-red-900/70 border-l-2 border-l-red-600 divide-y divide-red-200/70 dark:divide-red-900/50 bg-red-50/30 dark:bg-red-950/15">
                  {lastResponse.data.error && (
                    <div className="px-4 py-3 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-mono text-[10px] uppercase tracking-wider text-red-600 dark:text-red-400">
                          Error
                        </p>
                        {lastResponse.data.status_code && (
                          <span className="font-mono text-[10px] font-semibold px-1.5 py-0.5 bg-red-600 text-white">
                            HTTP {String(lastResponse.data.status_code)}
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-red-700 dark:text-red-300">
                        {String(lastResponse.data.error)}
                      </p>
                    </div>
                  )}

                  {lastResponse.data.issue_details &&
                    Array.isArray(lastResponse.data.issue_details) &&
                    lastResponse.data.issue_details.length > 0 && (
                      <div className="px-4 py-3 space-y-2">
                        <p className="font-mono text-[10px] uppercase tracking-wider text-red-600 dark:text-red-400">
                          Detail Masalah
                        </p>
                        <ul className="space-y-1.5">
                          {(lastResponse.data.issue_details as string[]).map((issue, idx) => (
                            <li
                              key={idx}
                              className="text-xs pl-3 border-l-2 border-red-400 text-red-700 dark:text-red-300"
                            >
                              {issue}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                </div>
              )}

              {/* Raw Response */}
              <div className="space-y-2">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
                  Raw Payload JSON
                </p>
                <div className="border border-neutral-800 bg-neutral-950 text-neutral-100 max-h-[340px] overflow-auto">
                  <pre className="p-4 text-xs whitespace-pre-wrap font-mono break-all leading-relaxed">
                    {lastResponse?.data
                      ? JSON.stringify(lastResponse.data, null, 2)
                      : 'Tidak ada data'}
                  </pre>
                </div>
              </div>
            </div>
          </ScrollArea>

          <div className="px-6 py-3 border-t border-neutral-200 dark:border-neutral-800 bg-background flex justify-end shrink-0">
            <Button
              variant="outline"
              size="sm"
              className="h-8 rounded-none px-4 text-xs font-semibold"
              onClick={() => setResponseDialogOpen(false)}
            >
              Tutup
            </Button>
          </div>
        </SheetContent>
      </Sheet>

      {/* Preview FHIR Data Drawer */}
      <Sheet open={previewDialogOpen} onOpenChange={setPreviewDialogOpen}>
        <SheetContent
          side="right"
          className="w-full sm:w-[720px] sm:max-w-[720px] p-0 gap-0 flex flex-col rounded-none border-l border-neutral-200 dark:border-neutral-800"
        >
          <SheetHeader className="px-6 py-4 pr-12 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/80 dark:bg-neutral-900/60 space-y-1 text-left shrink-0">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-neutral-500">
              SATUSEHAT · PREVIEW FHIR
            </p>
            <SheetTitle className="text-base font-bold tracking-tight text-foreground">
              Preview Payload FHIR
            </SheetTitle>
            <SheetDescription className="text-xs text-muted-foreground">
              Struktur payload Encounter dan Condition yang akan dikirim ke SatuSehat.
            </SheetDescription>
          </SheetHeader>

          {loadingPreview ? (
            <div className="flex-1 flex items-center justify-center">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : previewData ? (
            <ScrollArea className="flex-1">
              <div className="px-6 py-5 space-y-6">
                {/* Visit Metadata Grid */}
                <div className="border border-neutral-200 dark:border-neutral-800 grid grid-cols-2 divide-x divide-y divide-neutral-200 dark:divide-neutral-800 text-xs bg-neutral-50/40 dark:bg-neutral-900/30">
                  <div className="p-3.5">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-neutral-500">No. Visit</p>
                    <p className="font-mono text-sm font-semibold text-foreground mt-0.5">{previewData.visit_number}</p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      {previewData.diagnosis_count} diagnosis terdaftar
                    </p>
                  </div>
                  <div className="p-3.5">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-neutral-500">Pasien</p>
                    <p className="text-sm font-semibold text-foreground mt-0.5">{previewData.patient_name}</p>
                    <code className="font-mono text-[11px] text-muted-foreground">{previewData.patient_ihs}</code>
                  </div>
                  <div className="p-3.5">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-neutral-500">Dokter</p>
                    <p className="text-sm font-semibold text-foreground mt-0.5">{previewData.doctor_name}</p>
                    <code className="font-mono text-[11px] text-muted-foreground">{previewData.doctor_ihs}</code>
                  </div>
                  <div className="p-3.5">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-neutral-500">Ruangan</p>
                    <p className="text-sm font-semibold text-foreground mt-0.5">{previewData.room_name}</p>
                    <code className="font-mono text-[11px] text-muted-foreground break-all">{previewData.room_id}</code>
                  </div>
                </div>

                {/* Flow Explanation */}
                {previewData.flow_explanation && previewData.flow_explanation.length > 0 && (
                  <div className="space-y-2">
                    <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
                      Urutan Pengiriman
                    </p>
                    <ol className="border border-neutral-200 dark:border-neutral-800 divide-y divide-neutral-200 dark:divide-neutral-800 text-xs">
                      {previewData.flow_explanation.map((step: string, idx: number) => (
                        <li key={idx} className="px-3.5 py-2 flex items-start gap-3">
                          <span className="font-mono text-[11px] font-semibold text-neutral-400">
                            0{idx + 1}
                          </span>
                          <span className="text-foreground">{step}</span>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}

                {/* Step 1 */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-foreground">
                      <span className="font-mono text-neutral-400 mr-2">01</span>
                      POST Encounter (arrived)
                    </p>
                  </div>
                  <div className="border border-neutral-800 bg-neutral-950 text-neutral-100 max-h-[200px] overflow-auto">
                    <pre className="p-3.5 text-xs font-mono leading-relaxed">
                      {JSON.stringify(previewData.preview?.step_1_encounter_arrived, null, 2)}
                    </pre>
                  </div>
                </div>

                {/* Step 2 */}
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-foreground">
                    <span className="font-mono text-neutral-400 mr-2">02</span>
                    POST Condition ({previewData.preview?.step_2_conditions?.length || 0} diagnosis)
                  </p>
                  <div className="space-y-3">
                    {previewData.preview?.step_2_conditions?.map((condition: Record<string, unknown>, idx: number) => (
                      <div key={idx} className="space-y-1">
                        <p className="font-mono text-[10px] uppercase tracking-wider text-neutral-500">
                          Condition #{idx + 1}
                        </p>
                        <div className="border border-neutral-800 bg-neutral-950 text-neutral-100 max-h-[180px] overflow-auto">
                          <pre className="p-3.5 text-xs font-mono leading-relaxed">
                            {JSON.stringify(condition, null, 2)}
                          </pre>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Step 3 */}
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-foreground">
                    <span className="font-mono text-neutral-400 mr-2">03</span>
                    PUT Encounter (finished + diagnosis)
                  </p>
                  <div className="border border-neutral-800 bg-neutral-950 text-neutral-100 max-h-[200px] overflow-auto">
                    <pre className="p-3.5 text-xs font-mono leading-relaxed">
                      {JSON.stringify(previewData.preview?.step_3_encounter_finished, null, 2)}
                    </pre>
                  </div>
                </div>

                {/* Notes */}
                {previewData.notes && previewData.notes.length > 0 && (
                  <div className="border-t border-neutral-200 dark:border-neutral-800 pt-4 space-y-2">
                    <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
                      Catatan
                    </p>
                    <ul className="space-y-1.5">
                      {previewData.notes.map((note: string, idx: number) => (
                        <li
                          key={idx}
                          className="text-xs text-muted-foreground pl-3 border-l-2 border-neutral-300 dark:border-neutral-700"
                        >
                          {note}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </ScrollArea>
          ) : null}

          <div className="px-6 py-3 border-t border-neutral-200 dark:border-neutral-800 bg-background flex justify-end shrink-0">
            <Button
              variant="outline"
              size="sm"
              className="h-8 rounded-none px-4 text-xs font-semibold"
              onClick={() => setPreviewDialogOpen(false)}
            >
              Tutup
            </Button>
          </div>
        </SheetContent>
      </Sheet>

      {/* Status & Kirim Encounter FHIR Drawer */}
      <SatuSehatEncounterDrawer
        open={statusDialogOpen}
        onOpenChange={setStatusDialogOpen}
        loading={loadingStatus}
        statusData={statusData}
        sending={sending}
        onRefreshStatus={handleViewStatus}
        onSendEncounter={handleSendEncounter}
        onSendVitalSigns={handleSendVitalSigns}
        onSendProcedure={handleSendProcedure}
        onSendMedicationRequest={handleSendMedicationRequest}
        onSendMedicationDispense={handleSendMedicationDispense}
        onSendQuestionnaireResponse={handleSendQuestionnaireResponse}
        onSendMedicationAdministration={handleSendMedicationAdministration}
        onSendComposition={handleSendComposition}
        onSendClinicalImpression={handleSendClinicalImpression}
        onSendAllergy={handleSendAllergy}
        onSendAllAllergies={handleSendAllAllergies}
        onSendMedicationStatement={handleSendMedicationStatement}
        onSendCarePlan={handleSendCarePlan}
        onSendAllLabResources={handleSendAllLabResources}
      />
    </PageShell>
  );
}
