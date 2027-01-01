/**
 * Cetakan Tab - Node tree cetakan rekam medis (PDF)
 * SEP di paling atas, lalu dikelompokkan per kategori
 * Bisa dipilih (checkbox), diurutkan (drag up/down), dan di-merge jadi 1 PDF
 */
import { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Progress } from '@/components/ui/progress';
import { Separator } from '@/components/ui/separator';
import { SimpleTooltip } from '@/components/ui/tooltip';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { api } from '@/lib/api/client';
import { fetchAvailableDocs, printApi } from '@/lib/api/print';
import { signatureApi, DOCUMENT_TYPES } from '@/lib/api/signature';
import { SignOnBehalfDialog } from '@/components/signature/sign-on-behalf-dialog';
import { mergePdfs } from '@/lib/pdf-merge';
import type { MergeItem } from '@/lib/pdf-merge';
import type { EKlaim, OriginalRM } from '@/lib/api/eklaim';
import { cn } from '@/lib/utils';
import {
  ChevronDown,
  ChevronRight,
  ArrowUp,
  ArrowDown,
  FileText,
  Download,
  Eye,
  Loader2,
  CreditCard,
  Stethoscope,
  HeartPulse,
  AlertTriangle,
  ClipboardList,
  FlaskConical,
  Pill,
  Send,
  FileCheck,
  Activity,
  BedDouble,
  Droplets,
  Scissors,
  PenLine,
  GripVertical,
  CheckSquare,
  RotateCcw,
  X,
} from 'lucide-react';

// ===== Types =====
interface CetakanNode {
  id: string;
  label: string;
  icon: React.ReactNode;
  category: string;
  fetchBlob: () => Promise<Blob>;
  available: boolean;
  documentType: string;
  documentId: number;
  signerHint: string;
  availabilityKey?: string;
}

type SignContext = {
  signerHint: string;
  signerTypeFilter?: 'Dokter' | 'Perawat';
  signatureSlot?: 'left' | 'right';
  requiredSignatures?: number;
};

interface CetakanTabProps {
  detail: EKlaim;
  originalRM: OriginalRM;
  hideTitle?: boolean;
}

interface CasemixLiveOrder {
  id: number;
  order_number?: string;
  order_type?: string;
  status?: string;
}

function cleanDisplayOrderNumber(orderNo?: string | null): string {
  const s = String(orderNo || '').trim();
  if (!s) return '';
  const map: Array<[string, string]> = [
    ['RXCMX', 'RX'],
    ['LABCMX', 'LAB'],
    ['RADCMX', 'RAD'],
    ['OPCMX', 'SRG'],
    ['KONCMX', 'CONS'],
    ['PDCMX', 'ORD'],
  ];
  for (const [oldPrefix, newPrefix] of map) {
    if (s.startsWith(oldPrefix)) {
      let suffix = s.slice(oldPrefix.length);
      if (suffix.length > 12) {
        suffix = suffix.slice(0, 8) + suffix.slice(-4);
      }
      return newPrefix + suffix;
    }
  }
  return s;
}

// ===== Build document list =====
function buildCetakanNodes(
  detail: EKlaim,
  _originalRM: OriginalRM,
  casemixProcOrders: CasemixLiveOrder[],
  casemixMedOrders: CasemixLiveOrder[],
): CetakanNode[] {
  const visitId = detail.visit_id;
  const sepId = detail.sep_id;
  const registrationId = detail.sep?.registration_id;
  const patientId = detail.sep?.patient_id;
  const rmDuplicateId = detail.rm_duplicate?.id;
  const rmDuplicate = detail.rm_duplicate;

  // RM duplicate belum ada -> jangan tampilkan daftar cetakan.
  if (!rmDuplicateId) {
    return [];
  }

  // Unique prefix per RM Duplikat — prevents ID collision when same visit has multiple RM Duplikat
  const p = `rmd${rmDuplicateId || 0}`;

  // Visit type detection
  const visitType = (detail.visit as any)?.visit_type ?? '';
  const roomType = (detail.visit as any)?.room?.type ?? '';
  const roomServiceType = (detail.visit as any)?.room?.service_type ?? '';
  const isUGDVisit =
    visitType === 'emergency' ||
    roomType === 'igd' || roomType === 'emergency' ||
    roomServiceType === 'ugd' || roomServiceType === 'igd';
  const isInpatientVisit =
    visitType === 'inpatient' ||
    roomType === 'inpatient' || roomType === 'ranap' ||
    roomServiceType === 'inpatient' ||
    detail.jenis_rawat === '1';

  const hasText = (value?: string | null) => typeof value === 'string' && value.trim().length > 0;

  // Data availability checks (RM Duplicate only; no fallback to RM asli)
  const hasTriageData = !!rmDuplicate?.has_triage;
  // UGD cetakan: visible if the visit itself is UGD, OR if triage data exists (ranap patient who entered via UGD)
  const isUGDOrHasTriage = isUGDVisit || hasTriageData;
  const hasCPPT = (rmDuplicate?.cppt_notes?.length ?? 0) > 0;
  const hasFluidBalance = (rmDuplicate?.fluid_balances?.length ?? 0) > 0;
  const hasNursingCare = (rmDuplicate?.nursing_cares?.length ?? 0) > 0;
  const hasVitalSigns = hasCPPT;
  const hasAnamnesis =
    hasText(rmDuplicate?.chief_complaint) ||
    hasText(rmDuplicate?.history_of_present_illness) ||
    hasText(rmDuplicate?.clinical_assessment) ||
    (rmDuplicate?.diagnoses?.length ?? 0) > 0;
  const hasBedTransfer = false;

  const nodes: CetakanNode[] = [];

  // === SEP (paling atas) ===
  if (sepId) {
    nodes.push({
      id: `${p}-sep-${sepId}`,
      label: 'Surat Eligibilitas Peserta (SEP)',
      icon: <CreditCard className="h-4 w-4" />,
      category: 'SEP',
      fetchBlob: () => printApi.blob.sep(sepId, rmDuplicateId),
      available: !!rmDuplicateId,
      documentType: DOCUMENT_TYPES.RM_DUP_SEP,
      documentId: rmDuplicateId || sepId,
      signerHint: 'Petugas Pendaftaran',
    });
  }

  // === A. Umum ===
  if (registrationId) {
    nodes.push({
      id: `${p}-admission-discharge-${registrationId}`,
      label: 'Ringkasan Masuk & Keluar Pasien',
      icon: <FileText className="h-4 w-4" />,
      category: 'A. Umum',
      fetchBlob: () => printApi.blob.admissionDischargeSummary(registrationId, visitId, rmDuplicateId),
      available: !!rmDuplicateId,
      documentType: DOCUMENT_TYPES.RM_DUP_ADMISSION,
      documentId: rmDuplicateId || registrationId,
      signerHint: 'DPJP',
    });
    nodes.push({
      id: `${p}-registration-receipt-${registrationId}`,
      label: 'Bukti Registrasi',
      icon: <FileText className="h-4 w-4" />,
      category: 'A. Umum',
      fetchBlob: () => printApi.blob.registrationReceipt(registrationId, rmDuplicateId),
      available: !!rmDuplicateId,
      documentType: DOCUMENT_TYPES.RM_DUP_REGISTRATION,
      documentId: rmDuplicateId || registrationId,
      signerHint: 'Petugas Pendaftaran',
    });
  }

  if (patientId) {
    nodes.push({
      id: `${p}-informed-consent-${patientId}`,
      label: 'Informed Consent / General Consent',
      icon: <FileCheck className="h-4 w-4" />,
      category: 'A. Umum',
      fetchBlob: () => printApi.blob.informedConsent(patientId, rmDuplicateId),
      available: !!rmDuplicateId,
      documentType: DOCUMENT_TYPES.RM_DUP_CONSENT,
      documentId: rmDuplicateId || patientId,
      signerHint: 'DPJP',
    });
  }

  // === B. Rawat Jalan / Resume ===
  if (visitId) {
    nodes.push({
      id: `${p}-resume-${visitId}`,
      label: 'Resume Medis (Rawat Jalan / Rawat Inap)',
      icon: <Stethoscope className="h-4 w-4" />,
      category: 'B. Resume Medis',
      fetchBlob: () => printApi.blob.outpatientResume(visitId, rmDuplicateId),
      available: !!rmDuplicateId && hasAnamnesis,
      documentType: DOCUMENT_TYPES.RM_DUP_RESUME,
      documentId: rmDuplicateId || visitId,
      signerHint: 'DPJP',
      availabilityKey: 'resume',
    });

    nodes.push({
      id: `${p}-inpatient-resume-${visitId}`,
      label: 'Resume Medis Rawat Inap',
      icon: <Stethoscope className="h-4 w-4" />,
      category: 'B. Resume Medis',
      fetchBlob: () => printApi.blob.inpatientResume(visitId, rmDuplicateId),
      available: !!rmDuplicateId && isInpatientVisit && hasAnamnesis,
      documentType: DOCUMENT_TYPES.RM_DUP_INPATIENT_RESUME,
      documentId: rmDuplicateId || visitId,
      signerHint: 'DPJP',
      availabilityKey: 'resume',
    });

    nodes.push({
      id: `${p}-referral-letter-${visitId}`,
      label: 'Surat Rujukan',
      icon: <Send className="h-4 w-4" />,
      category: 'B. Resume Medis',
      fetchBlob: () => printApi.blob.referralLetter(visitId, rmDuplicateId),
      available: !!rmDuplicateId && detail.rm_duplicate?.disposition_type === 'rujuk',
      documentType: DOCUMENT_TYPES.RM_DUP_REFERRAL,
      documentId: rmDuplicateId || visitId,
      signerHint: 'DPJP',
      availabilityKey: 'referral_letter',
    });

    nodes.push({
      id: `${p}-inpatient-certificate-${visitId}`,
      label: 'Surat Keterangan Rawat Inap',
      icon: <FileCheck className="h-4 w-4" />,
      category: 'B. Resume Medis',
      fetchBlob: () => printApi.blob.inpatientCertificate(visitId, rmDuplicateId),
      available: !!rmDuplicateId && isInpatientVisit,
      documentType: DOCUMENT_TYPES.RM_DUP_INPATIENT_CERT,
      documentId: rmDuplicateId || visitId,
      signerHint: 'DPJP',
      availabilityKey: 'inpatient_certificate',
    });
  }

  // === C. UGD ===
  if (visitId) {
    nodes.push({
      id: `${p}-triage-${visitId}`,
      label: 'Formulir Triage UGD',
      icon: <AlertTriangle className="h-4 w-4" />,
      category: 'C. Gawat Darurat',
      fetchBlob: () => printApi.blob.triageForm(visitId, rmDuplicateId),
      available: !!rmDuplicateId && isUGDOrHasTriage && hasTriageData,
      documentType: DOCUMENT_TYPES.RM_DUP_TRIAGE,
      documentId: rmDuplicateId || visitId,
      signerHint: 'Dokter UGD',
      availabilityKey: 'triage',
    });
    nodes.push({
      id: `${p}-emergency-summary-${visitId}`,
      label: 'Ringkasan Pelayanan UGD',
      icon: <ClipboardList className="h-4 w-4" />,
      category: 'C. Gawat Darurat',
      fetchBlob: () => printApi.blob.emergencySummary(visitId, rmDuplicateId),
      available: !!rmDuplicateId && isUGDOrHasTriage,
      documentType: DOCUMENT_TYPES.RM_DUP_EMERGENCY,
      documentId: rmDuplicateId || visitId,
      signerHint: 'Dokter UGD',
      availabilityKey: 'emergency_summary',
    });
  }

  // === D. Rawat Inap ===
  if (visitId) {
    nodes.push({
      id: `${p}-cppt-${visitId}`,
      label: 'CPPT (Catatan Perkembangan Pasien)',
      icon: <ClipboardList className="h-4 w-4" />,
      category: 'D. Rawat Inap',
      fetchBlob: () => printApi.blob.cppt(visitId, rmDuplicateId),
      available: !!rmDuplicateId && isInpatientVisit && hasCPPT,
      documentType: DOCUMENT_TYPES.RM_DUP_CPPT,
      documentId: rmDuplicateId || visitId,
      signerHint: 'DPJP / Perawat',
      availabilityKey: 'cppt',
    });
    nodes.push({
      id: `${p}-nursing-care-${visitId}`,
      label: 'Asuhan Keperawatan',
      icon: <Activity className="h-4 w-4" />,
      category: 'D. Rawat Inap',
      fetchBlob: () => printApi.blob.nursingCare(visitId, rmDuplicateId),
      available: !!rmDuplicateId && isInpatientVisit && hasNursingCare,
      documentType: DOCUMENT_TYPES.RM_DUP_NURSING_CARE,
      documentId: rmDuplicateId || visitId,
      signerHint: 'Perawat',
      availabilityKey: 'nursing_care',
    });
    nodes.push({
      id: `${p}-fluid-balance-${visitId}`,
      label: 'Balance Cairan',
      icon: <Droplets className="h-4 w-4" />,
      category: 'D. Rawat Inap',
      fetchBlob: () => printApi.blob.fluidBalance(visitId, rmDuplicateId),
      available: !!rmDuplicateId && isInpatientVisit && hasFluidBalance,
      documentType: DOCUMENT_TYPES.RM_DUP_FLUID_BALANCE,
      documentId: rmDuplicateId || visitId,
      signerHint: 'Perawat',
      availabilityKey: 'fluid_balance',
    });
    nodes.push({
      id: `${p}-bed-transfer-${visitId}`,
      label: 'Lembar Mutasi Pasien',
      icon: <BedDouble className="h-4 w-4" />,
      category: 'D. Rawat Inap',
      fetchBlob: () => printApi.blob.bedTransfer(visitId, rmDuplicateId),
      available: !!rmDuplicateId && isInpatientVisit && hasBedTransfer,
      documentType: DOCUMENT_TYPES.RM_DUP_BED_TRANSFER,
      documentId: rmDuplicateId || visitId,
      signerHint: 'Perawat',
      availabilityKey: 'bed_transfer',
    });
    nodes.push({
      id: `${p}-vital-sign-chart-${visitId}`,
      label: 'Grafik Tanda Vital',
      icon: <HeartPulse className="h-4 w-4" />,
      category: 'D. Rawat Inap',
      fetchBlob: () => printApi.blob.vitalSignChart(visitId, rmDuplicateId),
      available: !!rmDuplicateId && isInpatientVisit && hasVitalSigns,
      documentType: DOCUMENT_TYPES.RM_DUP_VITAL_SIGN,
      documentId: rmDuplicateId || visitId,
      signerHint: 'Perawat',
      availabilityKey: 'vital_sign_chart',
    });
  }

  // === E. Penunjang & F. Konsultasi ===
  // Prioritaskan order Casemix aktif (procedure_orders is_casemix=true) agar cetakan 100% identik
  // dengan halaman Penunjang/RM reguler; fallback ke rm_duplicate.orders jika belum ada.
  const rmOrders = detail.rm_duplicate?.orders ?? [];
  const activeProcOrders = casemixProcOrders.filter((o) => o.status !== 'cancelled');
  const activeMedOrders = casemixMedOrders.filter((o) => o.status !== 'cancelled');

  const casemixLabOrders = activeProcOrders.filter((o) => o.order_type === 'laboratory');
  const casemixRadOrders = activeProcOrders.filter((o) => o.order_type === 'radiology');
  const casemixSurgeryOrders = activeProcOrders.filter((o) => o.order_type === 'surgery');
  const casemixConsultationOrders = activeProcOrders.filter((o) => o.order_type === 'consultation');

  const labRMOrders = rmOrders.filter((o) => o.order_type === 'laboratory');
  const radRMOrders = rmOrders.filter((o) => o.order_type === 'radiology');
  const surgeryRMOrders = rmOrders.filter((o) => o.order_type === 'surgery');
  const consultationRMOrders = rmOrders.filter((o) => o.order_type === 'consultation');

  if (casemixLabOrders.length > 0) {
    for (const order of casemixLabOrders) {
      const oid = order.id;
      const label = cleanDisplayOrderNumber(order.order_number) || `Lab #${oid}`;
      nodes.push({
        id: `${p}-cmx-lab-result-${oid}`,
        label: `Hasil Lab - ${label}`,
        icon: <FlaskConical className="h-4 w-4" />,
        category: 'E. Penunjang',
        fetchBlob: () =>
          printApi.blob.laboratoryResult(oid, {
            rmDuplicateId,
            casemixEklaimId: detail.id,
            sigType: DOCUMENT_TYPES.RM_DUP_LAB_RESULT,
            sigId: oid,
          }),
        available: !!rmDuplicateId,
        documentType: DOCUMENT_TYPES.RM_DUP_LAB_RESULT,
        documentId: oid,
        signerHint: 'Petugas Laboratorium',
      });
    }
  } else {
    for (const order of labRMOrders) {
      const oid = order.id!;
      const label = cleanDisplayOrderNumber(order.order_number) || `Lab #${oid}`;
      nodes.push({
        id: `${p}-lab-result-${oid}`,
        label: `Hasil Lab - ${label}`,
        icon: <FlaskConical className="h-4 w-4" />,
        category: 'E. Penunjang',
        fetchBlob: () => printApi.blob.rmDuplicateLabResult(oid),
        available: !!rmDuplicateId,
        documentType: DOCUMENT_TYPES.RM_DUP_LAB_RESULT,
        documentId: oid,
        signerHint: 'Petugas Laboratorium',
      });
    }
  }

  if (casemixRadOrders.length > 0) {
    for (const order of casemixRadOrders) {
      const oid = order.id;
      const label = cleanDisplayOrderNumber(order.order_number) || `Radiologi #${oid}`;
      nodes.push({
        id: `${p}-cmx-radiology-result-${oid}`,
        label: `Hasil Radiologi - ${label}`,
        icon: <FileText className="h-4 w-4" />,
        category: 'E. Penunjang',
        fetchBlob: () =>
          printApi.blob.radiologyResult(oid, {
            rmDuplicateId,
            casemixEklaimId: detail.id,
            sigType: DOCUMENT_TYPES.RM_DUP_RADIOLOGY_RESULT,
            sigId: oid,
          }),
        available: !!rmDuplicateId,
        documentType: DOCUMENT_TYPES.RM_DUP_RADIOLOGY_RESULT,
        documentId: oid,
        signerHint: 'Dokter Radiologi',
      });
    }
  } else {
    for (const order of radRMOrders) {
      const oid = order.id!;
      const label = cleanDisplayOrderNumber(order.order_number) || `Radiologi #${oid}`;
      nodes.push({
        id: `${p}-radiology-result-${oid}`,
        label: `Hasil Radiologi - ${label}`,
        icon: <FileText className="h-4 w-4" />,
        category: 'E. Penunjang',
        fetchBlob: () => printApi.blob.rmDuplicateRadiologyResult(oid),
        available: !!rmDuplicateId,
        documentType: DOCUMENT_TYPES.RM_DUP_RADIOLOGY_RESULT,
        documentId: oid,
        signerHint: 'Dokter Radiologi',
      });
    }
  }

  if (casemixSurgeryOrders.length > 0) {
    for (const order of casemixSurgeryOrders) {
      const oid = order.id;
      const label = cleanDisplayOrderNumber(order.order_number) || `Operasi #${oid}`;
      nodes.push({
        id: `${p}-cmx-surgery-note-${oid}`,
        label: `Catatan Operasi - ${label}`,
        icon: <Scissors className="h-4 w-4" />,
        category: 'E. Penunjang',
        fetchBlob: () =>
          printApi.blob.procedureOrderResult(oid, {
            rmDuplicateId,
            casemixEklaimId: detail.id,
            sigType: DOCUMENT_TYPES.RM_DUP_SURGERY_REPORT,
            sigId: oid,
          }),
        available: !!rmDuplicateId,
        documentType: DOCUMENT_TYPES.RM_DUP_SURGERY_REPORT,
        documentId: oid,
        signerHint: 'Dokter Operator',
      });
    }
  } else {
    for (const order of surgeryRMOrders) {
      const oid = order.id!;
      const label = cleanDisplayOrderNumber(order.order_number) || `Operasi #${oid}`;
      nodes.push({
        id: `${p}-surgery-note-${oid}`,
        label: `Catatan Operasi - ${label}`,
        icon: <Scissors className="h-4 w-4" />,
        category: 'E. Penunjang',
        fetchBlob: () => printApi.blob.rmDuplicateProcedureResult(oid),
        available: !!rmDuplicateId,
        documentType: DOCUMENT_TYPES.RM_DUP_SURGERY_REPORT,
        documentId: oid,
        signerHint: 'Dokter Operator',
      });
    }
  }

  // === F. Konsultasi ===
  if (casemixConsultationOrders.length > 0) {
    for (const order of casemixConsultationOrders) {
      const oid = order.id;
      const label = cleanDisplayOrderNumber(order.order_number) || `Konsultasi #${oid}`;
      nodes.push({
        id: `${p}-cmx-consultation-${oid}`,
        label: `Hasil Konsultasi - ${label}`,
        icon: <FileText className="h-4 w-4" />,
        category: 'F. Konsultasi',
        fetchBlob: () =>
          printApi.blob.procedureOrderResult(oid, {
            rmDuplicateId,
            casemixEklaimId: detail.id,
            sigType: DOCUMENT_TYPES.RM_DUP_CONSULTATION,
            sigId: oid,
          }),
        available: !!rmDuplicateId,
        documentType: DOCUMENT_TYPES.RM_DUP_CONSULTATION,
        documentId: oid,
        signerHint: 'Dokter Konsultan',
      });
    }
  } else {
    for (const order of consultationRMOrders) {
      const oid = order.id!;
      const label = cleanDisplayOrderNumber(order.order_number) || `Konsultasi #${oid}`;
      nodes.push({
        id: `${p}-consultation-${oid}`,
        label: `Hasil Konsultasi - ${label}`,
        icon: <FileText className="h-4 w-4" />,
        category: 'F. Konsultasi',
        fetchBlob: () => printApi.blob.rmDuplicateProcedureResult(oid),
        available: !!rmDuplicateId,
        documentType: DOCUMENT_TYPES.RM_DUP_CONSULTATION,
        documentId: oid,
        signerHint: 'Dokter Konsultan',
      });
    }
  }

  // === G. Farmasi ===
  if (activeMedOrders.length > 0) {
    for (const order of activeMedOrders) {
      const oid = order.id;
      const label = cleanDisplayOrderNumber(order.order_number) || `Resep #${oid}`;
      nodes.push({
        id: `${p}-cmx-prescription-${oid}`,
        label: `Resep Obat - ${label}`,
        icon: <Pill className="h-4 w-4" />,
        category: 'G. Farmasi',
        fetchBlob: () =>
          printApi.blob.prescription(oid, {
            rmDuplicateId,
            casemixEklaimId: detail.id,
            sigType: DOCUMENT_TYPES.RM_DUP_PRESCRIPTION,
            sigId: oid,
          }),
        available: !!rmDuplicateId,
        documentType: DOCUMENT_TYPES.RM_DUP_PRESCRIPTION,
        documentId: oid,
        signerHint: 'DPJP / Apoteker',
      });
    }
  } else {
    const medicineOrders = detail.rm_duplicate?.orders?.filter((o) => o.order_type === 'pharmacy') ?? [];
    for (const order of medicineOrders) {
      const oid = order.id!;
      const label = cleanDisplayOrderNumber(order.order_number) || `Resep #${oid}`;
      nodes.push({
        id: `${p}-prescription-${oid}`,
        label: `Resep Obat - ${label}`,
        icon: <Pill className="h-4 w-4" />,
        category: 'G. Farmasi',
        fetchBlob: () => printApi.blob.rmDuplicatePrescription(oid),
        available: !!rmDuplicateId,
        documentType: DOCUMENT_TYPES.RM_DUP_PRESCRIPTION,
        documentId: oid,
        signerHint: 'DPJP / Apoteker',
      });
    }
  }

  // === H. Billing / Kwitansi ===
  const rmBilling = detail.rm_duplicate?.billing;
  if (rmDuplicateId && rmBilling) {
    nodes.push({
      id: `${p}-billing-${rmBilling.id}`,
      label: 'Kwitansi / Rincian Biaya',
      icon: <CreditCard className="h-4 w-4" />,
      category: 'H. Billing',
      fetchBlob: () => printApi.blob.rmDuplicateBilling(rmDuplicateId),
      available: (rmBilling.items?.length ?? 0) > 0,
      documentType: DOCUMENT_TYPES.RM_DUP_BILLING,
      documentId: rmDuplicateId,
      signerHint: 'Petugas Kasir',
    });
  }

  // Hanya tampilkan daftar cetakan yang benar-benar tersedia.
  return nodes.filter((node) => node.available);
}

// ===== Signature status type =====
interface SignatureStatus {
  is_signed: boolean;
  signer_name?: string;
  signed_at?: string;
  signed_slots?: Record<string, boolean>;
  required_signatures?: number;
  signed_signatures?: number;
  is_fully_signed?: boolean;
}

// ===== Category tree node =====
function CategoryNode({
  category,
  nodes,
  selectedIds,
  onToggle,
  onSelectAll,
  signatureStatuses,
  onSign,
  nodePreviewLoading,
  nodeDownloadLoading,
  onPreview,
  onDownload,
}: {
  category: string;
  nodes: CetakanNode[];
  selectedIds: Set<string>;
  onToggle: (id: string) => void;
  onSelectAll: (ids: string[], select: boolean) => void;
  signatureStatuses: Map<string, SignatureStatus>;
  onSign: (node: CetakanNode, ctx?: SignContext) => void;
  nodePreviewLoading: string | null;
  nodeDownloadLoading: string | null;
  onPreview: (node: CetakanNode) => void;
  onDownload: (node: CetakanNode) => void;
}) {
  const [open, setOpen] = useState(true);
  const availableNodes = nodes.filter((n) => n.available);
  const allSelected = availableNodes.length > 0 && availableNodes.every((n) => selectedIds.has(n.id));
  const someSelected = availableNodes.some((n) => selectedIds.has(n.id));

  return (
    <div className="overflow-hidden rounded-[6px] border border-[var(--line)] bg-[var(--canvas)]">
      <div
        role="button"
        tabIndex={0}
        onClick={() => setOpen(!open)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setOpen(!open);
          }
        }}
        className="flex w-full cursor-pointer select-none items-center gap-2.5 bg-[var(--subtle)] px-3.5 py-2.5 text-left transition-colors hover:bg-[var(--rail)]/60"
      >
        {open ? (
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--ink-3)]" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[var(--ink-3)]" />
        )}
        <Checkbox
          checked={allSelected ? true : someSelected ? 'indeterminate' : false}
          onCheckedChange={(checked) => {
            const ids = availableNodes.map((n) => n.id);
            onSelectAll(ids, !!checked);
          }}
          onClick={(e) => e.stopPropagation()}
          className="shrink-0"
        />
        <span className="flex-1 text-[11px] font-bold uppercase tracking-wider text-[var(--ink)]">
          {category}
        </span>
        <span
          className={cn(
            'rounded-[4px] border px-1.5 py-0.5 font-mono text-[10.5px] font-medium',
            allSelected
              ? 'border-[var(--wa)]/30 bg-[var(--wa-tint)] text-[var(--wa)]'
              : 'border-[var(--line)] bg-[var(--canvas)] text-[var(--ink-3)]'
          )}
        >
          {availableNodes.filter((n) => selectedIds.has(n.id)).length}/{availableNodes.length}
        </span>
      </div>
      {open && (
        <div className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
          {nodes.map((node) => {
            const sigKey = `${node.documentType}:${node.documentId}`;
            const sigStatus = signatureStatuses.get(sigKey);
            const leftSigned = !!sigStatus?.signed_slots?.left;
            const rightSigned = !!sigStatus?.signed_slots?.right;
            const required = sigStatus?.required_signatures || 2;
            const signedCount = sigStatus?.signed_signatures || 0;

            const isLoading = nodePreviewLoading === node.id;
            const isDownloading = nodeDownloadLoading === node.id;
            const isSelected = selectedIds.has(node.id);

            return (
              <div
                key={node.id}
                onClick={() => {
                  if (node.available) onToggle(node.id);
                }}
                className={cn(
                  'flex flex-wrap sm:flex-nowrap items-center gap-2.5 px-3.5 py-2.5 pl-9 text-sm transition-colors',
                  node.available ? 'hover:bg-muted/25 cursor-pointer' : 'opacity-40 cursor-not-allowed',
                  isSelected && 'bg-primary/[0.04]',
                )}
              >
                <Checkbox
                  checked={isSelected}
                  onCheckedChange={() => onToggle(node.id)}
                  onClick={(e) => e.stopPropagation()}
                  disabled={!node.available}
                  className="shrink-0"
                />
                <span className={cn('shrink-0', isSelected ? 'text-primary' : 'text-muted-foreground')}>
                  {node.icon}
                </span>
                <span className={cn('flex-1 min-w-[160px] truncate text-xs sm:text-sm', isSelected && 'font-medium')}>
                  {node.label}
                </span>

                {/* Signature & Action controls */}
                {node.available && (
                  <div
                    className="flex items-center gap-1.5 shrink-0 ml-auto"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {rightSigned ? (
                      <Badge
                        variant="default"
                        className="cursor-pointer bg-emerald-600 text-[10px] h-6 px-2 hover:bg-emerald-700"
                        onClick={() =>
                          onSign(node, {
                            signerHint: 'Ganti penandatangan TTD kanan (kolom 1)',
                            signatureSlot: 'right',
                            requiredSignatures: Math.max(1, signedCount || required),
                          })
                        }
                      >
                        Kanan OK
                      </Badge>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-6 px-2 text-[10px] gap-1 text-muted-foreground hover:text-foreground"
                        onClick={() =>
                          onSign(node, {
                            signerHint: 'Pilih penandatangan untuk TTD kanan (kolom 1)',
                            signatureSlot: 'right',
                            requiredSignatures: 1,
                          })
                        }
                      >
                        <PenLine className="h-3 w-3" />
                        TTD Kanan (1)
                      </Button>
                    )}

                    {leftSigned ? (
                      <Badge
                        variant="default"
                        className="cursor-pointer bg-emerald-600 text-[10px] h-6 px-2 hover:bg-emerald-700"
                        onClick={() =>
                          onSign(node, {
                            signerHint: 'Ganti penandatangan TTD kiri (kolom 2)',
                            signatureSlot: 'left',
                            requiredSignatures: Math.max(1, signedCount || required),
                          })
                        }
                      >
                        Kiri OK
                      </Badge>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-6 px-2 text-[10px] gap-1 text-muted-foreground hover:text-foreground"
                        onClick={() =>
                          onSign(node, {
                            signerHint: 'Pilih penandatangan untuk TTD kiri (kolom 2)',
                            signatureSlot: 'left',
                            requiredSignatures: 1,
                          })
                        }
                      >
                        <PenLine className="h-3 w-3" />
                        TTD Kiri (2)
                      </Button>
                    )}

                    <div className="mx-0.5 h-4 w-px bg-[var(--line)]" />

                    <SimpleTooltip content="Preview dokumen">
                      <Button
                        variant="outline"
                        size="icon"
                        className="h-7 w-7 shrink-0 rounded-[5px] border-[var(--line-strong)] bg-[var(--canvas)] text-[var(--ink-2)] hover:text-[var(--ink)]"
                        disabled={isLoading}
                        onClick={() => onPreview(node)}
                      >
                        {isLoading ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" />
                        )}
                      </Button>
                    </SimpleTooltip>

                    <SimpleTooltip content="Download dokumen">
                      <Button
                        variant="outline"
                        size="icon"
                        className="h-7 w-7 shrink-0 rounded-[5px] border-[var(--line-strong)] bg-[var(--canvas)] text-[var(--ink-2)] hover:text-[var(--ink)]"
                        disabled={isDownloading}
                        onClick={() => onDownload(node)}
                      >
                        {isDownloading ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Download className="h-3.5 w-3.5" />
                        )}
                      </Button>
                    </SimpleTooltip>
                  </div>
                )}
                {!node.available && (
                  <Badge variant="outline" className="text-[10px] text-muted-foreground">
                    Tidak tersedia
                  </Badge>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ===== Main Component =====
export default function CetakanTab({ detail, originalRM, hideTitle = false }: CetakanTabProps) {
  const { toast } = useToast();
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [orderedIds, setOrderedIds] = useState<string[]>([]);
  const [merging, setMerging] = useState(false);
  const [mergeProgress, setMergeProgress] = useState<{ current: number; total: number } | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewLabel, setPreviewLabel] = useState<string>('');
  const [previewBlob, setPreviewBlob] = useState<Blob | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [missingPdfLabel, setMissingPdfLabel] = useState<string | null>(null);

  // Per-node preview loading state (node.id currently loading)
  const [nodePreviewLoading, setNodePreviewLoading] = useState<string | null>(null);
  const [nodeDownloadLoading, setNodeDownloadLoading] = useState<string | null>(null);

  // Signature state
  const [signatureStatuses, setSignatureStatuses] = useState<Map<string, SignatureStatus>>(new Map());
  const [signDialogOpen, setSignDialogOpen] = useState(false);
  const [signTarget, setSignTarget] = useState<CetakanNode | null>(null);
  const [signContext, setSignContext] = useState<SignContext | null>(null);
  const [availableDocKeys, setAvailableDocKeys] = useState<Set<string>>(new Set());
  const [availableDocsLoaded, setAvailableDocsLoaded] = useState(false);
  const [casemixProcOrders, setCasemixProcOrders] = useState<CasemixLiveOrder[]>([]);
  const [casemixMedOrders, setCasemixMedOrders] = useState<CasemixLiveOrder[]>([]);

  // Track currently previewed node for auto-refresh after signing
  const previewNodeRef = useRef<CetakanNode | null>(null);

  const allNodes = useMemo(
    () => buildCetakanNodes(detail, originalRM, casemixProcOrders, casemixMedOrders),
    [detail, originalRM, casemixProcOrders, casemixMedOrders],
  );
  const hasRMDuplicate = !!detail.rm_duplicate?.id;
  const isListDisabled = !hasRMDuplicate;

  useEffect(() => {
    let active = true;
    const loadCasemixOrders = async () => {
      if (!hasRMDuplicate || !detail.visit_id || !detail.id) {
        if (active) {
          setCasemixProcOrders([]);
          setCasemixMedOrders([]);
        }
        return;
      }
      const scopeParams = {
        source_visit_id: detail.visit_id,
        is_casemix: true,
        casemix_eklaim_id: detail.id,
      };
      try {
        const [procRes, medRes] = await Promise.all([
          api.get('/procedure-orders', { params: scopeParams }).catch(() => ({ data: [] })),
          api.get('/medicine-orders', { params: scopeParams }).catch(() => ({ data: [] })),
        ]);
        if (!active) return;
        const procRaw = Array.isArray(procRes.data?.data) ? procRes.data.data : Array.isArray(procRes.data) ? procRes.data : [];
        const medRaw = Array.isArray(medRes.data?.data) ? medRes.data.data : Array.isArray(medRes.data) ? medRes.data : [];
        setCasemixProcOrders(procRaw);
        setCasemixMedOrders(medRaw);
      } catch {
        if (active) {
          setCasemixProcOrders([]);
          setCasemixMedOrders([]);
        }
      }
    };
    void loadCasemixOrders();
    return () => {
      active = false;
    };
  }, [detail.id, detail.visit_id, detail.rm_duplicate?.id, detail.updated_at, hasRMDuplicate]);
  const effectiveNodes = useMemo(() => {
    if (!availableDocsLoaded) return allNodes;
    return allNodes.filter((node) => !node.availabilityKey || availableDocKeys.has(node.availabilityKey));
  }, [allNodes, availableDocKeys, availableDocsLoaded]);

  useEffect(() => {
    const validIds = new Set(effectiveNodes.map((n) => n.id));
    setSelectedIds((prev) => {
      const next = new Set<string>();
      prev.forEach((id) => {
        if (validIds.has(id)) next.add(id);
      });
      return next;
    });
    setOrderedIds((prev) => prev.filter((id) => validIds.has(id)));
  }, [effectiveNodes]);

  useEffect(() => {
    let active = true;
    const loadAvailableDocs = async () => {
      if (!hasRMDuplicate) {
        if (active) {
          setAvailableDocKeys(new Set());
          setAvailableDocsLoaded(false);
        }
        return;
      }
      try {
        const docs = await fetchAvailableDocs(detail.visit_id, detail.rm_duplicate?.id);
        if (active) {
          setAvailableDocKeys(new Set(docs));
          setAvailableDocsLoaded(true);
        }
      } catch {
        if (active) {
          setAvailableDocKeys(new Set());
          setAvailableDocsLoaded(false);
        }
      }
    };
    loadAvailableDocs();
    return () => {
      active = false;
    };
  }, [detail.visit_id, detail.rm_duplicate?.id, hasRMDuplicate]);

  // Batch load signature statuses
  const loadSignatureStatuses = useCallback(async () => {
    const availableNodes = effectiveNodes.filter((n) => n.available && n.documentType && n.documentId);
    if (availableNodes.length === 0) return;

    const documents = availableNodes.map((n) => ({
      document_type: n.documentType,
      document_id: n.documentId,
    }));

    try {
      const res = await signatureApi.batchSignatureStatus(documents);
      const statuses = res.data?.statuses;
      if (statuses) {
        setSignatureStatuses(new Map(Object.entries(statuses)));
      }
    } catch {
      // silent fail
    }
  }, [effectiveNodes]);

  useEffect(() => {
    loadSignatureStatuses();
  }, [loadSignatureStatuses]);

  const handleOpenSignDialog = useCallback((node: CetakanNode, ctx?: SignContext) => {
    setSignTarget(node);
    setSignContext(ctx || null);
    setSignDialogOpen(true);
  }, []);

  // Helper: show blob in preview area
  const showPreview = useCallback((blob: Blob, label: string) => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    const url = URL.createObjectURL(blob);
    setPreviewUrl(url);
    setPreviewLabel(label);
    setPreviewBlob(blob);
  }, [previewUrl]);

  const closePreview = useCallback(() => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setPreviewLabel('');
    setPreviewBlob(null);
    previewNodeRef.current = null;
  }, [previewUrl]);

  const handleSignSuccess = useCallback(() => {
    loadSignatureStatuses();
    // Auto-refresh preview if the signed document is currently being previewed
    if (signTarget && previewNodeRef.current && signTarget.id === previewNodeRef.current.id) {
      const node = previewNodeRef.current;
      // Re-fetch the PDF after a short delay to get the newly cached (signed) version
      setTimeout(async () => {
        try {
          const blob = await node.fetchBlob();
          if (previewNodeRef.current?.id === node.id) {
            showPreview(blob, node.label);
          }
        } catch {
          // silent — user can manually re-click preview
        }
      }, 300);
    }
  }, [loadSignatureStatuses, signTarget, showPreview]);

  // Group by category preserving order
  const categories = useMemo(() => {
    const map = new Map<string, CetakanNode[]>();
    for (const node of effectiveNodes) {
      if (!map.has(node.category)) map.set(node.category, []);
      map.get(node.category)!.push(node);
    }
    return Array.from(map.entries());
  }, [effectiveNodes]);

  // Node map for quick lookup
  const nodeMap = useMemo(() => {
    const m = new Map<string, CetakanNode>();
    for (const n of effectiveNodes) m.set(n.id, n);
    return m;
  }, [effectiveNodes]);

  const handleToggle = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
    setOrderedIds((prev) => {
      if (prev.includes(id)) {
        return prev.filter((x) => x !== id);
      }
      return [...prev, id];
    });
  }, []);

  const handleSelectAll = useCallback((ids: string[], select: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (select) {
        ids.forEach((id) => next.add(id));
      } else {
        ids.forEach((id) => next.delete(id));
      }
      return next;
    });
    setOrderedIds((prev) => {
      if (select) {
        const existing = new Set(prev);
        return [...prev, ...ids.filter((id) => !existing.has(id))];
      }
      return prev.filter((x) => !ids.includes(x));
    });
  }, []);

  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  const handleSelectAllAvailable = useCallback(() => {
    const allIds = effectiveNodes.filter((n) => n.available).map((n) => n.id);
    setSelectedIds(new Set(allIds));
    setOrderedIds((prev) => {
      const existing = new Set(prev.filter((id) => allIds.includes(id)));
      return [...prev.filter((id) => allIds.includes(id)), ...allIds.filter((id) => !existing.has(id))];
    });
  }, [effectiveNodes]);

  const handleDeselectAll = useCallback(() => {
    setSelectedIds(new Set());
    setOrderedIds([]);
  }, []);

  const handleReorderDrop = useCallback((sourceId: string, targetId: string) => {
    if (!sourceId || !targetId || sourceId === targetId) return;
    setOrderedIds((prev) => {
      const fromIndex = prev.indexOf(sourceId);
      const toIndex = prev.indexOf(targetId);
      if (fromIndex < 0 || toIndex < 0) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
  }, []);

  const handleMoveUp = useCallback((id: string) => {
    setOrderedIds((prev) => {
      const idx = prev.indexOf(id);
      if (idx <= 0) return prev;
      const next = [...prev];
      [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
      return next;
    });
  }, []);

  const handleMoveDown = useCallback((id: string) => {
    setOrderedIds((prev) => {
      const idx = prev.indexOf(id);
      if (idx < 0 || idx >= prev.length - 1) return prev;
      const next = [...prev];
      [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
      return next;
    });
  }, []);

  const handleRemove = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
    setOrderedIds((prev) => prev.filter((x) => x !== id));
  }, []);

  // Preview single PDF (used by both tree Eye button and right panel)
  const handlePreview = useCallback(async (node: CetakanNode) => {
    if (!hasRMDuplicate) {
      setMissingPdfLabel(node.label);
      return;
    }

    previewNodeRef.current = node;
    setNodePreviewLoading(node.id);
    setLoadingPreview(true);
    closePreview();
    try {
      const blob = await node.fetchBlob();
      if (!blob || blob.size === 0) {
        setMissingPdfLabel(node.label);
        return;
      }
      showPreview(blob, node.label);
    } catch (err: any) {
      const status = err?.response?.status;
      if (status === 400 || status === 404 || status === 422) {
        setMissingPdfLabel(node.label);
      } else {
        toast({ variant: 'destructive', title: 'Gagal', description: `Tidak dapat memuat PDF: ${node.label}` });
      }
    } finally {
      setLoadingPreview(false);
      setNodePreviewLoading(null);
    }
  }, [hasRMDuplicate, toast, closePreview, showPreview]);

  const handleDownloadNode = useCallback(async (node: CetakanNode) => {
    setNodeDownloadLoading(node.id);
    try {
      const blob = await node.fetchBlob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${node.label.replace(/[^\w\s-]/g, '').replace(/\s+/g, '_')}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      toast({ variant: 'success', title: 'Download dimulai!', description: node.label });
    } catch {
      toast({ variant: 'destructive', title: 'Gagal', description: `Tidak dapat download PDF: ${node.label}` });
    } finally {
      setNodeDownloadLoading(null);
    }
  }, [toast]);

  // Merge selected → show in preview
  const handleMerge = useCallback(async () => {
    const items: MergeItem[] = orderedIds
      .filter((id) => selectedIds.has(id) && nodeMap.has(id))
      .map((id) => {
        const node = nodeMap.get(id)!;
        return { label: node.label, fetchBlob: node.fetchBlob };
      });

    if (items.length === 0) {
      toast({ variant: 'destructive', title: 'Error', description: 'Pilih minimal 1 cetakan untuk di-merge.' });
      return;
    }

    setMerging(true);
    setMergeProgress(null);
    closePreview();
    try {
      const result = await mergePdfs(items, (current, total) => {
        setMergeProgress({ current, total });
      });

      if (result.failedItems.length > 0) {
        toast({
          variant: 'default',
          title: `${result.successCount} berhasil, ${result.failedItems.length} gagal`,
          description: `Gagal: ${result.failedItems.join(', ')}`,
        });
      }

      showPreview(result.blob, `Merge ${result.successCount} dokumen (${result.totalPages} halaman)`);

      toast({
        variant: 'success',
        title: 'Merge Berhasil!',
        description: `${result.totalPages} halaman dari ${result.successCount} dokumen.`,
      });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Gagal merge', description: err?.message || 'Terjadi kesalahan saat merge PDF.' });
    } finally {
      setMerging(false);
      setMergeProgress(null);
    }
  }, [orderedIds, selectedIds, nodeMap, toast, closePreview, showPreview]);

  // Download from current preview blob
  const handleDownloadPreview = useCallback(() => {
    if (!previewBlob) return;
    const url = URL.createObjectURL(previewBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${detail.no_sep || 'Rekam-Medis'}.pdf`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    toast({ variant: 'success', title: 'Download dimulai!' });
  }, [previewBlob, detail, toast]);

  const selectedCount = selectedIds.size;
  const totalAvailableCount = useMemo(
    () => effectiveNodes.filter((n) => n.available).length,
    [effectiveNodes],
  );
  const allAvailableSelected = totalAvailableCount > 0 && selectedCount === totalAvailableCount;

  return (
    <div className="space-y-3">
      {/* Compact Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-[var(--line)] bg-[var(--subtle)] px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          {!hideTitle ? (
            <div>
              <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--ink)]">Cetakan Rekam Medis (PDF)</h3>
              <p className="mt-0.5 text-xs text-[var(--ink-3)]">
                Pilih dokumen, atur TTD, dan urutkan dengan drag &amp; drop untuk digabung menjadi 1 PDF.
              </p>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-xs text-[var(--ink-2)]">
              <FileText className="h-3.5 w-3.5 shrink-0 text-[var(--wa)]" />
              <span>
                Tersedia <strong className="text-[var(--ink)]">{totalAvailableCount}</strong> dokumen siap cetak
              </span>
            </div>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          {totalAvailableCount > 0 && !allAvailableSelected && (
            <Button
              variant="outline"
              size="sm"
              className="h-7 gap-1.5 rounded-[5px] border-[var(--line-strong)] bg-[var(--canvas)] px-2.5 text-xs"
              onClick={handleSelectAllAvailable}
            >
              <CheckSquare className="h-3.5 w-3.5" />
              Pilih Semua ({totalAvailableCount})
            </Button>
          )}
          {selectedCount > 0 && (
            <Button
              variant="outline"
              size="sm"
              className="h-7 gap-1.5 rounded-[5px] border-[var(--line-strong)] bg-[var(--canvas)] px-2.5 text-xs text-[var(--ink-2)] hover:text-[var(--ink)]"
              onClick={handleDeselectAll}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Batal Pilih
            </Button>
          )}
        </div>
      </div>

      {/* Progress bar */}
      {mergeProgress && (
        <div className="space-y-1 rounded-md border bg-muted/20 px-3 py-2">
          <p className="text-xs text-muted-foreground">
            Memproses {mergeProgress.current}/{mergeProgress.total} dokumen...
          </p>
          <Progress value={(mergeProgress.current / mergeProgress.total) * 100} className="h-2" />
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Tree selection */}
        <div className="lg:col-span-7 xl:col-span-8 space-y-2.5">
          {isListDisabled ? (
            <div className="rounded-md border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
              Cetakan belum tersedia karena data rekam medis belum siap.
            </div>
          ) : categories.length === 0 ? (
            <div className="rounded-md border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
              Belum ada dokumen cetakan yang tersedia.
            </div>
          ) : (
            categories.map(([category, nodes]) => (
              <CategoryNode
                key={category}
                category={category}
                nodes={nodes}
                selectedIds={selectedIds}
                onToggle={handleToggle}
                onSelectAll={handleSelectAll}
                signatureStatuses={signatureStatuses}
                onSign={handleOpenSignDialog}
                nodePreviewLoading={nodePreviewLoading}
                nodeDownloadLoading={nodeDownloadLoading}
                onPreview={handlePreview}
                onDownload={handleDownloadNode}
              />
            ))
          )}
        </div>

        {/* Right: Selected order (Drag & Drop) & actions */}
        <div className="space-y-3 lg:sticky lg:top-2 lg:col-span-5 xl:col-span-4">
          <div className="overflow-hidden rounded-[6px] border border-[var(--line)] bg-[var(--canvas)]">
            <div className="flex items-center justify-between border-b border-[var(--line)] bg-[var(--subtle)] px-3.5 py-2.5">
              <div>
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink)]">Urutan Cetakan</h4>
                <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">
                  Tarik (drag &amp; drop) untuk mengatur urutan halaman
                </p>
              </div>
              <span
                className={cn(
                  'shrink-0 rounded-[4px] border px-2 py-0.5 font-mono text-[11px] font-semibold',
                  selectedCount > 0
                    ? 'border-[var(--wa)]/30 bg-[var(--wa-tint)] text-[var(--wa)]'
                    : 'border-[var(--line)] bg-[var(--canvas)] text-[var(--ink-3)]'
                )}
              >
                {selectedCount} dipilih
              </span>
            </div>

            <div className="p-3 space-y-3">
              {orderedIds.length === 0 ? (
                <div className="rounded-[6px] border border-dashed border-[var(--line-strong)] bg-[var(--subtle)]/40 px-4 py-8 text-center">
                  <FileText className="mx-auto mb-1.5 h-6 w-6 text-[var(--ink-3)]/60" />
                  <p className="text-xs text-[var(--ink-3)]">
                    Belum ada dokumen yang dipilih.
                    <br />
                    Centang dokumen di sebelah kiri untuk mulai menyusun urutan PDF.
                  </p>
                </div>
              ) : (
                <div className="max-h-[420px] space-y-1.5 overflow-y-auto pr-0.5">
                  {orderedIds.map((id, idx) => {
                    const node = nodeMap.get(id);
                    if (!node) return null;
                    const isDragging = draggedId === id;
                    const isDragOver = dragOverId === id && draggedId !== id;

                    return (
                      <div
                        key={id}
                        draggable
                        onDragStart={(e) => {
                          setDraggedId(id);
                          e.dataTransfer.effectAllowed = 'move';
                          e.dataTransfer.setData('text/plain', id);
                        }}
                        onDragOver={(e) => {
                          e.preventDefault();
                          e.dataTransfer.dropEffect = 'move';
                          if (dragOverId !== id) setDragOverId(id);
                        }}
                        onDragEnter={(e) => {
                          e.preventDefault();
                          if (dragOverId !== id) setDragOverId(id);
                        }}
                        onDragLeave={() => {
                          if (dragOverId === id) setDragOverId(null);
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          const sourceId = draggedId || e.dataTransfer.getData('text/plain');
                          handleReorderDrop(sourceId, id);
                          setDraggedId(null);
                          setDragOverId(null);
                        }}
                        onDragEnd={() => {
                          setDraggedId(null);
                          setDragOverId(null);
                        }}
                        className={cn(
                          'group flex select-none items-center gap-2 rounded-[5px] border border-[var(--line)] bg-[var(--canvas)] px-2.5 py-1.5 text-xs transition-all',
                          'cursor-grab active:cursor-grabbing hover:border-[var(--line-strong)] hover:bg-[var(--subtle)]/50',
                          isDragging && 'opacity-45 border-dashed border-[var(--wa)]',
                          isDragOver && 'border-[var(--wa)] ring-2 ring-[var(--wa)]/20 bg-[var(--wa-tint)]/40',
                        )}
                      >
                        <GripVertical className="h-3.5 w-3.5 shrink-0 text-[var(--ink-3)] group-hover:text-[var(--ink)]" />
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[4px] bg-[var(--subtle)] font-mono text-[10px] font-semibold text-[var(--ink)]">
                          {idx + 1}
                        </span>
                        <span className="shrink-0 text-[var(--ink-3)]">{node.icon}</span>
                        <SimpleTooltip content={node.label}>
                          <span className="flex-1 truncate font-medium text-[var(--ink)]">
                            {node.label}
                          </span>
                        </SimpleTooltip>
                        <div className="flex shrink-0 items-center gap-1">
                          <SimpleTooltip content="Preview dokumen">
                            <Button
                              variant="outline"
                              size="icon"
                              className="h-6 w-6 rounded-[4px] border-[var(--line-strong)] bg-[var(--canvas)] text-[var(--ink-2)] hover:text-[var(--ink)]"
                              onClick={() => handlePreview(node)}
                            >
                              <Eye className="h-3 w-3" />
                            </Button>
                          </SimpleTooltip>
                          <SimpleTooltip content="Geser naik">
                            <Button
                              variant="outline"
                              size="icon"
                              className="h-6 w-6 rounded-[4px] border-[var(--line-strong)] bg-[var(--canvas)] text-[var(--ink-2)] hover:text-[var(--ink)]"
                              onClick={() => handleMoveUp(id)}
                              disabled={idx === 0}
                            >
                              <ArrowUp className="h-3 w-3" />
                            </Button>
                          </SimpleTooltip>
                          <SimpleTooltip content="Geser turun">
                            <Button
                              variant="outline"
                              size="icon"
                              className="h-6 w-6 rounded-[4px] border-[var(--line-strong)] bg-[var(--canvas)] text-[var(--ink-2)] hover:text-[var(--ink)]"
                              onClick={() => handleMoveDown(id)}
                              disabled={idx === orderedIds.length - 1}
                            >
                              <ArrowDown className="h-3 w-3" />
                            </Button>
                          </SimpleTooltip>
                          <SimpleTooltip content="Hapus dari daftar">
                            <Button
                              variant="outline"
                              size="icon"
                              className="h-6 w-6 rounded-[4px] border-[var(--line-strong)] bg-[var(--canvas)] text-[var(--ink-2)] hover:border-destructive/40 hover:text-destructive"
                              onClick={() => handleRemove(id)}
                            >
                              <X className="h-3 w-3" />
                            </Button>
                          </SimpleTooltip>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <Separator />

              <div className="flex flex-col gap-2">
                <Button
                  variant="brand"
                  size="sm"
                  onClick={handleMerge}
                  disabled={isListDisabled || selectedCount === 0 || merging}
                  className="h-8 w-full gap-1.5 rounded-[5px] text-xs"
                >
                  {merging ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" />
                  )}
                  Preview {selectedCount > 1 ? `& Merge (${selectedCount})` : `(${selectedCount})`}
                </Button>
              </div>
            </div>
          </div>

          {/* Preview area — modal */}
          <Dialog open={!!(previewUrl || loadingPreview)} onOpenChange={(open) => { if (!open) closePreview(); }}>
            <DialogContent className="flex h-[90vh] w-[95vw] max-w-5xl flex-col gap-0 overflow-hidden border-[var(--line)] bg-[var(--canvas)] p-0">
              <DialogHeader className="shrink-0 border-b border-[var(--line)] bg-[var(--subtle)] px-5 py-3">
                <div className="flex items-center justify-between pr-8">
                  <DialogTitle className="truncate pr-4 text-sm font-bold text-[var(--ink)]">
                    {previewLabel || 'Preview PDF'}
                  </DialogTitle>
                  {previewBlob && (
                    <div className="flex shrink-0 items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 gap-1.5 rounded-[5px] border-[var(--line-strong)] bg-[var(--canvas)] text-xs"
                        onClick={() => {
                          if (previewUrl) window.open(previewUrl, '_blank');
                        }}
                      >
                        <FileText className="h-3.5 w-3.5" />
                        Buka Tab
                      </Button>
                      <Button
                        variant="brand"
                        size="sm"
                        className="h-7 gap-1.5 rounded-[5px] text-xs"
                        onClick={handleDownloadPreview}
                      >
                        <Download className="h-3.5 w-3.5" />
                        Download
                      </Button>
                    </div>
                  )}
                </div>
              </DialogHeader>
              <div className="min-h-0 flex-1">
                {loadingPreview ? (
                  <div className="flex h-full flex-col items-center justify-center gap-3">
                    <Loader2 className="h-8 w-8 animate-spin text-[var(--ink-3)]" />
                    <p className="text-xs text-[var(--ink-3)]">Memuat dokumen...</p>
                  </div>
                ) : previewUrl ? (
                  <iframe
                    src={previewUrl}
                    className="h-full w-full border-0"
                    title="PDF Preview"
                  />
                ) : null}
              </div>
            </DialogContent>
          </Dialog>

          <Dialog open={!!missingPdfLabel} onOpenChange={(open) => { if (!open) setMissingPdfLabel(null); }}>
            <DialogContent className="max-w-md gap-0 overflow-hidden border-[var(--line)] bg-[var(--canvas)] p-0">
              <DialogHeader className="border-b border-[var(--line)] bg-[var(--subtle)] px-5 py-4">
                <DialogTitle className="text-sm font-bold text-[var(--ink)]">PDF Belum Tersedia</DialogTitle>
                <DialogDescription className="text-xs text-[var(--ink-3)]">
                  {missingPdfLabel ? `Dokumen "${missingPdfLabel}" belum bisa dipreview karena datanya belum terisi.` : ''}
                </DialogDescription>
              </DialogHeader>
              <div className="flex justify-end bg-[var(--canvas)] px-5 py-3">
                <Button variant="brand" size="sm" className="h-8 rounded-[5px] text-xs" onClick={() => setMissingPdfLabel(null)}>
                  Mengerti
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Sign on behalf dialog */}
      {signTarget && (
        <SignOnBehalfDialog
          open={signDialogOpen}
          onOpenChange={setSignDialogOpen}
          documentType={signTarget.documentType}
          documentId={signTarget.documentId}
          visitId={detail.visit_id}
          signerHint={signContext?.signerHint || signTarget.signerHint}
          signerTypeFilter={signContext?.signerTypeFilter}
          signatureSlot={signContext?.signatureSlot}
          slotLabels={{ right: 'Kolom 1 (Kanan)', left: 'Kolom 2 (Kiri)' }}
          requiredSignatures={signContext?.requiredSignatures}
          documentTitle={signTarget.label}
          visitDoctor={(detail as any).visit?.doctor ? {
            id: (detail as any).visit.doctor.id,
            nama_lengkap: (detail as any).visit.doctor.nama_lengkap,
            spesialisasi: (detail as any).visit.doctor.spesialisasi,
            no_sip: (detail as any).visit.doctor.no_sip,
            no_str: (detail as any).visit.doctor.no_str,
          } : undefined}
          onSuccess={handleSignSuccess}
        />
      )}
    </div>
  );
}
