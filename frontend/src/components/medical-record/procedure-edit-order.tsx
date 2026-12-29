import { useState, useEffect, useMemo, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Combobox, type ComboboxOption } from "@/components/ui/combobox";
import { useToast } from "@/hooks/use-toast";
import { usePermission } from "@/hooks/usePermission";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Loader2,
  TestTube,
  ScanLine,
  Stethoscope,
  Plus,
  Pencil,
  Trash2,
  Check,
  X,
} from "lucide-react";
import { procedureOrdersApi, PROCEDURE_ORDER_STATUS } from "@/lib/api";
import type { ProcedureOrder, ProcedureOrderItem, Procedure } from "@/lib/api/procedure-orders";
import { OrderDetailInfoButton } from "./order-detail-info-button";
import { cn } from "@/lib/utils";

interface ProcedureEditOrderProps {
  visitId: number;
  orderType: "laboratory" | "radiology" | "surgery";
  readOnly?: boolean;
}

interface ApiErrorShape {
  response?: {
    data?: {
      error?: string;
    };
  };
}

export function ProcedureEditOrder({
  visitId,
  orderType,
  readOnly = false,
}: ProcedureEditOrderProps) {
  const { toast } = useToast();
  const { hasPermission } = usePermission();
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [savingItemId, setSavingItemId] = useState<number | null>(null);
  const [orders, setOrders] = useState<ProcedureOrder[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<ProcedureOrder | null>(null);
  const [availableProcedures, setAvailableProcedures] = useState<Procedure[]>([]);

  // Inline Quick-Add state
  const [newProcedureId, setNewProcedureId] = useState<string>("");
  const [newNotes, setNewNotes] = useState<string>("");

  // Inline Row Edit state
  const [editingItemId, setEditingItemId] = useState<number | null>(null);
  const [editingNotes, setEditingNotes] = useState<string>("");

  const [deleteConfirmItem, setDeleteConfirmItem] = useState<ProcedureOrderItem | null>(null);

  const canEdit = hasPermission("procedure_orders.edit") && !readOnly;

  const getApiErrorMessage = useCallback((error: unknown, fallback: string) => {
    const apiError = error as ApiErrorShape;
    return apiError.response?.data?.error || fallback;
  }, []);

  const orderTypeConfig = useMemo(() => {
    switch (orderType) {
      case "laboratory":
        return {
          title: "Edit Order Laboratorium",
          shortLabel: "Laboratorium",
          icon: TestTube,
          emptyMessage: "Tidak ada order laboratorium untuk dikerjakan",
        };
      case "radiology":
        return {
          title: "Edit Order Radiologi",
          shortLabel: "Radiologi",
          icon: ScanLine,
          emptyMessage: "Tidak ada order radiologi untuk dikerjakan",
        };
      case "surgery":
        return {
          title: "Edit Order Operasi",
          shortLabel: "Operasi",
          icon: Stethoscope,
          emptyMessage: "Tidak ada order operasi untuk dikerjakan",
        };
    }
  }, [orderType]);

  useEffect(() => {
    loadOrders();
  }, [visitId, orderType]);

  useEffect(() => {
    if (selectedOrder?.target_room_id) {
      loadAvailableProcedures(selectedOrder.target_room_id);
    }
  }, [selectedOrder?.target_room_id]);

  const loadOrders = async (preferredOrderId?: number) => {
    setLoading(true);
    try {
      const res = await procedureOrdersApi.getAll({
        target_visit_id: visitId,
        order_type: orderType,
      });
      const data = res.data || [];
      setOrders(data);

      const targetId = preferredOrderId ?? selectedOrder?.id;
      const matching = targetId
        ? data.find((o: ProcedureOrder) => o.id === targetId)
        : undefined;
      const activeOrder =
        matching ||
        data.find((o: ProcedureOrder) => o.status === "pending" || o.status === "in_progress") ||
        data[0] ||
        null;

      setSelectedOrder(activeOrder);
    } catch (error) {
      console.error("Error loading orders:", error);
      toast({
        variant: "destructive",
        title: "Error",
        description: "Gagal memuat data order",
      });
    } finally {
      setLoading(false);
    }
  };

  const loadAvailableProcedures = async (roomId: number) => {
    try {
      const res = await procedureOrdersApi.getProceduresByRoom(roomId);
      setAvailableProcedures(res.data || []);
    } catch (error) {
      console.error("Error loading available procedures:", error);
    }
  };

  const procedureOptions: ComboboxOption[] = useMemo(() => {
    const existingProcedureIds = new Set(
      selectedOrder?.items?.map((item) => item.procedure_id) || [],
    );

    return availableProcedures
      .filter((p) => !existingProcedureIds.has(p.id))
      .map((p) => ({
        value: String(p.id),
        label: p.name,
        badge: p.code || undefined,
      }));
  }, [availableProcedures, selectedOrder?.items]);

  const handleAddItem = async () => {
    if (!selectedOrder) return;
    const procedureId = Number(newProcedureId);
    if (!procedureId) {
      toast({ variant: "destructive", title: "Pilih tindakan terlebih dahulu" });
      return;
    }

    setAdding(true);
    try {
      await procedureOrdersApi.addItem(selectedOrder.id, {
        procedure_id: procedureId,
        notes: newNotes.trim(),
      });

      toast({ title: "Berhasil", description: "Tindakan berhasil ditambahkan" });
      setNewProcedureId("");
      setNewNotes("");
      await loadOrders(selectedOrder.id);
      window.dispatchEvent(new CustomEvent("refresh-print-options"));
      window.dispatchEvent(new CustomEvent("refresh-final-visit"));
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Error",
        description: getApiErrorMessage(error, "Gagal menambahkan tindakan"),
      });
    } finally {
      setAdding(false);
    }
  };

  const startInlineEdit = (item: ProcedureOrderItem) => {
    if (!item.id) return;
    setEditingItemId(item.id);
    setEditingNotes(item.notes || "");
  };

  const cancelInlineEdit = () => {
    setEditingItemId(null);
    setEditingNotes("");
  };

  const handleSaveInlineEdit = async (item: ProcedureOrderItem) => {
    if (!selectedOrder || !item.id) return;
    setSavingItemId(item.id);
    try {
      await procedureOrdersApi.updateItem(selectedOrder.id, item.id, {
        notes: editingNotes.trim(),
      });

      toast({ title: "Berhasil", description: "Catatan tindakan diperbarui" });
      setEditingItemId(null);
      setEditingNotes("");
      await loadOrders(selectedOrder.id);
      window.dispatchEvent(new CustomEvent("refresh-print-options"));
      window.dispatchEvent(new CustomEvent("refresh-final-visit"));
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Error",
        description: getApiErrorMessage(error, "Gagal memperbarui tindakan"),
      });
    } finally {
      setSavingItemId(null);
    }
  };

  const handleConfirmDeleteItem = async () => {
    const item = deleteConfirmItem;
    if (!item || !selectedOrder || !item.id) return;
    setDeleteConfirmItem(null);

    try {
      await procedureOrdersApi.deleteItem(selectedOrder.id, item.id);
      toast({ title: "Berhasil", description: "Tindakan berhasil dihapus" });
      if (editingItemId === item.id) {
        cancelInlineEdit();
      }
      await loadOrders(selectedOrder.id);
      window.dispatchEvent(new CustomEvent("refresh-print-options"));
      window.dispatchEvent(new CustomEvent("refresh-final-visit"));
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Error",
        description: getApiErrorMessage(error, "Gagal menghapus tindakan"),
      });
    }
  };

  const getStatusBadge = (status: string) => {
    const config = PROCEDURE_ORDER_STATUS[status as keyof typeof PROCEDURE_ORDER_STATUS] || {
      label: status,
      variant: "secondary" as const,
    };
    const toneClass =
      status === "completed"
        ? "border-[var(--wa)]/30 bg-[var(--wa-tint)] text-[var(--wa)]"
        : status === "in_progress"
          ? "border-sky-200 bg-sky-50 text-sky-700"
          : status === "cancelled"
            ? "border-red-200 bg-red-50 text-red-700"
            : "border-amber-200 bg-amber-50 text-amber-700";

    return (
      <Badge
        variant="outline"
        className={cn(
          "h-6 rounded-[4px] px-2 text-[10px] font-semibold uppercase tracking-wider",
          toneClass,
        )}
      >
        {config.label}
      </Badge>
    );
  };

  const getItemStatusBadge = (status: string) => {
    switch (status) {
      case "pending":
        return (
          <Badge
            variant="outline"
            className="h-5 rounded-[4px] border-amber-200 bg-amber-50 px-1.5 text-[10px] font-semibold uppercase tracking-wider text-amber-700"
          >
            Menunggu
          </Badge>
        );
      case "in_progress":
        return (
          <Badge
            variant="outline"
            className="h-5 rounded-[4px] border-sky-200 bg-sky-50 px-1.5 text-[10px] font-semibold uppercase tracking-wider text-sky-700"
          >
            Dikerjakan
          </Badge>
        );
      case "completed":
        return (
          <Badge
            variant="outline"
            className="h-5 rounded-[4px] border-[var(--wa)]/30 bg-[var(--wa-tint)] px-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--wa)]"
          >
            Selesai
          </Badge>
        );
      case "cancelled":
        return (
          <Badge
            variant="outline"
            className="h-5 rounded-[4px] border-red-200 bg-red-50 px-1.5 text-[10px] font-semibold uppercase tracking-wider text-red-700"
          >
            Dibatalkan
          </Badge>
        );
      default:
        return (
          <Badge
            variant="outline"
            className="h-5 rounded-[4px] px-1.5 text-[10px] font-semibold uppercase tracking-wider"
          >
            {status}
          </Badge>
        );
    }
  };

  const canModifyOrder = (order: ProcedureOrder | null) => {
    if (!order) return false;
    return order.status === "pending" || order.status === "in_progress";
  };

  const canModifyItem = (item: ProcedureOrderItem) => {
    return item.status === "pending";
  };

  const Icon = orderTypeConfig.icon;
  const showActionsCol = canEdit && canModifyOrder(selectedOrder);

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-12 text-xs text-[var(--ink-3)]">
        <Loader2 className="h-4 w-4 animate-spin text-[var(--wa)]" />
        <span>Memuat data order...</span>
      </div>
    );
  }

  if (orders.length === 0) {
    return (
      <div className="py-12 text-center">
        <p className="text-xs font-medium text-[var(--ink-2)]">{orderTypeConfig.emptyMessage}</p>
      </div>
    );
  }

  return (
    <div className="min-w-0">
      {selectedOrder && (
        <div className="min-w-0">
          {/* Flat Header Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[var(--line)] pb-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex size-7 shrink-0 items-center justify-center rounded-[5px] bg-[var(--wa-tint)] text-[var(--wa)]">
                <Icon className="h-3.5 w-3.5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                    Daftar Pemeriksaan
                  </h3>
                  <span className="rounded-[4px] bg-[var(--subtle)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--ink-3)]">
                    {selectedOrder.items?.length || 0}
                  </span>
                </div>
                <p className="font-mono text-[11px] text-[var(--ink-3)]">
                  {selectedOrder.order_number}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {orders.length > 1 && (
                <Select
                  value={selectedOrder.id.toString()}
                  onValueChange={(val) => {
                    const order = orders.find((o) => o.id === Number(val));
                    if (order) {
                      setSelectedOrder(order);
                      cancelInlineEdit();
                    }
                  }}
                >
                  <SelectTrigger className="h-8 w-[170px] rounded-[5px] bg-[var(--subtle)] font-mono text-xs">
                    <SelectValue placeholder="Pilih order" />
                  </SelectTrigger>
                  <SelectContent>
                    {orders.map((order) => (
                      <SelectItem
                        key={order.id}
                        value={order.id.toString()}
                        className="font-mono text-xs"
                      >
                        {order.order_number}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              {getStatusBadge(selectedOrder.status)}

              <OrderDetailInfoButton
                title={`Detail Order ${orderTypeConfig.shortLabel}`}
                tooltip={`Lihat detail order ${orderTypeConfig.shortLabel.toLowerCase()}`}
                className="h-8 w-8 rounded-[5px] border-[var(--line)]"
              >
                <table className="w-full table-fixed text-xs">
                  <tbody>
                    <tr className="border-b border-[var(--line)]">
                      <td className="w-28 py-1.5 align-top text-[var(--ink-3)]">Nama Pasien</td>
                      <td className="py-1.5 font-medium break-words text-[var(--ink)]">
                        {selectedOrder.registration?.patient?.nama_lengkap ||
                          selectedOrder.source_visit?.registration?.patient?.nama_lengkap ||
                          "-"}
                      </td>
                    </tr>
                    <tr className="border-b border-[var(--line)]">
                      <td className="w-28 py-1.5 align-top text-[var(--ink-3)]">No. RM</td>
                      <td className="py-1.5 font-mono font-medium break-words text-[var(--ink)]">
                        {selectedOrder.registration?.patient?.no_rm ||
                          selectedOrder.source_visit?.registration?.patient?.no_rm ||
                          "-"}
                      </td>
                    </tr>
                    <tr className="border-b border-[var(--line)]">
                      <td className="w-28 py-1.5 align-top text-[var(--ink-3)]">Dokter</td>
                      <td className="py-1.5 font-medium break-words text-[var(--ink)]">
                        {selectedOrder.ordered_by?.nama_lengkap || "-"}
                      </td>
                    </tr>
                    <tr className="border-b border-[var(--line)]">
                      <td className="w-28 py-1.5 align-top text-[var(--ink-3)]">Tanggal Order</td>
                      <td className="py-1.5 font-mono font-medium break-words text-[var(--ink)]">
                        {selectedOrder.created_at
                          ? new Date(selectedOrder.created_at).toLocaleString("id-ID")
                          : "-"}
                      </td>
                    </tr>
                    <tr className="border-b border-[var(--line)]">
                      <td className="w-28 py-1.5 align-top text-[var(--ink-3)]">No. Order</td>
                      <td className="py-1.5 font-mono font-medium break-words text-[var(--ink)]">
                        {selectedOrder.order_number || "-"}
                      </td>
                    </tr>
                    <tr className="border-b border-[var(--line)]">
                      <td className="w-28 py-1.5 align-top text-[var(--ink-3)]">Jumlah Item</td>
                      <td className="py-1.5 font-mono font-medium break-words text-[var(--ink)]">
                        {selectedOrder.items?.length || 0}
                      </td>
                    </tr>
                    {selectedOrder.diagnosis && (
                      <tr className="border-b border-[var(--line)]">
                        <td className="w-28 py-1.5 align-top text-[var(--ink-3)]">Diagnosis</td>
                        <td className="py-1.5 font-medium break-words text-[var(--ink)]">
                          {selectedOrder.diagnosis}
                        </td>
                      </tr>
                    )}
                    {selectedOrder.notes && (
                      <tr>
                        <td className="w-28 py-1.5 align-top text-[var(--ink-3)]">Catatan Order</td>
                        <td className="py-1.5 font-medium break-words text-[var(--ink)]">
                          {selectedOrder.notes}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </OrderDetailInfoButton>
            </div>
          </div>

          {/* Inline Quick-Add Bar (Flat, No Nested Card) */}
          {showActionsCol && (
            <div className="border-b border-[var(--line)] py-3">
              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-12 items-end">
                <div className="space-y-1 md:col-span-6">
                  <Label className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
                    Tambah Tindakan {orderTypeConfig.shortLabel}
                  </Label>
                  <Combobox
                    options={procedureOptions}
                    value={newProcedureId}
                    onValueChange={setNewProcedureId}
                    placeholder="Cari dan pilih prosedur..."
                    searchPlaceholder="Ketik nama atau kode prosedur..."
                    emptyText="Semua prosedur sudah ditambahkan atau tidak ditemukan."
                    className="h-8 rounded-[5px] bg-[var(--canvas)] text-xs"
                  />
                </div>

                <div className="space-y-1 md:col-span-4">
                  <Label className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
                    Catatan (Opsional)
                  </Label>
                  <Input
                    value={newNotes}
                    onChange={(e) => setNewNotes(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && newProcedureId && !adding) {
                        e.preventDefault();
                        void handleAddItem();
                      }
                    }}
                    placeholder="Catatan singkat tindakan..."
                    className="h-8 rounded-[5px] bg-[var(--canvas)] text-xs"
                  />
                </div>

                <div className="md:col-span-2">
                  <Button
                    type="button"
                    variant="brand"
                    size="sm"
                    onClick={() => void handleAddItem()}
                    disabled={adding || !newProcedureId}
                    className="h-8 w-full rounded-[5px] text-xs gap-1.5"
                  >
                    {adding ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Plus className="h-3.5 w-3.5" />
                    )}
                    Tambah
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* Fixed-Width Inline-Editable Table */}
          <div className="mt-3 overflow-hidden rounded-[6px] border border-[var(--line)] bg-[var(--canvas)]">
            <table className="w-full table-fixed border-collapse text-left text-xs">
            <colgroup>
              <col className="w-[46px]" />
              <col className="w-[34%]" />
              <col className="w-[120px]" />
              <col />
              <col className="w-[106px]" />
              {showActionsCol && <col className="w-[84px]" />}
            </colgroup>
            <thead>
              <tr className="border-b border-[var(--line)] bg-[var(--subtle)]/70 text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
                <th className="px-3 py-2 text-center">No</th>
                <th className="px-3 py-2">Nama Prosedur</th>
                <th className="px-3 py-2">Kode</th>
                <th className="px-3 py-2">Catatan</th>
                <th className="px-3 py-2">Status</th>
                {showActionsCol && <th className="px-3 py-2 text-center">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)]">
              {!selectedOrder.items?.length ? (
                <tr>
                  <td
                    colSpan={showActionsCol ? 6 : 5}
                    className="py-10 text-center text-xs text-[var(--ink-3)]"
                  >
                    Belum ada prosedur dalam order ini
                  </td>
                </tr>
              ) : (
                selectedOrder.items.map((item, idx) => {
                  const isRowEditing = editingItemId === item.id;
                  const isRowSaving = savingItemId === item.id;
                  const editable = showActionsCol && canModifyItem(item);

                  return (
                    <tr
                      key={item.id}
                      className={cn(
                        "transition-colors",
                        isRowEditing ? "bg-[var(--wa-tint)]/30" : "hover:bg-[var(--subtle)]/50",
                      )}
                    >
                      <td className="px-3 py-2 text-center font-mono text-[var(--ink-3)]">
                        {idx + 1}
                      </td>
                      <td
                        className="truncate px-3 py-2 font-medium text-[var(--ink)]"
                        title={item.procedure?.name}
                      >
                        {item.procedure?.name}
                      </td>
                      <td className="truncate px-3 py-2 font-mono text-[var(--ink-2)]">
                        {item.procedure?.code || "-"}
                      </td>
                      <td className="px-3 py-1.5">
                        {isRowEditing ? (
                          <Input
                            autoFocus
                            value={editingNotes}
                            onChange={(e) => setEditingNotes(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                void handleSaveInlineEdit(item);
                              } else if (e.key === "Escape") {
                                cancelInlineEdit();
                              }
                            }}
                            placeholder="Ketik catatan lalu Enter..."
                            className="h-7 w-full rounded-[5px] bg-[var(--canvas)] text-xs"
                          />
                        ) : (
                          <div
                            onClick={() => editable && startInlineEdit(item)}
                            className={cn(
                              "flex h-7 items-center truncate text-xs text-[var(--ink-2)]",
                              editable && "cursor-text hover:text-[var(--ink)]",
                            )}
                            title={item.notes || (editable ? "Klik untuk edit catatan" : undefined)}
                          >
                            {item.notes || <span className="text-[var(--ink-3)]">-</span>}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2">{getItemStatusBadge(item.status)}</td>
                      {showActionsCol && (
                        <td className="px-2 py-1.5 text-center">
                          {isRowEditing ? (
                            <div className="inline-flex items-center justify-center gap-1">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                disabled={isRowSaving}
                                className="h-7 w-7 rounded-[5px] text-[var(--wa)] hover:bg-[var(--wa-tint)]"
                                onClick={() => void handleSaveInlineEdit(item)}
                                title="Simpan catatan"
                              >
                                {isRowSaving ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Check className="h-3.5 w-3.5" />
                                )}
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                disabled={isRowSaving}
                                className="h-7 w-7 rounded-[5px] text-[var(--ink-3)] hover:bg-[var(--subtle)] hover:text-[var(--ink)]"
                                onClick={cancelInlineEdit}
                                title="Batal"
                              >
                                <X className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          ) : editable ? (
                            <div className="inline-flex items-center justify-center gap-1">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 rounded-[5px] text-[var(--ink-2)] hover:text-[var(--ink)]"
                                onClick={() => startInlineEdit(item)}
                                title="Edit catatan"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 rounded-[5px] text-[var(--ink-3)] hover:bg-red-50 hover:text-red-700"
                                onClick={() => setDeleteConfirmItem(item)}
                                title="Hapus tindakan"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          ) : null}
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
            </table>
          </div>

          {/* Clinical Notes Footer Strip */}
          {selectedOrder.clinical_notes && selectedOrder.clinical_notes.trim() !== "-" && (
            <div className="pt-3 text-xs">
              <span className="mr-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--ink-3)]">
                Catatan Klinis:
              </span>
              <span className="text-[var(--ink-2)]">{selectedOrder.clinical_notes}</span>
            </div>
          )}
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      <AlertDialog
        open={!!deleteConfirmItem}
        onOpenChange={(open) => !open && setDeleteConfirmItem(null)}
      >
        <AlertDialogContent className="max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus Tindakan?</AlertDialogTitle>
            <AlertDialogDescription>
              Tindakan <strong>{deleteConfirmItem?.procedure?.name}</strong> akan dihapus dari order ini.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-8 rounded-[5px] text-xs">Batal</AlertDialogCancel>
            <AlertDialogAction
              className="h-8 rounded-[5px] bg-[#B91C1C] text-xs text-white hover:bg-[#991B1B]"
              onClick={handleConfirmDeleteItem}
            >
              Ya, Hapus
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export default ProcedureEditOrder;
