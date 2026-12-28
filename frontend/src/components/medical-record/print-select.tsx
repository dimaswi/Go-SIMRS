/**
 * Medical Record Print Dropdown
 * Button dengan dropdown menu untuk mencetak dokumen rekam medis
 */

import React, { useState, useEffect, useMemo, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { Loader2, Printer, ShieldCheck, ShieldX, ChevronDown, ChevronRight, Search } from "lucide-react";
import { authApi, visitsApi, medicalRecordsApi, medicineOrdersApi, procedureOrdersApi, signatureApi, DOCUMENT_TYPES } from "@/lib/api";
import { unitTransferApi } from "@/lib/api/inpatient";
import { vclaimApi, type SPRILocal, type SuratKontrolLocal } from "@/lib/api/vclaim";
import { SignOnBehalfDialog } from "@/components/signature/sign-on-behalf-dialog";
import { RevokePINDialog } from "@/components/signature/revoke-pin-dialog";
import { useAuthStore } from "@/lib/store";
import { buildMRPrintEntries, type MRPrintEntry, type MRPrintStatus } from "@/components/medical-record/mr-print-registry";

interface PrintSelectProps {
  visitId: number;
  isInpatient?: boolean;
  isEmergency?: boolean;
  refreshTrigger?: number; // Increment this to trigger data reload
  iconOnly?: boolean;
  triggerClassName?: string;
}


const ELIGIBILITY_DOC_TYPES = new Set<string>([
  DOCUMENT_TYPES.CONSULTATION_RESULT,
  DOCUMENT_TYPES.SPRI,
  DOCUMENT_TYPES.SURAT_KONTROL,
]);

export function MedicalRecordPrintSelect({
  visitId,
  isInpatient = false,
  isEmergency = false,
  refreshTrigger = 0,
  iconOnly = false,
  triggerClassName,
}: PrintSelectProps) {
  const { toast } = useToast();
  const user = useAuthStore((state) => state.user);
  const setUser = useAuthStore((state) => state.setUser);

  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [printingKey, setPrintingKey] = useState<string | null>(null);
  const [visit, setVisit] = useState<any>(null);
  const [medicalRecord, setMedicalRecord] = useState<any>(null);
  const [medicineOrders, setMedicineOrders] = useState<any[]>([]);
  const [procedureOrders, setProcedureOrders] = useState<any[]>([]);
  const [sickLetters, setSickLetters] = useState<any[]>([]);
  const [healthCertificates, setHealthCertificates] = useState<any[]>([]);
  const [birthCertificates, setBirthCertificates] = useState<any[]>([]);
  const [leaveCertificates, setLeaveCertificates] = useState<any[]>([]);
  const [mcuCertificates, setMcuCertificates] = useState<any[]>([]);
  const [opnameCertificates, setOpnameCertificates] = useState<any[]>([]);
  const [companionCertificates, setCompanionCertificates] = useState<any[]>([]);
  const [deathCertificates, setDeathCertificates] = useState<any[]>([]);
  const [unitTransfers, setUnitTransfers] = useState<any[]>([]);
  const [spriDoc, setSpriDoc] = useState<SPRILocal | null>(null);
  const [suratKontrolDoc, setSuratKontrolDoc] = useState<SuratKontrolLocal | null>(null);
  const [hasBPJSReferral, setHasBPJSReferral] = useState(false);

  // Signature state
  const [signatureStatuses, setSignatureStatuses] = useState<Record<string, { is_signed: boolean; signer_name?: string; required_signatures?: number; signed_signatures?: number; is_fully_signed?: boolean; signed_slots?: Record<string, boolean> }>>({});
  const [signEligibility, setSignEligibility] = useState<Record<string, { allowed: boolean; reason?: string }>>({});
  const [showSignOnBehalfDialog, setShowSignOnBehalfDialog] = useState(false);
  const [signOnBehalfDoc, setSignOnBehalfDoc] = useState<{ type: string; id: number; title: string; requiredSignatures?: number; signatureSlot?: string; signerTypeFilter?: "Dokter" | "Perawat" } | null>(null);
  const [showRevokeDialog, setShowRevokeDialog] = useState(false);
  const [revokeDoc, setRevokeDoc] = useState<{ type: string; id: number; title: string } | null>(null);
  const statusFetchAtRef = useRef<Record<string, number>>({});
  const lastBatchRef = useRef<{ key: string; at: number }>({ key: "", at: 0 });

  // Accordion state for grouped MRs
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [searchQuery, setSearchQuery] = useState("");
  const [showAvailableOnly, setShowAvailableOnly] = useState(true);

  const toggleGroup = (mrCode: string) => {
    setExpandedGroups((prev) => ({
      ...prev,
      [mrCode]: !prev[mrCode],
    }));
  };

  // Listen for custom event to refresh print options

  // Load data when component mounts or refreshTrigger changes
  useEffect(() => {
    if (visitId) {
      loadData();
    }
  }, [visitId, refreshTrigger]);


  // Listen for custom event to refresh print options
  useEffect(() => {
    const handleRefresh = () => {
      if (visitId) {
        loadData();
      }
    };

    window.addEventListener("refresh-print-options", handleRefresh);
    return () => {
      window.removeEventListener("refresh-print-options", handleRefresh);
    };
  }, [visitId]);

  // Ensure employee_id is available in user store for accurate TTD authorization checks.
  useEffect(() => {
    let active = true;

    if (!user || user.employee_id) {
      return () => {
        active = false;
      };
    }

    authApi.getProfile()
      .then((res) => {
        if (!active || !res.data) return;
        setUser({ ...user, ...res.data });
      })
      .catch(() => {
        // Keep current session if profile refresh fails.
      });

    return () => {
      active = false;
    };
  }, [user?.id, user?.employee_id, setUser]);

  const loadData = async () => {
    setLoading(true);
    try {
      const [
        visitRes,
        mrRes,
        poSourceRes,
        poTargetRes,
        slRes,
        hcRes,
        bcRes,
        lcRes,
        mcuRes,
        ocRes,
        ccRes,
        dcRes,
        utRes,
        spriVisitRes,
        skVisitRes,
        rujukanVisitRes,
      ] = await Promise.allSettled([
        visitsApi.getById(visitId),
        medicalRecordsApi.get(visitId),
        procedureOrdersApi.getAll({ source_visit_id: visitId }),
        procedureOrdersApi.getAll({ target_visit_id: visitId }),
        medicalRecordsApi.getSickLetters(visitId),
        medicalRecordsApi.getHealthCertificates(visitId),
        medicalRecordsApi.getBirthCertificates(visitId),
        medicalRecordsApi.getLeaveCertificates(visitId),
        medicalRecordsApi.getMCUCertificates(visitId),
        medicalRecordsApi.getOpnameCertificates(visitId),
        medicalRecordsApi.getCompanionCertificates(visitId),
        medicalRecordsApi.getDeathCertificates(visitId),
        unitTransferApi.getAll(visitId),
        vclaimApi.getSPRIByVisit(visitId),
        vclaimApi.getSuratKontrolByVisit(visitId),
        vclaimApi.getRujukanByVisit(visitId),
      ]);

      const visitData = visitRes.status === "fulfilled" ? visitRes.value.data : null;
      if (!visitData) {
        throw new Error("Failed to load visit");
      }
      setVisit(visitData);
      const visitRegistrationId = visitData?.registration_id;

      setMedicalRecord(mrRes.status === "fulfilled" ? mrRes.value.data : null);

      const mergedOrders = [
        ...(poSourceRes.status === "fulfilled" ? poSourceRes.value.data || [] : []),
        ...(poTargetRes.status === "fulfilled" ? poTargetRes.value.data || [] : []),
      ];
      const uniqueOrders = Array.from(new Map(mergedOrders.map((order) => [order.id, order])).values());
      setProcedureOrders(uniqueOrders);

      setSickLetters(slRes.status === "fulfilled" ? slRes.value.data || [] : []);
      setHealthCertificates(hcRes.status === "fulfilled" ? hcRes.value.data || [] : []);
      setBirthCertificates(bcRes.status === "fulfilled" ? bcRes.value.data || [] : []);
      setLeaveCertificates(lcRes.status === "fulfilled" ? lcRes.value.data || [] : []);
      setMcuCertificates(mcuRes.status === "fulfilled" ? mcuRes.value.data || [] : []);
      setOpnameCertificates(ocRes.status === "fulfilled" ? ocRes.value.data || [] : []);
      setCompanionCertificates(ccRes.status === "fulfilled" ? ccRes.value.data || [] : []);
      setDeathCertificates(dcRes.status === "fulfilled" ? dcRes.value.data || [] : []);
      setUnitTransfers(utRes.status === "fulfilled" ? utRes.value.data?.data || [] : []);

      const r = rujukanVisitRes.status === "fulfilled" ? rujukanVisitRes.value.data?.data : null;
      setHasBPJSReferral(Boolean(r && r.status !== "cancelled" && r.no_rujukan));

      // Wave 2 (parallel): medicineOrders (depends on isPharmacy) + optional SPRI/SK registration fallbacks
      const isPharmacy = visitData?.visit_type === "pharmacy" || visitData?.room?.service_type === "farmasi";
      const spriByVisitData = spriVisitRes.status === "fulfilled" ? spriVisitRes.value.data?.data : null;
      const skByVisitData = skVisitRes.status === "fulfilled" ? skVisitRes.value.data?.data : null;

      const [moRes, spriRegRes, skRegRes] = await Promise.allSettled([
        isPharmacy
          ? medicineOrdersApi.getAll({ pharmacy_visit_id: visitId })
          : medicineOrdersApi.getAll({ source_visit_id: visitId }),
        !spriByVisitData && visitRegistrationId
          ? vclaimApi.getSPRIByRegistration(visitRegistrationId)
          : Promise.resolve(null),
        !skByVisitData && visitRegistrationId
          ? vclaimApi.getSuratKontrolByRegistration(visitRegistrationId)
          : Promise.resolve(null),
      ]);

      setMedicineOrders(moRes.status === "fulfilled" ? moRes.value.data || [] : []);
      setSpriDoc(
        spriByVisitData ||
          (spriRegRes.status === "fulfilled" ? spriRegRes.value?.data?.data || null : null)
      );
      setSuratKontrolDoc(
        skByVisitData ||
          (skRegRes.status === "fulfilled" ? skRegRes.value?.data?.data || null : null)
      );
    } catch (error) {
      console.error("Error loading print data:", error);
    } finally {
      setLoading(false);
    }
  };

  // Check signature status for a document
  const checkSignatureStatus = async (docType: string, docId: number, force = false) => {
    if (!open) return;
    const key = `${docType}-${docId}`;
    const now = Date.now();
    const prevAt = statusFetchAtRef.current[key] || 0;
    if (!force && now - prevAt < 8000) return; // dedupe aggressive polling
    statusFetchAtRef.current[key] = now;
    try {
      const res = await signatureApi.getDocumentSignature(docType, docId);
      setSignatureStatuses(prev => ({ ...prev, [key]: res.data }));
    } catch {
      setSignatureStatuses(prev => ({ ...prev, [key]: { is_signed: false } }));
    }
  };


  useEffect(() => {
    let active = true;

    const docsToCheck: Array<{ type: string; id: number }> = [];

    const consultationOrders = procedureOrders.filter((order) => {
      if (order.order_type !== "consultation") return false;
      const hasCompletedOrValidatedItems = order.items?.some((i: any) => i.status === "completed" || i.status === "validated") || false;
      return order.status === "completed" || order.status === "validated" || hasCompletedOrValidatedItems;
    });

    consultationOrders.forEach((order) => {
      docsToCheck.push({ type: DOCUMENT_TYPES.CONSULTATION_RESULT, id: order.id });
    });

    if (spriDoc?.id) {
      docsToCheck.push({ type: DOCUMENT_TYPES.SPRI, id: spriDoc.id });
    }

    if (suratKontrolDoc?.id) {
      docsToCheck.push({ type: DOCUMENT_TYPES.SURAT_KONTROL, id: suratKontrolDoc.id });
    }

    if (docsToCheck.length === 0) {
      return () => {
        active = false;
      };
    }

    const checkEligibility = async () => {
      await Promise.all(
        docsToCheck.map(async (doc) => {
          try {
            const res = await signatureApi.canSignDocument(doc.type, doc.id);
            if (!active) return;
            setSignEligibility((prev) => ({
              ...prev,
              [`${doc.type}-${doc.id}`]: {
                allowed: !!res.data?.allowed,
                reason: res.data?.reason,
              },
            }));
          } catch {
            if (!active) return;
            setSignEligibility((prev) => ({
              ...prev,
              [`${doc.type}-${doc.id}`]: { allowed: false },
            }));
          }
        })
      );
    };

    checkEligibility();

    return () => {
      active = false;
    };
  }, [procedureOrders, spriDoc?.id, suratKontrolDoc?.id]);

  const handleSignDocument = (docType: string, docId: number, title: string, slot?: "left" | "right") => {
    setSignOnBehalfDoc({
      type: docType,
      id: docId,
      title,
      requiredSignatures: 2,
      signatureSlot: slot,
      signerTypeFilter: undefined,
    });
    setShowSignOnBehalfDialog(true);
  };

  const handleRevokeDocument = (docType: string, docId: number, title: string) => {
    setRevokeDoc({ type: docType, id: docId, title });
    setShowRevokeDialog(true);
  };

  const handleRevokeSuccess = () => {
    if (revokeDoc) {
      checkSignatureStatus(revokeDoc.type, revokeDoc.id, true);
    }
    setRevokeDoc(null);
  };

  // const isDocumentSigned = (docType: string, docId: number) => {
  //   const status = signatureStatuses[`${docType}-${docId}`];
  //   return status?.is_fully_signed ?? status?.is_signed ?? false;
  // };

  const getSignatureProgress = (docType?: string, docId?: number) => {
    if (!docType || !docId) return { signed: 0, required: 1 };
    const key = `${docType}-${docId}`;
    const status = signatureStatuses[key];
    const required = status?.required_signatures || 2;
    const signed = status?.signed_signatures || (status?.is_signed ? required : 0);
    return { signed, required };
  };

  const canSignDocument = (docType?: string, docId?: number) => {
    if (!docType || !docId) return true;

    const eligibility = signEligibility[`${docType}-${docId}`];
    if (docType === DOCUMENT_TYPES.CONSULTATION_RESULT) {
      const order = procedureOrders.find((o) => o.id === docId && o.order_type === "consultation");
      if (!order) return true;

      // If viewing from orderer's visit, never show TTD
      if (order.source_visit_id === visitId) return false;

      // If backend eligibility check returned, use it
      if (eligibility) return eligibility.allowed;

      return true;
    }

    if (ELIGIBILITY_DOC_TYPES.has(docType)) {
      // For SPRI/Surat Kontrol and consultation (fallback), require explicit backend eligibility.
      return eligibility?.allowed === true;
    }

    return true;
  };

  const getSignReason = (docType?: string, docId?: number) => {
    if (!docType || !docId) return undefined;
    return signEligibility[`${docType}-${docId}`]?.reason;
  };

  const handlePrint = async (printFn: () => Promise<void>, description: string, key: string) => {
    setPrintingKey(key);
    try {
      await printFn();
      toast({
        title: "Sukses",
        description: `${description} berhasil dibuka`,
      });
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.response?.data?.error || `Gagal mencetak ${description}`,
      });
    } finally {
      setPrintingKey(null);
    }
  };

  // Determine visit type
  const roomType = visit?.room?.type || "";
  const serviceType = visit?.room?.service_type || "";
  const isUGDVisit = isEmergency || roomType === "igd" || roomType === "emergency";
  const isInpatientVisit = isInpatient || roomType === "inpatient" || roomType === "rawat_inap";
  const isPharmacyVisit = visit?.visit_type === "pharmacy" || serviceType === "farmasi";

  // Check data availability
  const hasAnamnesis = medicalRecord?.anamnesis?.id > 0;
  const hasDiagnosis = (medicalRecord?.diagnoses?.length || 0) > 0;
  const hasAnyMedicalData = hasAnamnesis || hasDiagnosis;
  const hasTriage = medicalRecord?.triage?.id > 0;
  const hasReferral =
    medicalRecord?.disposition?.disposition_type === "rujuk" ||
    Boolean(medicalRecord?.disposition?.referral_facility) ||
    Boolean(medicalRecord?.disposition?.referral_reason) ||
    hasBPJSReferral;
  const followUpRegistrationId = medicalRecord?.disposition?.follow_up_registration_id;

  // Completed orders - include orders with completed/validated items too
  const completedLabOrders = procedureOrders.filter(o =>
    o.order_type === "laboratory" &&
    (o.status === "completed" || o.status === "validated" || o.items?.some((i: any) => i.status === "completed" || i.status === "validated"))
  );
  const completedRadiologyOrders = procedureOrders.filter(o =>
    o.order_type === "radiology" &&
    (o.status === "completed" || o.status === "validated" || o.items?.some((i: any) => i.status === "completed" || i.status === "validated"))
  );
  const completedSurgeryOrders = procedureOrders.filter(o =>
    o.order_type === "surgery" &&
    (o.status === "completed" || o.status === "validated" || o.items?.some((i: any) => i.status === "completed" || i.status === "validated"))
  );
  const completedConsultationOrders = procedureOrders.filter(o =>
    o.order_type === "consultation" &&
    (o.status === "completed" || o.status === "validated" || o.items?.some((i: any) => i.status === "completed" || i.status === "validated"))
  );
  const completedMedicineOrders = medicineOrders.filter(o => o.status === "completed" || o.status === "dispensed");
  // For pharmacy visit - show all orders that have items
  const pharmacyMedicineOrders = medicineOrders.filter(o => (o.items?.length || 0) > 0);

  const printOptions = useMemo(
    () =>
      buildMRPrintEntries({
        visitId,
        visit,
        medicalRecord,
        medicineOrders,
        procedureOrders,
        sickLetters,
        healthCertificates,
        birthCertificates,
        leaveCertificates,
        mcuCertificates,
        opnameCertificates,
        companionCertificates,
        deathCertificates,
        unitTransfers,
        spriDoc,
        suratKontrolDoc,
        isUGDVisit,
        isInpatientVisit,
        isPharmacyVisit,
        hasAnamnesis,
        hasDiagnosis,
        hasAnyMedicalData,
        hasTriage,
        hasReferral,
        followUpRegistrationId,
        completedLabOrders,
        completedRadiologyOrders,
        completedSurgeryOrders,
        completedConsultationOrders,
        completedMedicineOrders,
        pharmacyMedicineOrders,
        hasBersalin: (medicalRecord?.bersalin_count || 0) > 0,
      }),
    [
      birthCertificates,
      completedConsultationOrders,
      completedLabOrders,
      completedMedicineOrders,
      completedRadiologyOrders,
      completedSurgeryOrders,
      deathCertificates,
      followUpRegistrationId,
      hasAnamnesis,
      hasAnyMedicalData,
      hasDiagnosis,
      hasReferral,
      hasTriage,
      healthCertificates,
      isInpatientVisit,
      isPharmacyVisit,
      isUGDVisit,
      leaveCertificates,
      mcuCertificates,
      opnameCertificates,
      companionCertificates,
      medicalRecord,
      medicineOrders,
      pharmacyMedicineOrders,
      procedureOrders,
      sickLetters,
      spriDoc,
      suratKontrolDoc,
      unitTransfers,
      visit,
      visitId,
    ],
  );

  const groupedOptions = useMemo(() => {
    const groups: Record<string, MRPrintEntry[]> = {};
    const lowerQuery = searchQuery.toLowerCase();
    
    const filteredOptions = printOptions.filter(opt => {
      const matchSearch = !searchQuery || 
        opt.mrCode.toLowerCase().includes(lowerQuery) || 
        opt.title.toLowerCase().includes(lowerQuery) ||
        (opt.description && opt.description.toLowerCase().includes(lowerQuery));
        
      const matchAvailable = !showAvailableOnly || opt.status === "ready";
      
      return matchSearch && matchAvailable;
    });

    filteredOptions.forEach((opt) => {
      if (!groups[opt.mrCode]) {
        groups[opt.mrCode] = [];
      }
      groups[opt.mrCode].push(opt);
    });
    // Return an array of grouped entries, maintaining original MR Code order
    const result: MRPrintEntry[][] = [];
    const seen = new Set<string>();
    filteredOptions.forEach(opt => {
      if (!seen.has(opt.mrCode)) {
        seen.add(opt.mrCode);
        result.push(groups[opt.mrCode]);
      }
    });
    return result;
  }, [printOptions, searchQuery]);

  const batchDocs = useMemo(
    () =>
      printOptions
        .filter((o) => o.documentType && o.documentId)
        .map((o) => ({ document_type: o.documentType as string, document_id: o.documentId as number })),
    [printOptions]
  );
  const batchDocsKey = useMemo(
    () => batchDocs.map((d) => `${d.document_type}:${d.document_id}`).sort().join("|"),
    [batchDocs]
  );

  // Keep signature status in sync for every row shown in drawer.
  useEffect(() => {
    if (!open || batchDocs.length === 0) return;
    const now = Date.now();
    if (lastBatchRef.current.key === batchDocsKey && now - lastBatchRef.current.at < 8000) {
      return;
    }
    lastBatchRef.current = { key: batchDocsKey, at: now };

    let active = true;
    signatureApi.batchSignatureStatus(batchDocs)
      .then((res) => {
        if (!active) return;
        const statuses = res.data?.statuses || {};
        const mapped: Record<string, { is_signed: boolean; signer_name?: string; required_signatures?: number; signed_signatures?: number; is_fully_signed?: boolean; signed_slots?: Record<string, boolean> }> = {};
        Object.entries(statuses).forEach(([key, val]: any) => {
          const [docType, docId] = key.split(":");
          if (!docType || !docId) return;
          mapped[`${docType}-${docId}`] = val || { is_signed: false };
        });
        setSignatureStatuses((prev) => ({ ...prev, ...mapped }));
      })
      .catch(() => {
        // Keep previous status map if batch refresh fails.
      });

    return () => {
      active = false;
    };
  }, [open, batchDocsKey]);

  const getCategoryBadgeClass = (category: string) => {
    switch (category) {
      case "UGD":
        return "border-red-200 bg-red-50 text-red-700";
      case "Rawat Inap":
        return "border-blue-200 bg-blue-50 text-blue-700";
      case "Rawat Jalan":
        return "border-emerald-200 bg-emerald-50 text-emerald-700";
      case "Farmasi":
        return "border-amber-200 bg-amber-50 text-amber-700";
      case "Laboratorium":
        return "border-violet-200 bg-violet-50 text-violet-700";
      case "Radiologi":
        return "border-sky-200 bg-sky-50 text-sky-700";
      case "Operasi":
        return "border-rose-200 bg-rose-50 text-rose-700";
      case "Konsultasi":
        return "border-teal-200 bg-teal-50 text-teal-700";
      case "Surat":
        return "border-slate-200 bg-slate-50 text-slate-700";
      default:
        return "border-muted bg-muted/50 text-muted-foreground";
    }
  };

  const getStatusBadgeClass = (status: MRPrintStatus) => {
    switch (status) {
      case "ready":
        return "border-emerald-200 bg-emerald-50 text-emerald-700";
      case "partial":
        return "border-amber-200 bg-amber-50 text-amber-700";
      case "missing-data":
        return "border-sky-200 bg-sky-50 text-sky-700";
      case "unavailable":
        return "border-slate-200 bg-slate-50 text-slate-700";
      default:
        return "border-muted bg-muted/50 text-muted-foreground";
    }
  };

  const getStatusLabel = (status: MRPrintStatus) => {
    switch (status) {
      case "ready":
        return "Siap Cetak";
      case "partial":
        return "Parsial";
      case "missing-data":
        return "Belum Ada Data";
      case "unavailable":
        return "Belum Tersedia";
      default:
        return status;
    }
  };

  const handleItemClick = async (option: MRPrintEntry) => {
    if (!option.handler) return;
    await handlePrint(option.handler, option.title, option.key);
  };

  if (loading) {
    return (
      <Button
        variant="outline"
        size="sm"
        disabled
        className={cn(
          "text-xs whitespace-nowrap",
          iconOnly ? "h-8 w-8 rounded-none p-0" : "h-7 gap-1 px-2.5",
          triggerClassName
        )}
        aria-label="Memuat opsi cetak"
        title="Memuat opsi cetak"
      >
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        {!iconOnly && "Memuat..."}
      </Button>
    );
  }

  return (
    <>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            disabled={loading || Boolean(printingKey)}
            className={cn(
              "text-xs whitespace-nowrap shrink-0",
              iconOnly ? "relative h-8 w-8 rounded-none p-0" : "h-7 gap-1 px-2.5",
              triggerClassName
            )}
            aria-label="Cetak rekam medis"
            title="Cetak rekam medis"
          >
            {loading || Boolean(printingKey) ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Printer className="h-3.5 w-3.5" />
            )}
            {!iconOnly && "Cetak"}
            {!iconOnly && printOptions.length > 0 && (
              <Badge
                variant="secondary"
                className={cn(
                  "h-4 min-w-4 px-1 text-[10px] leading-none",
                  iconOnly ? "absolute -right-1 -top-1" : "ml-0.5"
                )}
              >
                {printOptions.length}
              </Badge>
            )}
          </Button>
        </SheetTrigger>
        <SheetContent side="right" className="w-full p-0 gap-0 flex flex-col sm:max-w-4xl">
          <SheetHeader className="px-5 py-3.5 pr-12 shrink-0">
            <div className="flex items-center gap-3">
              <div className="size-8 rounded-[6px] bg-[var(--wa-tint)] text-[var(--wa)] border border-[var(--wa)]/15 flex items-center justify-center shrink-0">
                <Printer className="size-4" />
              </div>
              <div className="min-w-0">
                <SheetTitle>Registry Cetak MR.0 - MR.50</SheetTitle>
                <SheetDescription className="mt-0.5">
                  Daftar dokumen rekam medis siap cetak &amp; tanda tangan digital.
                </SheetDescription>
              </div>
            </div>
          </SheetHeader>

          <ScrollArea className="flex-1 min-h-0">
            <div className="p-4 sm:p-5">
              <div className="overflow-hidden rounded-[6px] border border-[var(--line)] bg-[var(--canvas)]">
                <div className="border-b border-[var(--line)] bg-[var(--subtle)] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="relative w-full sm:w-64">
                    <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-[var(--ink-3)]" />
                    <Input
                      type="search"
                      placeholder="Cari MR.x atau Nama Form..."
                      className="h-8 pl-8 text-xs"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                  </div>
                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="showAvailableOnly"
                      checked={showAvailableOnly}
                      onCheckedChange={(checked) => setShowAvailableOnly(checked as boolean)}
                    />
                    <Label htmlFor="showAvailableOnly" className="text-xs font-normal cursor-pointer text-[var(--ink-2)]">
                      Hanya tampilkan yang bisa dicetak
                    </Label>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="hover:bg-transparent">
                        <TableHead className="w-[84px]">Kode MR</TableHead>
                        <TableHead>Dokumen</TableHead>
                        <TableHead className="w-[100px]">Kategori</TableHead>
                        <TableHead className="w-[100px]">Status</TableHead>
                        <TableHead className="w-[105px]">TTD</TableHead>
                        <TableHead className="w-[155px] text-right">Aksi</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {groupedOptions.map((group) => {
                        const mrCode = group[0].mrCode;
                        const isExpanded = !!expandedGroups[mrCode];

                        const renderRow = (option: MRPrintEntry, isSubRow: boolean) => {
                          const canSign = canSignDocument(option.documentType, option.documentId);
                          const signReason = getSignReason(option.documentType, option.documentId);
                          const signProgress = getSignatureProgress(option.documentType, option.documentId);
                          const isCompleted = signProgress.signed >= signProgress.required;
                          const isSigned = option.documentType && option.documentId ? isCompleted : false;
                          const status = option.documentType && option.documentId ? signatureStatuses[`${option.documentType}-${option.documentId}`] : undefined;
                          const slotLeftSigned = !!status?.signed_slots?.left;
                          const slotRightSigned = !!status?.signed_slots?.right;
                          const isRestrictedDoc = option.documentType ? ELIGIBILITY_DOC_TYPES.has(option.documentType) : false;
                          const canRevoke = option.documentType
                            ? (!isRestrictedDoc || canSign)
                            : false;

                          return (
                            <TableRow key={option.key} className={isSubRow ? "bg-[var(--subtle)] border-l-2 border-l-[var(--wa)]" : ""}>
                              <TableCell className={cn("font-mono font-semibold text-xs", isSubRow && "pl-7 text-[var(--ink-3)]")}>
                                {!isSubRow && <span>{option.mrCode}</span>}
                              </TableCell>
                              <TableCell>
                                <span
                                  className={cn("block max-w-[260px] truncate text-xs text-[var(--ink)]", isSubRow ? "font-normal" : "font-medium")}
                                  title={`${option.title}${option.description ? ` — ${option.description}` : ""}`}
                                >
                                  {option.title}
                                </span>
                              </TableCell>
                              <TableCell>
                                <Badge variant="outline" className={cn("text-[10px]", getCategoryBadgeClass(option.category))}>
                                  {option.category}
                                </Badge>
                              </TableCell>
                              <TableCell>
                                <Badge variant="outline" className={cn("text-[10px]", getStatusBadgeClass(option.status))}>
                                  {getStatusLabel(option.status)}
                                </Badge>
                              </TableCell>
                              <TableCell>
                                {option.documentType && option.documentId ? (
                                  isSigned ? (
                                    <Badge variant="success" className="gap-1">
                                      <ShieldCheck className="h-3 w-3" />
                                      {Math.min(signProgress.signed, signProgress.required)}/{signProgress.required}
                                    </Badge>
                                  ) : (
                                    <Badge variant="outline" className="gap-1">
                                      <ShieldX className="h-3 w-3" />
                                      {signProgress.signed}/{signProgress.required}
                                    </Badge>
                                  )
                                ) : (
                                  <span className="text-xs font-mono text-[var(--ink-3)]">-</span>
                                )}
                              </TableCell>
                              <TableCell className="text-right">
                                <div className="inline-flex items-center justify-end gap-1">
                                  {option.documentType && option.documentId && !isSigned && canSign && (!slotLeftSigned || !slotRightSigned) && (
                                    <Button
                                      variant="outline"
                                      size="xs"
                                      onClick={() =>
                                        handleSignDocument(
                                          option.documentType!,
                                          option.documentId!,
                                          option.title,
                                          !slotLeftSigned ? "left" : "right",
                                        )
                                      }
                                    >
                                      <ShieldCheck className="h-3 w-3" />
                                      TTD
                                    </Button>
                                  )}
                                  {option.documentType && option.documentId && !isSigned && !canSign && (
                                    <span className="text-[11px] text-muted-foreground">{signReason || "Tidak bisa TTD"}</span>
                                  )}
                                  {option.documentType && option.documentId && isSigned && canRevoke && (
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      className="h-8 px-2 text-xs text-red-600 hover:text-red-700"
                                      onClick={() => handleRevokeDocument(option.documentType!, option.documentId!, option.title)}
                                    >
                                      <ShieldX className="h-3.5 w-3.5" />
                                      Batal
                                    </Button>
                                  )}
                                  {option.handler ? (
                                    <Button
                                      size="sm"
                                      className="h-8 px-3 text-xs"
                                      disabled={Boolean(printingKey)}
                                      onClick={() => handleItemClick(option)}
                                    >
                                      {printingKey === option.key ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Printer className="h-3.5 w-3.5" />}
                                      Cetak
                                    </Button>
                                  ) : (
                                    <span className="text-[11px] text-muted-foreground">Belum ada aksi cetak</span>
                                  )}
                                </div>
                              </TableCell>
                            </TableRow>
                          );
                        };

                        if (group.length === 1) {
                          return renderRow(group[0], false);
                        }

                        // Collapsible master row
                        return (
                          <React.Fragment key={`group-${mrCode}`}>
                            <TableRow
                              className="cursor-pointer hover:bg-muted/50"
                              onClick={() => toggleGroup(mrCode)}
                            >
                              <TableCell className="px-4 py-3 align-top font-medium flex items-center gap-1.5 text-primary">
                                {isExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                                {mrCode}
                              </TableCell>
                              <TableCell colSpan={5} className="py-3 align-top">
                                <div className="min-w-0">
                                  <p className="text-sm font-medium">{group[0].title}</p>
                                  <p className="mt-0.5 text-[11px] text-muted-foreground">{group.length} Dokumen - Klik untuk {isExpanded ? 'menyembunyikan' : 'menampilkan'}</p>
                                </div>
                              </TableCell>
                            </TableRow>
                            {isExpanded && group.map((opt) => renderRow(opt, true))}
                          </React.Fragment>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              </div>
            </div>
          </ScrollArea>
        </SheetContent>
      </Sheet>

      {/* Signature Dialog */}
      {signOnBehalfDoc && (
        <SignOnBehalfDialog
          open={showSignOnBehalfDialog}
          onOpenChange={(open) => {
            setShowSignOnBehalfDialog(open);
          }}
          documentType={signOnBehalfDoc.type}
          documentId={signOnBehalfDoc.id}
          visitId={visitId}
          documentTitle={signOnBehalfDoc.title}
          signerHint="Pilih penandatangan"
          signerTypeFilter={signOnBehalfDoc.signerTypeFilter}
          signatureSlot={signOnBehalfDoc.signatureSlot}
          requiredSignatures={signOnBehalfDoc.requiredSignatures}
          visitDoctor={visit?.doctor ? {
            id: visit.doctor.id,
            nama_lengkap: visit.doctor.nama_lengkap,
          } : undefined}
          onSuccess={() => {
            checkSignatureStatus(signOnBehalfDoc.type, signOnBehalfDoc.id, true);
            setSignOnBehalfDoc(null);
          }}
        />
      )}

      {revokeDoc && (
        <RevokePINDialog
          open={showRevokeDialog}
          onOpenChange={setShowRevokeDialog}
          documentType={revokeDoc.type}
          documentId={revokeDoc.id}
          documentTitle={revokeDoc.title}
          onSuccess={handleRevokeSuccess}
        />
      )}
    </>
  );
}
