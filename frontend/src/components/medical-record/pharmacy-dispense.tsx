import { Fragment, useState, useEffect } from "react";
import { usePermission } from "@/hooks/usePermission";
import { useAuthStore } from "@/lib/store";
import { usePINVerification, PINVerificationDialog } from "@/components/medical-record/edit-mode-controller";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ChevronDown,
  ChevronRight,
  Loader2,
  Package,
  AlertCircle,
} from "lucide-react";
import { medicineOrdersApi, signatureApi, DOCUMENT_TYPES } from "@/lib/api";
import type { MedicineOrder, MedicineOrderItem, PrescriptionReview } from "@/lib/api";
import { SignaturePINDialog } from "@/components/signature/signature-pin-dialog";
import { OrderDetailInfoButton } from "./order-detail-info-button";
import { PharmacyQueueCallButton } from "./pharmacy-queue-call-button";
import { getPharmacyItemStatusMeta, getPharmacyOrderStatusMeta } from "./pharmacy-status";

const FOOTER_ACTION_EVENT = "medical-record-footer-action";
const PHARMACY_OPEN_FINAL_REVIEW_EVENT = "pharmacy-open-final-review";
const PHARMACY_FINAL_REVIEW_SAVED_EVENT = "pharmacy-final-review-saved";

interface PharmacyDispenseProps {
  visitId: number;
  readOnly?: boolean;
  rmDuplicateMode?: boolean;
  apiAdapter?: Pick<typeof medicineOrdersApi, "getAll" | "dispense">;
}

interface DispenseItem {
  item_id: number;
  item: MedicineOrderItem;
  dispensed_qty: number;
  selected: boolean;
  remaining: number;
}

const formatRupiah = (value: number) => {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Number.isFinite(value) ? value : 0);
};

export function PharmacyDispense({
  visitId,
  readOnly = false,
  rmDuplicateMode = false,
  apiAdapter,
}: PharmacyDispenseProps) {
  const { toast } = useToast();
  const { hasPermission } = usePermission();
  useAuthStore();
  const orderApi = apiAdapter || medicineOrdersApi;
  const {
    showPINDialog,
    setShowPINDialog,
    pin,
    verifyingPIN,
    pinInputRefs,
    handlePINChange,
    handlePINKeyDown,
    handleVerifyPIN,
    requestPINVerification,
  } = usePINVerification({ isRequired: true });
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [orders, setOrders] = useState<MedicineOrder[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<MedicineOrder | null>(null);
  const [selectedOrderReview, setSelectedOrderReview] = useState<PrescriptionReview | null>(null);
  const [dispenseItems, setDispenseItems] = useState<DispenseItem[]>([]);
  const [expandedRacikanGroups, setExpandedRacikanGroups] = useState<Record<string, boolean>>({});
  const [showDeliveredRows, setShowDeliveredRows] = useState(true);
  const [showSelectedOnly, setShowSelectedOnly] = useState(false);
  const [pendingFinalReviewToken, setPendingFinalReviewToken] = useState<string | null>(null);

  // Signature state
  const [showSignatureDialog, setShowSignatureDialog] = useState(false);
  const [_signatureStatus, setSignatureStatus] = useState<{
    is_signed: boolean;
    signed_at?: string;
    signer_name?: string;
  } | null>(null);

  useEffect(() => {
    loadOrders();
  }, [visitId]);

  useEffect(() => {
    const handleRefreshOrders = () => {
      loadOrders({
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
    if (selectedOrder) {
      initializeDispenseItems(selectedOrder);
      checkSignatureStatus(selectedOrder.id);
      void checkReviewStatus(selectedOrder.id);
    }
  }, [selectedOrder]);

  useEffect(() => {
    const handleFinalReviewSaved = (event: Event) => {
      const customEvent = event as CustomEvent<{ token?: string; orderId?: number }>;
      if (!pendingFinalReviewToken || customEvent.detail?.token !== pendingFinalReviewToken) {
        return;
      }
      if (!selectedOrder || customEvent.detail?.orderId !== selectedOrder.id) {
        return;
      }

      setPendingFinalReviewToken(null);
      void checkReviewStatus(selectedOrder.id).finally(() => {
        window.setTimeout(() => {
          void requestPINVerification(handleSubmitDispense);
        }, 80);
      });
    };

    window.addEventListener(
      PHARMACY_FINAL_REVIEW_SAVED_EVENT,
      handleFinalReviewSaved as EventListener,
    );
    return () => {
      window.removeEventListener(
        PHARMACY_FINAL_REVIEW_SAVED_EVENT,
        handleFinalReviewSaved as EventListener,
      );
    };
  }, [pendingFinalReviewToken, requestPINVerification, selectedOrder]);

  const checkReviewStatus = async (orderId: number) => {
    try {
      const res = await medicineOrdersApi.getReview(orderId);
      const review = res.data;
      if (review && review.id) {
        setSelectedOrderReview(review);
      } else {
        setSelectedOrderReview(null);
      }
    } catch {
      setSelectedOrderReview(null);
    }
  };

  const checkSignatureStatus = async (orderId: number) => {
    try {
      const res = await signatureApi.getDocumentSignature(DOCUMENT_TYPES.PHARMACY_HANDOVER, orderId);
      setSignatureStatus(res.data);
    } catch {
      setSignatureStatus(null);
    }
  };

  const loadOrders = async (options?: { silent?: boolean; preferredOrderId?: number }) => {
    if (!options?.silent) {
      setLoading(true);
    }

    try {
      const res = await orderApi.getAll({ pharmacy_visit_id: visitId });
      const data = res.data || [];
      setOrders(data);
      // Select first order that is reviewed/preparing/partial
      const preferredOrder = data.find((order) => order.id === options?.preferredOrderId);
      const eligibleOrder = preferredOrder || data.find((o: MedicineOrder) =>
        ["reviewed", "preparing", "partial"].includes(o.status)
      ) || data[0];
      if (eligibleOrder) {
        setSelectedOrder(eligibleOrder);
      } else {
        setSelectedOrder(null);
      }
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

  const initializeDispenseItems = (order: MedicineOrder) => {
    // Filter out cancelled items
    const items: DispenseItem[] = (order.items || [])
      .filter((item) => item.status !== "cancelled")
      .map((item) => {
        const isRacikan = item.item_type === "racikan";
        const remaining = item.quantity - (item.dispensed_qty || 0);
        return {
          item_id: item.id!,
          item,
          dispensed_qty: remaining > 0 ? remaining : (isRacikan && item.status !== "delivered" ? 1 : 0),
          selected: (remaining > 0 || (isRacikan && item.status !== "delivered")) && item.status !== "delivered",
          remaining,
        };
      });
    setDispenseItems(items);
  };

  const handleSelectItem = (itemId: number, selected: boolean) => {
    setDispenseItems((prev) =>
      prev.map((item) =>
        item.item_id === itemId ? { ...item, selected } : item
      )
    );
  };

  const handleSelectRacikanGroup = (itemIds: number[], selected: boolean) => {
    const idSet = new Set(itemIds);
    setDispenseItems((prev) =>
      prev.map((item) =>
        idSet.has(item.item_id) && item.remaining > 0 ? { ...item, selected } : item
      )
    );
  };

  const handleQuantityChange = (itemId: number, qty: number) => {
    setDispenseItems((prev) =>
      prev.map((item) => {
        if (item.item_id !== itemId) return item;
        const isRacikan = item.item.item_type === "racikan";
        const val = Math.max(0, qty);
        return {
          ...item,
          dispensed_qty: isRacikan ? val : Math.min(val, item.remaining),
        };
      })
    );
  };

  const handleSelectAll = (selected: boolean) => {
    setDispenseItems((prev) =>
      prev.map((item) => {
        const isRacikan = item.item.item_type === "racikan";
        const canSelect = (item.remaining > 0 || (isRacikan && item.item.status !== "delivered")) && item.item.status !== "delivered";
        return {
          ...item,
          selected: canSelect ? selected : false,
        };
      })
    );
  };

  const handleSubmitDispense = async () => {
    if (!selectedOrder) return;

    const selectedItems = dispenseItems.filter((item) => item.selected && item.dispensed_qty > 0);
    if (selectedItems.length === 0) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Pilih minimal 1 obat untuk diserahkan",
      });
      return;
    }

    setSubmitting(true);
    try {
      await orderApi.dispense(selectedOrder.id, {
        items: selectedItems.map((item) => ({
          item_id: item.item_id,
          dispensed_qty: item.dispensed_qty,
        })),
      });
      toast({
        title: "Berhasil",
        description: "Obat berhasil diserahkan",
      });
      loadOrders();
      // Trigger refresh on print options dropdown and final visit
      window.dispatchEvent(new CustomEvent("refresh-print-options"));
      window.dispatchEvent(new CustomEvent("refresh-final-visit"));
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.response?.data?.error || "Gagal menyerahkan obat",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const hasDispensePermission = hasPermission("pharmacy.dispense");
  const isOrderDelivered = selectedOrder?.status === "delivered" || selectedOrder?.status === "ready";
  const isInitialReviewComplete =
    selectedOrderReview?.initial_review_completed === true ||
    !!selectedOrder?.reviewed_at ||
    !!selectedOrder?.reviewed_by_id ||
    ["reviewed", "preparing", "partial", "ready", "delivered", "returned"].includes(selectedOrder?.status || "");
  const isFinalReviewComplete = selectedOrderReview?.final_review_completed === true;
  const canDispenseByStatus = hasDispensePermission &&
    selectedOrder &&
    ["reviewed", "preparing", "partial"].includes(selectedOrder.status);
  const canDispense = canDispenseByStatus && isFinalReviewComplete;
  const reviewGuardMessage = !isInitialReviewComplete
    ? "Telaah Awal resep belum diselesaikan."
    : !isFinalReviewComplete
      ? "Telaah Akhir (Verifikasi Akhir dan PIO) belum diselesaikan."
      : null;
  const allDelivered = dispenseItems.every((item) => item.remaining === 0) || isOrderDelivered;
  const orderedGrandTotal = dispenseItems.reduce((total, dispenseItem) => {
    const unitPrice = Number((dispenseItem.item as any).unit_price ?? (dispenseItem.item as any).price ?? (dispenseItem.item.medicine as any)?.selling_price ?? 0);
    return total + unitPrice * Number(dispenseItem.item.quantity || 0);
  }, 0);
  const deliveredGrandTotal = dispenseItems.reduce((total, dispenseItem) => {
    const unitPrice = Number((dispenseItem.item as any).unit_price ?? (dispenseItem.item as any).price ?? (dispenseItem.item.medicine as any)?.selling_price ?? 0);
    return total + unitPrice * Number(dispenseItem.item.dispensed_qty || 0);
  }, 0);
  const selectedDispenseGrandTotal = dispenseItems
    .filter((item) => item.selected && item.dispensed_qty > 0)
    .reduce((total, dispenseItem) => {
      const unitPrice = Number((dispenseItem.item as any).unit_price ?? (dispenseItem.item as any).price ?? (dispenseItem.item.medicine as any)?.selling_price ?? 0);
      return total + unitPrice * Number(dispenseItem.dispensed_qty || 0);
    }, 0);
  const visibleDispenseItems = dispenseItems
    .filter((item) => (showDeliveredRows ? true : item.remaining > 0))
    .filter((item) => (showSelectedOnly ? item.selected : true));

  useEffect(() => {
    const handleFooterAction = (event: Event) => {
      const customEvent = event as CustomEvent<{
        tabId: string;
        action: "save" | "final";
        handled: boolean;
      }>;
      if (customEvent.detail?.tabId !== "medicine-dispense") return;
      customEvent.detail.handled = true;

      if (submitting || readOnly) return;
      if (!selectedOrder) {
        toast({
          title: "Info",
          description: "Tidak ada order obat yang bisa diproses.",
        });
        return;
      }
      if (allDelivered) {
        toast({
          title: "Info",
          description: "Tidak ada obat yang perlu diserahkan.",
        });
        return;
      }
      if (!canDispenseByStatus) {
        toast({
          title: "Info",
          description: "Order belum siap untuk proses penyerahan.",
        });
        return;
      }
      const nextToken = `${selectedOrder.id}-${Date.now()}`;
      setPendingFinalReviewToken(nextToken);
      window.dispatchEvent(
        new CustomEvent(PHARMACY_OPEN_FINAL_REVIEW_EVENT, {
          detail: { token: nextToken },
        }),
      );
    };

    window.addEventListener(FOOTER_ACTION_EVENT, handleFooterAction as EventListener);
    return () => {
      window.removeEventListener(FOOTER_ACTION_EVENT, handleFooterAction as EventListener);
    };
  }, [
    submitting,
    readOnly,
    allDelivered,
    selectedOrder,
    canDispenseByStatus,
    requestPINVerification,
    handleSubmitDispense,
    selectedOrder?.id,
  ]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-10 gap-2 text-xs text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        <span>Memuat data...</span>
      </div>
    );
  }

  if (orders.length === 0) {
    return (
      <div className="border border-dashed border-neutral-300 dark:border-neutral-700 py-10 flex flex-col items-center justify-center text-muted-foreground">
        <Package className="h-9 w-9 mb-2 opacity-40" />
        <p className="text-xs">Tidak ada order obat untuk visit ini</p>
      </div>
    );
  }

  const patient = selectedOrder?.source_visit?.registration?.patient || selectedOrder?.registration?.patient;

  return (
    <div className="pharmacy-no-sticky-head space-y-5 min-w-0">
      {/* Order Selection if multiple */}
      {orders.length > 1 && (
        <div className="border border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/40 px-3 py-2.5">
          <div className="grid grid-cols-1 gap-2 md:grid-cols-[120px_minmax(0,1fr)_auto] md:items-center">
            <Label className="text-xs font-semibold uppercase tracking-wider text-neutral-700 dark:text-neutral-300">
              Pilih Order
            </Label>
            <Select
              value={selectedOrder?.id ? String(selectedOrder.id) : ""}
              onValueChange={(value) => {
                const nextOrder = orders.find((order) => String(order.id) === value);
                if (nextOrder) setSelectedOrder(nextOrder);
              }}
            >
              <SelectTrigger className="h-8 rounded-none bg-background text-xs">
                <SelectValue placeholder="Pilih order" />
              </SelectTrigger>
              <SelectContent className="rounded-none">
                {orders.map((order) => (
                  <SelectItem key={order.id} value={String(order.id)} className="text-xs">
                    {order.order_number} - {getPharmacyOrderStatusMeta(order.status).label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {selectedOrder && (
              <Badge
                variant={getPharmacyOrderStatusMeta(selectedOrder.status).variant}
                className={`h-6 px-2 text-[10px] font-semibold uppercase tracking-wider rounded-none ${getPharmacyOrderStatusMeta(selectedOrder.status).className}`}
              >
                {getPharmacyOrderStatusMeta(selectedOrder.status).label}
              </Badge>
            )}
          </div>
        </div>
      )}

        {selectedOrder && (
          <>
            {/* Status Warning */}
            {reviewGuardMessage && !canDispense && !allDelivered && (
              <div className="border border-amber-200 dark:border-amber-900/60 border-l-4 border-l-amber-500 bg-amber-50/70 dark:bg-amber-950/30 px-3 py-2.5">
                <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <p className="text-xs">
                    {reviewGuardMessage} Lanjutkan dengan tombol Simpan untuk membuka telaah yang masih diperlukan.
                  </p>
                </div>
              </div>
            )}

            {/* Dispense Items */}
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 flex-wrap">
                  <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 flex items-center gap-2">
                    <Package className="h-3.5 w-3.5 text-neutral-600 dark:text-neutral-400" />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
                      Daftar Obat untuk Diserahkan
                    </h3>
                  </div>
                  <span className="text-[11px] font-mono text-muted-foreground">
                    ({visibleDispenseItems.length}/{dispenseItems.length} item)
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-1.5">
                    <Checkbox
                      id="show_selected_only"
                      className="rounded-none"
                      checked={showSelectedOnly}
                      onCheckedChange={(checked) => setShowSelectedOnly(checked === true)}
                    />
                    <Label htmlFor="show_selected_only" className="text-xs text-muted-foreground cursor-pointer">
                      Hanya terpilih
                    </Label>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Checkbox
                      id="show_delivered_rows"
                      className="rounded-none"
                      checked={showDeliveredRows}
                      onCheckedChange={(checked) => setShowDeliveredRows(checked === true)}
                    />
                    <Label htmlFor="show_delivered_rows" className="text-xs text-muted-foreground cursor-pointer">
                      Tampilkan item selesai
                    </Label>
                  </div>
                  {canDispense && !allDelivered && (
                    <div className="flex items-center gap-1.5">
                      <Checkbox
                        id="select_all"
                        className="rounded-none"
                        checked={dispenseItems.filter((i) => i.remaining > 0).every((i) => i.selected)}
                        onCheckedChange={(checked) => handleSelectAll(checked as boolean)}
                      />
                      <Label htmlFor="select_all" className="text-xs font-medium cursor-pointer">
                        Pilih Semua
                      </Label>
                    </div>
                  )}
                  {rmDuplicateMode && (
                    <Badge variant="outline" className="h-6 px-2 text-[10px] font-semibold uppercase tracking-wider rounded-none">
                      Mode RM Duplikat
                    </Badge>
                  )}
                  <Badge
                    variant={getPharmacyOrderStatusMeta(selectedOrder.status).variant}
                    className={`h-6 px-2 text-[10px] font-semibold uppercase tracking-wider rounded-none ${getPharmacyOrderStatusMeta(selectedOrder.status).className}`}
                  >
                    {getPharmacyOrderStatusMeta(selectedOrder.status).label}
                  </Badge>
                  {!rmDuplicateMode && (
                    <PharmacyQueueCallButton
                      visitId={visitId}
                      order={selectedOrder}
                      patientName={patient?.nama_lengkap}
                      size="sm"
                      className="h-8 px-2.5 text-xs rounded-none"
                    />
                  )}
                  <OrderDetailInfoButton
                    title="Detail Order Farmasi"
                    tooltip="Lihat detail order farmasi"
                    className="h-8 w-8 rounded-none border-neutral-200 dark:border-neutral-800"
                  >
                    <table className="w-full table-fixed text-xs">
                      <tbody>
                        <tr className="border-b">
                          <td className="w-28 py-1.5 align-top text-muted-foreground">Nama Pasien</td>
                          <td className="py-1.5 font-medium break-words">{patient?.nama_lengkap || "-"}</td>
                        </tr>
                        <tr className="border-b">
                          <td className="w-28 py-1.5 align-top text-muted-foreground">No. RM</td>
                          <td className="py-1.5 font-medium break-words">{patient?.no_rm || "-"}</td>
                        </tr>
                        <tr className="border-b">
                          <td className="w-28 py-1.5 align-top text-muted-foreground">Dokter</td>
                          <td className="py-1.5 font-medium break-words">
                            <span className="font-medium">{selectedOrder.prescriber?.nama_lengkap || "-"}</span>
                          </td>
                        </tr>
                        <tr className="border-b">
                          <td className="w-28 py-1.5 align-top text-muted-foreground">Diagnosis</td>
                          <td className="py-1.5 font-medium break-words">{selectedOrder.diagnosis || "-"}</td>
                        </tr>
                        <tr className="border-b">
                          <td className="py-1.5 align-top text-muted-foreground">Ruang Asal</td>
                          <td className="py-1.5 font-medium break-words">{selectedOrder.source_room?.name || "-"}</td>
                        </tr>
                        <tr className="border-b">
                          <td className="py-1.5 align-top text-muted-foreground">Waktu Order</td>
                          <td className="py-1.5 font-medium break-words">
                            {selectedOrder.created_at ? new Date(selectedOrder.created_at).toLocaleString("id-ID") : "-"}
                          </td>
                        </tr>
                        <tr>
                          <td className="py-1.5 align-top text-muted-foreground">Prioritas</td>
                          <td className="py-1.5">
                            <Badge variant={selectedOrder.priority === "urgent" ? "destructive" : "outline"}>
                              {selectedOrder.priority === "urgent" ? "Urgent" : "Normal"}
                            </Badge>
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </OrderDetailInfoButton>
                </div>
              </div>

              <div className="border border-neutral-200 dark:border-neutral-800 bg-background overflow-x-auto">
                <table className="w-full table-fixed border-collapse text-xs">
                  <thead>
                    <tr className="bg-neutral-50 dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800 text-[10px] font-semibold uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
                      <th className="py-2 px-3 text-left w-[8%]">Pilih</th>
                      <th className="py-2 px-3 text-left w-[34%]">Obat</th>
                      <th className="py-2 px-3 text-left hidden xl:table-cell w-[14%]">Aturan</th>
                      <th className="py-2 px-3 text-left w-[18%]">Qty</th>
                      <th className="py-2 px-3 text-left w-[12%]">Qty Serah</th>
                      <th className="py-2 px-3 text-right hidden lg:table-cell w-[8%]">Harga</th>
                      <th className="py-2 px-3 text-right w-[10%]">Subtotal</th>
                      <th className="py-2 px-3 text-left w-[10%]">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                    {(() => {
                      type DispenseDisplayRow =
                        | { kind: "single"; key: string; dispenseItem: DispenseItem }
                        | {
                            kind: "racikan";
                            key: string;
                            racikanName: string;
                            racikanType: string;
                            racikanQty: number;
                            racikanUnit: string;
                            signa: string;
                            notes: string;
                            members: DispenseItem[];
                          };

                      const rows: DispenseDisplayRow[] = [];
                      const racikanMap = new Map<string, Extract<DispenseDisplayRow, { kind: "racikan" }>>();

                      visibleDispenseItems.forEach((dispenseItem, idx) => {
                        const { item } = dispenseItem;
                        const isRacikan =
                          item.item_type === "racikan" ||
                          Boolean(item.racikan_group?.trim() || item.racikan_name?.trim());
                        if (!isRacikan) {
                          rows.push({ kind: "single", key: `single-${item.id || dispenseItem.item_id || idx}`, dispenseItem });
                          return;
                        }
                        const groupKey = item.racikan_group?.trim() || item.racikan_name?.trim() || `racikan-${item.id || idx}`;
                        const existing = racikanMap.get(groupKey);
                        if (existing) {
                          existing.members.push(dispenseItem);
                        } else {
                          const groupRow: Extract<DispenseDisplayRow, { kind: "racikan" }> = {
                            kind: "racikan",
                            key: `racikan-${groupKey}`,
                            racikanName: item.racikan_name?.trim() || item.racikan_group?.trim() || "Racikan",
                            racikanType: item.racikan_type?.trim() || "",
                            racikanQty: item.racikan_qty || item.quantity || 1,
                            racikanUnit: item.racikan_unit?.trim() || item.unit || "bungkus",
                            signa: item.instructions?.trim() || item.frequency?.trim() || "-",
                            notes: item.notes?.trim() || "",
                            members: [dispenseItem],
                          };
                          racikanMap.set(groupKey, groupRow);
                          rows.push(groupRow);
                        }
                      });

                      const renderSingleRow = (dispenseItem: DispenseItem, isChild = false) => {
                        const { item, remaining, selected, dispensed_qty } = dispenseItem;
                        const isRacikan = item.item_type === "racikan";
                        const isDelivered = remaining === 0;
                        const unitPrice = Number((item as any).unit_price ?? (item as any).price ?? (item.medicine as any)?.selling_price ?? 0);
                        const orderedSubtotal = unitPrice * Number((isDelivered ? item.dispensed_qty : (isRacikan && dispensed_qty > 0 ? dispensed_qty : item.quantity)) || 0);

                        return (
                          <tr
                            key={item.id || dispenseItem.item_id}
                            className={
                              isDelivered
                                ? "bg-emerald-50/50 dark:bg-emerald-950/20"
                                : selected
                                  ? isChild
                                    ? "bg-blue-50/40 dark:bg-blue-950/15"
                                    : "bg-blue-50/50 dark:bg-blue-950/20"
                                  : isChild
                                    ? "bg-neutral-50/50 dark:bg-neutral-900/20"
                                    : "hover:bg-neutral-50/70 dark:hover:bg-neutral-900/40 transition-colors"
                            }
                          >
                            <td className="py-2.5 px-3 align-top">
                              {!isDelivered && canDispense ? (
                                <Checkbox
                                  className="rounded-none"
                                  checked={selected}
                                  onCheckedChange={(checked) => handleSelectItem(item.id!, checked as boolean)}
                                  disabled={readOnly}
                                />
                              ) : (
                                <span className="text-xs text-muted-foreground">-</span>
                              )}
                            </td>
                            <td className={`py-2.5 align-top ${isChild ? "pl-7 pr-3" : "px-3"}`}>
                              <p className="font-medium leading-5 text-neutral-900 dark:text-neutral-100 break-words">{item.medicine?.name || "Obat"}</p>
                              <p className="text-[11px] text-muted-foreground break-words">{item.medicine?.generic_name || "-"}</p>
                            </td>
                            <td className="py-2.5 px-3 align-top hidden xl:table-cell">
                              <p className="text-[11px] break-words">
                                {[item.dosage || "-", item.frequency || "-"].join(" • ")}
                              </p>
                              {!isChild && (
                                <p className="text-[11px] text-muted-foreground break-words">
                                  Instruksi: {item.instructions || "-"}
                                </p>
                              )}
                              {item.notes && (
                                <p className="text-[11px] text-muted-foreground break-words">
                                  Catatan: {item.notes}
                                </p>
                              )}
                            </td>
                            <td className="py-2.5 px-3 align-top text-[11px] space-y-0.5">
                              <p>{isRacikan ? "Kebutuhan:" : "Dipesan:"} <span className="font-mono font-medium">{item.quantity} {item.unit}</span></p>
                              <p>Diserah: <span className="font-mono font-medium">{item.dispensed_qty || 0} {item.unit}</span></p>
                              <p className="text-muted-foreground">Sisa: <span className="font-mono">{remaining} {item.unit}</span></p>
                            </td>
                            <td className="py-2.5 px-3 align-top">
                              {(remaining > 0 || (isRacikan && !isDelivered)) && canDispense ? (
                                <div className="space-y-1">
                                  <Input
                                    type="number"
                                    min={1}
                                    max={isRacikan ? undefined : remaining}
                                    value={dispensed_qty}
                                    onChange={(e) => handleQuantityChange(item.id!, parseInt(e.target.value) || 0)}
                                    className="h-8 w-16 rounded-none font-mono text-xs"
                                    disabled={readOnly || !selected}
                                  />
                                  <span className="text-[10px] text-muted-foreground block">
                                    {isRacikan ? "ambil stok" : `maks ${remaining}`}
                                  </span>
                                </div>
                              ) : (
                                <span className="text-[11px] text-muted-foreground">-</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-right align-top font-mono font-medium whitespace-nowrap hidden lg:table-cell">{formatRupiah(unitPrice)}</td>
                            <td className="py-2.5 px-3 text-right align-top font-mono font-semibold whitespace-nowrap">{formatRupiah(orderedSubtotal)}</td>
                            <td className="py-2.5 px-3 align-top">
                              <Badge
                                variant={getPharmacyItemStatusMeta(item.status).variant}
                                className={`h-5 px-1.5 text-[10px] rounded-none ${getPharmacyItemStatusMeta(item.status).className}`}
                              >
                                {getPharmacyItemStatusMeta(item.status).label}
                              </Badge>
                            </td>
                          </tr>
                        );
                      };

                      return rows.map((row) => {
                        if (row.kind === "single") {
                          return renderSingleRow(row.dispenseItem, false);
                        }

                        const isExpanded = Boolean(expandedRacikanGroups[row.key]);
                        const selectableMembers = row.members.filter((m) => m.remaining > 0 || (m.item.item_type === "racikan" && m.item.status !== "delivered"));
                        const allDeliveredGroup = row.members.every((m) => m.remaining === 0);
                        const allSelectedGroup = selectableMembers.length > 0 && selectableMembers.every((m) => m.selected);
                        const groupSubtotal = row.members.reduce((sum, m) => {
                          const uPrice = Number((m.item as any).unit_price ?? (m.item as any).price ?? (m.item.medicine as any)?.selling_price ?? 0);
                          const qty = m.remaining === 0 ? m.item.dispensed_qty : (m.dispensed_qty > 0 ? m.dispensed_qty : m.item.quantity);
                          return sum + uPrice * Number(qty || 0);
                        }, 0);
                        const groupStatus = allDeliveredGroup ? "delivered" : row.members[0]?.item.status || "pending";

                        return (
                          <Fragment key={row.key}>
                            <tr
                              className={`cursor-pointer transition-colors ${
                                allDeliveredGroup
                                  ? "bg-emerald-50/50 dark:bg-emerald-950/20"
                                  : allSelectedGroup
                                    ? "bg-blue-50/50 dark:bg-blue-950/20"
                                    : "hover:bg-neutral-50/70 dark:hover:bg-neutral-900/40"
                              }`}
                              onClick={() =>
                                setExpandedRacikanGroups((prev) => ({
                                  ...prev,
                                  [row.key]: !prev[row.key],
                                }))
                              }
                            >
                              <td className="py-2.5 px-3 align-top" onClick={(e) => e.stopPropagation()}>
                                {!allDeliveredGroup && canDispense ? (
                                  <Checkbox
                                    className="rounded-none"
                                    checked={allSelectedGroup}
                                    onCheckedChange={(checked) =>
                                      handleSelectRacikanGroup(
                                        row.members.map((m) => m.item_id),
                                        checked as boolean,
                                      )
                                    }
                                    disabled={readOnly}
                                  />
                                ) : (
                                  <span className="text-xs text-muted-foreground">-</span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 align-top">
                                <div className="flex items-start gap-1.5">
                                  <span className="mt-0.5 text-muted-foreground shrink-0">
                                    {isExpanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                                  </span>
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <p className="font-semibold leading-5 text-neutral-900 dark:text-neutral-100 break-words">
                                        {row.racikanName}
                                      </p>
                                      <Badge variant="secondary" className="h-4 px-1.5 text-[9px] rounded-none bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200">
                                        Racikan{row.racikanType ? ` • ${row.racikanType}` : ""} ({row.members.length} bahan)
                                      </Badge>
                                    </div>
                                    <p className="text-[11px] text-muted-foreground">
                                      Klik untuk {isExpanded ? "menutup" : "melihat"} rincian komponen & qty ambil stok
                                    </p>
                                  </div>
                                </div>
                              </td>
                              <td className="py-2.5 px-3 align-top hidden xl:table-cell">
                                <p className="text-[11px] font-medium break-words">{row.signa}</p>
                                {row.notes && (
                                  <p className="text-[11px] text-muted-foreground break-words">
                                    Catatan: {row.notes}
                                  </p>
                                )}
                              </td>
                              <td className="py-2.5 px-3 align-top text-[11px]">
                                <span className="font-mono font-medium">
                                  {row.racikanQty} {row.racikanUnit}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 align-top text-[11px] text-muted-foreground">
                                {row.members.length} bahan
                              </td>
                              <td className="py-2.5 px-3 text-right align-top font-mono text-muted-foreground whitespace-nowrap hidden lg:table-cell">
                                -
                              </td>
                              <td className="py-2.5 px-3 text-right align-top font-mono font-semibold whitespace-nowrap">
                                {formatRupiah(groupSubtotal)}
                              </td>
                              <td className="py-2.5 px-3 align-top">
                                <Badge
                                  variant={getPharmacyItemStatusMeta(groupStatus).variant}
                                  className={`h-5 px-1.5 text-[10px] rounded-none ${getPharmacyItemStatusMeta(groupStatus).className}`}
                                >
                                  {getPharmacyItemStatusMeta(groupStatus).label}
                                </Badge>
                              </td>
                            </tr>
                            {isExpanded && row.members.map((m) => renderSingleRow(m, true))}
                          </Fragment>
                        );
                      });
                    })()}
                    {visibleDispenseItems.length === 0 && (
                      <tr>
                        <td colSpan={8} className="py-6 px-3 text-center text-xs text-muted-foreground">
                          Tidak ada item aktif yang perlu diserahkan.
                        </td>
                      </tr>
                    )}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/40">
                      <td colSpan={6} className="py-2 px-3 text-right text-[11px] uppercase tracking-wider text-muted-foreground">Total Dipesan</td>
                      <td className="py-2 px-3 text-right font-mono font-semibold whitespace-nowrap">{formatRupiah(orderedGrandTotal)}</td>
                      <td className="py-2 px-3" />
                    </tr>
                    <tr className="border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/40">
                      <td colSpan={6} className="py-2 px-3 text-right text-[11px] uppercase tracking-wider text-muted-foreground">Total Sudah Diserahkan</td>
                      <td className="py-2 px-3 text-right font-mono font-semibold whitespace-nowrap">{formatRupiah(deliveredGrandTotal)}</td>
                      <td className="py-2 px-3" />
                    </tr>
                    {canDispense && !allDelivered && (
                      <tr className="border-t border-neutral-200 dark:border-neutral-800 bg-neutral-100/70 dark:bg-neutral-900">
                        <td colSpan={6} className="py-2.5 px-3 text-right text-[11px] font-semibold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">Total Akan Diserahkan (Terpilih)</td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-primary whitespace-nowrap">{formatRupiah(selectedDispenseGrandTotal)}</td>
                        <td className="py-2.5 px-3" />
                      </tr>
                    )}
                  </tfoot>
                </table>
              </div>
            </section>
          </>
        )}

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

      {/* Signature Dialog */}
      {selectedOrder && (
        <SignaturePINDialog
          open={showSignatureDialog}
          onOpenChange={setShowSignatureDialog}
          documentType={DOCUMENT_TYPES.PHARMACY_HANDOVER}
          documentId={selectedOrder.id}
          visitId={visitId}
          documentTitle={selectedOrder.order_number}
          patientName={selectedOrder.source_visit?.registration?.patient?.nama_lengkap}
          onSuccess={() => {
            loadOrders();
            toast({ variant: "success", title: "Berhasil", description: "Serah terima obat berhasil ditandatangani" });
          }}
        />
      )}
    </div>
  );
}
