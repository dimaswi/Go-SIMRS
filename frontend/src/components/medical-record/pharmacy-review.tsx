import { Fragment, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useToast } from "@/hooks/use-toast";
import { usePermission } from "@/hooks/usePermission";
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  FileCheck,
  Loader2,
  ClipboardCheck,
} from "lucide-react";
import { medicineOrdersApi } from "@/lib/api";
import type {
  MedicineOrder,
  MedicineOrderItem,
  PrescriptionReview,
} from "@/lib/api";
import { getPharmacyOrderStatusMeta } from "./pharmacy-status";
import { cn } from "@/lib/utils";

const FOOTER_ACTION_EVENT = "medical-record-footer-action";
const PHARMACY_REVIEW_REQUEST_EVENT = "pharmacy-review-request";
const PHARMACY_FINAL_REVIEW_SAVED_EVENT = "pharmacy-final-review-saved";

interface PharmacyReviewProps {
  visitId: number;
  readOnly?: boolean;
  onInitialReviewSaved?: () => void;
}

type ReviewFormState = {
  patient_identity_check: boolean;
  doctor_name_sign_check: boolean;
  prescription_date_check: boolean;
  medicine_data_check: boolean;
  dose_check: boolean;
  administration_route_check: boolean;
  drug_interaction_check: boolean;
  duplication_check: boolean;
  contraindication_check: boolean;
  allergy_check: boolean;
  final_patient_check: boolean;
  final_medicine_check: boolean;
  final_dose_check: boolean;
  final_time_check: boolean;
  final_route_check: boolean;
  pio_name_check: boolean;
  pio_usage_check: boolean;
  pio_benefit_check: boolean;
  pio_storage_check: boolean;
  pio_other_check: boolean;
};

const createDefaultForm = (): ReviewFormState => ({
  patient_identity_check: false,
  doctor_name_sign_check: false,
  prescription_date_check: false,
  medicine_data_check: false,
  dose_check: false,
  administration_route_check: false,
  drug_interaction_check: false,
  duplication_check: false,
  contraindication_check: false,
  allergy_check: false,
  final_patient_check: false,
  final_medicine_check: false,
  final_dose_check: false,
  final_time_check: false,
  final_route_check: false,
  pio_name_check: false,
  pio_usage_check: false,
  pio_benefit_check: false,
  pio_storage_check: false,
  pio_other_check: false,
});

const formatRupiah = (value: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Number.isFinite(value) ? value : 0);

const getUnitPrice = (item: any): number =>
  Number(item?.unit_price ?? item?.price ?? item?.medicine?.selling_price ?? 0);

const formatReviewTime = (value?: string) => {
  if (!value) return "";
  try {
    return new Date(value).toLocaleString("id-ID", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
};

const formatAturanPakai = (item: MedicineOrderItem): string => {
  const parts = [item.dosage, item.frequency, item.instructions]
    .map((v) => (v || "").trim())
    .filter((v) => v && v !== "-");
  return parts.length > 0 ? parts.join(" • ") : "-";
};

const INITIAL_CHECKLIST_ITEMS: { key: keyof ReviewFormState; label: string }[] = [
  { key: "patient_identity_check", label: "Lengkap Identitas Pasien" },
  { key: "doctor_name_sign_check", label: "Lengkap Nama & Paraf Dokter" },
  { key: "prescription_date_check", label: "Tanggal Resep" },
  { key: "medicine_data_check", label: "Nama Obat, Bentuk & Kekuatan Sediaan" },
  { key: "dose_check", label: "Dosis & Jumlah Obat" },
  { key: "administration_route_check", label: "Cara Pemakaian" },
  { key: "drug_interaction_check", label: "Interaksi Obat" },
  { key: "duplication_check", label: "Duplikasi" },
  { key: "contraindication_check", label: "Kontra Indikasi" },
  { key: "allergy_check", label: "Alergi / Reaksi Obat Tidak Diinginkan" },
];

const FINAL_VERIFICATION_ITEMS: { key: keyof ReviewFormState; label: string }[] = [
  { key: "final_patient_check", label: "Benar Pasien" },
  { key: "final_medicine_check", label: "Benar Obat" },
  { key: "final_dose_check", label: "Benar Dosis" },
  { key: "final_time_check", label: "Benar Waktu Pemberian" },
  { key: "final_route_check", label: "Benar Rute Pemberian" },
];

const PIO_CHECKLIST_ITEMS: { key: keyof ReviewFormState; label: string }[] = [
  { key: "pio_name_check", label: "Nama Obat" },
  { key: "pio_usage_check", label: "Cara Pakai" },
  { key: "pio_benefit_check", label: "Kegunaan" },
  { key: "pio_storage_check", label: "Penyimpanan" },
  { key: "pio_other_check", label: "Lain-lain" },
];

export function PharmacyReview({
  visitId,
  readOnly = false,
  onInitialReviewSaved,
}: PharmacyReviewProps) {
  const { toast } = useToast();
  const { hasPermission } = usePermission();
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [orders, setOrders] = useState<MedicineOrder[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<MedicineOrder | null>(null);
  const [existingReview, setExistingReview] = useState<PrescriptionReview | null>(null);
  const [initialModalOpen, setInitialModalOpen] = useState(false);
  const [finalModalOpen, setFinalModalOpen] = useState(false);
  const [_initialModalLocked, setInitialModalLocked] = useState(false);
  const [pendingFinalReviewToken, setPendingFinalReviewToken] = useState<string | null>(null);
  const [reviewForm, setReviewForm] = useState<ReviewFormState>(createDefaultForm());
  const [expandedRacikanGroups, setExpandedRacikanGroups] = useState<Record<string, boolean>>({});

  const canReview = hasPermission("pharmacy.review");
  const activeItems = selectedOrder?.items?.filter((item) => item.status !== "cancelled") || [];
  const grandTotal = activeItems.reduce(
    (total, item) => total + getUnitPrice(item) * Number(item.quantity || 0),
    0,
  );
  const patient =
    selectedOrder?.source_visit?.registration?.patient || selectedOrder?.registration?.patient;

  const initialReviewCompleted = existingReview?.initial_review_completed || false;
  const finalReviewCompleted = existingReview?.final_review_completed || false;

  const initialLocked =
    readOnly ||
    initialReviewCompleted ||
    selectedOrder?.status === "reviewed" ||
    selectedOrder?.status === "preparing" ||
    selectedOrder?.status === "partial" ||
    selectedOrder?.status === "ready" ||
    selectedOrder?.status === "delivered" ||
    selectedOrder?.status === "completed";

  const finalLocked =
    readOnly || selectedOrder?.status === "delivered" || selectedOrder?.status === "completed";

  const initialCheckedCount = useMemo(
    () => INITIAL_CHECKLIST_ITEMS.filter((i) => reviewForm[i.key]).length,
    [reviewForm],
  );
  const initialChecklistCompleted = initialCheckedCount === INITIAL_CHECKLIST_ITEMS.length;

  const finalCheckedCount = useMemo(
    () => FINAL_VERIFICATION_ITEMS.filter((i) => reviewForm[i.key]).length,
    [reviewForm],
  );
  const finalVerificationCompleted = finalCheckedCount === FINAL_VERIFICATION_ITEMS.length;

  const pioCheckedCount = useMemo(
    () => PIO_CHECKLIST_ITEMS.filter((i) => reviewForm[i.key]).length,
    [reviewForm],
  );
  const pioCompleted = pioCheckedCount > 0;

  useEffect(() => {
    void loadOrders();
  }, [visitId]);

  useEffect(() => {
    const handleRefreshOrders = () => {
      void loadOrders({
        silent: true,
        preferredOrderId: selectedOrder?.id,
      });
    };

    window.addEventListener("refresh-final-visit", handleRefreshOrders);
    window.addEventListener("refresh-print-options", handleRefreshOrders);
    return () => {
      window.removeEventListener("refresh-final-visit", handleRefreshOrders);
      window.removeEventListener("refresh-print-options", handleRefreshOrders);
    };
  }, [visitId, selectedOrder?.id]);

  useEffect(() => {
    if (!selectedOrder) return;
    void loadReview(selectedOrder.id);
  }, [selectedOrder]);

  useEffect(() => {
    const handleFooterAction = (event: Event) => {
      const customEvent = event as CustomEvent<{
        tabId: string;
        action: "save" | "final";
        handled: boolean;
      }>;
      if (customEvent.detail?.tabId !== "prescription-review") return;
      customEvent.detail.handled = true;

      if (!selectedOrder) {
        toast({
          variant: "destructive",
          title: "Error",
          description: "Tidak ada order obat yang dapat ditelaah.",
        });
        return;
      }

      if (!initialReviewCompleted) {
        setInitialModalOpen(true);
        return;
      }

      setFinalModalOpen(true);
    };

    window.addEventListener(FOOTER_ACTION_EVENT, handleFooterAction as EventListener);
    return () => {
      window.removeEventListener(FOOTER_ACTION_EVENT, handleFooterAction as EventListener);
    };
  }, [selectedOrder, toast, initialReviewCompleted]);

  useEffect(() => {
    const handleReviewRequest = (event: Event) => {
      const customEvent = event as CustomEvent<{
        mode?: "initial" | "final";
        lock?: boolean;
        token?: string;
      }>;
      const mode = customEvent.detail?.mode || "initial";
      if (mode === "final" && initialReviewCompleted) {
        setInitialModalLocked(false);
        setPendingFinalReviewToken(customEvent.detail?.token || null);
        setFinalModalOpen(true);
        return;
      }
      setInitialModalLocked(customEvent.detail?.lock === true);
      setPendingFinalReviewToken(null);
      setInitialModalOpen(true);
    };

    window.addEventListener(PHARMACY_REVIEW_REQUEST_EVENT, handleReviewRequest as EventListener);
    return () => {
      window.removeEventListener(
        PHARMACY_REVIEW_REQUEST_EVENT,
        handleReviewRequest as EventListener,
      );
    };
  }, [initialReviewCompleted]);

  const loadOrders = async (options?: { silent?: boolean; preferredOrderId?: number }) => {
    if (!options?.silent) {
      setLoading(true);
    }
    try {
      const res = await medicineOrdersApi.getAll({ pharmacy_visit_id: visitId });
      const data = res.data || [];
      setOrders(data);
      if (data.length === 0) {
        setSelectedOrder(null);
        setExistingReview(null);
        setReviewForm(createDefaultForm());
        return;
      }
      const nextSelectedOrder =
        data.find((order) => order.id === options?.preferredOrderId) || data[0];
      setSelectedOrder(nextSelectedOrder);
    } catch (error) {
      console.error("Error loading orders:", error);
      toast({
        variant: "destructive",
        title: "Error",
        description: "Gagal memuat data order",
      });
    } finally {
      if (!options?.silent) {
        setLoading(false);
      }
    }
  };

  const loadReview = async (orderId: number) => {
    try {
      const res = await medicineOrdersApi.getReview(orderId);
      const review = res.data;
      if (review && review.id) {
        setExistingReview(review);
        setReviewForm({
          patient_identity_check: review.patient_identity_check || false,
          doctor_name_sign_check: review.doctor_name_sign_check || false,
          prescription_date_check: review.prescription_date_check || false,
          medicine_data_check: review.medicine_data_check || false,
          dose_check: review.dose_check || false,
          administration_route_check: review.administration_route_check || false,
          drug_interaction_check: review.drug_interaction_check || false,
          duplication_check: review.duplication_check || false,
          contraindication_check: review.contraindication_check || false,
          allergy_check: review.allergy_check || false,
          final_patient_check: review.final_patient_check || false,
          final_medicine_check: review.final_medicine_check || false,
          final_dose_check: review.final_dose_check || false,
          final_time_check: review.final_time_check || false,
          final_route_check: review.final_route_check || false,
          pio_name_check: review.pio_name_check || false,
          pio_usage_check: review.pio_usage_check || false,
          pio_benefit_check: review.pio_benefit_check || false,
          pio_storage_check: review.pio_storage_check || false,
          pio_other_check: review.pio_other_check || false,
        });
      } else {
        setExistingReview(null);
        setReviewForm(createDefaultForm());
      }
    } catch {
      setExistingReview(null);
      setReviewForm(createDefaultForm());
    }
  };

  const submitReview = async (
    payload: Parameters<typeof medicineOrdersApi.submitReview>[1],
    successDescription: string,
    onCommitted?: () => void,
  ) => {
    if (!selectedOrder || submitting || readOnly || !canReview) return false;

    setSubmitting(true);
    try {
      const orderId = selectedOrder.id;
      await medicineOrdersApi.submitReview(orderId, payload);
      toast({
        title: "Berhasil",
        description: successDescription,
      });
      onCommitted?.();
      void loadOrders({ preferredOrderId: orderId });
      void loadReview(orderId);
      window.dispatchEvent(new CustomEvent("refresh-print-options"));
      window.dispatchEvent(new CustomEvent("refresh-final-visit"));
      return true;
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.response?.data?.error || "Gagal menyimpan telaah resep",
      });
      return false;
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitInitialReview = async () => {
    if (!initialChecklistCompleted) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Semua checklist Telaah Awal wajib dicentang.",
      });
      return;
    }

    const success = await submitReview(
      {
        patient_identity_check: reviewForm.patient_identity_check,
        doctor_name_sign_check: reviewForm.doctor_name_sign_check,
        prescription_date_check: reviewForm.prescription_date_check,
        medicine_data_check: reviewForm.medicine_data_check,
        dose_check: reviewForm.dose_check,
        administration_route_check: reviewForm.administration_route_check,
        drug_interaction_check: reviewForm.drug_interaction_check,
        duplication_check: reviewForm.duplication_check,
        contraindication_check: reviewForm.contraindication_check,
        allergy_check: reviewForm.allergy_check,
        is_approved: true,
      },
      "Telaah Awal berhasil disimpan.",
      () => {
        setInitialModalLocked(false);
        setInitialModalOpen(false);
      },
    );
    if (success) {
      onInitialReviewSaved?.();
    }
  };

  const handleSubmitFinalReview = async () => {
    if (!initialReviewCompleted) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Telaah akhir hanya bisa diisi setelah telaah awal selesai.",
      });
      return;
    }
    if (!finalVerificationCompleted) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Lengkapi semua checklist Verifikasi Akhir.",
      });
      return;
    }
    if (!pioCompleted) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Checklist PIO minimal 1 item wajib dipilih.",
      });
      return;
    }

    const success = await submitReview(
      {
        final_patient_check: reviewForm.final_patient_check,
        final_medicine_check: reviewForm.final_medicine_check,
        final_dose_check: reviewForm.final_dose_check,
        final_time_check: reviewForm.final_time_check,
        final_route_check: reviewForm.final_route_check,
        pio_name_check: reviewForm.pio_name_check,
        pio_usage_check: reviewForm.pio_usage_check,
        pio_benefit_check: reviewForm.pio_benefit_check,
        pio_storage_check: reviewForm.pio_storage_check,
        pio_other_check: reviewForm.pio_other_check,
      },
      "Telaah Akhir berhasil disimpan.",
      () => {
        setPendingFinalReviewToken(null);
        setFinalModalOpen(false);
      },
    );
    if (success) {
      const completedToken = pendingFinalReviewToken;
      const completedOrderId = selectedOrder?.id;
      if (completedToken && completedOrderId) {
        window.setTimeout(() => {
          window.dispatchEvent(
            new CustomEvent(PHARMACY_FINAL_REVIEW_SAVED_EVENT, {
              detail: { token: completedToken, orderId: completedOrderId },
            }),
          );
        }, 220);
      }
    }
  };

  const setAllInitialChecklist = (checked: boolean) => {
    setReviewForm((prev) => ({
      ...prev,
      patient_identity_check: checked,
      doctor_name_sign_check: checked,
      prescription_date_check: checked,
      medicine_data_check: checked,
      dose_check: checked,
      administration_route_check: checked,
      drug_interaction_check: checked,
      duplication_check: checked,
      contraindication_check: checked,
      allergy_check: checked,
    }));
  };

  const setAllFinalChecklist = (checked: boolean) => {
    setReviewForm((prev) => ({
      ...prev,
      final_patient_check: checked,
      final_medicine_check: checked,
      final_dose_check: checked,
      final_time_check: checked,
      final_route_check: checked,
      pio_name_check: checked,
      pio_usage_check: checked,
      pio_benefit_check: checked,
      pio_storage_check: checked,
      pio_other_check: checked,
    }));
  };

  const groupedDisplayRows = useMemo(() => {
    type DisplayEntry =
      | { kind: "single"; key: string; item: MedicineOrderItem }
      | {
          kind: "racikan";
          key: string;
          racikanName: string;
          racikanType: string;
          racikanQty: number;
          racikanUnit: string;
          signa: string;
          notes: string;
          items: MedicineOrderItem[];
          subtotal: number;
        };

    const entries: DisplayEntry[] = [];
    const racikanMap = new Map<string, Extract<DisplayEntry, { kind: "racikan" }>>();

    activeItems.forEach((item, index) => {
      const isRacikan =
        item.item_type === "racikan" ||
        Boolean(item.racikan_group?.trim() || item.racikan_name?.trim());
      if (!isRacikan) {
        entries.push({ kind: "single", key: `single-${item.id || index}`, item });
        return;
      }

      const groupKey =
        item.racikan_group?.trim() || item.racikan_name?.trim() || `racikan-${item.id || index}`;
      const unitPrice = getUnitPrice(item);
      const itemSubtotal = unitPrice * Number(item.quantity || 0);
      const existing = racikanMap.get(groupKey);
      if (existing) {
        existing.items.push(item);
        existing.subtotal += itemSubtotal;
      } else {
        const entry: Extract<DisplayEntry, { kind: "racikan" }> = {
          kind: "racikan",
          key: `racikan-${groupKey}`,
          racikanName: item.racikan_name?.trim() || item.racikan_group?.trim() || "Racikan",
          racikanType: item.racikan_type?.trim() || "",
          racikanQty: item.racikan_qty || item.quantity || 1,
          racikanUnit: item.racikan_unit?.trim() || item.unit || "bungkus",
          signa: item.instructions?.trim() || item.frequency?.trim() || "-",
          notes: item.notes?.trim() || "",
          items: [item],
          subtotal: itemSubtotal,
        };
        racikanMap.set(groupKey, entry);
        entries.push(entry);
      }
    });

    return entries;
  }, [activeItems]);

  const initialReviewerName = existingReview?.initial_review_completed
    ? existingReview.reviewer?.nama_lengkap ||
      existingReview.reviewer?.full_name ||
      existingReview.reviewer?.name ||
      "-"
    : "-";

  const finalReviewerName = existingReview?.final_review_completed
    ? existingReview.final_reviewer?.nama_lengkap ||
      existingReview.final_reviewer?.full_name ||
      existingReview.final_reviewer?.name ||
      existingReview.reviewer?.nama_lengkap ||
      "-"
    : "-";

  const orderStatusMeta = getPharmacyOrderStatusMeta(selectedOrder?.status || "pending");

  const renderMedicineTable = (bordered = false) => (
    <div
      className={cn(
        "overflow-hidden bg-[var(--canvas)]",
        bordered && "rounded-[6px] border border-[var(--line)]",
      )}
    >
      <table className="w-full table-fixed border-collapse text-left text-xs">
        <colgroup>
          <col className="w-[34%]" />
          <col className="w-[26%]" />
          <col className="w-[14%]" />
          <col className="w-[13%]" />
          <col className="w-[13%]" />
        </colgroup>
        <thead>
          <tr className="border-b border-[var(--line)] bg-[var(--subtle)] text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
            <th className="px-3.5 py-2">Obat</th>
            <th className="px-3 py-2">Aturan Pakai</th>
            <th className="px-3 py-2 text-right">Jumlah</th>
            <th className="px-3 py-2 text-right">Harga</th>
            <th className="px-3.5 py-2 text-right">Subtotal</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--line)]">
          {groupedDisplayRows.map((entry) => {
            if (entry.kind === "racikan") {
              const isExpanded = Boolean(expandedRacikanGroups[entry.key]);
              return (
                <Fragment key={entry.key}>
                  <tr
                    className="cursor-pointer transition-colors hover:bg-[var(--subtle)]/50"
                    onClick={() =>
                      setExpandedRacikanGroups((prev) => ({
                        ...prev,
                        [entry.key]: !prev[entry.key],
                      }))
                    }
                  >
                    <td className="px-3.5 py-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="shrink-0 text-[var(--wa)]">
                          {isExpanded ? (
                            <ChevronDown className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5" />
                          )}
                        </span>
                        <span className="truncate font-semibold text-[var(--ink)]" title={entry.racikanName}>
                          {entry.racikanName}
                        </span>
                        <span className="shrink-0 rounded-[4px] border border-[var(--wa)]/25 bg-[var(--wa-tint)] px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase text-[var(--wa)]">
                          {entry.items.length} bahan
                        </span>
                      </div>
                    </td>
                    <td className="truncate px-3 py-2 text-[var(--ink-2)]" title={entry.signa}>
                      {entry.signa}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right font-mono font-medium text-[var(--ink)]">
                      {entry.racikanQty} {entry.racikanUnit}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right font-mono text-[var(--ink-3)]">
                      -
                    </td>
                    <td className="whitespace-nowrap px-3.5 py-2 text-right font-mono font-semibold text-[var(--ink)]">
                      {formatRupiah(entry.subtotal)}
                    </td>
                  </tr>
                  {isExpanded &&
                    entry.items.map((comp, idx) => {
                      const compPrice = getUnitPrice(comp);
                      const compSubtotal = compPrice * Number(comp.quantity || 0);
                      return (
                        <tr
                          key={`${entry.key}-comp-${comp.id || idx}`}
                          className="bg-[var(--subtle)]/45"
                        >
                          <td className="truncate py-1.5 pl-8 pr-3 text-[11px] font-medium text-[var(--ink-2)]">
                            {comp.medicine?.name || "Obat"}
                          </td>
                          <td className="truncate px-3 py-1.5 text-[11px] text-[var(--ink-3)]">
                            {comp.dosage ? `Dosis: ${comp.dosage}` : "-"}
                          </td>
                          <td className="whitespace-nowrap px-3 py-1.5 text-right font-mono text-[11px] text-[var(--ink-2)]">
                            {comp.quantity} {comp.unit}
                          </td>
                          <td className="whitespace-nowrap px-3 py-1.5 text-right font-mono text-[11px] text-[var(--ink-3)]">
                            {formatRupiah(compPrice)}
                          </td>
                          <td className="whitespace-nowrap px-3.5 py-1.5 text-right font-mono text-[11px] text-[var(--ink-2)]">
                            {formatRupiah(compSubtotal)}
                          </td>
                        </tr>
                      );
                    })}
                </Fragment>
              );
            }

            const { item } = entry;
            const unitPrice = getUnitPrice(item);
            const subtotal = unitPrice * Number(item.quantity || 0);
            const aturan = formatAturanPakai(item);
            return (
              <tr key={entry.key} className="transition-colors hover:bg-[var(--subtle)]/45">
                <td
                  className="truncate px-3.5 py-2 font-medium text-[var(--ink)]"
                  title={
                    item.medicine?.generic_name
                      ? `${item.medicine?.name} (${item.medicine.generic_name})`
                      : item.medicine?.name
                  }
                >
                  {item.medicine?.name || "Obat"}
                </td>
                <td className="truncate px-3 py-2 text-[var(--ink-2)]" title={aturan}>
                  {aturan}
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-right font-mono font-medium text-[var(--ink)]">
                  {item.quantity} {item.unit}
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-right font-mono text-[var(--ink-2)]">
                  {formatRupiah(unitPrice)}
                </td>
                <td className="whitespace-nowrap px-3.5 py-2 text-right font-mono font-semibold text-[var(--ink)]">
                  {formatRupiah(subtotal)}
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr className="border-t border-[var(--line)] bg-[var(--subtle)]">
            <td
              colSpan={4}
              className="px-3.5 py-2 text-[10px] font-bold uppercase tracking-wider text-[var(--ink-3)]"
            >
              Grand Total
            </td>
            <td className="whitespace-nowrap px-3.5 py-2 text-right font-mono text-xs font-bold text-[var(--ink)]">
              {formatRupiah(grandTotal)}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );

  const renderOrderMetaBand = () => (
    <div className="border-b border-[var(--line)] bg-[var(--subtle)] px-5 py-3.5">
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2.5">
        <div className="min-w-0">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
            Pasien
          </div>
          <div className="mt-0.5 truncate text-xs font-semibold text-[var(--ink)]">
            {patient?.nama_lengkap || "-"}
          </div>
        </div>
        <div className="min-w-0">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
            No. RM / Order
          </div>
          <div className="mt-0.5 truncate font-mono text-xs text-[var(--ink)]">
            {patient?.no_rm || "-"} • {selectedOrder?.order_number || "-"}
          </div>
        </div>
        <div className="min-w-0">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
            Dokter
          </div>
          <div className="mt-0.5 truncate text-xs font-medium text-[var(--ink)]">
            {selectedOrder?.prescriber?.nama_lengkap || "-"}
          </div>
        </div>
        <div className="min-w-0">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
            Penelaah Awal
          </div>
          <div className="mt-0.5 truncate text-xs font-medium text-[var(--ink)]">
            {initialReviewerName}
          </div>
          {existingReview?.initial_reviewed_at && (
            <div className="font-mono text-[10px] text-[var(--ink-3)]">
              {formatReviewTime(existingReview.initial_reviewed_at)}
            </div>
          )}
        </div>
        <div className="min-w-0 sm:col-span-2">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
            Penelaah Akhir
          </div>
          <div className="mt-0.5 truncate text-xs font-medium text-[var(--ink)]">
            {finalReviewerName}
          </div>
          {existingReview?.final_reviewed_at && (
            <div className="font-mono text-[10px] text-[var(--ink-3)]">
              {formatReviewTime(existingReview.final_reviewed_at)}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  const renderChecklistTiles = (
    items: { key: keyof ReviewFormState; label: string }[],
    disabled: boolean,
  ) => (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
      {items.map((item) => {
        const checked = Boolean(reviewForm[item.key]);
        return (
          <label
            key={item.key}
            className={cn(
              "flex items-center gap-2.5 rounded-[5px] border px-3 py-2 text-xs select-none transition-colors",
              checked
                ? "border-[var(--wa)]/35 bg-[var(--wa-tint)]/45 font-medium text-[var(--ink)]"
                : "border-[var(--line)] bg-[var(--canvas)] text-[var(--ink-2)]",
              disabled ? "cursor-not-allowed opacity-65" : "cursor-pointer hover:border-[var(--wa)]/40",
            )}
          >
            <Checkbox
              checked={checked}
              onCheckedChange={(v) => setReviewForm((p) => ({ ...p, [item.key]: v === true }))}
              disabled={disabled}
              className="rounded-[4px]"
            />
            <span className="leading-snug">{item.label}</span>
          </label>
        );
      })}
    </div>
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-12 text-xs text-[var(--ink-3)]">
        <Loader2 className="h-4 w-4 animate-spin text-[var(--wa)]" />
        <span>Memuat data telaah resep...</span>
      </div>
    );
  }

  if (orders.length === 0) {
    return (
      <div className="py-12 text-center">
        <p className="text-xs font-medium text-[var(--ink-2)]">
          Tidak ada order obat untuk kunjungan ini
        </p>
      </div>
    );
  }

  return (
    <div className="min-w-0 space-y-4">
      {/* Flat Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[var(--line)] pb-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex size-7 shrink-0 items-center justify-center rounded-[5px] bg-[var(--wa-tint)] text-[var(--wa)]">
            <ClipboardCheck className="h-3.5 w-3.5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                Telaah Resep
              </h3>
              <span className="rounded-[4px] bg-[var(--subtle)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--ink-3)]">
                {groupedDisplayRows.length} obat
              </span>
            </div>
            <p className="font-mono text-[11px] text-[var(--ink-3)]">
              {selectedOrder?.order_number || "-"}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {orders.length > 1 && (
            <Select
              value={selectedOrder?.id ? String(selectedOrder.id) : ""}
              onValueChange={(value) => {
                const nextOrder = orders.find((order) => String(order.id) === value);
                if (nextOrder) setSelectedOrder(nextOrder);
              }}
            >
              <SelectTrigger className="h-8 w-[170px] rounded-[5px] bg-[var(--subtle)] font-mono text-xs">
                <SelectValue placeholder="Pilih order" />
              </SelectTrigger>
              <SelectContent>
                {orders.map((order) => (
                  <SelectItem key={order.id} value={String(order.id)} className="font-mono text-xs">
                    {order.order_number}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          <Badge
            variant={orderStatusMeta.variant}
            className={cn(
              "h-6 rounded-[4px] px-2 text-[10px] font-semibold uppercase tracking-wider",
              orderStatusMeta.className,
            )}
          >
            {orderStatusMeta.label}
          </Badge>

          {!initialReviewCompleted ? (
            <Button
              type="button"
              variant="brand"
              size="sm"
              className="h-8 rounded-[5px] px-3 text-xs gap-1.5"
              onClick={() => setInitialModalOpen(true)}
              disabled={readOnly || !canReview}
            >
              <FileCheck className="h-3.5 w-3.5" />
              Mulai Telaah Awal
            </Button>
          ) : (
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 rounded-[5px] px-2.5 text-xs gap-1.5"
                onClick={() => setInitialModalOpen(true)}
              >
                <FileCheck className="h-3.5 w-3.5 text-[var(--wa)]" />
                Telaah Awal
              </Button>
              <Button
                type="button"
                variant={finalReviewCompleted ? "outline" : "brand"}
                size="sm"
                className="h-8 rounded-[5px] px-3 text-xs gap-1.5"
                onClick={() => setFinalModalOpen(true)}
                disabled={!canReview && !finalReviewCompleted}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {finalReviewCompleted ? "Lihat Telaah Akhir" : "Isi Telaah Akhir"}
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Compact 2-Step Review Status Strip (Flat, Zero Dashed Slop) */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div
          className={cn(
            "flex items-center justify-between gap-3 rounded-[6px] border px-3.5 py-2.5",
            initialReviewCompleted
              ? "border-[var(--wa)]/30 bg-[var(--wa-tint)]/35"
              : "border-amber-200 bg-amber-50/60",
          )}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink)]">
                01 · Telaah Awal
              </span>
              <span
                className={cn(
                  "rounded-[4px] px-1.5 py-0.5 font-mono text-[10px] font-semibold",
                  initialReviewCompleted
                    ? "bg-[var(--wa)]/15 text-[var(--wa)]"
                    : "bg-amber-200/60 text-amber-800",
                )}
              >
                {initialReviewCompleted ? "SELESAI" : `${initialCheckedCount}/${INITIAL_CHECKLIST_ITEMS.length}`}
              </span>
            </div>
            <p className="mt-0.5 truncate text-[11px] text-[var(--ink-2)]">
              {initialReviewCompleted
                ? `${initialReviewerName}${existingReview?.initial_reviewed_at ? ` • ${formatReviewTime(existingReview.initial_reviewed_at)}` : ""}`
                : "Wajib diselesaikan sebelum penyiapan & penyerahan obat."}
            </p>
          </div>
          {initialReviewCompleted ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--wa)]" />
          ) : (
            <Clock className="h-4 w-4 shrink-0 text-amber-600" />
          )}
        </div>

        <div
          className={cn(
            "flex items-center justify-between gap-3 rounded-[6px] border px-3.5 py-2.5",
            finalReviewCompleted
              ? "border-[var(--wa)]/30 bg-[var(--wa-tint)]/35"
              : "border-[var(--line)] bg-[var(--subtle)]",
          )}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink)]">
                02 · Telaah Akhir &amp; PIO
              </span>
              <span
                className={cn(
                  "rounded-[4px] px-1.5 py-0.5 font-mono text-[10px] font-semibold",
                  finalReviewCompleted
                    ? "bg-[var(--wa)]/15 text-[var(--wa)]"
                    : "bg-[var(--canvas)] text-[var(--ink-3)] border border-[var(--line)]",
                )}
              >
                {finalReviewCompleted
                  ? "SELESAI"
                  : `${finalCheckedCount}/${FINAL_VERIFICATION_ITEMS.length} • PIO ${pioCheckedCount}`}
              </span>
            </div>
            <p className="mt-0.5 truncate text-[11px] text-[var(--ink-2)]">
              {finalReviewCompleted
                ? `${finalReviewerName}${existingReview?.final_reviewed_at ? ` • ${formatReviewTime(existingReview.final_reviewed_at)}` : ""}`
                : initialReviewCompleted
                  ? "Siap diisi saat proses penyerahan obat."
                  : "Tersedia setelah Telaah Awal selesai."}
            </p>
          </div>
          {finalReviewCompleted ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--wa)]" />
          ) : (
            <Clock className="h-4 w-4 shrink-0 text-[var(--ink-3)]" />
          )}
        </div>
      </div>

      {/* Inline Order Medicines Preview Table (4-sided border) */}
      {renderMedicineTable(true)}

      {/* ==================== DRAWER: TELAAH AWAL ==================== */}
      <Sheet open={initialModalOpen} onOpenChange={setInitialModalOpen}>
        <SheetContent
          side="right"
          className="w-full sm:w-[92vw] sm:max-w-[1120px] p-0 gap-0 flex flex-col border-l border-[var(--line)] bg-[var(--subtle)]"
        >
          <SheetHeader className="shrink-0 border-b border-[var(--line)] bg-[var(--canvas)] px-5 py-3.5 pr-12 text-left space-y-0">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex size-8 shrink-0 items-center justify-center rounded-[6px] border border-[var(--wa)]/15 bg-[var(--wa-tint)] text-[var(--wa)]">
                  <FileCheck className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <SheetTitle className="text-sm font-bold uppercase tracking-tight text-[var(--ink)]">
                    Telaah Awal Resep
                  </SheetTitle>
                  <SheetDescription className="mt-0.5 truncate font-mono text-[11px] text-[var(--ink-3)]">
                    {patient?.nama_lengkap || "-"} • RM {patient?.no_rm || "-"} •{" "}
                    {selectedOrder?.order_number || "-"}
                  </SheetDescription>
                </div>
              </div>
              <Badge
                variant={orderStatusMeta.variant}
                className={cn(
                  "h-6 shrink-0 rounded-[4px] px-2 text-[10px] font-semibold uppercase tracking-wider",
                  orderStatusMeta.className,
                )}
              >
                {orderStatusMeta.label}
              </Badge>
            </div>
          </SheetHeader>

          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] divide-y lg:divide-y-0 lg:divide-x divide-[var(--line)] overflow-hidden">
            {/* Left: Daftar Obat */}
            <div className="min-h-0 flex flex-col overflow-hidden bg-[var(--canvas)]">
              <div className="shrink-0 flex items-center justify-between border-b border-[var(--line)] bg-[var(--subtle)] px-4 py-2.5">
                <span className="border-l-2 border-[var(--wa)] pl-2 text-[11px] font-bold uppercase tracking-wider text-[var(--ink)]">
                  Daftar Obat ({groupedDisplayRows.length})
                </span>
                <span className="font-mono text-[11px] font-semibold text-[var(--ink-2)]">
                  {formatRupiah(grandTotal)}
                </span>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto">{renderMedicineTable(false)}</div>
            </div>

            {/* Right: Identitas & Checklist Telaah Awal */}
            <div className="min-h-0 flex flex-col overflow-y-auto bg-[var(--canvas)]">
              {renderOrderMetaBand()}

              <div className="px-5 py-4 space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 border-l-2 border-[var(--wa)] pl-2.5">
                    <h4 className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink)]">
                      Checklist Telaah Awal
                    </h4>
                    <span className="rounded-[4px] bg-[var(--subtle)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--ink-3)]">
                      {initialCheckedCount}/{INITIAL_CHECKLIST_ITEMS.length}
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 rounded-[5px] px-2.5 text-[11px]"
                    onClick={() => setAllInitialChecklist(!initialChecklistCompleted)}
                    disabled={initialLocked || !canReview}
                  >
                    {initialChecklistCompleted ? "Hapus Semua" : "Checklist Semua"}
                  </Button>
                </div>

                {renderChecklistTiles(INITIAL_CHECKLIST_ITEMS, initialLocked)}
              </div>
            </div>
          </div>

          <div className="shrink-0 flex items-center justify-between gap-2 border-t border-[var(--line)] bg-[var(--canvas)] px-5 py-3">
            <span className="font-mono text-[11px] text-[var(--ink-3)]">
              {initialCheckedCount}/{INITIAL_CHECKLIST_ITEMS.length} item tercentang
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 rounded-[5px] px-4 text-xs"
                onClick={() => setInitialModalOpen(false)}
              >
                Tutup
              </Button>
              <Button
                type="button"
                variant="brand"
                size="sm"
                className="h-8 rounded-[5px] px-4 text-xs gap-1.5"
                onClick={handleSubmitInitialReview}
                disabled={submitting || initialLocked || !canReview}
              >
                {submitting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                )}
                Simpan Telaah Awal
              </Button>
            </div>
          </div>
        </SheetContent>
      </Sheet>

      {/* ==================== DRAWER: TELAAH AKHIR ==================== */}
      <Sheet open={finalModalOpen} onOpenChange={setFinalModalOpen}>
        <SheetContent
          side="right"
          className="w-full sm:w-[92vw] sm:max-w-[1120px] p-0 gap-0 flex flex-col border-l border-[var(--line)] bg-[var(--subtle)]"
        >
          <SheetHeader className="shrink-0 border-b border-[var(--line)] bg-[var(--canvas)] px-5 py-3.5 pr-12 text-left space-y-0">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex size-8 shrink-0 items-center justify-center rounded-[6px] border border-[var(--wa)]/15 bg-[var(--wa-tint)] text-[var(--wa)]">
                  <CheckCircle2 className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <SheetTitle className="text-sm font-bold uppercase tracking-tight text-[var(--ink)]">
                    Telaah Akhir &amp; PIO
                  </SheetTitle>
                  <SheetDescription className="mt-0.5 truncate font-mono text-[11px] text-[var(--ink-3)]">
                    {patient?.nama_lengkap || "-"} • RM {patient?.no_rm || "-"} •{" "}
                    {selectedOrder?.order_number || "-"}
                  </SheetDescription>
                </div>
              </div>
              <Badge
                variant={orderStatusMeta.variant}
                className={cn(
                  "h-6 shrink-0 rounded-[4px] px-2 text-[10px] font-semibold uppercase tracking-wider",
                  orderStatusMeta.className,
                )}
              >
                {orderStatusMeta.label}
              </Badge>
            </div>
          </SheetHeader>

          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] divide-y lg:divide-y-0 lg:divide-x divide-[var(--line)] overflow-hidden">
            {/* Left: Daftar Obat */}
            <div className="min-h-0 flex flex-col overflow-hidden bg-[var(--canvas)]">
              <div className="shrink-0 flex items-center justify-between border-b border-[var(--line)] bg-[var(--subtle)] px-4 py-2.5">
                <span className="border-l-2 border-[var(--wa)] pl-2 text-[11px] font-bold uppercase tracking-wider text-[var(--ink)]">
                  Daftar Obat ({groupedDisplayRows.length})
                </span>
                <span className="font-mono text-[11px] font-semibold text-[var(--ink-2)]">
                  {formatRupiah(grandTotal)}
                </span>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto">{renderMedicineTable(false)}</div>
            </div>

            {/* Right: Identitas, Verifikasi Akhir & PIO */}
            <div className="min-h-0 flex flex-col overflow-y-auto bg-[var(--canvas)]">
              {renderOrderMetaBand()}

              <div className="px-5 py-4 space-y-5">
                {/* 01 · Verifikasi Akhir */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 border-l-2 border-[var(--wa)] pl-2.5">
                      <h4 className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink)]">
                        01 · Verifikasi Akhir
                      </h4>
                      <span className="rounded-[4px] bg-[var(--subtle)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--ink-3)]">
                        {finalCheckedCount}/{FINAL_VERIFICATION_ITEMS.length}
                      </span>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 rounded-[5px] px-2.5 text-[11px]"
                      onClick={() =>
                        setAllFinalChecklist(!(finalVerificationCompleted && pioCompleted))
                      }
                      disabled={finalLocked || !canReview || !initialReviewCompleted}
                    >
                      {finalVerificationCompleted && pioCompleted
                        ? "Hapus Semua"
                        : "Checklist Semua"}
                    </Button>
                  </div>
                  {renderChecklistTiles(
                    FINAL_VERIFICATION_ITEMS,
                    finalLocked || !initialReviewCompleted,
                  )}
                </div>

                {/* 02 · PIO */}
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2 border-l-2 border-[var(--wa)] pl-2.5">
                    <h4 className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink)]">
                      02 · PIO (Pemberian Informasi Obat)
                    </h4>
                    <span className="rounded-[4px] bg-[var(--subtle)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--ink-3)]">
                      {pioCheckedCount}/{PIO_CHECKLIST_ITEMS.length}
                    </span>
                  </div>
                  {renderChecklistTiles(
                    PIO_CHECKLIST_ITEMS,
                    finalLocked || !initialReviewCompleted,
                  )}
                </div>

                {initialReviewCompleted &&
                  (!finalVerificationCompleted || !pioCompleted) &&
                  !finalLocked && (
                    <div className="flex items-center gap-2 rounded-[5px] border border-amber-200 bg-amber-50/75 px-3 py-2 text-xs text-amber-800">
                      <Clock className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        Centang semua Verifikasi Akhir (5/5) dan minimal 1 item PIO untuk menyimpan.
                      </span>
                    </div>
                  )}
              </div>
            </div>
          </div>

          <div className="shrink-0 flex items-center justify-between gap-2 border-t border-[var(--line)] bg-[var(--canvas)] px-5 py-3">
            <span className="font-mono text-[11px] text-[var(--ink-3)]">
              Verifikasi {finalCheckedCount}/{FINAL_VERIFICATION_ITEMS.length} • PIO {pioCheckedCount}/{PIO_CHECKLIST_ITEMS.length}
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 rounded-[5px] px-4 text-xs"
                onClick={() => setFinalModalOpen(false)}
              >
                Tutup
              </Button>
              <Button
                type="button"
                variant="brand"
                size="sm"
                className="h-8 rounded-[5px] px-4 text-xs gap-1.5"
                onClick={handleSubmitFinalReview}
                disabled={submitting || finalLocked || !canReview || !initialReviewCompleted}
              >
                {submitting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                )}
                Simpan Telaah Akhir
              </Button>
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
