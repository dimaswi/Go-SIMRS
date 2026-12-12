import { Fragment, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { usePermission } from "@/hooks/usePermission";
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  FileCheck,
  Loader2,
  Pill,
} from "lucide-react";
import { medicineOrdersApi } from "@/lib/api";
import type {
  MedicineOrder,
  MedicineOrderItem,
  PrescriptionReview,
} from "@/lib/api";
import { getPharmacyOrderStatusMeta } from "./pharmacy-status";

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
  const [expandedRacikanGroups, setExpandedRacikanGroups] = useState<Record<string, boolean>>({});
  const finalLocked =
    readOnly || selectedOrder?.status === "delivered" || selectedOrder?.status === "completed";

  const initialChecklistCompleted = useMemo(
    () =>
      reviewForm.patient_identity_check &&
      reviewForm.doctor_name_sign_check &&
      reviewForm.prescription_date_check &&
      reviewForm.medicine_data_check &&
      reviewForm.dose_check &&
      reviewForm.administration_route_check &&
      reviewForm.drug_interaction_check &&
      reviewForm.duplication_check &&
      reviewForm.contraindication_check &&
      reviewForm.allergy_check,
    [reviewForm],
  );

  const finalVerificationCompleted = useMemo(
    () =>
      reviewForm.final_patient_check &&
      reviewForm.final_medicine_check &&
      reviewForm.final_dose_check &&
      reviewForm.final_time_check &&
      reviewForm.final_route_check,
    [reviewForm],
  );

  const pioCompleted = useMemo(
    () =>
      reviewForm.pio_name_check ||
      reviewForm.pio_usage_check ||
      reviewForm.pio_benefit_check ||
      reviewForm.pio_storage_check ||
      reviewForm.pio_other_check,
    [reviewForm],
  );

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

  const groupedDisplayRows = (() => {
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

      const groupKey = item.racikan_group?.trim() || item.racikan_name?.trim() || `racikan-${item.id || index}`;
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
  })();

  const renderMedicineListPanel = () => (
    <div className="flex h-full min-h-0 flex-col bg-background">
      <div className="flex items-center justify-between gap-2 border-b border-neutral-200 dark:border-neutral-800 px-4 sm:px-5 py-3 shrink-0">
        <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
          List Obat ({groupedDisplayRows.length})
        </div>
        <Badge
          variant={getPharmacyOrderStatusMeta(selectedOrder?.status || "pending").variant}
          className={`rounded-none px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${getPharmacyOrderStatusMeta(selectedOrder?.status || "pending").className}`}
        >
          {getPharmacyOrderStatusMeta(selectedOrder?.status || "pending").label}
        </Badge>
      </div>

      <div className="flex-1 min-h-0 overflow-auto">
        <table className="w-full border-collapse text-xs">
          <thead className="sticky top-0 z-10 bg-neutral-50 dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800 text-[10px] font-semibold uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
            <tr>
              <th className="w-[34%] py-2 px-3 sm:px-4 text-left">Obat</th>
              <th className="w-[26%] py-2 px-3 text-left">Aturan</th>
              <th className="w-[12%] py-2 px-3 text-right">Jumlah</th>
              <th className="w-[14%] py-2 px-3 text-right">Harga</th>
              <th className="w-[14%] py-2 px-3 sm:px-4 text-right">Subtotal</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
            {groupedDisplayRows.map((entry) => {
              if (entry.kind === "racikan") {
                const isExpanded = Boolean(expandedRacikanGroups[entry.key]);
                return (
                  <Fragment key={entry.key}>
                    <tr
                      className="align-top cursor-pointer hover:bg-neutral-50/70 dark:hover:bg-neutral-900/30"
                      onClick={() =>
                        setExpandedRacikanGroups((prev) => ({
                          ...prev,
                          [entry.key]: !prev[entry.key],
                        }))
                      }
                    >
                      <td className="py-2.5 px-3 sm:px-4">
                        <div className="flex items-start gap-1.5">
                          <span className="mt-0.5 text-muted-foreground shrink-0">
                            {isExpanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                          </span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="break-words font-semibold text-foreground">{entry.racikanName}</p>
                              <Badge variant="outline" className="rounded-none text-[10px] h-4 px-1.5">
                                Racikan{entry.racikanType ? ` • ${entry.racikanType}` : ""} ({entry.items.length} bahan)
                              </Badge>
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <p className="break-words text-[11px] font-medium text-foreground">{entry.signa}</p>
                        {entry.notes && (
                          <p className="break-words text-[11px] text-muted-foreground mt-0.5">
                            Catatan: {entry.notes}
                          </p>
                        )}
                      </td>
                      <td className="whitespace-nowrap py-2.5 px-3 text-right font-mono font-medium">
                        {entry.racikanQty} {entry.racikanUnit}
                      </td>
                      <td className="whitespace-nowrap py-2.5 px-3 text-right font-mono text-muted-foreground">
                        -
                      </td>
                      <td className="whitespace-nowrap py-2.5 px-3 sm:px-4 text-right font-mono font-semibold text-foreground">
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
                            className="align-top bg-neutral-50/50 dark:bg-neutral-900/20"
                          >
                            <td className="py-2 pl-8 pr-3 sm:pr-4">
                              <p className="break-words font-medium text-foreground">
                                {comp.medicine?.name || "Obat"}
                              </p>
                              <p className="break-words text-[11px] text-muted-foreground">
                                {comp.medicine?.generic_name || "-"}
                              </p>
                            </td>
                            <td className="py-2 px-3 text-[11px] text-muted-foreground">
                              Dosis: {comp.dosage || "-"}
                            </td>
                            <td className="whitespace-nowrap py-2 px-3 text-right font-mono text-[11px]">
                              {comp.quantity} {comp.unit}
                            </td>
                            <td className="whitespace-nowrap py-2 px-3 text-right font-mono text-[11px]">
                              {formatRupiah(compPrice)}
                            </td>
                            <td className="whitespace-nowrap py-2 px-3 sm:px-4 text-right font-mono text-[11px]">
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
              return (
                <tr key={entry.key} className="align-top hover:bg-neutral-50/70 dark:hover:bg-neutral-900/30">
                  <td className="py-2.5 px-3 sm:px-4">
                    <p className="break-words font-semibold text-foreground">{item.medicine?.name || "Obat"}</p>
                    <p className="break-words text-[11px] text-muted-foreground mt-0.5">
                      {item.medicine?.generic_name || "-"}
                    </p>
                  </td>
                  <td className="py-2.5 px-3">
                    <p className="break-words text-[11px] font-medium text-foreground">
                      {[item.dosage || "-", item.frequency || "-"].join(" • ")}
                    </p>
                    <p className="break-words text-[11px] text-muted-foreground mt-0.5">
                      Instruksi: {item.instructions || "-"}
                    </p>
                    {item.notes && (
                      <p className="break-words text-[11px] text-muted-foreground mt-0.5">
                        Catatan: {item.notes}
                      </p>
                    )}
                  </td>
                  <td className="whitespace-nowrap py-2.5 px-3 text-right font-mono font-medium">
                    {item.quantity} {item.unit}
                  </td>
                  <td className="whitespace-nowrap py-2.5 px-3 text-right font-mono">
                    {formatRupiah(unitPrice)}
                  </td>
                  <td className="whitespace-nowrap py-2.5 px-3 sm:px-4 text-right font-mono font-semibold text-foreground">
                    {formatRupiah(subtotal)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/40 px-4 sm:px-5 py-2.5 flex items-center justify-between shrink-0">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Grand Total
        </span>
        <span className="text-sm font-bold font-mono text-foreground">
          {formatRupiah(grandTotal)}
        </span>
      </div>
    </div>
  );

  const renderOrderMetaGrid = () => (
    <div className="grid grid-cols-2 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800">
      <div className="bg-background px-3 py-2">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Nama Pasien</div>
        <div className="mt-0.5 text-xs font-semibold text-foreground truncate">{patient?.nama_lengkap || "-"}</div>
      </div>
      <div className="bg-background px-3 py-2">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">No. RM</div>
        <div className="mt-0.5 text-xs font-mono font-medium text-foreground">{patient?.no_rm || "-"}</div>
      </div>
      <div className="bg-background px-3 py-2">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Order</div>
        <div className="mt-0.5 text-xs font-mono font-medium text-foreground">{selectedOrder?.order_number || "-"}</div>
      </div>
      <div className="bg-background px-3 py-2">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Dokter</div>
        <div className="mt-0.5 text-xs font-medium text-foreground truncate">{selectedOrder?.prescriber?.nama_lengkap || "-"}</div>
      </div>
      <div className="bg-background px-3 py-2">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Penelaah Awal</div>
        <div className="mt-0.5 text-xs font-medium text-foreground truncate">
          {existingReview?.initial_review_completed
            ? existingReview.reviewer?.nama_lengkap || existingReview.reviewer?.full_name || existingReview.reviewer?.name || "-"
            : "-"}
        </div>
        {existingReview?.initial_reviewed_at && (
          <div className="mt-0.5 text-[10px] font-mono text-muted-foreground">
            {new Date(existingReview.initial_reviewed_at).toLocaleString("id-ID", {
              day: "2-digit",
              month: "2-digit",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            })}
          </div>
        )}
      </div>
      <div className="bg-background px-3 py-2">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Penelaah Akhir</div>
        <div className="mt-0.5 text-xs font-medium text-foreground truncate">
          {existingReview?.final_review_completed
            ? existingReview.final_reviewer?.nama_lengkap ||
              existingReview.final_reviewer?.full_name ||
              existingReview.final_reviewer?.name ||
              existingReview.reviewer?.nama_lengkap ||
              "-"
            : "-"}
        </div>
        {existingReview?.final_reviewed_at && (
          <div className="mt-0.5 text-[10px] font-mono text-muted-foreground">
            {new Date(existingReview.final_reviewed_at).toLocaleString("id-ID", {
              day: "2-digit",
              month: "2-digit",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            })}
          </div>
        )}
      </div>
    </div>
  );

  const initialChecklistItems: { key: keyof ReviewFormState; label: string }[] = [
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

  const finalVerificationItems: { key: keyof ReviewFormState; label: string }[] = [
    { key: "final_patient_check", label: "Benar Pasien" },
    { key: "final_medicine_check", label: "Benar Obat" },
    { key: "final_dose_check", label: "Benar Dosis" },
    { key: "final_time_check", label: "Benar Waktu Pemberian" },
    { key: "final_route_check", label: "Benar Rute Pemberian" },
  ];

  const pioChecklistItems: { key: keyof ReviewFormState; label: string }[] = [
    { key: "pio_name_check", label: "Nama Obat" },
    { key: "pio_usage_check", label: "Cara Pakai" },
    { key: "pio_benefit_check", label: "Kegunaan" },
    { key: "pio_storage_check", label: "Penyimpanan" },
    { key: "pio_other_check", label: "Lain-lain" },
  ];

  const renderChecklistGrid = (
    items: { key: keyof ReviewFormState; label: string }[],
    disabled: boolean
  ) => (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800">
      {items.map((item) => {
        const checked = Boolean(reviewForm[item.key]);
        return (
          <label
            key={item.key}
            className={`bg-background px-3 py-2.5 flex items-start gap-2.5 text-xs select-none transition-colors ${
              disabled ? "opacity-60 cursor-not-allowed" : "cursor-pointer hover:bg-neutral-50/70 dark:hover:bg-neutral-900/40"
            }`}
          >
            <Checkbox
              checked={checked}
              onCheckedChange={(v) => setReviewForm((p) => ({ ...p, [item.key]: v === true }))}
              disabled={disabled}
              className="mt-0.5 rounded-none"
            />
            <span className="leading-snug text-foreground">{item.label}</span>
          </label>
        );
      })}
    </div>
  );

  if (loading) {
    return (
      <div className="p-4">
        <div className="flex items-center justify-center gap-2 py-8">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span className="text-muted-foreground">Memuat data...</span>
        </div>
      </div>
    );
  }

  if (orders.length === 0) {
    return (
      <div className="p-4">
        <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
          <Pill className="mb-4 h-12 w-12 opacity-50" />
          <p>Tidak ada order obat untuk visit ini</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {orders.length > 1 && (
        <div className="border border-border/70 bg-background p-3">
          <div className="grid grid-cols-1 gap-2 md:grid-cols-[120px_minmax(0,1fr)_auto] md:items-center">
            <Label className="text-sm font-semibold">Pilih Order</Label>
            <Select
              value={selectedOrder?.id ? String(selectedOrder.id) : ""}
              onValueChange={(value) => {
                const nextOrder = orders.find((order) => String(order.id) === value);
                if (nextOrder) setSelectedOrder(nextOrder);
              }}
            >
              <SelectTrigger className="h-8">
                <SelectValue placeholder="Pilih order" />
              </SelectTrigger>
              <SelectContent>
                {orders.map((order) => (
                  <SelectItem key={order.id} value={String(order.id)}>
                    {order.order_number} - {getPharmacyOrderStatusMeta(order.status).label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {selectedOrder && (
              <Badge
                variant={getPharmacyOrderStatusMeta(selectedOrder.status).variant}
                className={getPharmacyOrderStatusMeta(selectedOrder.status).className}
              >
                {getPharmacyOrderStatusMeta(selectedOrder.status).label}
              </Badge>
            )}
          </div>
        </div>
      )}

      <div className="border border-dashed border-neutral-300 dark:border-neutral-700 bg-background p-8">
        <div className="mx-auto flex max-w-xl flex-col items-center gap-3 text-center">
          <FileCheck className="h-9 w-9 text-muted-foreground" />
          {!initialReviewCompleted ? (
            <>
              <p className="text-sm font-semibold">Telaah Awal belum diselesaikan</p>
              <p className="text-xs text-muted-foreground">
                Checklist Telaah Awal wajib diselesaikan dahulu sebelum proses farmasi berikutnya.
              </p>
              <Button
                size="sm"
                className="rounded-none h-8 px-4 text-xs font-semibold bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 hover:bg-neutral-800 dark:hover:bg-neutral-200"
                onClick={() => setInitialModalOpen(true)}
                disabled={readOnly || !canReview}
              >
                Buka Modal Telaah Awal
              </Button>
            </>
          ) : (
            <>
              <p className="text-sm font-semibold">
                Telaah Awal selesai{finalReviewCompleted ? " dan Telaah Akhir sudah lengkap" : ""}
              </p>
              <p className="text-xs text-muted-foreground">
                {!finalReviewCompleted
                  ? "Telaah Akhir akan muncul dari tombol footer saat proses penyerahan obat."
                  : "Data telaah sudah lengkap dan siap untuk proses penyerahan obat."}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 text-[11px] text-muted-foreground pt-1">
                <span>
                  Penelaah Awal:{" "}
                  <strong className="text-foreground">
                    {existingReview?.reviewer?.nama_lengkap || existingReview?.reviewer?.full_name || existingReview?.reviewer?.name || "-"}
                  </strong>
                  {existingReview?.initial_reviewed_at
                    ? ` (${new Date(existingReview.initial_reviewed_at).toLocaleString("id-ID", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })})`
                    : ""}
                </span>
                {finalReviewCompleted && (
                  <span>
                    • Penelaah Akhir:{" "}
                    <strong className="text-foreground">
                      {existingReview?.final_reviewer?.nama_lengkap ||
                        existingReview?.final_reviewer?.full_name ||
                        existingReview?.final_reviewer?.name ||
                        existingReview?.reviewer?.nama_lengkap ||
                        "-"}
                    </strong>
                    {existingReview?.final_reviewed_at
                      ? ` (${new Date(existingReview.final_reviewed_at).toLocaleString("id-ID", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })})`
                      : ""}
                  </span>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      <Dialog
        open={initialModalOpen}
        onOpenChange={(open) => {
          setInitialModalOpen(open);
        }}
      >
        <DialogContent
          className="w-[calc(100vw-1rem)] sm:max-w-[96vw] 2xl:max-w-[1400px] max-h-[94vh] rounded-none p-0 gap-0 border-neutral-200 dark:border-neutral-800 overflow-hidden flex flex-col"
        >
          <DialogHeader className="px-4 sm:px-5 py-3.5 border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 shrink-0">
            <div className="flex items-center gap-2.5 pr-6">
              <div className="size-8 bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 flex items-center justify-center shrink-0">
                <FileCheck className="h-4 w-4" />
              </div>
              <div className="text-left min-w-0">
                <DialogTitle className="text-sm font-bold uppercase tracking-tight">
                  Telaah Awal Resep
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                  Lengkapi checklist Telaah Awal sebelum melanjutkan proses farmasi.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-neutral-200 dark:divide-neutral-800 overflow-hidden">
            <div className="lg:col-span-7 xl:col-span-8 min-h-0 max-h-[40vh] lg:max-h-none flex flex-col overflow-hidden">
              {renderMedicineListPanel()}
            </div>

            <div className="lg:col-span-5 xl:col-span-4 min-h-0 overflow-y-auto divide-y divide-neutral-200 dark:divide-neutral-800 bg-background">
              <div className="p-4 sm:p-5 space-y-3">
                <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
                  Identitas Order
                </div>
                {renderOrderMetaGrid()}
              </div>

              <div className="p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
                    Checklist Telaah Awal
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 rounded-none px-2.5 text-[11px] font-medium"
                    onClick={() => setAllInitialChecklist(!initialChecklistCompleted)}
                    disabled={initialLocked || !canReview}
                  >
                    {initialChecklistCompleted ? "Hapus Semua" : "Checklist Semua"}
                  </Button>
                </div>

                {renderChecklistGrid(initialChecklistItems, initialLocked)}
              </div>
            </div>
          </div>

          <DialogFooter className="px-4 sm:px-5 py-3 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/40 shrink-0 sm:justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              className="rounded-none h-8 px-4 text-xs"
              onClick={() => setInitialModalOpen(false)}
            >
              Tutup
            </Button>
            <Button
              type="button"
              className="bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 hover:bg-neutral-800 dark:hover:bg-neutral-200 rounded-none h-8 px-4 text-xs font-semibold gap-1.5"
              onClick={handleSubmitInitialReview}
              disabled={submitting || initialLocked || !canReview}
            >
              {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
              Simpan Telaah Awal
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={finalModalOpen} onOpenChange={setFinalModalOpen}>
        <DialogContent className="w-[calc(100vw-1rem)] sm:max-w-[96vw] 2xl:max-w-[1400px] max-h-[94vh] rounded-none p-0 gap-0 border-neutral-200 dark:border-neutral-800 overflow-hidden flex flex-col">
          <DialogHeader className="px-4 sm:px-5 py-3.5 border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 shrink-0">
            <div className="flex items-center gap-2.5 pr-6">
              <div className="size-8 bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 flex items-center justify-center shrink-0">
                <CheckCircle2 className="h-4 w-4" />
              </div>
              <div className="text-left min-w-0">
                <DialogTitle className="text-sm font-bold uppercase tracking-tight">
                  Telaah Akhir
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                  Lengkapi Verifikasi Akhir dan PIO sebelum obat diserahkan.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-neutral-200 dark:divide-neutral-800 overflow-hidden">
            <div className="lg:col-span-7 xl:col-span-8 min-h-0 max-h-[40vh] lg:max-h-none flex flex-col overflow-hidden">
              {renderMedicineListPanel()}
            </div>

            <div className="lg:col-span-5 xl:col-span-4 min-h-0 overflow-y-auto divide-y divide-neutral-200 dark:divide-neutral-800 bg-background">
              <div className="p-4 sm:p-5 space-y-3">
                <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
                  Identitas Order
                </div>
                {renderOrderMetaGrid()}
              </div>

              <div className="p-4 sm:p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
                    Checklist Telaah Akhir
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 rounded-none px-2.5 text-[11px] font-medium"
                    onClick={() => setAllFinalChecklist(!(finalVerificationCompleted && pioCompleted))}
                    disabled={finalLocked || !canReview || !initialReviewCompleted}
                  >
                    {finalVerificationCompleted && pioCompleted ? "Hapus Semua" : "Checklist Semua"}
                  </Button>
                </div>

                <div className="space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Verifikasi Akhir
                  </div>
                  {renderChecklistGrid(finalVerificationItems, finalLocked || !initialReviewCompleted)}
                </div>

                <div className="space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    PIO (Pemberian Informasi Obat)
                  </div>
                  {renderChecklistGrid(pioChecklistItems, finalLocked || !initialReviewCompleted)}
                </div>

                {initialReviewCompleted && (!finalVerificationCompleted || !pioCompleted) && !finalLocked && (
                  <div className="flex items-center gap-2 border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/30 px-3 py-2 text-xs text-blue-700 dark:text-blue-300">
                    <Clock className="h-3.5 w-3.5 shrink-0" />
                    <span>Lengkapi Verifikasi Akhir (semua) dan checklist PIO (minimal 1).</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          <DialogFooter className="px-4 sm:px-5 py-3 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/40 shrink-0 sm:justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              className="rounded-none h-8 px-4 text-xs"
              onClick={() => setFinalModalOpen(false)}
            >
              Tutup
            </Button>
            <Button
              type="button"
              className="bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 hover:bg-neutral-800 dark:hover:bg-neutral-200 rounded-none h-8 px-4 text-xs font-semibold gap-1.5"
              onClick={handleSubmitFinalReview}
              disabled={submitting || finalLocked || !canReview || !initialReviewCompleted}
            >
              {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
              Simpan Telaah Akhir
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <div className="flex flex-wrap items-center gap-2">
        <Badge
          variant={getPharmacyOrderStatusMeta(selectedOrder?.status || "pending").variant}
          className={`rounded-none ${getPharmacyOrderStatusMeta(selectedOrder?.status || "pending").className}`}
        >
          {getPharmacyOrderStatusMeta(selectedOrder?.status || "pending").label}
        </Badge>
        {initialReviewCompleted && (
          <Badge variant="outline" className="rounded-none">
            <CheckCircle2 className="mr-1 h-3 w-3" />
            Telaah Awal Selesai
          </Badge>
        )}
        {finalReviewCompleted && (
          <Badge variant="outline" className="rounded-none">
            <CheckCircle2 className="mr-1 h-3 w-3" />
            Telaah Akhir Selesai
          </Badge>
        )}
      </div>
    </div>
  );
}
