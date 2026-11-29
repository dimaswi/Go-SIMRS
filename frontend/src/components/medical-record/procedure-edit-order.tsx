import { useState, useEffect, useMemo, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useToast } from "@/hooks/use-toast";
import { usePermission } from "@/hooks/usePermission";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
  Search,
  AlertCircle,
} from "lucide-react";
import { procedureOrdersApi, PROCEDURE_ORDER_STATUS } from "@/lib/api";
import type { ProcedureOrder, ProcedureOrderItem, Procedure } from "@/lib/api/procedure-orders";
import { OrderDetailInfoButton } from "./order-detail-info-button";

interface ProcedureEditOrderProps {
  visitId: number;
  orderType: "laboratory" | "radiology" | "surgery";
  readOnly?: boolean;
}

interface ItemFormData {
  procedure_id: number;
  procedureName: string;
  notes: string;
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
  readOnly = false 
}: ProcedureEditOrderProps) {
  const { toast } = useToast();
  const { hasPermission } = usePermission();
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [orders, setOrders] = useState<ProcedureOrder[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<ProcedureOrder | null>(null);
  const [availableProcedures, setAvailableProcedures] = useState<Procedure[]>([]);
  
  // Dialog states
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [showEditDialog, setShowEditDialog] = useState(false);
  const [editingItem, setEditingItem] = useState<ProcedureOrderItem | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  
  // Form state
  const [itemForm, setItemForm] = useState<ItemFormData>({
    procedure_id: 0,
    procedureName: "",
    notes: "",
  });
  const [deleteConfirmItem, setDeleteConfirmItem] = useState<ProcedureOrderItem | null>(null);

  const canEdit = hasPermission("procedure_orders.edit") && !readOnly;

  const getApiErrorMessage = useCallback(
    (error: unknown, fallback: string) => {
      const apiError = error as ApiErrorShape;
      return apiError.response?.data?.error || fallback;
    },
    [],
  );

  const orderTypeConfig = useMemo(() => {
    switch (orderType) {
      case "laboratory":
        return {
          title: "Edit Order Laboratorium",
          icon: TestTube,
          emptyMessage: "Tidak ada order laboratorium untuk dikerjakan",
        };
      case "radiology":
        return {
          title: "Edit Order Radiologi",
          icon: ScanLine,
          emptyMessage: "Tidak ada order radiologi untuk dikerjakan",
        };
      case "surgery":
        return {
          title: "Edit Order Operasi",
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

  const loadOrders = async () => {
    setLoading(true);
    try {
      const res = await procedureOrdersApi.getAll({
        target_visit_id: visitId,
        order_type: orderType,
      });
      const data = res.data || [];
      setOrders(data);
      
      // Select first pending/in_progress order
      const activeOrder = data.find(
        (o: ProcedureOrder) => o.status === "pending" || o.status === "in_progress"
      );
      if (activeOrder) {
        setSelectedOrder(activeOrder);
      } else if (data.length > 0) {
        setSelectedOrder(data[0]);
      }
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

  const resetItemForm = useCallback(() => {
    setItemForm({
      procedure_id: 0,
      procedureName: "",
      notes: "",
    });
    setSearchTerm("");
  }, []);

  const openAddDialog = () => {
    resetItemForm();
    setShowAddDialog(true);
  };

  const openEditDialog = (item: ProcedureOrderItem) => {
    setEditingItem(item);
    setItemForm({
      procedure_id: item.procedure_id,
      procedureName: item.procedure?.name || "",
      notes: item.notes || "",
    });
    setShowEditDialog(true);
  };

  const handleAddItem = async () => {
    if (!selectedOrder) return;
    if (!itemForm.procedure_id) {
      toast({ variant: "destructive", title: "Pilih prosedur terlebih dahulu" });
      return;
    }

    setSubmitting(true);
    try {
      await procedureOrdersApi.addItem(selectedOrder.id, {
        procedure_id: itemForm.procedure_id,
        notes: itemForm.notes,
      });
      
      toast({ title: "Berhasil", description: "Prosedur berhasil ditambahkan" });
      setShowAddDialog(false);
      loadOrders();
      // Trigger refresh print options dan final visit
      window.dispatchEvent(new CustomEvent("refresh-print-options"));
      window.dispatchEvent(new CustomEvent("refresh-final-visit"));
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Error",
        description: getApiErrorMessage(error, "Gagal menambahkan prosedur"),
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateItem = async () => {
    if (!selectedOrder || !editingItem) return;

    setSubmitting(true);
    try {
      await procedureOrdersApi.updateItem(selectedOrder.id, editingItem.id!, {
        notes: itemForm.notes,
      });
      
      toast({ title: "Berhasil", description: "Prosedur berhasil diperbarui" });
      setShowEditDialog(false);
      setEditingItem(null);
      loadOrders();
      // Trigger refresh print options dan final visit
      window.dispatchEvent(new CustomEvent("refresh-print-options"));
      window.dispatchEvent(new CustomEvent("refresh-final-visit"));
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Error",
        description: getApiErrorMessage(error, "Gagal memperbarui prosedur"),
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteItem = async (item: ProcedureOrderItem) => {
    if (!selectedOrder) return;
    setDeleteConfirmItem(item);
  };

  const handleConfirmDeleteItem = async () => {
    const item = deleteConfirmItem;
    if (!item || !selectedOrder) return;
    setDeleteConfirmItem(null);

    try {
      await procedureOrdersApi.deleteItem(selectedOrder.id, item.id!);
      toast({ title: "Berhasil", description: "Prosedur berhasil dihapus" });
      loadOrders();
      // Trigger refresh print options dan final visit
      window.dispatchEvent(new CustomEvent("refresh-print-options"));
      window.dispatchEvent(new CustomEvent("refresh-final-visit"));
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Error",
        description: getApiErrorMessage(error, "Gagal menghapus prosedur"),
      });
    }
  };

  const selectProcedure = (procedure: Procedure) => {
    setItemForm(prev => ({
      ...prev,
      procedure_id: procedure.id,
      procedureName: procedure.name,
    }));
    setSearchTerm("");
  };

  const filteredProcedures = useMemo(() => {
    // Filter out procedures already in the order
    const existingProcedureIds = new Set(
      selectedOrder?.items?.map(item => item.procedure_id) || []
    );
    
    let filtered = availableProcedures.filter(
      p => !existingProcedureIds.has(p.id)
    );
    
    if (searchTerm) {
      const lower = searchTerm.toLowerCase();
      filtered = filtered.filter(p =>
        p.name.toLowerCase().includes(lower) ||
        p.code?.toLowerCase().includes(lower)
      );
    }
    
    return filtered.slice(0, 20);
  }, [availableProcedures, searchTerm, selectedOrder?.items]);

  const getStatusBadge = (status: string) => {
    const config = PROCEDURE_ORDER_STATUS[status as keyof typeof PROCEDURE_ORDER_STATUS] || {
      label: status,
      variant: "secondary" as const,
    };
    return (
      <Badge
        variant={config.variant}
        className="h-6 px-2 text-[10px] font-semibold uppercase tracking-wider rounded-none"
      >
        {config.label}
      </Badge>
    );
  };

  const getItemStatusBadge = (status: string) => {
    switch (status) {
      case "pending":
        return (
          <Badge variant="secondary" className="h-5 px-1.5 text-[10px] font-semibold uppercase tracking-wider rounded-none">
            Menunggu
          </Badge>
        );
      case "in_progress":
        return (
          <Badge variant="default" className="h-5 px-1.5 text-[10px] font-semibold uppercase tracking-wider rounded-none">
            Dikerjakan
          </Badge>
        );
      case "completed":
        return (
          <Badge variant="default" className="h-5 px-1.5 text-[10px] font-semibold uppercase tracking-wider rounded-none bg-emerald-600 hover:bg-emerald-600 text-white">
            Selesai
          </Badge>
        );
      case "cancelled":
        return (
          <Badge variant="destructive" className="h-5 px-1.5 text-[10px] font-semibold uppercase tracking-wider rounded-none">
            Dibatalkan
          </Badge>
        );
      default:
        return (
          <Badge variant="outline" className="h-5 px-1.5 text-[10px] font-semibold uppercase tracking-wider rounded-none">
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

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12 gap-2 text-xs text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        <span>Memuat data...</span>
      </div>
    );
  }

  if (orders.length === 0) {
    return (
      <div className="border border-dashed border-neutral-300 dark:border-neutral-700 py-10 flex flex-col items-center justify-center text-muted-foreground">
        <Icon className="h-9 w-9 mb-2 opacity-40" />
        <p className="text-xs">{orderTypeConfig.emptyMessage}</p>
      </div>
    );
  }

  return (
    <div className="space-y-5 min-w-0">
      {orders.length > 1 && (
        <div className="border border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/40 px-3 py-2.5">
          <div className="grid grid-cols-1 gap-2 md:grid-cols-[120px_minmax(0,1fr)_auto] md:items-center">
            <Label className="text-xs font-semibold uppercase tracking-wider text-neutral-700 dark:text-neutral-300">
              Pilih Order
            </Label>
            <Select
              value={selectedOrder?.id.toString()}
              onValueChange={(val) => {
                const order = orders.find((o) => o.id === Number(val));
                if (order) setSelectedOrder(order);
              }}
            >
              <SelectTrigger className="h-8 rounded-none bg-background text-xs font-mono">
                <SelectValue placeholder="Pilih order" />
              </SelectTrigger>
              <SelectContent className="rounded-none">
                {orders.map((order) => (
                  <SelectItem key={order.id} value={order.id.toString()} className="text-xs font-mono">
                    {order.order_number}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {selectedOrder && getStatusBadge(selectedOrder.status)}
          </div>
        </div>
      )}

      {selectedOrder && (
        <section className="space-y-3 min-w-0">
          {/* Items Table Header */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 flex items-center gap-2">
              <Icon className="h-3.5 w-3.5 text-neutral-600 dark:text-neutral-400" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
                Daftar Pemeriksaan
              </h3>
              <span className="text-[11px] font-mono text-muted-foreground">
                ({selectedOrder.items?.length || 0})
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {canEdit && canModifyOrder(selectedOrder) && (
                <Button size="sm" onClick={openAddDialog} className="h-8 px-2.5 text-xs rounded-none gap-1.5">
                  <Plus className="h-3.5 w-3.5" />
                  Tambah Prosedur
                </Button>
              )}
              {getStatusBadge(selectedOrder.status)}
              <OrderDetailInfoButton
                title={`Detail Order ${orderTypeConfig.title}`}
                tooltip={`Lihat detail order ${orderTypeConfig.title.toLowerCase()}`}
                className="h-8 w-8 rounded-none border-neutral-200 dark:border-neutral-800"
              >
                <table className="w-full table-fixed text-xs">
                  <tbody>
                    <tr className="border-b border-neutral-200 dark:border-neutral-800">
                      <td className="w-28 py-1.5 align-top text-muted-foreground">Nama Pasien</td>
                      <td className="py-1.5 font-medium break-words">{selectedOrder.registration?.patient?.nama_lengkap || selectedOrder.source_visit?.registration?.patient?.nama_lengkap || "-"}</td>
                    </tr>
                    <tr className="border-b border-neutral-200 dark:border-neutral-800">
                      <td className="w-28 py-1.5 align-top text-muted-foreground">No. RM</td>
                      <td className="py-1.5 font-medium font-mono break-words">{selectedOrder.registration?.patient?.no_rm || selectedOrder.source_visit?.registration?.patient?.no_rm || "-"}</td>
                    </tr>
                    <tr className="border-b border-neutral-200 dark:border-neutral-800">
                      <td className="w-28 py-1.5 align-top text-muted-foreground">Dokter</td>
                      <td className="py-1.5 font-medium break-words">{selectedOrder.ordered_by?.nama_lengkap || "-"}</td>
                    </tr>
                    <tr className="border-b border-neutral-200 dark:border-neutral-800">
                      <td className="w-28 py-1.5 align-top text-muted-foreground">Tanggal Order</td>
                      <td className="py-1.5 font-medium font-mono break-words">{selectedOrder.created_at ? new Date(selectedOrder.created_at).toLocaleString("id-ID") : "-"}</td>
                    </tr>
                    <tr className="border-b border-neutral-200 dark:border-neutral-800">
                      <td className="w-28 py-1.5 align-top text-muted-foreground">No. Order</td>
                      <td className="py-1.5 font-medium font-mono break-words">{selectedOrder.order_number || "-"}</td>
                    </tr>
                    <tr className="border-b border-neutral-200 dark:border-neutral-800">
                      <td className="py-1.5 align-top text-muted-foreground">Jumlah Item</td>
                      <td className="py-1.5 font-medium font-mono break-words">{selectedOrder.items?.length || 0}</td>
                    </tr>
                    {selectedOrder.diagnosis && (
                      <tr className="border-b border-neutral-200 dark:border-neutral-800">
                        <td className="py-1.5 align-top text-muted-foreground">Diagnosis</td>
                        <td className="py-1.5 font-medium break-words">{selectedOrder.diagnosis}</td>
                      </tr>
                    )}
                    {selectedOrder.notes && (
                      <tr>
                        <td className="py-1.5 align-top text-muted-foreground">Catatan Order</td>
                        <td className="py-1.5 font-medium break-words">{selectedOrder.notes}</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </OrderDetailInfoButton>
            </div>
          </div>

          <div className="border border-neutral-200 dark:border-neutral-800 bg-background overflow-x-auto">
            <table className="w-full border-collapse text-xs text-left">
              <thead>
                <tr className="bg-neutral-50 dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800 text-[10px] font-semibold uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
                  <th className="py-2 px-3 w-12">No</th>
                  <th className="py-2 px-3">Nama Prosedur</th>
                  <th className="py-2 px-3 w-[140px]">Kode</th>
                  <th className="py-2 px-3">Catatan</th>
                  <th className="py-2 px-3 w-[120px]">Status</th>
                  {canEdit && canModifyOrder(selectedOrder) && (
                    <th className="py-2 px-3 text-center w-[96px]">Aksi</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {selectedOrder.items?.length === 0 ? (
                  <tr>
                    <td colSpan={canEdit && canModifyOrder(selectedOrder) ? 6 : 5} className="py-8 text-center text-xs text-muted-foreground">
                      Belum ada prosedur dalam order ini
                    </td>
                  </tr>
                ) : (
                  selectedOrder.items?.map((item, idx) => (
                    <tr key={item.id} className="transition-colors hover:bg-neutral-50/70 dark:hover:bg-neutral-900/40">
                      <td className="py-2.5 px-3 font-mono text-muted-foreground">{idx + 1}</td>
                      <td className="py-2.5 px-3 font-medium text-neutral-900 dark:text-neutral-100">{item.procedure?.name}</td>
                      <td className="py-2.5 px-3 font-mono text-muted-foreground">{item.procedure?.code || "-"}</td>
                      <td className="py-2.5 px-3 max-w-[240px] truncate text-muted-foreground">
                        {item.notes || "-"}
                      </td>
                      <td className="py-2.5 px-3">{getItemStatusBadge(item.status)}</td>
                      {canEdit && canModifyOrder(selectedOrder) && (
                        <td className="py-2.5 px-3 text-center">
                          <div className="flex items-center justify-center gap-1">
                            {canModifyItem(item) && (
                              <>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7 rounded-none"
                                  onClick={() => openEditDialog(item)}
                                  title="Edit"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7 rounded-none text-destructive hover:text-destructive"
                                  onClick={() => handleDeleteItem(item)}
                                  title="Hapus"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Notes */}
          {selectedOrder.clinical_notes && (
            <div className="border border-neutral-200 dark:border-neutral-800 border-l-4 border-l-neutral-900 dark:border-l-neutral-100 bg-neutral-50/60 dark:bg-neutral-900/40 px-3 py-2 text-xs">
              <span className="font-semibold uppercase tracking-wider text-neutral-700 dark:text-neutral-300 mr-1.5">Catatan Klinis:</span>
              <span className="text-muted-foreground">{selectedOrder.clinical_notes}</span>
            </div>
          )}
        </section>
      )}

      {/* Add Procedure Dialog */}
      <Dialog open={showAddDialog} onOpenChange={setShowAddDialog}>
        <DialogContent className="sm:max-w-lg rounded-none p-0 gap-0 border-neutral-200 dark:border-neutral-800 overflow-hidden flex flex-col">
          <DialogHeader className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 shrink-0">
            <div className="flex items-center gap-3">
              <div className="size-8 bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 flex items-center justify-center shrink-0">
                <Icon className="h-4 w-4" />
              </div>
              <div className="min-w-0 text-left">
                <DialogTitle className="text-sm font-bold tracking-tight">Tambah Prosedur</DialogTitle>
                <DialogDescription className="text-[11px]">
                  Pilih prosedur yang tersedia di ruangan tujuan
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="p-4 space-y-4">
            {/* Search/Select Procedure */}
            <div className="space-y-1.5">
              <Label className="text-[11px] font-semibold uppercase tracking-wider text-neutral-700 dark:text-neutral-300">Prosedur</Label>
              {itemForm.procedure_id ? (
                <div className="flex items-center gap-2 px-3 py-2 border border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/40">
                  <Icon className="h-4 w-4 text-muted-foreground shrink-0" />
                  <span className="flex-1 text-xs font-medium">{itemForm.procedureName}</span>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 px-2.5 text-xs rounded-none"
                    onClick={() => setItemForm(prev => ({ ...prev, procedure_id: 0, procedureName: "" }))}
                  >
                    Ganti
                  </Button>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      placeholder="Cari prosedur..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="pl-9 h-9 rounded-none text-xs"
                    />
                  </div>
                  <ScrollArea className="h-[220px] border border-neutral-200 dark:border-neutral-800">
                    {filteredProcedures.length === 0 ? (
                      <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
                        <AlertCircle className="h-7 w-7 mb-2 opacity-40" />
                        <p className="text-xs">Tidak ada prosedur ditemukan</p>
                      </div>
                    ) : (
                      <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
                        {filteredProcedures.map((procedure) => (
                          <button
                            key={procedure.id}
                            type="button"
                            className="w-full text-left px-3 py-2.5 hover:bg-neutral-50 dark:hover:bg-neutral-900/60 transition-colors"
                            onClick={() => selectProcedure(procedure)}
                          >
                            <div className="font-medium text-xs text-neutral-900 dark:text-neutral-100">{procedure.name}</div>
                            <div className="text-[11px] font-mono text-muted-foreground">
                              {procedure.code && `Kode: ${procedure.code}`}
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </ScrollArea>
                </div>
              )}
            </div>

            {/* Notes */}
            <div className="space-y-1.5">
              <Label className="text-[11px] font-semibold uppercase tracking-wider text-neutral-700 dark:text-neutral-300">Catatan (Opsional)</Label>
              <Textarea
                className="rounded-none resize-none text-xs"
                placeholder="Catatan tambahan..."
                value={itemForm.notes}
                onChange={(e) => setItemForm(prev => ({ ...prev, notes: e.target.value }))}
                rows={3}
              />
            </div>
          </div>

          <DialogFooter className="px-4 py-3 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/40 shrink-0 sm:justify-end gap-2">
            <Button variant="outline" className="h-8 rounded-none text-xs" onClick={() => setShowAddDialog(false)} disabled={submitting}>
              Batal
            </Button>
            <Button className="h-8 rounded-none text-xs" onClick={handleAddItem} disabled={submitting || !itemForm.procedure_id}>
              {submitting && <Loader2 className="h-3.5 w-3.5 mr-2 animate-spin" />}
              Tambah
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Procedure Dialog */}
      <Dialog open={showEditDialog} onOpenChange={(open) => {
        if (!open) {
          setShowEditDialog(false);
          setEditingItem(null);
        }
      }}>
        <DialogContent className="sm:max-w-lg rounded-none p-0 gap-0 border-neutral-200 dark:border-neutral-800 overflow-hidden flex flex-col">
          <DialogHeader className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 shrink-0">
            <div className="flex items-center gap-3">
              <div className="size-8 bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 flex items-center justify-center shrink-0">
                <Pencil className="h-4 w-4" />
              </div>
              <div className="min-w-0 text-left">
                <DialogTitle className="text-sm font-bold tracking-tight">Edit Prosedur</DialogTitle>
                <DialogDescription className="text-[11px] truncate">
                  {editingItem?.procedure?.name}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="p-4 space-y-4">
            {/* Notes */}
            <div className="space-y-1.5">
              <Label className="text-[11px] font-semibold uppercase tracking-wider text-neutral-700 dark:text-neutral-300">Catatan</Label>
              <Textarea
                className="rounded-none resize-none text-xs"
                placeholder="Catatan tambahan..."
                value={itemForm.notes}
                onChange={(e) => setItemForm(prev => ({ ...prev, notes: e.target.value }))}
                rows={3}
              />
            </div>
          </div>

          <DialogFooter className="px-4 py-3 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/40 shrink-0 sm:justify-end gap-2">
            <Button variant="outline" className="h-8 rounded-none text-xs" onClick={() => setShowEditDialog(false)} disabled={submitting}>
              Batal
            </Button>
            <Button className="h-8 rounded-none text-xs" onClick={handleUpdateItem} disabled={submitting}>
              {submitting && <Loader2 className="h-3.5 w-3.5 mr-2 animate-spin" />}
              Simpan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={!!deleteConfirmItem} onOpenChange={(open) => !open && setDeleteConfirmItem(null)}>
        <AlertDialogContent className="max-w-sm rounded-none p-0 gap-0 border-neutral-200 dark:border-neutral-800 overflow-hidden">
          <AlertDialogHeader className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950">
            <div className="flex items-center gap-3">
              <div className="size-8 bg-destructive text-destructive-foreground flex items-center justify-center shrink-0">
                <Trash2 className="h-4 w-4" />
              </div>
              <div className="min-w-0 text-left">
                <AlertDialogTitle className="text-sm font-bold tracking-tight">Hapus Prosedur?</AlertDialogTitle>
                <AlertDialogDescription className="text-xs">
                  Yakin ingin menghapus {deleteConfirmItem?.procedure?.name}?
                </AlertDialogDescription>
              </div>
            </div>
          </AlertDialogHeader>
          <AlertDialogFooter className="px-4 py-3 bg-neutral-50/60 dark:bg-neutral-900/40 sm:justify-end gap-2">
            <AlertDialogCancel className="h-8 rounded-none text-xs">Batal</AlertDialogCancel>
            <AlertDialogAction
              className="h-8 rounded-none text-xs bg-destructive text-destructive-foreground hover:bg-destructive/90"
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
