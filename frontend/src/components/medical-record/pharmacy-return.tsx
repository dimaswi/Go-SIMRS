import { useState, useEffect } from "react";
import { usePermission } from "@/hooks/usePermission";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import {
  Loader2,
  RotateCcw,
  Package,
  AlertCircle,
  History,
} from "lucide-react";
import { medicineOrdersApi } from "@/lib/api";
import type { MedicineOrder, MedicineOrderItem, MedicineReturn } from "@/lib/api";
import { OrderDetailInfoButton } from "./order-detail-info-button";
import { getPharmacyOrderStatusMeta } from "./pharmacy-status";
import { cn } from "@/lib/utils";

interface PharmacyReturnProps {
  visitId: number;
  readOnly?: boolean;
}

const formatRupiah = (value: number) => {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Number.isFinite(value) ? value : 0);
};

const getUnitPrice = (item: any): number => {
  return Number(item?.unit_price ?? item?.price ?? item?.medicine?.selling_price ?? 0);
};

export function PharmacyReturn({ visitId, readOnly = false }: PharmacyReturnProps) {
  const { toast } = useToast();
  const { hasPermission } = usePermission();
  const canReturn = hasPermission("pharmacy.return");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [orders, setOrders] = useState<MedicineOrder[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<MedicineOrder | null>(null);
  const [returns, setReturns] = useState<MedicineReturn[]>([]);
  const [showAllReturns, setShowAllReturns] = useState(false);
  const [showAllDeliveredItems, setShowAllDeliveredItems] = useState(false);

  // Return drawer
  const [showReturnDialog, setShowReturnDialog] = useState(false);
  const [returnItem, setReturnItem] = useState<MedicineOrderItem | null>(null);
  const [returnForm, setReturnForm] = useState({
    quantity: 1,
    return_reason: "",
    condition: "baik",
    is_restocked: true,
    notes: "",
  });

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
      loadReturns(selectedOrder.id);
    }
  }, [selectedOrder]);

  const loadOrders = async (options?: { silent?: boolean; preferredOrderId?: number }) => {
    if (!options?.silent) {
      setLoading(true);
    }

    try {
      const res = await medicineOrdersApi.getAll({ pharmacy_visit_id: visitId });
      const data = res.data || [];
      setOrders(data);
      // Select first order that has delivered items
      const preferredOrder = data.find((order) => order.id === options?.preferredOrderId);
      const eligibleOrder = preferredOrder || data.find((o: MedicineOrder) =>
        o.items?.some((i: MedicineOrderItem) => (i.dispensed_qty || 0) > 0)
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

  const loadReturns = async (orderId: number) => {
    try {
      const res = await medicineOrdersApi.getReturns(orderId);
      setReturns(res.data || []);
    } catch {
      setReturns([]);
    }
  };

  const handleOpenReturnDialog = (item: MedicineOrderItem) => {
    const maxReturn = (item.dispensed_qty || 0) - (item.returned_qty || 0);
    if (maxReturn <= 0) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Tidak ada obat yang bisa dikembalikan",
      });
      return;
    }
    setReturnItem(item);
    setReturnForm({
      quantity: 1,
      return_reason: "",
      condition: "baik",
      is_restocked: true,
      notes: "",
    });
    setShowReturnDialog(true);
  };

  const handleSubmitReturn = async () => {
    if (!returnItem || !selectedOrder) return;

    if (!returnForm.return_reason) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Alasan pengembalian harus diisi",
      });
      return;
    }

    setSubmitting(true);
    try {
      await medicineOrdersApi.createReturn(selectedOrder.id, {
        item_id: returnItem.id,
        medicine_id: returnItem.medicine_id,
        quantity: returnForm.quantity,
        return_reason: returnForm.return_reason,
        condition: returnForm.condition,
        is_restocked: returnForm.is_restocked,
        notes: returnForm.notes,
      });
      toast({
        title: "Berhasil",
        description: "Pengembalian obat berhasil dicatat",
      });
      setShowReturnDialog(false);
      await Promise.all([
        loadOrders({ silent: true, preferredOrderId: selectedOrder.id }),
        loadReturns(selectedOrder.id),
      ]);
      // Trigger refresh print options dan final visit
      window.dispatchEvent(new CustomEvent("refresh-print-options"));
      window.dispatchEvent(new CustomEvent("refresh-final-visit"));
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.response?.data?.error || "Gagal mencatat pengembalian",
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12 gap-2">
        <Loader2 className="h-4 w-4 animate-spin text-[var(--ink-3)]" />
        <span className="text-xs text-[var(--ink-3)]">Memuat data pengembalian...</span>
      </div>
    );
  }

  if (orders.length === 0) {
    return (
      <div className="rounded-[6px] border border-[var(--line)] bg-[var(--subtle)] px-4 py-12 text-center text-[var(--ink-3)]">
        <RotateCcw className="h-7 w-7 mx-auto mb-2.5 opacity-40" />
        <p className="text-xs font-medium text-[var(--ink-2)]">Belum ada order obat untuk kunjungan ini</p>
      </div>
    );
  }

  const patient = selectedOrder?.source_visit?.registration?.patient || selectedOrder?.registration?.patient;
  const deliveredItems = selectedOrder?.items?.filter(
    (item) => (item.dispensed_qty || 0) > 0
  ) || [];
  const displayedReturns = showAllReturns ? returns : returns.slice(0, 5);
  const displayedDeliveredItems = showAllDeliveredItems ? deliveredItems : deliveredItems.slice(0, 12);
  const maxReturnQty = Math.max(0, (returnItem?.dispensed_qty || 0) - (returnItem?.returned_qty || 0));
  const selectedOrderStatusMeta = selectedOrder ? getPharmacyOrderStatusMeta(selectedOrder.status) : null;

  return (
    <div className="pharmacy-no-sticky-head space-y-5 min-w-0">
      {/* Delivered Items for Return */}
      {selectedOrder && (
        <section className="space-y-3 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex size-7 items-center justify-center rounded-[6px] bg-[var(--wa-tint)] text-[var(--wa)] shrink-0">
                <Package className="h-3.5 w-3.5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                    Obat yang Sudah Diserahkan
                  </h3>
                  <span className="rounded-[4px] border border-[var(--line)] bg-[var(--subtle)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--ink-2)]">
                    {deliveredItems.length}
                  </span>
                </div>
                <p className="font-mono text-[11px] text-[var(--ink-3)] truncate">
                  {selectedOrder.order_number}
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
                  <SelectTrigger className="h-8 w-[180px] rounded-[5px] text-xs font-mono">
                    <SelectValue placeholder="Pilih order" />
                  </SelectTrigger>
                  <SelectContent>
                    {orders.map((order) => (
                      <SelectItem key={order.id} value={String(order.id)} className="text-xs font-mono">
                        {order.order_number}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              {deliveredItems.length > 12 && (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 rounded-[5px] px-2.5 text-[11px]"
                  onClick={() => setShowAllDeliveredItems((prev) => !prev)}
                >
                  {showAllDeliveredItems ? "Ringkas" : `Lihat Semua (${deliveredItems.length})`}
                </Button>
              )}

              {selectedOrderStatusMeta && (
                <Badge
                  variant={selectedOrderStatusMeta.variant}
                  className={cn(
                    "h-6 rounded-[4px] px-2 text-[10px] font-semibold uppercase tracking-wider",
                    selectedOrderStatusMeta.className,
                  )}
                >
                  {selectedOrderStatusMeta.label}
                </Badge>
              )}

              <OrderDetailInfoButton
                title="Detail Order Farmasi"
                tooltip="Lihat detail order farmasi"
                className="h-7 w-7 rounded-[5px] border-[var(--line)]"
              >
                <table className="w-full table-fixed text-xs">
                  <tbody>
                    <tr className="border-b border-[var(--line)]">
                      <td className="w-28 py-1.5 align-top text-[var(--ink-3)]">Nama Pasien</td>
                      <td className="py-1.5 font-medium text-[var(--ink)] break-words">{patient?.nama_lengkap || "-"}</td>
                    </tr>
                    <tr className="border-b border-[var(--line)]">
                      <td className="w-28 py-1.5 align-top text-[var(--ink-3)]">No. RM</td>
                      <td className="py-1.5 font-mono font-medium text-[var(--ink)] break-words">{patient?.no_rm || "-"}</td>
                    </tr>
                    <tr className="border-b border-[var(--line)]">
                      <td className="w-28 py-1.5 align-top text-[var(--ink-3)]">Dokter</td>
                      <td className="py-1.5 font-medium text-[var(--ink)] break-words">
                        {selectedOrder.prescriber?.nama_lengkap || "-"}
                      </td>
                    </tr>
                    <tr className="border-b border-[var(--line)]">
                      <td className="w-28 py-1.5 align-top text-[var(--ink-3)]">Diagnosis</td>
                      <td className="py-1.5 font-medium text-[var(--ink)] break-words">{selectedOrder.diagnosis || "-"}</td>
                    </tr>
                    <tr className="border-b border-[var(--line)]">
                      <td className="w-28 py-1.5 align-top text-[var(--ink-3)]">Ruang Asal</td>
                      <td className="py-1.5 font-medium text-[var(--ink)] break-words">{selectedOrder.source_room?.name || "-"}</td>
                    </tr>
                    <tr className="border-b border-[var(--line)]">
                      <td className="w-28 py-1.5 align-top text-[var(--ink-3)]">Waktu Order</td>
                      <td className="py-1.5 font-mono text-[var(--ink)] break-words">
                        {selectedOrder.created_at ? new Date(selectedOrder.created_at).toLocaleString("id-ID") : "-"}
                      </td>
                    </tr>
                    <tr>
                      <td className="w-28 py-1.5 align-top text-[var(--ink-3)]">Prioritas</td>
                      <td className="py-1.5">
                        <Badge variant={selectedOrder.priority === "urgent" ? "destructive" : "outline"} className="rounded-[4px] text-[10px]">
                          {selectedOrder.priority === "urgent" ? "Urgent" : "Normal"}
                        </Badge>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </OrderDetailInfoButton>
            </div>
          </div>

          {deliveredItems.length === 0 ? (
            <div className="rounded-[6px] border border-[var(--line)] bg-[var(--subtle)] py-8 text-center text-[var(--ink-3)]">
              <AlertCircle className="h-6 w-6 mx-auto mb-2 opacity-40" />
              <p className="text-xs">Belum ada obat yang diserahkan untuk diretur</p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-[6px] border border-[var(--line)] bg-[var(--canvas)]">
              <table className="w-full table-fixed border-collapse text-xs">
                <colgroup>
                  <col className="w-[30%]" />
                  <col className="w-[8%]" />
                  <col className="w-[10%]" />
                  <col className="w-[8%]" />
                  <col className="w-[8%]" />
                  <col className="w-[11%]" />
                  <col className="w-[13%]" />
                  <col className="w-[12%]" />
                </colgroup>
                <thead>
                  <tr className="border-b border-[var(--line)] bg-[var(--subtle)] text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
                    <th className="py-2 px-3 text-left">Obat</th>
                    <th className="py-2 px-2 text-right">Pesan</th>
                    <th className="py-2 px-2 text-right">Serah</th>
                    <th className="py-2 px-2 text-right">Retur</th>
                    <th className="py-2 px-2 text-right">Sisa</th>
                    <th className="py-2 px-3 text-right">Harga</th>
                    <th className="py-2 px-3 text-right">Subtotal</th>
                    <th className="py-2 px-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)]">
                  {displayedDeliveredItems.map((item) => {
                    const returnableQty = (item.dispensed_qty || 0) - (item.returned_qty || 0);
                    const unitPrice = getUnitPrice(item);
                    const returnableSubtotal = unitPrice * Number(returnableQty || 0);

                    return (
                      <tr key={item.id} className="hover:bg-[var(--subtle)]/60 transition-colors">
                        <td className="py-2.5 px-3 align-middle">
                          <div className="truncate font-medium text-[var(--ink)]" title={item.medicine?.name || "Obat"}>
                            {item.medicine?.name || "Obat"}
                          </div>
                        </td>
                        <td className="py-2.5 px-2 align-middle text-right font-mono tabular-nums text-[var(--ink-2)]">
                          {item.quantity}
                        </td>
                        <td className="py-2.5 px-2 align-middle text-right font-mono tabular-nums text-[var(--ink-2)]">
                          {item.dispensed_qty || 0}
                        </td>
                        <td className="py-2.5 px-2 align-middle text-right font-mono tabular-nums text-[var(--ink-3)]">
                          {item.returned_qty || 0}
                        </td>
                        <td className="py-2.5 px-2 align-middle text-right font-mono tabular-nums">
                          <span
                            className={cn(
                              "inline-flex min-w-[24px] justify-center rounded-[4px] px-1.5 py-0.5 text-[11px] font-semibold",
                              returnableQty > 0
                                ? "bg-[var(--wa-tint)] text-[var(--wa-ink)]"
                                : "bg-[var(--subtle)] text-[var(--ink-3)]",
                            )}
                          >
                            {returnableQty}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 align-middle text-right font-mono tabular-nums text-[var(--ink-2)] whitespace-nowrap">
                          {formatRupiah(unitPrice)}
                        </td>
                        <td className="py-2.5 px-3 align-middle text-right font-mono font-semibold tabular-nums text-[var(--ink)] whitespace-nowrap">
                          {formatRupiah(returnableSubtotal)}
                        </td>
                        <td className="py-2.5 px-3 align-middle text-right">
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-7 rounded-[5px] px-2.5 text-xs gap-1"
                            onClick={() => handleOpenReturnDialog(item)}
                            disabled={returnableQty <= 0 || !canReturn || readOnly}
                          >
                            <RotateCcw className="h-3 w-3" />
                            Return
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Return History */}
      {selectedOrder && returns.length > 0 && (
        <section className="space-y-3 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <History className="h-3.5 w-3.5 text-[var(--ink-3)]" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                Riwayat Pengembalian
              </h3>
              <span className="rounded-[4px] border border-[var(--line)] bg-[var(--subtle)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--ink-2)]">
                {returns.length}
              </span>
            </div>
            {returns.length > 5 && (
              <Button
                variant="outline"
                size="sm"
                className="h-7 rounded-[5px] px-2.5 text-[11px]"
                onClick={() => setShowAllReturns((prev) => !prev)}
              >
                {showAllReturns ? "Ringkas" : `Lihat Semua (${returns.length})`}
              </Button>
            )}
          </div>
          <div className="overflow-x-auto rounded-[6px] border border-[var(--line)] bg-[var(--canvas)]">
            <table className="w-full table-fixed border-collapse text-xs">
              <colgroup>
                <col className="w-[28%]" />
                <col className="w-[8%]" />
                <col className="w-[12%]" />
                <col className="w-[24%]" />
                <col className="w-[10%]" />
                <col className="w-[18%]" />
              </colgroup>
              <thead>
                <tr className="border-b border-[var(--line)] bg-[var(--subtle)] text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
                  <th className="py-2 px-3 text-left">Obat</th>
                  <th className="py-2 px-2 text-right">Qty</th>
                  <th className="py-2 px-3 text-left">Kondisi</th>
                  <th className="py-2 px-3 text-left">Alasan</th>
                  <th className="py-2 px-3 text-center">Restock</th>
                  <th className="py-2 px-3 text-right">Waktu</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {displayedReturns.map((ret) => (
                  <tr key={ret.id} className="hover:bg-[var(--subtle)]/60">
                    <td className="py-2 px-3 align-middle">
                      <div className="truncate font-medium text-[var(--ink)]" title={ret.medicine?.name || "Obat"}>
                        {ret.medicine?.name || "Obat"}
                      </div>
                    </td>
                    <td className="py-2 px-2 align-middle text-right font-mono font-medium tabular-nums text-[var(--ink)]">
                      {ret.quantity}
                    </td>
                    <td className="py-2 px-3 align-middle capitalize text-[var(--ink-2)] truncate">
                      {ret.condition}
                    </td>
                    <td className="py-2 px-3 align-middle text-[var(--ink-2)] truncate" title={ret.return_reason}>
                      {ret.return_reason}
                    </td>
                    <td className="py-2 px-3 align-middle text-center">
                      <Badge
                        variant="outline"
                        className={cn(
                          "rounded-[4px] text-[10px]",
                          ret.is_restocked
                            ? "border-[var(--wa)]/30 bg-[var(--wa-tint)] text-[var(--wa-ink)]"
                            : "border-[var(--line)] bg-[var(--subtle)] text-[var(--ink-3)]",
                        )}
                      >
                        {ret.is_restocked ? "Ya" : "Tidak"}
                      </Badge>
                    </td>
                    <td className="py-2 px-3 align-middle text-right font-mono text-[11px] text-[var(--ink-3)] whitespace-nowrap">
                      {ret.created_at ? new Date(ret.created_at).toLocaleString("id-ID") : "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Return Sheet Drawer */}
      <Sheet open={showReturnDialog} onOpenChange={setShowReturnDialog}>
        <SheetContent
          side="right"
          className="w-full sm:max-w-[500px] p-0 gap-0 flex flex-col bg-[var(--canvas)] border-l border-[var(--line)]"
        >
          <SheetHeader className="px-5 py-4 border-b border-[var(--line)] bg-[var(--canvas)] shrink-0">
            <div className="flex items-center gap-3 pr-8">
              <div className="flex size-8 items-center justify-center rounded-[6px] bg-[var(--wa-tint)] text-[var(--wa)] shrink-0">
                <RotateCcw className="h-4 w-4" />
              </div>
              <div className="min-w-0 text-left">
                <SheetTitle className="text-sm font-semibold text-[var(--ink)]">
                  Pengembalian Obat
                </SheetTitle>
                <SheetDescription className="text-xs text-[var(--ink-3)] truncate">
                  {returnItem?.medicine?.name || "Obat"}
                </SheetDescription>
              </div>
            </div>
          </SheetHeader>

          <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[var(--line)]">
            {/* Ringkasan Qty Obat */}
            <div className="grid grid-cols-4 gap-3 bg-[var(--subtle)] px-5 py-3">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">Dipesan</div>
                <div className="mt-0.5 font-mono text-xs font-semibold text-[var(--ink)]">{returnItem?.quantity || 0}</div>
              </div>
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">Diserahkan</div>
                <div className="mt-0.5 font-mono text-xs font-semibold text-[var(--ink)]">{returnItem?.dispensed_qty || 0}</div>
              </div>
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">Diretur</div>
                <div className="mt-0.5 font-mono text-xs font-semibold text-[var(--ink-2)]">{returnItem?.returned_qty || 0}</div>
              </div>
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">Sisa Retur</div>
                <div className="mt-0.5 font-mono text-xs font-bold text-[var(--wa-ink)]">
                  {maxReturnQty} {returnItem?.unit || ""}
                </div>
              </div>
            </div>

            {/* Detail Pengembalian */}
            <section className="bg-[var(--canvas)] p-5 space-y-3.5">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                  Detail Pengembalian
                </h4>
                <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">
                  Masukkan jumlah obat yang dikembalikan beserta alasan dan kondisinya.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label className="text-[11px] font-medium text-[var(--ink-2)]">
                    Jumlah Dikembalikan <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    type="number"
                    className="h-8 rounded-[5px] font-mono text-xs"
                    min={1}
                    max={maxReturnQty}
                    value={returnForm.quantity}
                    onChange={(e) =>
                      setReturnForm({ ...returnForm, quantity: parseInt(e.target.value) || 1 })
                    }
                  />
                  <p className="text-[11px] text-[var(--ink-3)]">
                    Maksimal <span className="font-mono font-medium text-[var(--ink)]">{maxReturnQty}</span> {returnItem?.unit}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-[11px] font-medium text-[var(--ink-2)]">
                    Kondisi Obat
                  </Label>
                  <Select
                    value={returnForm.condition}
                    onValueChange={(value) =>
                      setReturnForm({
                        ...returnForm,
                        condition: value,
                        is_restocked: value === "baik" ? returnForm.is_restocked : false,
                      })
                    }
                  >
                    <SelectTrigger className="h-8 rounded-[5px] text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="baik" className="text-xs">Baik</SelectItem>
                      <SelectItem value="rusak" className="text-xs">Rusak</SelectItem>
                      <SelectItem value="kadaluarsa" className="text-xs">Kadaluarsa</SelectItem>
                      <SelectItem value="terkontaminasi" className="text-xs">Terkontaminasi</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-[var(--ink-2)]">
                  Alasan Pengembalian <span className="text-destructive">*</span>
                </Label>
                <Select
                  value={returnForm.return_reason}
                  onValueChange={(value) => setReturnForm({ ...returnForm, return_reason: value })}
                >
                  <SelectTrigger className="h-8 rounded-[5px] text-xs">
                    <SelectValue placeholder="Pilih alasan pengembalian" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="pasien_meninggal" className="text-xs">Pasien Meninggal</SelectItem>
                    <SelectItem value="alergi" className="text-xs">Alergi</SelectItem>
                    <SelectItem value="efek_samping" className="text-xs">Efek Samping</SelectItem>
                    <SelectItem value="tidak_mau_minum" className="text-xs">Pasien Tidak Mau Minum</SelectItem>
                    <SelectItem value="penggantian_obat" className="text-xs">Penggantian Obat</SelectItem>
                    <SelectItem value="kelebihan_dosis" className="text-xs">Kelebihan Dosis</SelectItem>
                    <SelectItem value="lainnya" className="text-xs">Lainnya</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </section>

            {/* Restock & Catatan */}
            <section className="bg-[var(--subtle)] p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-3 rounded-[6px] border border-[var(--line)] bg-[var(--canvas)] px-3.5 py-2.5">
                <div className="space-y-0.5">
                  <Label htmlFor="is_restocked" className="text-xs font-medium text-[var(--ink)] cursor-pointer">
                    Kembalikan ke Stok
                  </Label>
                  <p className="text-[11px] text-[var(--ink-3)]">
                    {returnForm.condition !== "baik"
                      ? "Obat tidak dalam kondisi baik tidak bisa di-restock"
                      : "Stok ruangan apotek akan bertambah sesuai jumlah retur"}
                  </p>
                </div>
                <Switch
                  id="is_restocked"
                  checked={returnForm.is_restocked}
                  onCheckedChange={(checked) =>
                    setReturnForm({ ...returnForm, is_restocked: checked })
                  }
                  disabled={returnForm.condition !== "baik"}
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-[var(--ink-2)]">
                  Catatan Tambahan
                </Label>
                <Textarea
                  className="rounded-[5px] bg-[var(--canvas)] resize-none text-xs"
                  placeholder="Catatan pengembalian (opsional)..."
                  value={returnForm.notes}
                  onChange={(e) => setReturnForm({ ...returnForm, notes: e.target.value })}
                  rows={3}
                />
              </div>
            </section>
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-[var(--line)] bg-[var(--canvas)] px-5 py-3.5 shrink-0">
            <Button
              type="button"
              variant="outline"
              className="h-8 rounded-[5px] px-4 text-xs font-medium"
              onClick={() => setShowReturnDialog(false)}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="brand"
              className="h-8 rounded-[5px] px-4 text-xs font-semibold gap-1.5"
              onClick={handleSubmitReturn}
              disabled={submitting || !canReturn || readOnly}
            >
              {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />}
              Simpan Pengembalian
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
