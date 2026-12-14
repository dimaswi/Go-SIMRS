import { useEffect, useMemo, useState, useCallback } from "react";
import { useParams, useSearchParams, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DataTable } from "@/components/ui/data-table";
import { type ColumnDef } from "@/components/ui/data-table-utils";
import { PageShell, PageHeader, PageContent } from "@/components/layout/page-shell";
import {
  patientsApi,
  registrationApi,
  type Patient,
  type Registration,
  api
} from "@/lib/api";
import { medicineOrdersApi } from "@/lib/api/medicine-orders";
import { visitsApi, type Visit } from "@/lib/api/visits";
import { billingApi, type Billing } from "@/lib/api/billing";
import { vclaimApi, type SEPLocal } from "@/lib/api/vclaim";
import { printApi, fetchAvailableDocs } from "@/lib/api/print";
import { procedureOrdersApi } from "@/lib/api/procedure-orders";
import type { MedicineOrder } from "@/lib/api/medicine-orders";
import type { ProcedureOrder } from "@/lib/api/procedure-orders";
import { admissionRequestApi, type AdmissionRequest } from "@/lib/api/admission-request";
import { mergePdfs } from "@/lib/pdf-merge";
import { setPageTitle } from "@/lib/page-title";
import { RegistrationSheet } from "@/components/registration/registration-sheet";
import { SEPDetailSheet } from "@/components/sep/sep-detail-sheet";
import { EditPaymentDialog } from "@/pages/registrations/edit-payment-dialog";
import { UpdateTglPulangDialog } from "@/components/medical-record/update-tgl-pulang-dialog";
import { PatientIntegrationActions } from "@/components/patient/patient-integration-actions";
import {
  FingerprintBridgeDialog,
  launchBPJSFingerprintWithBridge,
  type FingerprintBridgePayload,
} from "@/components/bpjs/fingerprint-bridge";
import {
  User,
  Loader2,
  MapPin,
  Shield,
  ChevronDown,
  ChevronRight,
  FileText,
  FileSignature,
  UserCheck,
  AlertTriangle,
  CreditCard,
  Eye,
  Pencil,
  UserPlus,
  ClipboardList,
  FileCheck,
  Printer,
  Trash2,
  MoreHorizontal,
  BedDouble,
  ArrowRight,
  Stethoscope,
  Activity,
  Droplets,
  HeartPulse,
  Pill,
  FlaskConical,
  Send,
  ListChecks,
  Merge,
  X,
  FolderOpen,
  Briefcase,
  Fingerprint,
  CalendarCheck,
} from "lucide-react";
import { format, parseISO, differenceInYears } from "date-fns";
import { id } from "date-fns/locale";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import { ScrollArea } from "@/components/ui/scroll-area";
import { Checkbox } from "@/components/ui/checkbox";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";


// === Helpers ===
function getRmVisitTypeBadgeColor(type: string): string {
  const colors: Record<string, string> = {
    outpatient: "bg-blue-100 text-blue-800",
    inpatient: "bg-purple-100 text-purple-800",
    emergency: "bg-red-100 text-red-800",
    consultation: "bg-green-100 text-green-800",
    surgery: "bg-orange-100 text-orange-800",
  };
  return colors[type] || "bg-gray-100 text-gray-800";
}

function getRegTypeLabel(type: string): string {
  const labels: Record<string, string> = {
    outpatient: "Rawat Jalan",
    inpatient: "Rawat Inap",
    emergency: "UGD",
  };
  return labels[type] || type;
}

function getRegTypeBadgeColor(type: string): string {
  const colors: Record<string, string> = {
    outpatient: "bg-blue-50 text-blue-700 border-blue-200",
    inpatient: "bg-purple-50 text-purple-700 border-purple-200",
    emergency: "bg-red-50 text-red-700 border-red-200",
  };
  return colors[type] || "bg-gray-50 text-gray-700 border-gray-200";
}

// === Types ===
interface DocItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  fetchBlob: () => Promise<Blob>;
  docKey?: string;
}

interface SelectedDoc {
  docItem: DocItem;
  visitId: number;
  visitIndex: number;
  docIndex: number;
}

interface VisitOrders {
  medicineOrders: MedicineOrder[];
  procedureOrders: ProcedureOrder[];
  loaded: boolean;
}

interface RegistrationGroup {
  registrationId: number;
  registrationNumber: string;
  registrationDate: string;
  registrationType: string;
  visits: Visit[];
}

function getBaseDocsForVisit(visit: Visit): DocItem[] {
  const docs: DocItem[] = [];
  const roomType = visit.room?.room_type || "";
  const isInpatient = visit.visit_type === "inpatient" || roomType === "rawat_inap";
  const isEmergency = visit.visit_type === "emergency" || roomType === "igd" || roomType === "emergency";

  if (isInpatient) {
    docs.push({
      id: `resume-${visit.id}`,
      label: "Resume Medis Rawat Inap",
      icon: <FileText className="h-4 w-4" />,
      fetchBlob: () => printApi.blob.inpatientResume(visit.id),
      docKey: "resume",
    });
  } else if (isEmergency) {
    docs.push({
      id: `resume-${visit.id}`,
      label: "Resume Medis UGD",
      icon: <FileText className="h-4 w-4" />,
      fetchBlob: () => printApi.blob.outpatientResume(visit.id),
      docKey: "resume",
    });
  } else {
    docs.push({
      id: `resume-${visit.id}`,
      label: "Resume Medis Rawat Jalan",
      icon: <FileText className="h-4 w-4" />,
      fetchBlob: () => printApi.blob.outpatientResume(visit.id),
      docKey: "resume",
    });
  }

  docs.push({
    id: `referral-letter-${visit.id}`,
    label: "Surat Rujukan",
    icon: <Send className="h-4 w-4" />,
    fetchBlob: () => printApi.blob.referralLetter(visit.id),
    docKey: "referral_letter",
  });

  if (isEmergency) {
    docs.push({
      id: `triage-${visit.id}`,
      label: "Formulir Triage UGD",
      icon: <AlertTriangle className="h-4 w-4" />,
      fetchBlob: () => printApi.blob.triageForm(visit.id),
      docKey: "triage",
    });
    docs.push({
      id: `emergency-summary-${visit.id}`,
      label: "Ringkasan Pelayanan UGD",
      icon: <ClipboardList className="h-4 w-4" />,
      fetchBlob: () => printApi.blob.emergencySummary(visit.id),
      docKey: "emergency_summary",
    });
  }

  if (isInpatient) {
    docs.push({
      id: `cppt-${visit.id}`,
      label: "CPPT",
      icon: <Stethoscope className="h-4 w-4" />,
      fetchBlob: () => printApi.blob.cppt(visit.id),
      docKey: "cppt",
    });
    docs.push({
      id: `nursing-care-${visit.id}`,
      label: "Asuhan Keperawatan",
      icon: <Activity className="h-4 w-4" />,
      fetchBlob: () => printApi.blob.nursingCare(visit.id),
      docKey: "nursing_care",
    });
    docs.push({
      id: `fluid-balance-${visit.id}`,
      label: "Balance Cairan",
      icon: <Droplets className="h-4 w-4" />,
      fetchBlob: () => printApi.blob.fluidBalance(visit.id),
      docKey: "fluid_balance",
    });
    docs.push({
      id: `bed-transfer-${visit.id}`,
      label: "Lembar Mutasi Pasien",
      icon: <BedDouble className="h-4 w-4" />,
      fetchBlob: () => printApi.blob.bedTransfer(visit.id),
      docKey: "bed_transfer",
    });
    docs.push({
      id: `vital-sign-chart-${visit.id}`,
      label: "Grafik Tanda Vital",
      icon: <HeartPulse className="h-4 w-4" />,
      fetchBlob: () => printApi.blob.vitalSignChart(visit.id),
      docKey: "vital_sign_chart",
    });
  }

  if (isInpatient || isEmergency) {
    docs.push({
      id: `inpatient-certificate-${visit.id}`,
      label: "Surat Keterangan Rawat Inap",
      icon: <FileCheck className="h-4 w-4" />,
      fetchBlob: () => printApi.blob.inpatientCertificate(visit.id),
      docKey: "inpatient_certificate",
    });
  }

  return docs;
}

function getOrderDocs(
  _visitId: number,
  medicineOrders: MedicineOrder[],
  procedureOrders: ProcedureOrder[]
): DocItem[] {
  const docs: DocItem[] = [];

  for (const order of medicineOrders) {
    docs.push({
      id: `prescription-${order.id}`,
      label: `Resep Obat - ${order.order_number}`,
      icon: <Pill className="h-4 w-4" />,
      fetchBlob: () => printApi.blob.prescription(order.id),
    });
  }

  for (const order of procedureOrders) {
    if (order.order_type === "laboratory") {
      docs.push({
        id: `lab-order-${order.id}`,
        label: `Permintaan Lab - ${order.order_number}`,
        icon: <FlaskConical className="h-4 w-4" />,
        fetchBlob: () => printApi.blob.labOrder(order.id),
      });
      if (order.status === "completed") {
        docs.push({
          id: `lab-result-${order.id}`,
          label: `Hasil Lab - ${order.order_number}`,
          icon: <FlaskConical className="h-4 w-4" />,
          fetchBlob: () => printApi.blob.labResult(order.id),
        });
      }
    }
  }

  return docs;
}

export default function PatientSearchShow() {
  const { id: patientId } = useParams<{ id: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const query = searchParams.get("q") || "";
  const activeTab = searchParams.get("tab") || "detail";

  const handleTabChange = (value: string) => {
    setSearchParams((prev) => {
      prev.set("tab", value);
      return prev;
    });
  };

  const [patient, setPatient] = useState<Patient | null>(null);
  const [loading, setLoading] = useState(true);
  const [visits, setVisits] = useState<Visit[]>([]);
  const [billings, setBillings] = useState<Billing[]>([]);
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [seps, setSeps] = useState<SEPLocal[]>([]);
  const [loadingVisits, setLoadingVisits] = useState(false);
  const [loadingBillings, setLoadingBillings] = useState(false);
  const [loadingRegistrations, setLoadingRegistrations] = useState(false);
  const [loadingSeps, setLoadingSeps] = useState(false);
  const [expandedRegistrations, setExpandedRegistrations] = useState<Set<number>>(new Set());

  const [admissionRequests, setAdmissionRequests] = useState<AdmissionRequest[]>([]);
  const [loadingAdmissionRequests, setLoadingAdmissionRequests] = useState(false);
  const [registrationSheetOpen, setRegistrationSheetOpen] = useState(false);
  const [launchingFingerprint, setLaunchingFingerprint] = useState(false);
  const [fpBridgeOpen, setFpBridgeOpen] = useState(false);
  const [fpBridgePayload, setFpBridgePayload] = useState<FingerprintBridgePayload | null>(null);
  const [deleteSepId, setDeleteSepId] = useState<SEPLocal | null>(null);
  const [deletingSep, setDeletingSep] = useState(false);
  const [selectedSep, setSelectedSep] = useState<SEPLocal | null>(null);
  const [sepDetailOpen, setSepDetailOpen] = useState(false);
  const [visitModalContext, setVisitModalContext] = useState<{
    registration: Registration;
    visit: Visit;
  } | null>(null);
  const [editPaymentReg, setEditPaymentReg] = useState<Registration | null>(null);
  const [updateTglPulangVisit, setUpdateTglPulangVisit] = useState<{
    visitId: number;
    registrationId?: number;
    dischargeDate?: string;
  } | null>(null);
  // === Rekam Medis State ===
  const [rmVisits, setRmVisits] = useState<Visit[]>([]);
  const [loadingRm, setLoadingRm] = useState(false);
  const [rmLoaded, setRmLoaded] = useState(false);
  const [rmExpandedVisitIds, setRmExpandedVisitIds] = useState<Set<number>>(new Set());
  const [rmExpandedRegIds, setRmExpandedRegIds] = useState<Set<number>>(new Set());
  const [rmSelectedDocId, setRmSelectedDocId] = useState<string | null>(null);
  const [rmPdfUrl, setRmPdfUrl] = useState<string | null>(null);
  const [rmPdfError, setRmPdfError] = useState<string | null>(null);
  const [rmLoadingPdf, setRmLoadingPdf] = useState(false);
  const [rmVisitOrdersMap, setRmVisitOrdersMap] = useState<Record<number, VisitOrders>>({});
  const [rmLoadingOrders, setRmLoadingOrders] = useState(false);
  const [rmVisitAvailableDocs, setRmVisitAvailableDocs] = useState<Record<number, string[]>>({});
  const [rmBundleMode, setRmBundleMode] = useState(false);
  const [rmSelectedDocs, setRmSelectedDocs] = useState<Map<string, SelectedDoc>>(new Map());
  const [rmIsBundling, setRmIsBundling] = useState(false);
  const [rmBundleProgress, setRmBundleProgress] = useState<{ current: number; total: number } | null>(null);

  const toggleRegistrationExpand = (regId: number) => {
    setExpandedRegistrations(prev => {
      const next = new Set(prev);
      if (next.has(regId)) {
        next.delete(regId);
      } else {
        next.add(regId);
      }
      return next;
    });
  };

  const visitsByRegistration = useMemo(() => {
    const map = new Map<number, Visit[]>();
    for (const visit of visits) {
      const regId = visit.registration_id;
      if (regId) {
        if (!map.has(regId)) map.set(regId, []);
        map.get(regId)!.push(visit);
      }
    }
    return map;
  }, [visits]);

  // === Rekam Medis Logic ===
  const rmRegistrationGroups = useMemo((): RegistrationGroup[] => {
    const regLookup = new Map<number, Registration>();
    for (const r of registrations) {
      const rId = r.id || (r as any).ID;
      if (rId) regLookup.set(rId, r);
    }
    const groupMap = new Map<number, RegistrationGroup>();
    for (const visit of rmVisits) {
      const regId = visit.registration_id;
      const linkedReg = visit.registration || regLookup.get(regId);
      if (!groupMap.has(regId)) {
        groupMap.set(regId, {
          registrationId: regId,
          registrationNumber: linkedReg?.registration_number || `REG-${regId}`,
          registrationDate: linkedReg?.registration_date || visit.start_time || "",
          registrationType: linkedReg?.registration_type || visit.visit_type,
          visits: [],
        });
      }
      groupMap.get(regId)!.visits.push(visit);
    }
    return Array.from(groupMap.values()).sort(
      (a, b) => new Date(b.registrationDate).getTime() - new Date(a.registrationDate).getTime()
    );
  }, [rmVisits, registrations]);

  const loadRmVisits = useCallback(async () => {
    if (!patientId || rmLoaded) return;
    setLoadingRm(true);
    try {
      const visitsRes = await visitsApi.getAll({
        patient_id: Number(patientId),
      });
      const rawVisits: Visit[] = Array.isArray(visitsRes.data)
        ? visitsRes.data
        : ((visitsRes.data as any)?.data || []);
      const mainVisits = rawVisits.filter(
        (v: Visit) =>
          v.status !== "cancelled" &&
          !["lab", "radiology", "pharmacy", "surgery", "consultation", "procedure"].includes(v.visit_type)
      );
      setRmVisits(mainVisits);
      setRmLoaded(true);
    } catch {
      toast({
        title: "Gagal memuat rekam medis",
        description: "Tidak dapat memuat data rekam medis",
        variant: "destructive",
      });
    } finally {
      setLoadingRm(false);
    }
  }, [patientId, rmLoaded, toast]);

  useEffect(() => {
    setRmLoaded(false);
    setRmVisits([]);
  }, [patientId]);

  useEffect(() => {
    if (activeTab === "rekam-medis") {
      loadRmVisits();
    }
  }, [activeTab, loadRmVisits]);

  useEffect(() => {
    return () => {
      if (rmPdfUrl) window.URL.revokeObjectURL(rmPdfUrl);
    };
  }, [rmPdfUrl]);

  const loadRmOrdersForVisit = useCallback(async (visitId: number) => {
    if (rmVisitOrdersMap[visitId]?.loaded) return;
    setRmLoadingOrders(true);
    try {
      const [medRes, procRes, availDocs] = await Promise.all([
        medicineOrdersApi.getAll({ source_visit_id: visitId }),
        procedureOrdersApi.getAll({ source_visit_id: visitId }),
        fetchAvailableDocs(visitId),
      ]);
      setRmVisitOrdersMap((prev) => ({
        ...prev,
        [visitId]: {
          medicineOrders: medRes.data || [],
          procedureOrders: procRes.data || [],
          loaded: true,
        },
      }));
      setRmVisitAvailableDocs((prev) => ({
        ...prev,
        [visitId]: availDocs,
      }));
    } catch {
      setRmVisitOrdersMap((prev) => ({
        ...prev,
        [visitId]: { medicineOrders: [], procedureOrders: [], loaded: true },
      }));
    } finally {
      setRmLoadingOrders(false);
    }
  }, [rmVisitOrdersMap]);

  const handleRmSelectDoc = async (doc: DocItem) => {
    if (rmPdfUrl) {
      window.URL.revokeObjectURL(rmPdfUrl);
      setRmPdfUrl(null);
    }
    setRmPdfError(null);
    setRmSelectedDocId(doc.id);
    setRmLoadingPdf(true);
    try {
      const blob = await doc.fetchBlob();
      const url = window.URL.createObjectURL(blob);
      setRmPdfUrl(url);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (err: any) {
      const status = err?.response?.status;
      if (status === 404) {
        setRmPdfError("Data untuk dokumen ini belum tersedia pada kunjungan ini.");
      } else {
        setRmPdfError("Gagal memuat dokumen. Silakan coba lagi.");
      }
    } finally {
      setRmLoadingPdf(false);
    }
  };

  const toggleRmReg = (regId: number) => {
    setRmExpandedRegIds((prev) => {
      const next = new Set(prev);
      if (next.has(regId)) next.delete(regId);
      else next.add(regId);
      return next;
    });
  };

  const toggleRmVisit = (visitId: number) => {
    setRmExpandedVisitIds((prev) => {
      const next = new Set(prev);
      if (next.has(visitId)) {
        next.delete(visitId);
      } else {
        next.add(visitId);
        loadRmOrdersForVisit(visitId);
      }
      return next;
    });
  };

  const getRmDocsForVisit = (visit: Visit): DocItem[] => {
    const baseDocs = getBaseDocsForVisit(visit);
    const orders = rmVisitOrdersMap[visit.id];
    const availDocs = rmVisitAvailableDocs[visit.id];
    const filteredBaseDocs = availDocs
      ? baseDocs.filter((doc) => !doc.docKey || availDocs.includes(doc.docKey))
      : baseDocs;
    if (orders?.loaded) {
      const orderDocs = getOrderDocs(visit.id, orders.medicineOrders, orders.procedureOrders);
      return [...filteredBaseDocs, ...orderDocs];
    }
    return filteredBaseDocs;
  };

  const toggleRmDocSelection = (doc: DocItem, visitId: number, visitIdx: number, docIdx: number) => {
    setRmSelectedDocs((prev) => {
      const next = new Map(prev);
      if (next.has(doc.id)) next.delete(doc.id);
      else next.set(doc.id, { docItem: doc, visitId, visitIndex: visitIdx, docIndex: docIdx });
      return next;
    });
  };



  const getRmRegCheckboxState = (regVisits: Visit[]): boolean | "indeterminate" => {
    let totalDocs = 0;
    let totalSelected = 0;
    for (const v of regVisits) {
      const docs = getRmDocsForVisit(v);
      totalDocs += docs.length;
      totalSelected += docs.filter((d) => rmSelectedDocs.has(d.id)).length;
    }
    if (totalDocs === 0) return false;
    if (totalSelected === 0) return false;
    if (totalSelected === totalDocs) return true;
    return "indeterminate";
  };

  const toggleRmRegSelection = (group: RegistrationGroup) => {
    const state = getRmRegCheckboxState(group.visits);
    setRmSelectedDocs((prev) => {
      const next = new Map(prev);
      if (state === true) {
        for (const v of group.visits) {
          const docs = getRmDocsForVisit(v);
          docs.forEach((d) => next.delete(d.id));
        }
      } else {
        let globalVisitIdx = 0;
        for (const g of rmRegistrationGroups) {
          for (const v of g.visits) {
            if (v.registration_id === group.registrationId) {
              const docs = getRmDocsForVisit(v);
              docs.forEach((d, docIdx) => {
                next.set(d.id, { docItem: d, visitId: v.id, visitIndex: globalVisitIdx, docIndex: docIdx });
              });
            }
            globalVisitIdx++;
          }
        }
      }
      return next;
    });
  };

  const exitRmBundleMode = () => {
    setRmBundleMode(false);
    setRmSelectedDocs(new Map());
  };

  const handleRmBundle = async () => {
    if (rmSelectedDocs.size === 0) return;
    const sortedDocs = Array.from(rmSelectedDocs.values()).sort((a, b) => {
      if (a.visitIndex !== b.visitIndex) return a.visitIndex - b.visitIndex;
      return a.docIndex - b.docIndex;
    });
    const mergeItems = sortedDocs.map((sd) => ({
      label: sd.docItem.label,
      fetchBlob: sd.docItem.fetchBlob,
    }));
    setRmIsBundling(true);
    setRmBundleProgress(null);
    try {
      const result = await mergePdfs(mergeItems, (current, total) => {
        setRmBundleProgress({ current, total });
      });
      if (rmPdfUrl) window.URL.revokeObjectURL(rmPdfUrl);
      const url = window.URL.createObjectURL(result.blob);
      setRmPdfUrl(url);
      setRmPdfError(null);
      setRmSelectedDocId(null);
      if (result.failedItems.length > 0) {
        toast({
          title: "Sebagian dokumen gagal dimuat",
          description: `${result.failedItems.length} dokumen dilewati: ${result.failedItems.join(", ")}`,
          variant: "destructive",
        });
      } else {
        toast({
          title: "PDF berhasil digabungkan",
          description: `${result.totalPages} halaman dari ${result.successCount} dokumen`,
        });
      }
      exitRmBundleMode();
    } catch {
      toast({
        title: "Gagal menggabungkan PDF",
        description: "Tidak ada dokumen yang berhasil dimuat. Silakan coba lagi.",
        variant: "destructive",
      });
    } finally {
      setRmIsBundling(false);
      setRmBundleProgress(null);
    }
  };

  // === Data Loading ===
  const loadPatient = useCallback(async () => {
    if (!patientId) return;
    setLoading(true);
    try {
      const response = await patientsApi.getById(Number(patientId));
      const patientData = response.data;
      setPatient(patientData);
      loadVisits(Number(patientId));
      loadRegistrations(Number(patientId));
      loadSeps(Number(patientId));
      loadAdmissionRequests(Number(patientId));
      if (patientData?.no_rm) {
        loadBillings(patientData.no_rm);
      }
    } catch (error) {
      console.error("Error loading patient:", error);
    } finally {
      setLoading(false);
    }
  }, [patientId]);

  const loadVisits = async (pId: number) => {
    setLoadingVisits(true);
    try {
      const res = await visitsApi.getAll({ patient_id: pId });
      setVisits(res?.data || []);
    } catch {
      setVisits([]);
    } finally {
      setLoadingVisits(false);
    }
  };

  const loadBillings = async (noRm: string) => {
    setLoadingBillings(true);
    try {
      const res = await billingApi.getAll({ search: noRm, limit: 100 });
      setBillings(res?.data?.data || []);
    } catch {
      setBillings([]);
    } finally {
      setLoadingBillings(false);
    }
  };

  const loadRegistrations = async (pId: number) => {
    setLoadingRegistrations(true);
    try {
      const res = await registrationApi.getAll({ patient_id: pId, limit: 100 });
      setRegistrations(res?.data?.data || []);
    } catch {
      setRegistrations([]);
    } finally {
      setLoadingRegistrations(false);
    }
  };

  const loadSeps = async (pId: number) => {
    setLoadingSeps(true);
    try {
      const res = await vclaimApi.getSEPList({ patient_id: pId, limit: 100 });
      // vclaimApi returns { data: SEPLocal[] } directly in the response body if unintercepted
      // However, to be safe against both AxiosResponse and direct body, we handle both:
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const data = res?.data as any;
      setSeps(Array.isArray(data) ? data : (data?.data || []));
    } catch {
      setSeps([]);
    } finally {
      setLoadingSeps(false);
    }
  };

  const refreshPatientVisitData = useCallback(() => {
    if (!patientId) return;
    const pId = Number(patientId);
    loadRegistrations(pId);
    loadVisits(pId);
    loadSeps(pId);
    if (patient?.no_rm) {
      loadBillings(patient.no_rm);
    }
  }, [patientId, patient?.no_rm]);

  const loadAdmissionRequests = async (pId: number) => {
    setLoadingAdmissionRequests(true);
    try {
      const res = await admissionRequestApi.getAll({ patient_id: pId, limit: 100 });
      setAdmissionRequests(res?.data?.data || []);
    } catch {
      setAdmissionRequests([]);
    } finally {
      setLoadingAdmissionRequests(false);
    }
  };

  useEffect(() => {
    setPageTitle("Detail Pasien");
    loadPatient();
  }, [loadPatient]);

  const handleBack = () => {
    if (query) navigate(`/patient-search?q=${encodeURIComponent(query)}`);
    else navigate(-1);
  };

  const formatDate = (dateString?: string) => {
    if (!dateString) return "-";
    try {
      return format(parseISO(dateString), "dd MMMM yyyy", { locale: id });
    } catch {
      return "-";
    }
  };

  const calculateAge = (birthDate?: string) => {
    if (!birthDate) return "-";
    try {
      const age = differenceInYears(new Date(), parseISO(birthDate));
      return `${age} tahun`;
    } catch {
      return "-";
    }
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      minimumFractionDigits: 0,
    }).format(amount);
  };

  const formatDateTime = (dateString?: string) => {
    if (!dateString) return "-";
    try {
      return format(parseISO(dateString), "dd MMM yyyy HH:mm", { locale: id });
    } catch {
      return "-";
    }
  };

  const getStatusVariant = (status: string) => {
    switch (status) {
      case "Aktif": return "success";
      case "Tidak Aktif": return "secondary";
      case "Meninggal": return "destructive";
      default: return "outline";
    }
  };

  const getPaymentMethodLabel = (method?: string) => {
    switch ((method || "").toLowerCase()) {
      case "bpjs":
        return "BPJS";
      case "insurance":
      case "asuransi":
        return "Asuransi";
      case "cash":
      case "umum":
      case "general":
        return "Umum";
      default:
        return method || "Umum";
    }
  };

  const getStatusBadgeClass = (status?: string) => {
    switch ((status || "").toLowerCase()) {
      case "discharged":
      case "discharge":
        return "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800";
      case "completed":
        return "bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/40 dark:text-teal-300 dark:border-teal-800";
      case "in_progress":
      case "active":
        return "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800";
      case "registered":
      case "waiting":
      case "in_queue":
      case "scheduled":
      case "pending":
        return "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800";
      case "cancelled":
      case "canceled":
      case "no_show":
        return "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800";
      default:
        return "bg-muted text-muted-foreground border-border";
    }
  };

  const getStatusTooltip = (status?: string) => {
    switch ((status || "").toLowerCase()) {
      case "discharged":
      case "discharge":
        return "Pelayanan selesai dan tagihan kasir sudah lunas";
      case "completed":
        return "Pelayanan medis selesai, menunggu penyelesaian kasir";
      case "in_progress":
      case "active":
        return "Pasien sedang dalam pelayanan";
      case "registered":
        return "Pasien sudah terdaftar";
      case "waiting":
        return "Pasien menunggu dipanggil";
      case "in_queue":
        return "Pasien dalam antrean";
      case "scheduled":
        return "Kunjungan kontrol terjadwal";
      case "cancelled":
      case "canceled":
        return "Pendaftaran / kunjungan dibatalkan";
      case "no_show":
        return "Pasien tidak hadir";
      default:
        return "";
    }
  };

  const getVisitStatusLabel = (status: string) => {
    switch ((status || "").toLowerCase()) {
      case "completed": return "Selesai Medis";
      case "discharged":
      case "discharge": return "Pulang (Lunas)";
      case "in_progress": return "Sedang Dilayani";
      case "active": return "Aktif";
      case "waiting": return "Menunggu";
      case "in_queue": return "Antrean";
      case "scheduled": return "Terjadwal";
      case "cancelled":
      case "canceled": return "Dibatalkan";
      case "no_show": return "Tidak Hadir";
      default: return status;
    }
  };

  const getVisitTypeLabel = (type: string) => {
    switch (type) {
      case "consultation": return "Konsul";
      case "procedure": return "Tindakan";
      case "lab": return "Laboratorium";
      case "radiology": return "Radiologi";
      case "pharmacy": return "Farmasi";
      case "inpatient": return "Rawat Inap";
      case "outpatient": return "Rawat Jalan";
      case "emergency": return "IGD";
      default: return type;
    }
  };

  const getRegistrationStatusLabel = (status: string) => {
    switch ((status || "").toLowerCase()) {
      case "completed": return "Selesai Medis";
      case "discharged":
      case "discharge": return "Pulang (Lunas)";
      case "in_progress": return "Sedang Dilayani";
      case "active": return "Aktif";
      case "registered": return "Terdaftar";
      case "in_queue": return "Antrean";
      case "waiting": return "Menunggu";
      case "cancelled":
      case "canceled": return "Dibatalkan";
      case "scheduled": return "Terjadwal";
      case "no_show": return "Tidak Hadir";
      default: return status;
    }
  };

  const getSepStatusVariant = (status: string) => {
    switch (status) {
      case "active": return "default";
      case "deleted": return "destructive";
      default: return "outline";
    }
  };

  const getSepStatusLabel = (status: string) => {
    switch (status) {
      case "active": return "Aktif";
      case "deleted": return "Dihapus";
      default: return status;
    }
  };

  const getJenisPelayanan = (jns: string) => jns === "1" ? "Rawat Inap" : "Rawat Jalan";

  const handleDeleteSep = async () => {
    if (!deleteSepId?.no_sep) return;
    setDeletingSep(true);
    try {
      await api.delete(`/bpjs/vclaim/sep/${deleteSepId.no_sep}`);
      toast({ title: "Berhasil", description: "SEP berhasil dihapus" });
      setDeleteSepId(null);
      refreshPatientVisitData();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (error: any) {
      toast({ variant: "destructive", title: "Error", description: error.response?.data?.error || "Gagal menghapus SEP" });
    } finally {
      setDeletingSep(false);
    }
  };

  const handlePrintLabel = async () => {
    if (!patient) return;
    try { await printApi.patientLabel(patient.id, 4); }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any, @typescript-eslint/no-unused-vars
    catch (error: any) { toast({ variant: "destructive", title: "Error", description: "Gagal mencetak label" }); }
  };


  const handleViewSep = (sep: SEPLocal) => {
    setSelectedSep(sep);
    setSepDetailOpen(true);
  };

  // === Column Definitions ===
  const sepColumns = useMemo<ColumnDef<SEPLocal>[]>(() => [
    {
      accessorKey: "no_sep",
      header: "No. SEP",
      cell: ({ row }) => <span className="font-mono font-medium text-xs">{row.original.no_sep}</span>,
    },
    {
      accessorKey: "tgl_sep",
      header: "Tgl SEP",
      cell: ({ row }) => <span className="text-xs">{row.original.tgl_sep ? format(parseISO(row.original.tgl_sep), "dd/MM/yyyy") : "-"}</span>,
    },
    {
      accessorKey: "jns_pelayanan",
      header: "Layanan",
      cell: ({ row }) => <Badge variant="outline" className="text-[10px] uppercase">{getJenisPelayanan(row.original.jns_pelayanan)}</Badge>,
    },
    {
      accessorKey: "nama_poli",
      header: "Poli",
      cell: ({ row }) => <span className="text-xs">{row.original.nama_poli || "-"}</span>,
    },
    {
      accessorKey: "nama_diagnosa",
      header: "Diagnosa",
      cell: ({ row }) => <span className="text-xs truncate max-w-[150px] block" title={row.original.nama_diagnosa}>{row.original.nama_diagnosa || "-"}</span>,
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => <Badge variant={getSepStatusVariant(row.original.status)} className="text-[10px]">{getSepStatusLabel(row.original.status)}</Badge>,
    },
    {
      id: "actions",
      header: () => <div className="text-center">Aksi</div>,
      cell: ({ row }) => (
        <div className="flex justify-center">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-7 w-7"><MoreHorizontal className="h-4 w-4" /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => handleViewSep(row.original)} className="text-xs"><Eye className="mr-2 h-3.5 w-3.5" /> Detail</DropdownMenuItem>
              <DropdownMenuItem onClick={() => printApi.sep(row.original.id)} className="text-xs"><Printer className="mr-2 h-3.5 w-3.5" /> Cetak SEP</DropdownMenuItem>
              {row.original.status === "active" && (
                <DropdownMenuItem className="text-destructive text-xs focus:text-destructive" onClick={() => setDeleteSepId(row.original)}>
                  <Trash2 className="mr-2 h-3.5 w-3.5" /> Hapus
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ),
    }
  ], []);

  const admissionColumns = useMemo<ColumnDef<AdmissionRequest>[]>(() => [
    {
      accessorKey: "request_number",
      header: "No. Request",
      cell: ({ row }) => <span className="font-mono font-medium text-xs">{row.original.request_number}</span>,
    },
    {
      accessorKey: "priority",
      header: "Prioritas",
      cell: ({ row }) => {
        const p = row.original.priority;
        return (
          <Badge variant={p === "emergency" ? "destructive" : p === "urgent" ? "default" : "secondary"} className={cn("text-[10px] uppercase", p === "urgent" && "bg-orange-500 hover:bg-orange-600 text-white")}>
            {p}
          </Badge>
        );
      }
    },
    {
      accessorKey: "source_visit",
      header: "Asal Unit",
      cell: ({ row }) => <span className="text-xs">{row.original.source_visit?.room?.name || "-"}</span>,
    },
    {
      accessorKey: "preferred_class",
      header: "Kelas",
      cell: ({ row }) => <span className="text-xs capitalize">{row.original.preferred_class?.replace(/_/g, ' ') || "-"}</span>,
    },
    {
      accessorKey: "requested_at",
      header: "Tgl Request",
      cell: ({ row }) => <span className="text-xs">{row.original.requested_at ? format(parseISO(row.original.requested_at), "dd/MM/yyyy HH:mm") : "-"}</span>,
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => {
        const s = row.original.status;
        return (
          <Badge variant="outline" className={cn(
            "text-[10px] uppercase",
            s === "pending" && "bg-yellow-50 text-yellow-700 border-yellow-200",
            s === "approved" && "bg-green-50 text-green-700 border-green-200",
            s === "rejected" && "bg-red-50 text-red-700 border-red-200"
          )}>
            {s === "pending" ? "Menunggu" : s === "approved" ? "Disetujui" : s === "rejected" ? "Ditolak" : s}
          </Badge>
        );
      }
    },
    {
      id: "actions",
      header: () => <div className="text-center">Aksi</div>,
      cell: ({ row }) => (
        <div className="flex justify-center">
          <Button size="sm" variant="ghost" className="h-7 text-xs px-2" onClick={() => navigate(row.original.status === "pending" ? `/admisi/${row.original.id}` : row.original.inpatient_visit_id ? `/visits/${row.original.inpatient_visit_id}` : `/admisi/${row.original.id}`)}>
            {row.original.status === "pending" ? <ArrowRight className="h-3.5 w-3.5 mr-1" /> : <Eye className="h-3.5 w-3.5 mr-1" />}
            {row.original.status === "pending" ? "Proses" : "Detail"}
          </Button>
        </div>
      )
    }
  ], [navigate]);

  const billingColumns = useMemo<ColumnDef<Billing>[]>(() => [
    {
      accessorKey: "billing_number",
      header: "No. Billing",
      cell: ({ row }) => <span className="font-mono font-medium text-xs">{row.original.billing_number}</span>,
    },
    {
      accessorKey: "created_at",
      header: "Tanggal",
      cell: ({ row }) => <span className="text-xs">{formatDateTime(row.original.created_at)}</span>,
    },
    {
      accessorKey: "payment_method",
      header: "Metode",
      cell: ({ row }) => <Badge variant="outline" className="text-[10px] uppercase">{row.original.payment_method}</Badge>,
    },
    {
      accessorKey: "final_amount",
      header: "Total",
      cell: ({ row }) => <span className="text-xs font-medium">{formatCurrency(row.original.final_amount)}</span>,
    },
    {
      accessorKey: "paid_amount",
      header: "Dibayar",
      cell: ({ row }) => <span className="text-xs text-green-600">{formatCurrency(row.original.paid_amount)}</span>,
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => (
        <Badge variant={row.original.status === 'paid' ? 'default' : 'outline'} className="text-[10px] uppercase">
          {row.original.status === 'paid' ? 'Lunas' : row.original.status}
        </Badge>
      ),
    },
    {
      id: "actions",
      header: () => <div className="text-center">Aksi</div>,
      cell: ({ row }) => (
        <div className="flex justify-center">
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => navigate(`/billings/${row.original.id}`)}>
            <Eye className="h-3.5 w-3.5" />
          </Button>
        </div>
      )
    }
  ], [navigate]);

  const registrationColumns = useMemo<ColumnDef<Registration>[]>(() => [
    {
      id: "expand",
      header: "",
      cell: ({ row }) => {
        const regId = row.original.id || row.original.ID;
        const isExpanded = expandedRegistrations.has(regId!);
        return (
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => toggleRegistrationExpand(regId!)}>
            {isExpanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
          </Button>
        );
      },
      size: 40,
    },
    {
      accessorKey: "registration_number",
      header: "No. Registrasi",
      cell: ({ row }) => <span className="font-mono font-medium text-xs">{row.original.registration_number}</span>,
    },
    {
      accessorKey: "created_at",
      header: "Tanggal",
      cell: ({ row }) => <span className="text-xs">{formatDateTime(row.original.created_at || row.original.CreatedAt)}</span>,
    },
    {
      accessorKey: "registration_type",
      header: "Tipe",
      cell: ({ row }) => (
        <Badge variant="outline" className={cn("text-[10px] uppercase font-bold tracking-wider", getRegTypeBadgeColor(row.original.registration_type))}>
          {getRegTypeLabel(row.original.registration_type)}
        </Badge>
      ),
    },
    {
      accessorKey: "destination_room",
      header: "Tujuan",
      cell: ({ row }) => (
        <span className="text-xs flex items-center gap-1.5">
          <Stethoscope className="h-3 w-3 text-muted-foreground" />
          {row.original.destination_room?.name || '-'}
        </span>
      ),
    },
    {
      accessorKey: "doctor",
      header: "Dokter",
      cell: ({ row }) => <span className="text-xs">{row.original.doctor?.nama_lengkap || row.original.doctor?.name || '-'}</span>,
    },
    {
      accessorKey: "payment_method",
      header: "Jaminan",
      cell: ({ row }) => (
        <Badge variant="outline" className="text-[10px] uppercase rounded-none">
          {getPaymentMethodLabel(row.original.payment_method)}
        </Badge>
      ),
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => (
        <Badge
          variant="outline"
          title={getStatusTooltip(row.original.status)}
          className={cn(
            "text-[10px] uppercase font-semibold tracking-wider rounded-none",
            getStatusBadgeClass(row.original.status)
          )}
        >
          {getRegistrationStatusLabel(row.original.status)}
        </Badge>
      ),
    },
  ], [expandedRegistrations]);

  // Custom row rendering for registration table with collapsible visits
  const registrationTableMeta = useMemo(() => ({
    renderSubRow: (row: Registration) => {
      const regId = row.id || row.ID;
      if (!regId || !expandedRegistrations.has(regId)) return null;
      const regVisits = visitsByRegistration.get(regId) || [];
      const mainVisits = regVisits.filter(v => ['outpatient', 'inpatient', 'emergency', 'consultation'].includes(v.visit_type));
      const orderVisits = regVisits.filter(v => !['outpatient', 'inpatient', 'emergency', 'consultation'].includes(v.visit_type));

      return (
        <tr key={`sub-${regId}`}>
          <td colSpan={8} className="p-0 border-b border-neutral-200 dark:border-neutral-800">
            <div className="bg-neutral-50/80 dark:bg-neutral-900/40 px-4 py-2 space-y-2">
              {loadingVisits ? (
                <div className="flex items-center gap-2 text-xs text-muted-foreground py-1">
                  <Loader2 className="h-3 w-3 animate-spin" /> Memuat kunjungan...
                </div>
              ) : regVisits.length === 0 ? (
                <div className="text-[11px] text-muted-foreground italic py-0.5">
                  Belum ada kunjungan terkait registrasi ini.
                </div>
              ) : (
                <>
                  {/* Main visits — compact single-line rows */}
                  {mainVisits.length > 0 && (
                    <div className="border border-neutral-200 dark:border-neutral-800 divide-y divide-neutral-200 dark:divide-neutral-800 bg-background">
                      {mainVisits.map((visit) => {
                        const docName =
                          (visit.doctor as any)?.nama_lengkap ||
                          visit.doctor?.user?.name ||
                          visit.doctor?.name ||
                          "";
                        return (
                          <div
                            key={visit.id}
                            onClick={() => setVisitModalContext({ registration: row, visit })}
                            className="flex items-center gap-2.5 px-2.5 h-8 text-xs hover:bg-muted/40 transition-colors cursor-pointer"
                          >
                            <Badge
                              variant="secondary"
                              className={cn(
                                "text-[9px] uppercase tracking-wider shrink-0 h-4 px-1.5 rounded-none",
                                getRmVisitTypeBadgeColor(visit.visit_type)
                              )}
                            >
                              {getVisitTypeLabel(visit.visit_type)}
                            </Badge>
                            <span className="font-medium text-xs truncate">
                              {visit.room?.name || "-"}
                            </span>
                            {docName && (
                              <>
                                <span className="text-muted-foreground/60 hidden lg:inline">•</span>
                                <span className="text-[11px] text-muted-foreground truncate hidden lg:inline">
                                  {docName}
                                </span>
                              </>
                            )}
                            <div className="ml-auto flex items-center gap-1.5 shrink-0">
                              <Badge
                                variant="outline"
                                className={cn(
                                  "text-[9px] uppercase font-semibold tracking-wider shrink-0 h-4 px-1.5 rounded-none",
                                  getStatusBadgeClass(visit.status)
                                )}
                              >
                                {getVisitStatusLabel(visit.status)}
                              </Badge>
                              <Button
                                variant="outline"
                                size="sm"
                                className="h-6 px-2 rounded-none text-[10px] font-medium"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setVisitModalContext({ registration: row, visit });
                                }}
                                title="Kelola Kunjungan & Cetakan"
                              >
                                Kelola
                              </Button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Order / Penunjang visits + SEP — compact inline chip strip */}
                  {(orderVisits.length > 0 || row.sep_number) && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {orderVisits.length > 0 && (
                        <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mr-1">
                          Penunjang:
                        </span>
                      )}
                      {orderVisits.map((visit) => (
                        <button
                          key={visit.id}
                          type="button"
                          onClick={() => setVisitModalContext({ registration: row, visit })}
                          className="inline-flex items-center gap-1.5 h-6 px-2 border border-neutral-200 dark:border-neutral-800 bg-background hover:border-neutral-400 text-[11px] transition-colors"
                          title={`Kelola ${getVisitTypeLabel(visit.visit_type)} - ${visit.room?.name || "-"}`}
                        >
                          {visit.visit_type === "lab" ? (
                            <FlaskConical className="h-3 w-3 text-cyan-600 shrink-0" />
                          ) : visit.visit_type === "pharmacy" ? (
                            <Pill className="h-3 w-3 text-amber-600 shrink-0" />
                          ) : (
                            <Activity className="h-3 w-3 text-muted-foreground shrink-0" />
                          )}
                          <span className="text-[9px] font-bold uppercase text-muted-foreground">
                            {getVisitTypeLabel(visit.visit_type)}
                          </span>
                          <span className="font-medium text-foreground">
                            {visit.room?.name || "-"}
                          </span>
                        </button>
                      ))}
                      {row.sep_number && (
                        <span className="inline-flex items-center gap-1 h-6 px-2 border border-neutral-200 dark:border-neutral-800 bg-background text-[11px] font-mono text-foreground ml-auto">
                          <Shield className="h-3 w-3 text-muted-foreground" />
                          SEP: {row.sep_number}
                        </span>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          </td>
        </tr>
      );
    },
  }), [expandedRegistrations, visitsByRegistration, loadingVisits, navigate]);

  const handleLaunchFingerprint = useCallback(async (event?: React.MouseEvent<HTMLButtonElement>) => {
    event?.preventDefault();
    event?.stopPropagation();
    setLaunchingFingerprint(true);
    try {
      const result = await launchBPJSFingerprintWithBridge({
        auto_submit: true,
        bpjs_card_number: patient?.no_bpjs || undefined,
      });
      if (result.launched) {
        toast({
          variant: "success",
          title: "Aplikasi sidik jari dibuka",
          description: result.message,
        });
      } else if (result.payload) {
        setFpBridgePayload(result.payload);
        setFpBridgeOpen(true);
      }
    } catch (error: any) {
      const message = error.response?.data?.error || "Gagal membuka aplikasi sidik jari BPJS";
      const detail = error.response?.data?.detail;
      toast({
        variant: "destructive",
        title: "Gagal",
        description: detail ? `${message}: ${detail}` : message,
      });
    } finally {
      setLaunchingFingerprint(false);
    }
  }, [patient?.no_bpjs, toast]);

  const modalVisit = useMemo(() => {
    if (!visitModalContext) return null;
    return visits.find((v) => v.id === visitModalContext.visit.id) || visitModalContext.visit;
  }, [visitModalContext, visits]);

  const modalSep = useMemo(() => {
    if (!visitModalContext) return null;
    const { registration, visit } = visitModalContext;
    const regId = registration.id || (registration as any).ID;
    return (
      seps.find((s) => s.visit_id === visit.id) ||
      seps.find((s) => registration.sep_number && s.no_sep === registration.sep_number) ||
      (regId ? seps.find((s) => s.registration_id === regId) : undefined) ||
      null
    );
  }, [visitModalContext, seps]);

  const modalSiblingVisits = useMemo((): Visit[] => {
    if (!visitModalContext) return [];
    const regId = visitModalContext.registration.id || (visitModalContext.registration as any).ID;
    return regId ? visitsByRegistration.get(regId) || [] : [];
  }, [visitModalContext, visitsByRegistration]);

  const modalRegistration = useMemo(() => {
    if (!visitModalContext) return null;
    const regId = visitModalContext.registration.id || (visitModalContext.registration as any).ID;
    return (
      registrations.find((r) => (r.id || (r as any).ID) === regId) ||
      visitModalContext.registration
    );
  }, [visitModalContext, registrations]);

  if (loading) {
    return (
      <div className="h-screen w-screen flex flex-col items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary mb-4" />
        <p className="text-sm font-medium text-muted-foreground animate-pulse">Memuat data pasien...</p>
      </div>
    );
  }

  if (!patient) return null;

  return (
    <PageShell>
      <div className="flex-none">
        <PageHeader
          icon={User}
          title="Profil & Rekam Medis"
          description={`${patient.nama_lengkap} • No. RM: ${patient.no_rm}`}
          onBack={handleBack}
          badges={
            patient.satusehat_id ? (
              <Badge variant="outline" className="rounded-none bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800 font-mono text-[10px]">
                IHS: {patient.satusehat_id}
              </Badge>
            ) : undefined
          }
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <PatientIntegrationActions patient={patient} onPatientUpdated={loadPatient} />
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate(`/patients/${patient.id}/edit`)}
                className="rounded-none h-8 px-3 text-xs font-semibold shadow-none"
              >
                <Pencil className="h-3.5 w-3.5 mr-1.5" /> Edit
              </Button>
              {patient.status === "Aktif" && (
                <>
                  <Button
                    size="sm"
                    onClick={() => setRegistrationSheetOpen(true)}
                    className="bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 hover:bg-neutral-800 rounded-none h-8 px-3 text-xs font-semibold gap-1.5 shadow-none"
                  >
                    <UserPlus className="h-3.5 w-3.5" /> Daftar Baru
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    className="h-8 w-8 rounded-none shadow-none"
                    onClick={handleLaunchFingerprint}
                    disabled={launchingFingerprint}
                    title="Buka aplikasi sidik jari BPJS"
                    aria-label="Buka aplikasi sidik jari BPJS"
                  >
                    {launchingFingerprint ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Fingerprint className="h-3.5 w-3.5" />
                    )}
                  </Button>
                </>
              )}
            </div>
          }
        />
      </div>

      <PageContent>
        <div className="grid grid-cols-12 gap-5 items-start">
          {/* Sidebar Info — Compact Monochrome Identity Card */}
          <div className="col-span-12 lg:col-span-3 flex flex-col">
            <div className="border border-neutral-200 dark:border-neutral-800 bg-background">
              {/* Compact Header: Avatar + Name + RM/NIK */}
              <div className="p-3 border-b border-neutral-200 dark:border-neutral-800 flex items-center gap-3">
                <div className="h-11 w-11 shrink-0 border border-neutral-200 dark:border-neutral-800 bg-muted/40 flex items-center justify-center overflow-hidden">
                  {patient.foto ? (
                    <img src={`/${patient.foto}`} alt={patient.nama_lengkap} className="w-full h-full object-cover" />
                  ) : (
                    <User className="h-5 w-5 text-muted-foreground/50" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1.5">
                    <h2 className="font-bold text-sm leading-tight truncate" title={patient.nama_lengkap}>
                      {patient.nama_lengkap}
                    </h2>
                    <Badge
                      variant={getStatusVariant(patient.status)}
                      className="uppercase tracking-wider text-[9px] rounded-none px-1.5 h-4 shrink-0"
                    >
                      {patient.status}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-1.5 mt-0.5 text-[11px] font-mono text-muted-foreground">
                    <span>RM {patient.no_rm}</span>
                  </div>
                  <p className="text-[10px] font-mono text-muted-foreground truncate mt-0.5">
                    {patient.nik || "Tanpa NIK"}
                  </p>
                </div>
              </div>

              {/* Compact Key-Value Table */}
              <div className="divide-y divide-neutral-100 dark:divide-neutral-800/80 text-xs">
                <div className="flex items-center justify-between gap-2 px-3 py-2">
                  <span className="text-[10px] uppercase font-semibold tracking-wider text-muted-foreground shrink-0">
                    Gender / Umur
                  </span>
                  <span className="font-medium text-right truncate">
                    {patient.jenis_kelamin === "L" ? "Laki-laki" : "Perempuan"} • {calculateAge(patient.tanggal_lahir)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 px-3 py-2">
                  <span className="text-[10px] uppercase font-semibold tracking-wider text-muted-foreground shrink-0">
                    Tgl. Lahir
                  </span>
                  <span className="font-medium text-right truncate">{formatDate(patient.tanggal_lahir)}</span>
                </div>
                <div className="flex items-center justify-between gap-2 px-3 py-2">
                  <span className="text-[10px] uppercase font-semibold tracking-wider text-muted-foreground shrink-0">
                    Telepon
                  </span>
                  <span className="font-mono text-[11px] font-medium text-right truncate">
                    {patient.no_hp || patient.no_telepon || "-"}
                  </span>
                </div>
                <div className="flex items-start justify-between gap-2 px-3 py-2">
                  <span className="text-[10px] uppercase font-semibold tracking-wider text-muted-foreground shrink-0 pt-0.5">
                    Domisili
                  </span>
                  <span
                    className="font-medium text-right line-clamp-2"
                    title={patient.alamat_domisili || patient.alamat_ktp || "-"}
                  >
                    {patient.alamat_domisili || patient.alamat_ktp || "-"}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 px-3 py-2">
                  <span className="text-[10px] uppercase font-semibold tracking-wider text-muted-foreground shrink-0">
                    Jaminan
                  </span>
                  <span className="font-medium uppercase text-right">{patient.jenis_jaminan || "UMUM"}</span>
                </div>
                {patient.no_bpjs && (
                  <div className="flex items-center justify-between gap-2 px-3 py-2">
                    <span className="text-[10px] uppercase font-semibold tracking-wider text-muted-foreground shrink-0">
                      No. BPJS
                    </span>
                    <span className="font-mono text-[11px] font-medium text-right">{patient.no_bpjs}</span>
                  </div>
                )}
              </div>

              {/* Subtle Peringatan Medis — only red if data exists */}
              <div className="p-3 border-t border-neutral-200 dark:border-neutral-800 bg-muted/15 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span
                    className={cn(
                      "text-[10px] font-bold uppercase tracking-wider flex items-center gap-1",
                      patient.alergi_obat || patient.penyakit_kronis
                        ? "text-red-600 dark:text-red-400"
                        : "text-muted-foreground"
                    )}
                  >
                    <AlertTriangle className="h-3 w-3" /> Peringatan Medis
                  </span>
                </div>
                {patient.alergi_obat || patient.penyakit_kronis ? (
                  <div className="space-y-1">
                    {patient.alergi_obat && (
                      <div className="px-2 py-1 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-[11px]">
                        <span className="font-bold text-red-700 dark:text-red-400 uppercase text-[9px] block">
                          Alergi Obat
                        </span>
                        <span className="text-red-800 dark:text-red-300 font-medium">{patient.alergi_obat}</span>
                      </div>
                    )}
                    {patient.penyakit_kronis && (
                      <div className="px-2 py-1 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-[11px]">
                        <span className="font-bold text-red-700 dark:text-red-400 uppercase text-[9px] block">
                          Penyakit Kronis
                        </span>
                        <span className="text-red-800 dark:text-red-300 font-medium">{patient.penyakit_kronis}</span>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-[11px] text-muted-foreground">
                    Tidak ada catatan alergi atau penyakit kronis.
                  </p>
                )}
              </div>

              {/* Footer Action */}
              <div className="p-2.5 border-t border-neutral-200 dark:border-neutral-800">
                <Button variant="outline" className="w-full h-7 text-[11px] rounded-none" onClick={handlePrintLabel}>
                  <Printer className="h-3 w-3 mr-1.5" /> Cetak Label Pasien
                </Button>
              </div>
            </div>
          </div>

          {/* Main Tabs Content */}
          <div className="col-span-12 lg:col-span-9 h-full flex flex-col overflow-hidden">
            <Tabs value={activeTab} onValueChange={handleTabChange} variant="inline" className="w-full flex-1 flex flex-col overflow-hidden">
              <div className="flex-none">
                <TabsList className="bg-transparent h-10 w-full justify-start border-b rounded-none mb-3 p-0 gap-6">
                  <TabsTrigger value="detail" className="h-10 text-xs gap-1.5 bg-transparent border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent rounded-none px-1">
                    <User className="h-3.5 w-3.5" /> Detail Profil
                  </TabsTrigger>
                  <TabsTrigger value="pendaftaran" className="h-10 text-xs gap-1.5 bg-transparent border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent rounded-none px-1">
                    <ClipboardList className="h-3.5 w-3.5" /> Registrasi
                  </TabsTrigger>
                  <TabsTrigger value="sep" className="h-10 text-xs gap-1.5 bg-transparent border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent rounded-none px-1">
                    <FileCheck className="h-3.5 w-3.5" /> BPJS SEP
                  </TabsTrigger>
                  <TabsTrigger value="rekam-medis" className="h-10 text-xs gap-1.5 bg-transparent border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent rounded-none px-1">
                    <FolderOpen className="h-3.5 w-3.5" /> Rekam Medis
                  </TabsTrigger>
                  <TabsTrigger value="rawat-inap" className="h-10 text-xs gap-1.5 bg-transparent border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent rounded-none px-1">
                    <BedDouble className="h-3.5 w-3.5" /> Admisi
                    {admissionRequests.filter(r => r.status === 'pending').length > 0 && (
                      <Badge className="h-4 min-w-4 px-1 text-[9px] bg-red-500 rounded-none">{admissionRequests.filter(r => r.status === 'pending').length}</Badge>
                    )}
                  </TabsTrigger>
                  <TabsTrigger value="pembayaran" className="h-10 text-xs gap-1.5 bg-transparent border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent rounded-none px-1">
                    <CreditCard className="h-3.5 w-3.5" /> Pembayaran
                  </TabsTrigger>
                </TabsList>
              </div>

              <div className="flex-1 overflow-y-auto custom-scrollbar">
                {/* Detail Pasien Tab — Crisp Monochrome Sections */}
                <TabsContent value="detail" className="m-0 focus-visible:outline-none pb-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="rounded-none border border-neutral-200 dark:border-neutral-800 bg-background">
                      <div className="flex items-center gap-2 px-3.5 py-2 border-b border-neutral-200 dark:border-neutral-800 bg-muted/30">
                        <User className="h-3.5 w-3.5 text-muted-foreground" />
                        <h3 className="font-bold text-[11px] uppercase tracking-wider">Identitas Lengkap</h3>
                      </div>
                      <div className="p-3.5 grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
                        <div>
                          <p className="text-[10px] uppercase text-muted-foreground font-semibold">Tempat Lahir</p>
                          <p className="font-medium mt-0.5">{patient.tempat_lahir || "-"}</p>
                        </div>
                        <div>
                          <p className="text-[10px] uppercase text-muted-foreground font-semibold">Tanggal Lahir</p>
                          <p className="font-medium mt-0.5">{formatDate(patient.tanggal_lahir)}</p>
                        </div>
                        <div>
                          <p className="text-[10px] uppercase text-muted-foreground font-semibold">Golongan Darah</p>
                          <p className="font-medium mt-0.5">{patient.golongan_darah || "-"} ({patient.rhesus || "-"})</p>
                        </div>
                        <div>
                          <p className="text-[10px] uppercase text-muted-foreground font-semibold">Agama</p>
                          <p className="font-medium mt-0.5">{patient.agama || "-"}</p>
                        </div>
                        <div>
                          <p className="text-[10px] uppercase text-muted-foreground font-semibold">Pekerjaan</p>
                          <p className="font-medium mt-0.5">{patient.pekerjaan || "-"}</p>
                        </div>
                        <div>
                          <p className="text-[10px] uppercase text-muted-foreground font-semibold">Status Kawin</p>
                          <p className="font-medium mt-0.5">{patient.status_perkawinan || "-"}</p>
                        </div>
                        <div className="col-span-2">
                          <p className="text-[10px] uppercase text-muted-foreground font-semibold">Pendidikan</p>
                          <p className="font-medium mt-0.5">{patient.pendidikan_terakhir || "-"}</p>
                        </div>
                      </div>
                    </div>

                    <div className="rounded-none border border-neutral-200 dark:border-neutral-800 bg-background">
                      <div className="flex items-center gap-2 px-3.5 py-2 border-b border-neutral-200 dark:border-neutral-800 bg-muted/30">
                        <MapPin className="h-3.5 w-3.5 text-muted-foreground" />
                        <h3 className="font-bold text-[11px] uppercase tracking-wider">Informasi Alamat</h3>
                      </div>
                      <div className="p-3.5 space-y-2.5 text-xs">
                        <div className="p-2.5 border border-neutral-200 dark:border-neutral-800 bg-muted/15">
                          <p className="text-[10px] font-semibold text-muted-foreground uppercase mb-0.5">Alamat KTP</p>
                          <p className="font-medium leading-snug">{patient.alamat_ktp || "-"}</p>
                          <p className="text-[11px] text-muted-foreground mt-1">
                            {[patient.kelurahan_ktp, patient.kecamatan_ktp, patient.kota_ktp, patient.provinsi_ktp]
                              .filter(Boolean)
                              .join(", ") || "-"}
                          </p>
                        </div>
                        <div className="p-2.5 border border-neutral-200 dark:border-neutral-800 bg-muted/15">
                          <p className="text-[10px] font-semibold text-muted-foreground uppercase mb-0.5">Alamat Domisili</p>
                          <p className="font-medium leading-snug">{patient.alamat_domisili || patient.alamat_ktp || "-"}</p>
                          <p className="text-[11px] text-muted-foreground mt-1">
                            {[
                              patient.kelurahan_domisili || patient.kelurahan_ktp,
                              patient.kecamatan_domisili || patient.kecamatan_ktp,
                            ]
                              .filter(Boolean)
                              .join(", ") || "-"}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="col-span-1 md:col-span-2 rounded-none border border-neutral-200 dark:border-neutral-800 bg-background">
                      <div className="flex items-center gap-2 px-3.5 py-2 border-b border-neutral-200 dark:border-neutral-800 bg-muted/30">
                        <Briefcase className="h-3.5 w-3.5 text-muted-foreground" />
                        <h3 className="font-bold text-[11px] uppercase tracking-wider">Keluarga & Penanggung Jawab</h3>
                      </div>
                      <div className="p-3.5 space-y-3 text-xs">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-4 gap-y-2.5">
                          <div>
                            <p className="text-[10px] uppercase text-muted-foreground font-semibold">Nama Ayah</p>
                            <p className="font-medium mt-0.5">{patient.nama_ayah || "-"}</p>
                          </div>
                          <div>
                            <p className="text-[10px] uppercase text-muted-foreground font-semibold">Nama Ibu</p>
                            <p className="font-medium mt-0.5">{patient.nama_ibu || "-"}</p>
                          </div>
                          <div>
                            <p className="text-[10px] uppercase text-muted-foreground font-semibold">Nama Pasangan</p>
                            <p className="font-medium mt-0.5">{patient.nama_suami_istri || "-"}</p>
                          </div>
                        </div>
                        <div className="pt-3 border-t border-neutral-200 dark:border-neutral-800 grid grid-cols-1 sm:grid-cols-3 gap-x-4 gap-y-2.5">
                          <div>
                            <p className="text-[10px] uppercase text-muted-foreground font-semibold">Nama Penanggung Jawab</p>
                            <p className="font-medium mt-0.5">{patient.nama_pj || "-"}</p>
                          </div>
                          <div>
                            <p className="text-[10px] uppercase text-muted-foreground font-semibold">Hubungan PJ</p>
                            <p className="font-medium mt-0.5">{patient.hubungan_pj || "-"}</p>
                          </div>
                          <div>
                            <p className="text-[10px] uppercase text-muted-foreground font-semibold">No. Telp PJ</p>
                            <p className="font-mono text-[11px] font-medium mt-0.5">{patient.no_telepon_pj || "-"}</p>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </TabsContent>

                {/* Riwayat Pendaftaran Tab */}
                <TabsContent value="pendaftaran" className="m-0 focus-visible:outline-none">
                  <div className="rounded-none border border-neutral-200 dark:border-neutral-800 bg-background overflow-hidden">
                    <div className="relative">
                      {loadingRegistrations && (
                        <div className="absolute inset-0 bg-background/50 backdrop-blur-[1px] z-10 flex items-center justify-center">
                          <Loader2 className="h-6 w-6 animate-spin text-primary" />
                        </div>
                      )}
                      <DataTable
                        columns={registrationColumns}
                        data={registrations}
                        searchPlaceholder="Cari pendaftaran..."
                        tableId={`patient-reg-${patientId}`}
                        meta={registrationTableMeta}
                      />
                    </div>
                  </div>
                </TabsContent>

                {/* Riwayat SEP Tab */}
                <TabsContent value="sep" className="m-0 focus-visible:outline-none">
                  <div className="rounded-none border border-neutral-200 dark:border-neutral-800 bg-background overflow-hidden">
                    <div className="relative">
                      {loadingSeps && (
                        <div className="absolute inset-0 bg-background/50 backdrop-blur-[1px] z-10 flex items-center justify-center">
                          <Loader2 className="h-6 w-6 animate-spin text-primary" />
                        </div>
                      )}
                      <DataTable
                        columns={sepColumns}
                        data={seps}
                        searchPlaceholder="Cari SEP..."
                        tableId={`patient-sep-${patientId}`}
                      />
                    </div>
                  </div>
                </TabsContent>

                {/* Rekam Medis Tab */}
                <TabsContent value="rekam-medis" className="m-0 focus-visible:outline-none">
                  <div className="rounded-none border bg-card shadow-sm overflow-hidden">
                    <div className="px-6 py-3 border-b bg-muted/30 flex items-center justify-between">
                      <div className="flex items-center gap-4">
                        <h3 className="text-sm font-semibold flex items-center gap-2">
                          <FolderOpen className="h-4 w-4 text-primary" /> Arsip Rekam Medis Digital
                        </h3>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button variant={rmBundleMode ? "default" : "outline"} size="sm" onClick={() => (rmBundleMode ? exitRmBundleMode() : setRmBundleMode(true))} className="h-8 rounded-none">
                          {rmBundleMode ? <X className="h-3.5 w-3.5 mr-1.5" /> : <ListChecks className="h-3.5 w-3.5 mr-1.5" />}
                          {rmBundleMode ? "Batal Pilih" : "Gabungkan PDF"}
                        </Button>
                      </div>
                    </div>

                    <div className="flex relative" style={{ height: "650px" }}>
                      {/* Sidebar */}
                      <div className="w-80 flex-shrink-0 border-r bg-muted/10 flex flex-col overflow-hidden sticky top-0 h-full">
                        <ScrollArea className="flex-1">
                          <div className={cn("p-4 space-y-2", rmBundleMode && rmSelectedDocs.size > 0 && "pb-24")}>
                            {rmRegistrationGroups.length === 0 && !loadingRm && (
                              <div className="text-center py-20">
                                <FolderOpen className="h-10 w-10 mx-auto text-muted-foreground/30 mb-3" />
                                <p className="text-xs text-muted-foreground font-medium">Tidak ada data rekam medis</p>
                              </div>
                            )}
                            {loadingRm && (
                              <div className="flex flex-col items-center justify-center py-10">
                                <Loader2 className="h-6 w-6 animate-spin text-primary/40 mb-2" />
                                <p className="text-[10px] text-muted-foreground">Memuat Arsip...</p>
                              </div>
                            )}
                            {rmRegistrationGroups.map((group) => {
                              const isRegExpanded = rmExpandedRegIds.has(group.registrationId);
                              const regCheckState = rmBundleMode && isRegExpanded ? getRmRegCheckboxState(group.visits) : false;

                              return (
                                <Collapsible key={group.registrationId} open={isRegExpanded} onOpenChange={() => toggleRmReg(group.registrationId)}>
                                  <div className={cn("group flex flex-col rounded-none border bg-background transition-all mb-1", isRegExpanded && "border-primary/20 shadow-sm ring-1 ring-primary/5")}>
                                    <CollapsibleTrigger asChild>
                                      <div className={cn("flex items-start gap-3 p-3 cursor-pointer hover:bg-muted/50 transition-colors", isRegExpanded && "bg-muted/20")}>
                                        {rmBundleMode && (
                                          <div onClick={(e) => e.stopPropagation()} className="mt-0.5">
                                            <Checkbox checked={regCheckState} onCheckedChange={() => toggleRmRegSelection(group)} />
                                          </div>
                                        )}
                                        <div className="flex-1 min-w-0">
                                          <div className="flex items-center gap-1.5 mb-1">
                                            <Badge variant="outline" className={cn("text-[8px] px-1 h-3.5 uppercase font-bold", getRegTypeBadgeColor(group.registrationType))}>{getRegTypeLabel(group.registrationType)}</Badge>
                                            <span className="text-[10px] font-bold text-muted-foreground">{format(new Date(group.registrationDate), "dd/MM/yyyy", { locale: id })}</span>
                                          </div>
                                          <p className="text-[11px] font-bold truncate leading-tight">{group.registrationNumber}</p>
                                        </div>
                                        <div className="mt-1">{isRegExpanded ? <ChevronDown className="h-3 w-3 text-muted-foreground" /> : <ChevronRight className="h-3 w-3 text-muted-foreground" />}</div>
                                      </div>
                                    </CollapsibleTrigger>
                                    <CollapsibleContent className="border-t bg-muted/5">
                                      <div className="p-2 space-y-1">
                                        {group.visits.map((visit) => {
                                          const isVisitExpanded = rmExpandedVisitIds.has(visit.id);
                                          const docs = getRmDocsForVisit(visit);
                                          const vIdx = rmRegistrationGroups.findIndex(g => g.registrationId === group.registrationId);

                                          return (
                                            <div key={visit.id} className="space-y-1">
                                              <div className="flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-muted/50 cursor-pointer" onClick={() => toggleRmVisit(visit.id)}>
                                                <div className="w-4 flex justify-center">{isVisitExpanded ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}</div>
                                                <div className="flex-1 min-w-0">
                                                  <p className="text-[10px] font-bold truncate leading-none mb-0.5">{visit.room?.name || "-"}</p>
                                                  <p className="text-[9px] text-muted-foreground truncate">{visit.doctor?.nama_lengkap || "-"}</p>
                                                </div>
                                              </div>
                                              {isVisitExpanded && (
                                                <div className="ml-6 space-y-0.5 pb-2">
                                                  {rmLoadingOrders && !rmVisitOrdersMap[visit.id]?.loaded && (
                                                    <div className="flex items-center gap-2 py-1 text-[10px] text-muted-foreground"><Loader2 className="h-3 w-3 animate-spin" /> Memuat...</div>
                                                  )}
                                                  {docs.map((doc, docIdx) => (
                                                    <div key={doc.id} className={cn("flex items-center gap-2 p-1.5 rounded-md transition-colors", rmSelectedDocId === doc.id && !rmBundleMode ? "bg-primary text-primary-foreground shadow-sm" : "hover:bg-accent/50")}>
                                                      {rmBundleMode && (
                                                        <div onClick={(e) => e.stopPropagation()}>
                                                          <Checkbox checked={rmSelectedDocs.has(doc.id)} onCheckedChange={() => toggleRmDocSelection(doc, visit.id, vIdx, docIdx)} className={cn(rmSelectedDocId === doc.id && "border-primary-foreground")} />
                                                        </div>
                                                      )}
                                                      <div className="flex items-center gap-2 flex-1 min-w-0 cursor-pointer" onClick={() => handleRmSelectDoc(doc)}>
                                                        {doc.icon}
                                                        <span className="text-[10px] font-medium truncate">{doc.label}</span>
                                                      </div>
                                                    </div>
                                                  ))}
                                                </div>
                                              )}
                                            </div>
                                          );
                                        })}
                                      </div>
                                    </CollapsibleContent>
                                  </div>
                                </Collapsible>
                              );
                            })}
                          </div>
                        </ScrollArea>
                      </div>

                      {/* PDF Viewer */}
                      <div className="flex-1 bg-muted/20 flex flex-col">
                        {rmLoadingPdf ? (
                          <div className="flex-1 flex flex-col items-center justify-center">
                            <div className="h-12 w-12 rounded-none bg-background shadow-lg flex items-center justify-center mb-3">
                              <Loader2 className="h-6 w-6 animate-spin text-primary" />
                            </div>
                            <p className="text-xs font-medium text-muted-foreground">Menyiapkan Dokumen Digital...</p>
                          </div>
                        ) : rmPdfError ? (
                          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
                            <AlertTriangle className="h-12 w-12 text-destructive/20 mb-4" />
                            <h4 className="text-sm font-bold text-destructive/80 mb-1">Terjadi Kendala</h4>
                            <p className="text-xs text-muted-foreground max-w-xs leading-relaxed">{rmPdfError}</p>
                          </div>
                        ) : rmPdfUrl ? (
                          <iframe src={rmPdfUrl} className="flex-1 border-0" title="PDF Viewer" />
                        ) : (
                          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center opacity-40">
                            <FolderOpen className="h-20 w-20 text-muted-foreground mb-4" />
                            <h4 className="text-sm font-bold mb-1">Pilih Dokumen Rekam Medis</h4>
                            <p className="text-xs max-w-xs leading-relaxed">Pilih salah satu dokumen dari daftar kunjungan di samping untuk menampilkan arsip digital.</p>
                          </div>
                        )}
                        {rmBundleMode && rmSelectedDocs.size > 0 && (
                          <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex items-center gap-4 bg-background/95 backdrop-blur-md border border-primary/20 rounded-none px-6 py-4 shadow-2xl z-50 ring-1 ring-black/5 animate-in fade-in slide-in-from-bottom-4">
                            <div className="space-y-0.5">
                              <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground leading-none">Siap Digabungkan</p>
                              <p className="text-xs font-bold leading-none">{rmSelectedDocs.size} Dokumen Terpilih</p>
                            </div>
                            <div className="h-8 w-px bg-border" />
                            <Button size="sm" onClick={handleRmBundle} disabled={rmIsBundling} className="h-9 px-5 gap-2 shadow-lg shadow-primary/20 rounded-none">
                              {rmIsBundling ? (
                                <>
                                  <Loader2 className="h-4 w-4 animate-spin" />
                                  {rmBundleProgress ? `${rmBundleProgress.current}/${rmBundleProgress.total}` : "Memproses..."}
                                </>
                              ) : (
                                <><Merge className="h-4 w-4" /> Gabungkan PDF</>
                              )}
                            </Button>
                            <Button variant="ghost" size="icon" className="h-9 w-9 rounded-none hover:bg-red-50 hover:text-red-600" onClick={exitRmBundleMode}><X className="h-4 w-4" /></Button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </TabsContent>

                {/* Admisi Tab */}
                <TabsContent value="rawat-inap" className="m-0 focus-visible:outline-none">
                  <div className="rounded-none border border-neutral-200 dark:border-neutral-800 bg-background overflow-hidden">
                    <div className="relative">
                      {loadingAdmissionRequests && (
                        <div className="absolute inset-0 bg-background/50 backdrop-blur-[1px] z-10 flex items-center justify-center">
                          <Loader2 className="h-6 w-6 animate-spin text-primary" />
                        </div>
                      )}
                      <DataTable
                        columns={admissionColumns}
                        data={admissionRequests}
                        searchPlaceholder="Cari permintaan..."
                        tableId={`patient-admission-${patientId}`}
                      />
                    </div>
                  </div>
                </TabsContent>

                {/* Pembayaran Tab */}
                <TabsContent value="pembayaran" className="m-0 focus-visible:outline-none">
                  <div className="rounded-none border border-neutral-200 dark:border-neutral-800 bg-background overflow-hidden">
                    <div className="relative">
                      {loadingBillings && (
                        <div className="absolute inset-0 bg-background/50 backdrop-blur-[1px] z-10 flex items-center justify-center">
                          <Loader2 className="h-6 w-6 animate-spin text-primary" />
                        </div>
                      )}
                      <DataTable
                        columns={billingColumns}
                        data={billings}
                        searchPlaceholder="Cari billing..."
                        tableId={`patient-billing-${patientId}`}
                      />
                    </div>
                  </div>
                </TabsContent>
              </div>
            </Tabs>
          </div>
        </div>
      </PageContent>

      {/* Visit Action Modal (Large 2-Column: Summary Left, Complete Actions & Print Stacks Right) */}
      <Dialog
        open={!!visitModalContext && !editPaymentReg && !sepDetailOpen && !updateTglPulangVisit && !deleteSepId}
        onOpenChange={(open) => {
          if (!open) setVisitModalContext(null);
        }}
      >
        <DialogContent className="sm:max-w-[85vw] w-[85vw] p-0 gap-0 rounded-none overflow-hidden">
          {visitModalContext && modalRegistration && modalVisit && (() => {
            const activeVisit = modalVisit;
            const activeReg = modalRegistration;
            const activeRegId = activeReg.id || (activeReg as any).ID;
            const visitDocName =
              (activeVisit.doctor as any)?.nama_lengkap ||
              activeVisit.doctor?.user?.name ||
              activeVisit.doctor?.name ||
              (activeReg.doctor as any)?.nama_lengkap ||
              "-";
            const isBpjs = activeReg.payment_method === "bpjs";
            const isInpatient = activeVisit.visit_type === "inpatient" || modalSep?.jns_pelayanan === "1";
            const bpjsNo = activeReg.bpjs_number || modalSep?.no_kartu || patient.no_bpjs;
            const sepNo = modalSep?.no_sep || activeReg.sep_number;
            const sepKelas = modalSep?.kls_rawat_hak ? `Kelas ${modalSep.kls_rawat_hak}` : null;

            const warnUmumOrNoSep = (actionLabel: string): boolean => {
              if (!isBpjs) {
                toast({
                  variant: "destructive",
                  title: "Pasien Penjamin Umum / Non-BPJS",
                  description: `${actionLabel} hanya berlaku untuk penjamin BPJS. Silakan klik "Ubah Penjamin" ke BPJS terlebih dahulu.`,
                });
                return false;
              }
              if (!modalSep) {
                toast({
                  variant: "destructive",
                  title: "SEP Belum Tersedia",
                  description: `SEP belum diterbitkan atau belum terhubung untuk kunjungan ini. Silakan buat atau assign SEP melalui "Ubah Penjamin".`,
                });
                return false;
              }
              return true;
            };

            return (
              <>
                <DialogHeader className="px-6 py-4 border-b border-neutral-200 dark:border-neutral-800 bg-muted/20 text-left space-y-0.5">
                  <DialogTitle className="text-base font-bold tracking-tight flex items-center gap-2">
                    <span>No. Pendaftaran:</span>
                    <span className="font-mono">{activeReg.registration_number}</span>
                  </DialogTitle>
                  <DialogDescription className="text-xs font-mono">
                    {activeVisit.visit_number || `Kunjungan #${activeVisit.id}`} • {patient.nama_lengkap} (RM {patient.no_rm})
                  </DialogDescription>
                </DialogHeader>

                <div className="grid grid-cols-1 md:grid-cols-12 max-h-[82vh] overflow-y-auto">
                  {/* Left Column — Registration & Visit Summary */}
                  <div className="md:col-span-7 p-6 flex flex-col justify-between gap-5 md:border-r border-neutral-200 dark:border-neutral-800">
                    <div className="space-y-5">
                      {/* Timestamp & Unit / Doctor */}
                      <div className="space-y-1.5">
                        <p className="text-xs text-muted-foreground">
                          Tgl. Pendaftaran:{" "}
                          <span className="font-semibold text-foreground">
                            {formatDateTime(activeReg.registration_date || activeVisit.start_time)}
                          </span>
                        </p>
                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          <span className="text-base font-bold tracking-tight">
                            {activeVisit.room?.name || activeReg.destination_room?.name || "-"}
                          </span>
                          <span className="text-muted-foreground">•</span>
                          <span className="text-sm font-medium text-muted-foreground">{visitDocName}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          <Badge
                            variant="secondary"
                            className={cn(
                              "text-[10px] uppercase tracking-wider h-5 px-2 rounded-none",
                              getRmVisitTypeBadgeColor(activeVisit.visit_type)
                            )}
                          >
                            {getVisitTypeLabel(activeVisit.visit_type)}
                          </Badge>
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-[10px] uppercase font-semibold tracking-wider h-5 px-2 rounded-none",
                              getStatusBadgeClass(activeVisit.status)
                            )}
                          >
                            {getVisitStatusLabel(activeVisit.status)}
                          </Badge>
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-[10px] uppercase font-semibold tracking-wider h-5 px-2 rounded-none",
                              getStatusBadgeClass(activeReg.status)
                            )}
                          >
                            Reg: {getRegistrationStatusLabel(activeReg.status)}
                          </Badge>
                        </div>
                      </div>

                      {/* Penjamin & SEP Highlight Box */}
                      <div className="border border-neutral-200 dark:border-neutral-800 bg-muted/15 p-4 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                            Penjamin / Pembayaran
                          </p>
                          <Badge variant="outline" className="rounded-none text-[10px] uppercase">
                            {getPaymentMethodLabel(activeReg.payment_method)}
                          </Badge>
                        </div>
                        <p className="text-lg font-bold tracking-tight font-mono">
                          {isBpjs
                            ? `${bpjsNo || "-"} - BPJS / JKN`
                            : activeReg.payment_method === "insurance"
                              ? `${activeReg.insurance_number || "-"} - ${activeReg.insurance_name || "ASURANSI"}`
                              : "UMUM / TUNAI"}
                        </p>
                        {isBpjs ? (
                          <div className="text-xs font-mono text-muted-foreground space-y-0.5">
                            <p>
                              {[sepKelas, sepNo ? `SEP: ${sepNo}` : "SEP belum terbit"].filter(Boolean).join(" • ")}
                            </p>
                            {modalSep?.nama_diagnosa && (
                              <p className="font-sans text-[11px]">
                                Diagnosa Awal: <span className="text-foreground">{modalSep.diag_awal} - {modalSep.nama_diagnosa}</span>
                              </p>
                            )}
                          </div>
                        ) : (
                          <p className="text-[11px] text-muted-foreground">
                            Pasien non-BPJS. Menu BPJS/SEP di samping kanan tetap tersedia dan akan menampilkan peringatan jika dipilih.
                          </p>
                        )}
                      </div>

                      {/* Structured Visit Metadata Grid */}
                      <div className="border border-neutral-200 dark:border-neutral-800 divide-y divide-neutral-200 dark:divide-neutral-800 text-xs">
                        <div className="grid grid-cols-2 divide-x divide-neutral-200 dark:divide-neutral-800">
                          <div className="p-2.5">
                            <p className="text-[10px] uppercase font-semibold text-muted-foreground">No. Kunjungan</p>
                            <p className="font-mono font-medium mt-0.5">{activeVisit.visit_number || `#${activeVisit.id}`}</p>
                          </div>
                          <div className="p-2.5">
                            <p className="text-[10px] uppercase font-semibold text-muted-foreground">Waktu Masuk</p>
                            <p className="font-medium mt-0.5">{formatDateTime(activeVisit.start_time || activeReg.registration_date)}</p>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 divide-x divide-neutral-200 dark:divide-neutral-800">
                          <div className="p-2.5">
                            <p className="text-[10px] uppercase font-semibold text-muted-foreground">Waktu Selesai / Pulang</p>
                            <p className="font-medium mt-0.5">{activeVisit.end_time ? formatDateTime(activeVisit.end_time) : "-"}</p>
                          </div>
                          <div className="p-2.5">
                            <p className="text-[10px] uppercase font-semibold text-muted-foreground">Keluhan Awal</p>
                            <p className="font-medium mt-0.5 truncate" title={activeReg.complaint || "-"}>
                              {activeReg.complaint || "-"}
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Sibling Visits Switcher */}
                      {modalSiblingVisits.length > 1 && (
                        <div className="space-y-1.5">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                            Kunjungan dalam Registrasi Ini ({modalSiblingVisits.length})
                          </p>
                          <div className="border border-neutral-200 dark:border-neutral-800 divide-y divide-neutral-200 dark:divide-neutral-800 max-h-40 overflow-y-auto">
                            {modalSiblingVisits.map((sib) => {
                              const isCurrent = sib.id === activeVisit.id;
                              return (
                                <button
                                  key={sib.id}
                                  type="button"
                                  onClick={() => setVisitModalContext({ registration: activeReg, visit: sib })}
                                  className={cn(
                                    "w-full flex items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors",
                                    isCurrent
                                      ? "bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900 font-semibold"
                                      : "bg-background hover:bg-muted/40"
                                  )}
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span className="text-[9px] uppercase tracking-wider opacity-75 shrink-0">
                                      {getVisitTypeLabel(sib.visit_type)}
                                    </span>
                                    <span className="truncate">{sib.room?.name || "-"}</span>
                                  </div>
                                  <span className="text-[10px] opacity-75 shrink-0">
                                    {getVisitStatusLabel(sib.status)}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Primary CTA */}
                    <div className="pt-3 border-t border-neutral-200 dark:border-neutral-800">
                      <Button
                        className="w-full h-10 rounded-none text-xs font-semibold"
                        onClick={() => {
                          setVisitModalContext(null);
                          navigate(`/visits/${activeVisit.id}`);
                        }}
                      >
                        <Eye className="h-4 w-4 mr-2" /> Buka Rekam Medis Kunjungan
                      </Button>
                    </div>
                  </div>

                  {/* Right Column — Complete 2 Vertical Action Stacks (All buttons always shown) */}
                  <div className="md:col-span-5 p-5 bg-muted/10 flex flex-col justify-between gap-6">
                    {/* Group 1: Aksi & BPJS */}
                    <div className="space-y-1.5">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground px-0.5">
                        Aksi & Penjamin BPJS
                      </p>
                      <div className="flex flex-col gap-1.5">
                        <Button
                          variant="outline"
                          className="w-full h-8 justify-start rounded-none text-xs bg-background"
                          onClick={() => setEditPaymentReg(activeReg)}
                        >
                          <CreditCard className="h-3.5 w-3.5 mr-2 text-muted-foreground" /> Ubah Penjamin
                        </Button>
                        <Button
                          variant="outline"
                          className="w-full h-8 justify-start rounded-none text-xs bg-background"
                          onClick={() => {
                            if (!activeRegId) {
                              toast({
                                variant: "destructive",
                                title: "ID Pendaftaran Tidak Valid",
                                description: "Pendaftaran ini tidak memiliki ID yang valid.",
                              });
                              return;
                            }
                            setVisitModalContext(null);
                            navigate(`/registrations/${activeRegId}`);
                          }}
                        >
                          <ClipboardList className="h-3.5 w-3.5 mr-2 text-muted-foreground" /> Detail Pendaftaran
                        </Button>
                        <Button
                          variant="outline"
                          className={cn(
                            "w-full h-8 justify-start rounded-none text-xs bg-background",
                            (!isBpjs || !modalSep) && "text-muted-foreground"
                          )}
                          onClick={() => {
                            if (!warnUmumOrNoSep("Update / Lihat SEP")) return;
                            setSelectedSep(modalSep);
                            setSepDetailOpen(true);
                          }}
                        >
                          <Shield className="h-3.5 w-3.5 mr-2 text-muted-foreground" /> Update / Lihat SEP
                        </Button>
                        <Button
                          variant="outline"
                          className={cn(
                            "w-full h-8 justify-start rounded-none text-xs bg-background",
                            (!isBpjs || !modalSep || !isInpatient) && "text-muted-foreground"
                          )}
                          onClick={() => {
                            if (!warnUmumOrNoSep("Update Tanggal Pulang SEP")) return;
                            if (!isInpatient) {
                              toast({
                                variant: "destructive",
                                title: "Bukan Kunjungan Rawat Inap",
                                description: "Update tanggal pulang SEP hanya berlaku untuk layanan Rawat Inap.",
                              });
                              return;
                            }
                            setUpdateTglPulangVisit({
                              visitId: activeVisit.id,
                              registrationId: activeRegId,
                              dischargeDate: activeVisit.end_time,
                            });
                          }}
                        >
                          <CalendarCheck className="h-3.5 w-3.5 mr-2 text-muted-foreground" /> Update Tanggal Pulang SEP
                        </Button>
                        <Button
                          variant="outline"
                          className={cn(
                            "w-full h-8 justify-start rounded-none text-xs bg-background",
                            isBpjs && modalSep
                              ? "text-destructive hover:text-destructive"
                              : "text-muted-foreground"
                          )}
                          onClick={() => {
                            if (!warnUmumOrNoSep("Hapus SEP")) return;
                            setDeleteSepId(modalSep);
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5 mr-2" /> Hapus SEP
                        </Button>
                      </div>
                    </div>

                    {/* Group 2: Cetakan Dokumen */}
                    <div className="space-y-1.5">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground px-0.5">
                        Cetakan Dokumen
                      </p>
                      <div className="flex flex-col gap-1.5">
                        <Button
                          variant="outline"
                          className="w-full h-8 justify-start rounded-none text-xs bg-background"
                          onClick={() => {
                            if (activeRegId) printApi.admissionDischargeSummary(activeRegId, activeVisit.id);
                          }}
                        >
                          <FileText className="h-3.5 w-3.5 mr-2 text-muted-foreground" /> Cetak MR.1 (Ringkasan)
                        </Button>
                        <Button
                          variant="outline"
                          className="w-full h-8 justify-start rounded-none text-xs bg-background"
                          onClick={() => {
                            if (activeRegId) printApi.registrationReceipt(activeRegId);
                          }}
                        >
                          <ClipboardList className="h-3.5 w-3.5 mr-2 text-muted-foreground" /> Cetak Bukti Pendaftaran
                        </Button>
                        <Button
                          variant="outline"
                          className="w-full h-8 justify-start rounded-none text-xs bg-background"
                          onClick={() => {
                            if (activeRegId) printApi.registrationTicket(activeRegId);
                          }}
                        >
                          <FileText className="h-3.5 w-3.5 mr-2 text-muted-foreground" /> Cetak Tiket Registrasi
                        </Button>
                        <Button
                          variant="outline"
                          className="w-full h-8 justify-start rounded-none text-xs bg-background"
                          onClick={handlePrintLabel}
                        >
                          <Printer className="h-3.5 w-3.5 mr-2 text-muted-foreground" /> Cetak Barcode / Label Pasien
                        </Button>
                        <Button
                          variant="outline"
                          className={cn(
                            "w-full h-8 justify-start rounded-none text-xs bg-background",
                            (!isBpjs || !modalSep) && "text-muted-foreground"
                          )}
                          onClick={() => {
                            if (!warnUmumOrNoSep("Cetak SEP")) return;
                            if (modalSep) printApi.sep(modalSep.id);
                          }}
                        >
                          <FileCheck className="h-3.5 w-3.5 mr-2 text-muted-foreground" /> Cetak SEP
                        </Button>
                        <Button
                          variant="outline"
                          className="w-full h-8 justify-start rounded-none text-xs bg-background"
                          onClick={() => printApi.dpjpRequest(activeVisit.id)}
                        >
                          <UserCheck className="h-3.5 w-3.5 mr-2 text-muted-foreground" /> Cetak Permohonan DPJP
                        </Button>
                        <Button
                          variant="outline"
                          className="w-full h-8 justify-start rounded-none text-xs bg-background"
                          onClick={() => printApi.informedConsent(patient.id)}
                        >
                          <FileSignature className="h-3.5 w-3.5 mr-2 text-muted-foreground" /> Cetak Persetujuan Umum
                        </Button>
                        <Button
                          variant="outline"
                          className="w-full h-8 justify-start rounded-none text-xs bg-background"
                          onClick={() => printApi.informedConsentReceipt(activeVisit.id)}
                        >
                          <FileSignature className="h-3.5 w-3.5 mr-2 text-muted-foreground" /> Cetak Bukti Pemberian Informasi
                        </Button>
                        <Button
                          variant="outline"
                          className="w-full h-8 justify-start rounded-none text-xs bg-background"
                          onClick={() => {
                            if (activeVisit.visit_type === "inpatient") {
                              printApi.inpatientResume(activeVisit.id);
                            } else if (activeVisit.visit_type === "emergency") {
                              printApi.emergencySummary(activeVisit.id);
                            } else {
                              printApi.outpatientResume(activeVisit.id);
                            }
                          }}
                        >
                          <ClipboardList className="h-3.5 w-3.5 mr-2 text-muted-foreground" />{" "}
                          {activeVisit.visit_type === "inpatient"
                            ? "Cetak Resume Rawat Inap"
                            : activeVisit.visit_type === "emergency"
                              ? "Cetak Resume IGD"
                              : "Cetak Resume Rawat Jalan"}
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>

      {/* Edit Penjamin Dialog */}
      {editPaymentReg && (editPaymentReg.id || (editPaymentReg as any).ID) && (
        <EditPaymentDialog
          open={!!editPaymentReg}
          onOpenChange={(open) => {
            if (!open) setEditPaymentReg(null);
          }}
          registrationId={(editPaymentReg.id || (editPaymentReg as any).ID) as number}
          currentPaymentMethod={editPaymentReg.payment_method || "cash"}
          currentBpjsNumber={editPaymentReg.bpjs_number}
          currentInsuranceName={editPaymentReg.insurance_name}
          currentInsuranceNumber={editPaymentReg.insurance_number}
          patientBpjsNumber={patient.no_bpjs}
          onSuccess={() => {
            setEditPaymentReg(null);
            refreshPatientVisitData();
          }}
        />
      )}

      {/* Update Tanggal Pulang SEP Dialog */}
      {updateTglPulangVisit && (
        <UpdateTglPulangDialog
          open={!!updateTglPulangVisit}
          onOpenChange={(open) => {
            if (!open) setUpdateTglPulangVisit(null);
          }}
          visitId={updateTglPulangVisit.visitId}
          registrationId={updateTglPulangVisit.registrationId}
          defaultDischargeDate={updateTglPulangVisit.dischargeDate}
          onSuccess={() => {
            setUpdateTglPulangVisit(null);
            refreshPatientVisitData();
          }}
        />
      )}

      {/* Sheets & Dialogs */}
      <RegistrationSheet
        open={registrationSheetOpen}
        onOpenChange={setRegistrationSheetOpen}
        patient={patient}
        onSuccess={() => {
          setRegistrationSheetOpen(false);
          refreshPatientVisitData();
        }}
      />

      <SEPDetailSheet
        open={sepDetailOpen}
        onOpenChange={setSepDetailOpen}
        sep={selectedSep}
        onUpdate={refreshPatientVisitData}
        onDelete={refreshPatientVisitData}
      />

      <FingerprintBridgeDialog
        open={fpBridgeOpen}
        onOpenChange={setFpBridgeOpen}
        payload={fpBridgePayload}
      />

      <AlertDialog open={!!deleteSepId} onOpenChange={(open) => !open && setDeleteSepId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus SEP?</AlertDialogTitle>
            <AlertDialogDescription>
              Tindakan ini tidak dapat dibatalkan. SEP nomor <strong>{deleteSepId?.no_sep}</strong> akan dihapus permanen dari sistem.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletingSep}>Batal</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteSep} disabled={deletingSep} className="bg-destructive hover:bg-destructive/90">
              {deletingSep ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Trash2 className="h-4 w-4 mr-2" />}
              Hapus Permanen
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PageShell>
  );
}
