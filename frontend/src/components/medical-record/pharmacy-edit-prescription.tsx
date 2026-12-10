import { Fragment, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Combobox } from "@/components/ui/combobox";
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Loader2,
  Pencil,
  Pill,
  FlaskConical,
  Printer,
  User,
  Plus,
  Trash2,
  Search,
  AlertCircle,
  Clock,
  ChevronDown,
  FileText,
  FileCheck,
  Tag,
} from "lucide-react";
import { OrderDetailInfoButton } from "./order-detail-info-button";
import { PharmacyQueueCallButton } from "./pharmacy-queue-call-button";
import { getPharmacyOrderStatusMeta, getPharmacyItemStatusMeta } from "./pharmacy-status";
import { cn } from "@/lib/utils";
import { medicineOrdersApi, getPharmacyRoomMedicines } from "@/lib/api";
import { printApi } from "@/lib/api/print";
import { medicinesApi } from "@/lib/api/medicines";
import type { Medicine } from "@/lib/api/medicines";
import type { MedicineOrder, MedicineOrderItem } from "@/lib/api";
import {
  groupMedicineOrderItems,
  MEDICINE_ORDER_ITEM_TYPE_NON_RACIKAN,
  MEDICINE_ORDER_ITEM_TYPE_RACIKAN,
  RACIKAN_TYPE_OPTIONS,
} from "@/lib/medicine-order-racikan";

interface PharmacyEditAdapter {
  getAll: typeof medicineOrdersApi.getAll;
  addItem: typeof medicineOrdersApi.addItem;
  updateItem: typeof medicineOrdersApi.updateItem;
  deleteItem: typeof medicineOrdersApi.deleteItem;
  cancel: typeof medicineOrdersApi.cancel;
  create?: (data?: { fake_date?: string }) => Promise<{ data: MedicineOrder }>;
}

interface PharmacyEditPrescriptionProps {
  visitId: number;
  readOnly?: boolean;
  rmDuplicateMode?: boolean;
  apiAdapter?: PharmacyEditAdapter;
  onCreateDuplicateOrder?: (payload?: { prescriber_id?: number; order_date?: string }) => Promise<MedicineOrder>;
  duplicateDoctorOptions?: { id: number; name: string }[];
  onUpdateDuplicateOrderMeta?: (
    runtimeOrderId: number,
    updates: { fake_date?: string; doctor_name?: string },
  ) => void;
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


const SIGNA_OPTIONS = [
  "3 x 1 Setelah Makan",
  "3 x 1 Sebelum Makan",
  "3 x 1 Bersama Makan",
  "2 x 1 Setelah Makan",
  "2 x 1 Sebelum Makan",
  "2 x 1 Pagi & Malam",
  "1 x 1 Pagi Hari Setelah Makan",
  "1 x 1 Malam Hari Setelah Makan",
  "1 x 1 Sebelum Tidur",
  "4 x 1 Setelah Makan",
  "1 x 1 Tablet Bila Perlu (PRN)",
  "3 x 1 Sendok Takar (5 ml)",
  "2 x 1 Sendok Takar (5 ml)",
  "1 x 1 Sendok Takar (5 ml)",
  "1 x 1 Tetes Pada Mata/Telinga",
  "2 x 1 Tetes Pada Mata/Telinga",
  "3 x 1 Tetes Pada Mata/Telinga",
  "Oleskan Tipis 2x Sehari (Topikal)",
  "Oleskan Tipis 3x Sehari (Topikal)",
  "Bila Perlu / Jika Demam (P.R.N)",
  "Bila Nyeri (P.R.N)",
  "Sebelum Makan",
  "Setelah Makan",
  "1x Sehari",
  "2x Sehari",
  "3x Sehari",
].map((option) => ({ value: option, label: option }));

interface RoomMedicine {
  id: number;
  medicine_id: number;
  unit_price?: number;
  price?: number;
  selling_price?: number;
  dosage?: string;
  available_stock?: number;
  medicine: {
    id: number;
    name: string;
    generic_name?: string;
    code: string;
    unit: string;
    category?: string;
    form?: string;
    strength?: string;
    selling_price?: number;
    price?: number;
    unit_price?: number;
  };
  quantity: number;
  min_quantity: number;
}

interface RowEditData {
  medicine_id: number;
  quantity: number;
  unit: string;
  dosage: string;
  frequency: string;
  route: string;
  duration: string;
  instructions: string;
  notes: string;
  item_type: string;
  racikan_group: string;
  racikan_name: string;
  racikan_type: string;
  racikan_qty: number;
  racikan_unit: string;
}

interface RacikanDraft {
  name: string;
  type: string;
  quantity: number;
  unit: string;
  dosage: string;
  frequency: string;
  route: string;
  duration: string;
  instructions: string;
  notes: string;
}

const replaceOrderInList = (orders: MedicineOrder[], nextOrder: MedicineOrder) => {
  const existingIndex = orders.findIndex((order) => order.id === nextOrder.id);
  if (existingIndex < 0) {
    return [...orders, nextOrder];
  }
  return orders.map((order, index) => (index === existingIndex ? nextOrder : order));
};

const getStatusDotClass = (status?: string) => {
  switch (status) {
    case "ordered":
    case "delivered":
    case "ready":
    case "reviewed":
      return "bg-emerald-500";
    case "preparing":
    case "in_progress":
      return "bg-blue-500";
    case "pending":
      return "bg-amber-500";
    case "cancelled":
      return "bg-rose-500";
    default:
      return "bg-zinc-400";
  }
};

const getDuplicateOrderStatusMeta = (status?: string) => {
  if (status === "pending") {
    return { label: "Aktif", variant: "outline" as const, className: "border-sky-200 bg-sky-50 text-sky-700" };
  }
  return getPharmacyOrderStatusMeta(status);
};

const getDuplicateStatusDotClass = (status?: string) => {
  if (status === "pending") return "bg-sky-500";
  return getStatusDotClass(status);
};

export function PharmacyEditPrescription({
  visitId,
  readOnly = false,
  rmDuplicateMode = false,
  apiAdapter,
  onCreateDuplicateOrder,
  duplicateDoctorOptions = [],
  onUpdateDuplicateOrderMeta,
}: PharmacyEditPrescriptionProps) {
  const { toast } = useToast();
  const { hasPermission } = usePermission();
  const orderApi = apiAdapter || medicineOrdersApi;

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [orders, setOrders] = useState<MedicineOrder[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<MedicineOrder | null>(null);
  const [expandedOrderId, setExpandedOrderId] = useState<number | null>(null);
  const [roomMedicines, setRoomMedicines] = useState<RoomMedicine[]>([]);
  const [searchResults, setSearchResults] = useState<RoomMedicine[]>([]);
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [deleteConfirmItem, setDeleteConfirmItem] = useState<MedicineOrderItem | null>(null);
  const [cancelConfirmOrder, setCancelConfirmOrder] = useState(false);
  const [rowEdits, setRowEdits] = useState<Record<number, RowEditData>>({});
  const [savingRowId, setSavingRowId] = useState<number | null>(null);
  const [doctorModalOpen, setDoctorModalOpen] = useState(false);
  const [dateModalOpen, setDateModalOpen] = useState(false);
  const [createOrderDialogOpen, setCreateOrderDialogOpen] = useState(false);
  const [orderPickerOpen, setOrderPickerOpen] = useState(false);
  const [doctorSearch, setDoctorSearch] = useState("");
  const [pendingDoctorName, setPendingDoctorName] = useState("");
  const [pendingOrderDate, setPendingOrderDate] = useState("");
  const [pendingCreateDoctorId, setPendingCreateDoctorId] = useState("auto");
  const [pendingCreateOrderDate, setPendingCreateOrderDate] = useState(() => new Date().toISOString().slice(0, 16));
  const [showRacikanDialog, setShowRacikanDialog] = useState(false);
  const [racikanSearchTerm, setRacikanSearchTerm] = useState("");
  const [racikanItems, setRacikanItems] = useState<RoomMedicine[]>([]);
  const [savingGroupKey, setSavingGroupKey] = useState<string | null>(null);
  const [expandedRacikanGroups, setExpandedRacikanGroups] = useState<Record<string, boolean>>({});
  const [editItemDialogOpen, setEditItemDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MedicineOrderItem | null>(null);
  const [printingResep, setPrintingResep] = useState(false);
  const [printingEtiket, setPrintingEtiket] = useState(false);

  const handlePrintResep = async (
    orderToPrint?: MedicineOrder | null,
    version?: "doctor" | "edited",
  ) => {
    const target = orderToPrint || selectedOrder;
    if (!target) return;
    setPrintingResep(true);
    try {
      await printApi.prescription(target.id, { version });
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.response?.data?.error || "Gagal mencetak resep",
      });
    } finally {
      setPrintingResep(false);
    }
  };

  const handlePrintEtiket = async (
    orderToPrint?: MedicineOrder | null,
    version?: "doctor" | "edited",
  ) => {
    const target = orderToPrint || selectedOrder;
    if (!target) return;
    setPrintingEtiket(true);
    try {
      await printApi.medicineLabels(target.id, { version });
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.response?.data?.error || "Gagal mencetak etiket",
      });
    } finally {
      setPrintingEtiket(false);
    }
  };
  const [editItemMedicineSearchTerm, setEditItemMedicineSearchTerm] = useState("");
  const [editRacikanDialogOpen, setEditRacikanDialogOpen] = useState(false);
  const [editingRacikanKey, setEditingRacikanKey] = useState<string | null>(null);
  const [editingRacikanItems, setEditingRacikanItems] = useState<MedicineOrderItem[]>([]);
  const [editRacikanSearchTerm, setEditRacikanSearchTerm] = useState("");
  const [racikanDraft, setRacikanDraft] = useState<RacikanDraft>({
    name: "",
    type: RACIKAN_TYPE_OPTIONS[0],
    quantity: 1,
    unit: "bungkus",
    dosage: "",
    frequency: "",
    route: "",
    duration: "",
    instructions: "",
    notes: "",
  });

  const applyLocalOrderUpdate = (nextOrder: MedicineOrder) => {
    setOrders((prev) => replaceOrderInList(prev, nextOrder));
    setSelectedOrder((prev) => (prev?.id === nextOrder.id ? nextOrder : prev));
  };

  const removeLocalOrder = (orderId: number) => {
    setOrders((prev) => {
      const nextOrders = prev.filter((order) => order.id !== orderId);
      setSelectedOrder((prevSelected) => {
        if (prevSelected?.id !== orderId) {
          return prevSelected;
        }
        return nextOrders.find((order) => order.status !== "cancelled") || nextOrders[0] || null;
      });
      return nextOrders;
    });
  };

  useEffect(() => {
    loadOrders();
  }, [visitId, rmDuplicateMode]);

  useEffect(() => {
    const handleRefreshOrders = () => {
      loadOrders(true, selectedOrder?.id);
    };

    const handleOpenOrderPicker = () => {
      if (!rmDuplicateMode || orders.length <= 1) return;
      setOrderPickerOpen(true);
    };

    const handleCreateOrder = () => {
      if (!rmDuplicateMode) return;
      void createDuplicateOrder();
    };
    const handleAddMedicine = () => {
      if (!rmDuplicateMode) return;
      void handleQuickCreateOrder();
    };

    if (!rmDuplicateMode) {
      window.addEventListener("refresh-final-visit", handleRefreshOrders);
      window.addEventListener("refresh-print-options", handleRefreshOrders);
    }
    window.addEventListener("rm-duplicate-open-pharmacy-order-picker", handleOpenOrderPicker);
    window.addEventListener("rm-duplicate-create-pharmacy-order", handleCreateOrder);
    window.addEventListener("rm-duplicate-add-pharmacy-medicine", handleAddMedicine);

    return () => {
      if (!rmDuplicateMode) {
        window.removeEventListener("refresh-final-visit", handleRefreshOrders);
        window.removeEventListener("refresh-print-options", handleRefreshOrders);
      }
      window.removeEventListener("rm-duplicate-open-pharmacy-order-picker", handleOpenOrderPicker);
      window.removeEventListener("rm-duplicate-create-pharmacy-order", handleCreateOrder);
      window.removeEventListener("rm-duplicate-add-pharmacy-medicine", handleAddMedicine);
    };
  }, [orders.length, rmDuplicateMode, selectedOrder?.id]);

  useEffect(() => {
    if (!selectedOrder?.pharmacy_room_id || rmDuplicateMode) return;
    loadRoomMedicines(selectedOrder.pharmacy_room_id);
  }, [selectedOrder?.pharmacy_room_id, rmDuplicateMode]);

  useEffect(() => {
    if (!rmDuplicateMode) return;
    if (orders.length === 0) {
      setExpandedOrderId(null);
      return;
    }
    if (!selectedOrder) return;
    if (expandedOrderId !== null && !orders.some((order) => order.id === expandedOrderId)) {
      setExpandedOrderId(selectedOrder.id);
    }
  }, [rmDuplicateMode, orders, selectedOrder, expandedOrderId]);

  useEffect(() => {
    const next: Record<number, RowEditData> = {};
    (selectedOrder?.items || [])
      .filter((item) => item.status !== "cancelled")
      .forEach((item, index) => {
        const key = item.id ?? -(index + 1);
        next[key] = {
          medicine_id: item.medicine_id,
          quantity: Number(item.quantity || 1),
          unit: item.unit || "",
          dosage: item.dosage || "",
          frequency: item.frequency || "",
          route: item.route || "oral",
          duration: item.duration || "",
          instructions: item.instructions || "",
          notes: item.notes || "",
          item_type: item.item_type || MEDICINE_ORDER_ITEM_TYPE_NON_RACIKAN,
          racikan_group: item.racikan_group || "",
          racikan_name: item.racikan_name || "",
          racikan_type: item.racikan_type || "",
          racikan_qty: Number(item.racikan_qty || 0),
          racikan_unit: item.racikan_unit || "",
        };
      });
    setRowEdits(next);
    setPendingDoctorName(selectedOrder?.prescriber?.nama_lengkap || "");
    setPendingOrderDate((selectedOrder?.created_at || "").replace(" ", "T").slice(0, 16));
    setDoctorSearch("");
  }, [selectedOrder]);

  useEffect(() => {
    if (!showAddDialog && !showRacikanDialog && !editRacikanDialogOpen && !editItemDialogOpen) return;
    let active = true;

    const loadSearchResults = async () => {
      if (!rmDuplicateMode) return;
      try {
        const activeSearchTerm = editRacikanDialogOpen
          ? editRacikanSearchTerm
          : editItemDialogOpen
            ? editItemMedicineSearchTerm
            : showRacikanDialog
              ? racikanSearchTerm
              : searchTerm;
        const res = await medicinesApi.getAll({
          search: activeSearchTerm || undefined,
          is_active: true,
          limit: activeSearchTerm ? 20 : 10,
        });
        const rows = res.data?.data || res.data || [];
        const mapped: RoomMedicine[] = rows.map((medicine: Medicine) => ({
          id: medicine.id,
          medicine_id: medicine.id,
          unit_price: medicine.selling_price,
          selling_price: medicine.selling_price,
          medicine: {
            id: medicine.id,
            name: medicine.name,
            generic_name: medicine.generic_name,
            code: medicine.code,
            unit: medicine.unit,
            category: medicine.category,
            form: medicine.form,
            strength: medicine.strength,
            selling_price: medicine.selling_price,
            unit_price: medicine.selling_price,
          },
          quantity: medicine.current_stock || 0,
          min_quantity: 0,
        }));
        if (active) setSearchResults(mapped);
      } catch {
        if (active) setSearchResults([]);
      }
    };

    void loadSearchResults();
    return () => {
      active = false;
    };
  }, [showAddDialog, showRacikanDialog, editRacikanDialogOpen, editItemDialogOpen, searchTerm, racikanSearchTerm, editRacikanSearchTerm, editItemMedicineSearchTerm, rmDuplicateMode]);

  const resetRacikanDraft = () => {
    setRacikanDraft({
      name: "",
      type: RACIKAN_TYPE_OPTIONS[0],
      quantity: 1,
      unit: "bungkus",
      dosage: "",
      frequency: "",
      route: "",
      duration: "",
      instructions: "",
      notes: "",
    });
    setRacikanItems([]);
    setRacikanSearchTerm("");
  };

  const getRowKey = (item: MedicineOrderItem, fallbackIndex = 0) => item.id ?? -(fallbackIndex + 1);

  const getRowEditData = (item: MedicineOrderItem, fallbackIndex = 0): RowEditData => {
    const rowKey = getRowKey(item, fallbackIndex);
    return rowEdits[rowKey] || {
      medicine_id: item.medicine_id,
      quantity: Number(item.quantity || 1),
      unit: item.unit || "",
      dosage: item.dosage || "",
      frequency: item.frequency || "",
      route: item.route || "oral",
      duration: item.duration || "",
      instructions: item.instructions || "",
      notes: item.notes || "",
      item_type: item.item_type || MEDICINE_ORDER_ITEM_TYPE_NON_RACIKAN,
      racikan_group: item.racikan_group || "",
      racikan_name: item.racikan_name || "",
      racikan_type: item.racikan_type || "",
      racikan_qty: Number(item.racikan_qty || 0),
      racikan_unit: item.racikan_unit || "",
    };
  };

  const createRacikanGroupKey = () => {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
    return `racikan-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  };

  const toggleRacikanGroup = (groupKey: string) => {
    setExpandedRacikanGroups((prev) => ({
      ...prev,
      [groupKey]: !prev[groupKey],
    }));
  };

  const loadOrders = async (silent = false, preferredOrderId?: number) => {
    if (!silent) {
      setLoading(true);
    }
    try {
      const res = await orderApi.getAll(
        rmDuplicateMode ? { source_visit_id: visitId } : { pharmacy_visit_id: visitId },
      );
      const data = res.data || [];
      setOrders(data);
      if (data.length > 0) {
        const activeOrderId = preferredOrderId ?? selectedOrder?.id;
        const nextOrder =
          data.find((order) => order.id === activeOrderId) ||
          data.find((order) => order.status !== "cancelled") ||
          data[0];
        setSelectedOrder(nextOrder);
        if (rmDuplicateMode && expandedOrderId === null) {
          setExpandedOrderId(nextOrder.id);
        }
      } else {
        setSelectedOrder(null);
        if (rmDuplicateMode) {
          setExpandedOrderId(null);
        }
      }
    } catch (error) {
      console.error("Error loading orders:", error);
      toast({
        variant: "destructive",
        title: "Error",
        description: "Gagal memuat data order resep",
      });
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  };

  const loadRoomMedicines = async (roomId: number) => {
    try {
      const res = await getPharmacyRoomMedicines(roomId);
      setRoomMedicines(res.data || []);
    } catch (error) {
      console.error("Error loading room medicines:", error);
      setRoomMedicines([]);
    }
  };

  const createDuplicateOrder = async (payload?: { prescriber_id?: number; order_date?: string }): Promise<MedicineOrder | null> => {
    if (!rmDuplicateMode) return null;
    const adapterCreate = apiAdapter?.create;
    const createFn = onCreateDuplicateOrder
      ? async () => onCreateDuplicateOrder(payload)
      : adapterCreate
        ? async () => {
          const res = await adapterCreate({
            fake_date: payload?.order_date
              ? `${payload.order_date.replace("T", " ")}:00`
              : new Date().toISOString().slice(0, 19),
          });
          return res.data;
        }
        : null;
    if (!createFn) return null;

    setSubmitting(true);
    try {
      const createdOrder = await createFn();
      setOrders((prev) => {
        const existingIndex = prev.findIndex((order) => order.id === createdOrder.id);
        if (existingIndex >= 0) {
          return prev.map((order, index) =>
            index === existingIndex ? createdOrder : order,
          );
        }
        return [...prev, createdOrder];
      });
      setSelectedOrder(createdOrder);
      if (rmDuplicateMode) {
        setExpandedOrderId(createdOrder.id);
      }
      setOrderPickerOpen(false);
      toast({ title: "Berhasil", description: "Resep baru berhasil ditambahkan" });
      if (!rmDuplicateMode) {
        window.dispatchEvent(new CustomEvent("refresh-print-options"));
        window.dispatchEvent(new CustomEvent("refresh-final-visit"));
      }
      return createdOrder;
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error",
        description: error?.response?.data?.error || "Gagal menambah resep baru",
      });
      return null;
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickCreateOrder = async () => {
    if (!rmDuplicateMode || !canEdit) return;
    setPendingCreateDoctorId("auto");
    setPendingCreateOrderDate(new Date().toISOString().slice(0, 16));
    setCreateOrderDialogOpen(true);
  };

  const handleCreateOrderFromDialog = async () => {
    if (!rmDuplicateMode || !canEdit) {
      setCreateOrderDialogOpen(false);
      return;
    }
    const payload: { prescriber_id?: number; order_date?: string } = {};
    if (pendingCreateDoctorId !== "auto") {
      payload.prescriber_id = Number(pendingCreateDoctorId);
    }
    if (pendingCreateOrderDate) {
      payload.order_date = pendingCreateOrderDate;
    }
    const created = await createDuplicateOrder(payload);
    if (!created) return;
    setCreateOrderDialogOpen(false);
  };

  const openAddDialog = () => {
    setSearchTerm("");
    setShowAddDialog(true);
  };

  const openRacikanDialog = () => {
    setRacikanSearchTerm("");
    setShowRacikanDialog(true);
  };

  const openEditItemDialog = (item: MedicineOrderItem) => {
    setEditingItem(item);
    setEditItemDialogOpen(true);
  };

  const openEditRacikanDialog = (groupItems: MedicineOrderItem[], groupKey: string) => {
    setEditingRacikanItems(groupItems);
    setEditingRacikanKey(groupKey);
    setEditRacikanDialogOpen(true);
  };

  const handleAddItemFromMedicine = async (roomMedicine: RoomMedicine) => {
    if (!selectedOrder) return;

    const medicine = roomMedicine.medicine;
    
    // Create a pending item with id = -1 to signify it's new
    const pendingItem: MedicineOrderItem = {
      id: -1,
      medicine_order_id: selectedOrder.id,
      medicine_id: medicine.id,
      medicine: {
        ...medicine,
        generic_name: medicine.generic_name || "",
        category: medicine.category || "",
      },
      quantity: 1,
      unit: medicine.unit,
      dosage: medicine.strength || "-",
      frequency: "3 x 1 Setelah Makan",
      route: "",
      duration: "",
      instructions: "3 x 1 Setelah Makan",
      notes: "",
      status: "ordered",
      dispensed_qty: 0,
      returned_qty: 0,
      return_notes: "",
      is_substituted: false,
      substituted_medicine: "",
      substitution_reason: "",
      price: Number(roomMedicine.unit_price || roomMedicine.price || roomMedicine.selling_price || roomMedicine.medicine?.selling_price || 0),
      unit_price: Number(roomMedicine.unit_price || roomMedicine.price || roomMedicine.selling_price || roomMedicine.medicine?.selling_price || 0),
    } as any;

    // Initialize the row edits state for this pending item
    const rowKey = getRowKey(pendingItem, -1);
    setRowEdits((prev) => ({
      ...prev,
      [rowKey]: {
        medicine_id: pendingItem.medicine_id,
        unit: pendingItem.unit,
        dosage: pendingItem.dosage,
        frequency: pendingItem.frequency,
        instructions: pendingItem.instructions,
        route: pendingItem.route,
        duration: pendingItem.duration,
        notes: pendingItem.notes,
        quantity: pendingItem.quantity,
        item_type: "obat",
        racikan_group: "",
        racikan_name: "",
        racikan_type: "",
        racikan_qty: 0,
        racikan_unit: "",
      },
    }));

    setShowAddDialog(false);
    setSearchTerm("");
    
    // Open edit dialog for the newly added item
    openEditItemDialog(pendingItem);
  };

  const handleConfirmDeleteItem = async () => {
    const item = deleteConfirmItem;
    if (!item || !selectedOrder || !item.id) return;
    setDeleteConfirmItem(null);

    try {
      await orderApi.deleteItem(selectedOrder.id, item.id);

      if (rmDuplicateMode) {
        applyLocalOrderUpdate({
          ...selectedOrder,
          items: (selectedOrder.items || []).filter((candidate) => candidate.id !== item.id),
        });
      }

      toast({ title: "Berhasil", description: "Obat berhasil dihapus" });
      if (!rmDuplicateMode) {
        await loadOrders(true, selectedOrder.id);
        window.dispatchEvent(new CustomEvent("refresh-print-options"));
        window.dispatchEvent(new CustomEvent("refresh-final-visit"));
      }
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.response?.data?.error || "Gagal menghapus obat",
      });
    }
  };

  const handleConfirmCancelOrder = async () => {
    setCancelConfirmOrder(false);
    if (!selectedOrder) return;

    try {
      await orderApi.cancel(selectedOrder.id);

      if (rmDuplicateMode) {
        removeLocalOrder(selectedOrder.id);
      }

      toast({
        title: "Berhasil",
        description: rmDuplicateMode ? "Resep berhasil dihapus" : "Order berhasil dibatalkan",
      });
      if (!rmDuplicateMode) {
        await loadOrders(true);
        window.dispatchEvent(new CustomEvent("refresh-print-options"));
        window.dispatchEvent(new CustomEvent("refresh-final-visit"));
      }
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.response?.data?.error || "Gagal membatalkan resep",
      });
    }
  };

  const filteredMedicines = useMemo(() => {
    const selectedMedicineIds = new Set(
      (selectedOrder?.items || [])
        .filter((item) => item.status !== "cancelled")
        .map((item) => item.medicine_id),
    );

    const source = rmDuplicateMode ? searchResults : roomMedicines;
    if (!rmDuplicateMode && !searchTerm) {
      return source.filter((rm) => !selectedMedicineIds.has(rm.medicine.id)).slice(0, 10);
    }

    if (rmDuplicateMode) {
      return source.filter((rm) => !selectedMedicineIds.has(rm.medicine.id));
    }

    const lower = searchTerm.toLowerCase();
    return source
      .filter(
        (rm) =>
          !selectedMedicineIds.has(rm.medicine.id) &&
          (rm.medicine.name.toLowerCase().includes(lower) ||
            rm.medicine.generic_name?.toLowerCase().includes(lower) ||
            rm.medicine.code?.toLowerCase().includes(lower)),
      )
      .slice(0, 20);
  }, [rmDuplicateMode, roomMedicines, searchResults, searchTerm, selectedOrder?.items]);

  const filteredRacikanMedicines = useMemo(() => {
    const selectedMedicineIds = new Set(racikanItems.map((item) => item.medicine.id));
    const source = rmDuplicateMode ? searchResults : roomMedicines;
    const lower = racikanSearchTerm.toLowerCase();

    const candidates = source
      .filter(
        (rm) =>
          !selectedMedicineIds.has(rm.medicine.id) &&
          (!lower ||
            rm.medicine.name.toLowerCase().includes(lower) ||
            rm.medicine.generic_name?.toLowerCase().includes(lower) ||
            rm.medicine.code?.toLowerCase().includes(lower)),
      )
    return lower ? candidates.slice(0, 20) : candidates.slice(0, 8);
  }, [rmDuplicateMode, racikanItems, racikanSearchTerm, roomMedicines, searchResults]);

  const filteredEditRacikanMedicines = useMemo(() => {
    const selectedMedicineIds = new Set(editingRacikanItems.map((item) => item.medicine_id));
    const source = rmDuplicateMode ? searchResults : roomMedicines;
    const lower = editRacikanSearchTerm.toLowerCase();

    const candidates = source
      .filter(
        (rm) =>
          !selectedMedicineIds.has(rm.medicine.id) &&
          (!lower ||
            rm.medicine.name.toLowerCase().includes(lower) ||
            rm.medicine.generic_name?.toLowerCase().includes(lower) ||
            rm.medicine.code?.toLowerCase().includes(lower)),
      )
    return lower ? candidates.slice(0, 20) : candidates.slice(0, 8);
  }, [editRacikanSearchTerm, editingRacikanItems, rmDuplicateMode, roomMedicines, searchResults]);

  const updateRowEdit = (rowKey: number, field: keyof RowEditData, value: string | number) => {
    setRowEdits((prev) => ({
      ...prev,
      [rowKey]: {
        ...(prev[rowKey] || {
          medicine_id: 0,
          quantity: 1,
          unit: "",
          dosage: "",
          frequency: "",
          route: "oral",
          duration: "",
          instructions: "",
          notes: "",
          item_type: MEDICINE_ORDER_ITEM_TYPE_NON_RACIKAN,
          racikan_group: "",
          racikan_name: "",
          racikan_type: "",
          racikan_qty: 0,
          racikan_unit: "",
        }),
        [field]: value,
      },
    }));
  };

  const updateRacikanGroupEdit = (
    groupItems: MedicineOrderItem[],
    field: keyof RowEditData,
    value: string | number,
  ) => {
    setRowEdits((prev) => {
      const next = { ...prev };
      groupItems.forEach((item, index) => {
        const rowKey = getRowKey(item, index);
        next[rowKey] = {
          ...getRowEditData(item, index),
          [field]: value,
        };
      });
      return next;
    });
  };

  const handleAddRacikanItem = (roomMedicine: RoomMedicine) => {
    setRacikanItems((prev) => [
      ...prev,
      {
        ...roomMedicine,
        dosage: roomMedicine.medicine.strength || "",
        available_stock: roomMedicine.quantity,
        quantity: 1,
      },
    ]);
    setRacikanSearchTerm("");
  };

  const handleAddEditRacikanItem = (roomMedicine: RoomMedicine) => {
    const alreadyExists = editingRacikanItems.some((item) => item.medicine_id === roomMedicine.medicine.id);
    if (alreadyExists) {
      toast({
        title: "Obat sudah ada",
        description: "Komponen racikan ini sudah terdaftar.",
      });
      return;
    }

    const baseRow = editingRacikanItems.length > 0 ? getRowEditData(editingRacikanItems[0], 0) : undefined;
    const stock = roomMedicine.quantity || 0;

    const newItem: MedicineOrderItem = {
      medicine_id: roomMedicine.medicine.id,
      medicine: {
        id: roomMedicine.medicine.id,
        name: roomMedicine.medicine.name,
        code: roomMedicine.medicine.code,
        unit: roomMedicine.medicine.unit,
      } as any,
      quantity: 1,
      unit: roomMedicine.medicine.unit,
      dosage: baseRow?.dosage || "",
      frequency: baseRow?.frequency || "",
      route: "",
      duration: "",
      instructions: baseRow?.instructions || "",
      notes: "",
      item_type: MEDICINE_ORDER_ITEM_TYPE_RACIKAN,
      racikan_group: editingRacikanKey || baseRow?.racikan_group || "",
      racikan_name: baseRow?.racikan_name || "",
      racikan_type: baseRow?.racikan_type || "",
      racikan_qty: Number(baseRow?.racikan_qty || 1),
      racikan_unit: baseRow?.racikan_unit || "bungkus",
      available_stock: stock,
      unit_price: Number(roomMedicine.unit_price || roomMedicine.price || roomMedicine.selling_price || roomMedicine.medicine.selling_price || 0),
      status: "pending",
      dispensed_qty: 0,
    } as any;

    setEditingRacikanItems((prev) => [...prev, newItem]);
    setEditRacikanSearchTerm("");
  };

  const handleUpdateRacikanItemQuantity = (index: number, quantity: number) => {
    setRacikanItems((prev) => {
      const next = [...prev];
      const maxStock = next[index].available_stock ?? next[index].quantity;
      next[index] = {
        ...next[index],
        quantity: Math.max(1, Math.min(quantity || 0, maxStock || quantity || 1)),
      };
      return next;
    });
  };

  const handleUpdateRacikanItemDosage = (index: number, dosage: string) => {
    setRacikanItems((prev) => {
      const next = [...prev];
      next[index] = {
        ...next[index],
        dosage,
      };
      return next;
    });
  };

  const handleRemoveRacikanItem = (index: number) => {
    setRacikanItems((prev) => prev.filter((_, itemIndex) => itemIndex !== index));
  };

  const handleSaveNewRacikan = async () => {
    if (!selectedOrder) return;
    const name = racikanDraft.name.trim();
    if (!name) {
      toast({ variant: "destructive", title: "Nama racikan wajib diisi" });
      return;
    }
    if (!racikanDraft.dosage.trim() || !racikanDraft.instructions.trim()) {
      toast({
        variant: "destructive",
        title: "Data racikan belum lengkap",
        description: "Lengkapi dosis dan signa racikan.",
      });
      return;
    }
    if (racikanItems.length === 0) {
      toast({ variant: "destructive", title: "Tambahkan minimal satu komponen racikan" });
      return;
    }
    if (racikanItems.some((item) => !(item.dosage || "").trim())) {
      toast({
        variant: "destructive",
        title: "Dosis bahan belum lengkap",
        description: "Isi dosis untuk setiap bahan racikan.",
      });
      return;
    }

    const racikanGroup = createRacikanGroupKey();
    setSubmitting(true);
    try {
      const responses = await Promise.all(
        racikanItems.map((roomMedicine) =>
          orderApi.addItem(selectedOrder.id, {
            medicine_id: roomMedicine.medicine.id,
            quantity: Number(roomMedicine.quantity || 1),
            unit: roomMedicine.medicine.unit,
            dosage: (roomMedicine.dosage || racikanDraft.dosage || "").trim(),
            frequency: racikanDraft.instructions?.trim() ? racikanDraft.instructions : racikanDraft.frequency,
            route: "",
            duration: "",
            instructions: racikanDraft.instructions,
            notes: (racikanDraft.notes || "").trim(),
            item_type: MEDICINE_ORDER_ITEM_TYPE_RACIKAN,
            racikan_group: racikanGroup,
            racikan_name: name,
            racikan_type: racikanDraft.type,
            racikan_qty: Math.max(1, racikanDraft.quantity || 1),
            racikan_unit: racikanDraft.unit.trim() || "bungkus",
          }),
        ),
      );

      if (rmDuplicateMode) {
        applyLocalOrderUpdate({
          ...selectedOrder,
          items: [...(selectedOrder.items || []), ...responses.map((response) => response.data)],
        });
      }

      setExpandedRacikanGroups((prev) => ({
        ...prev,
        [racikanGroup]: true,
      }));

      resetRacikanDraft();
      setShowRacikanDialog(false);
      toast({ title: "Berhasil", description: "Racikan berhasil ditambahkan" });
      if (!rmDuplicateMode) {
        await loadOrders(true, selectedOrder.id);
        window.dispatchEvent(new CustomEvent("refresh-print-options"));
        window.dispatchEvent(new CustomEvent("refresh-final-visit"));
      }
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.response?.data?.error || "Gagal menambahkan racikan",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveRow = async (item: MedicineOrderItem, rowKey: number): Promise<boolean> => {
    if (!selectedOrder || !item.id) return false;
    const row = rowEdits[rowKey];
    if (!row) return false;

    if (!row.quantity || row.quantity < 1) {
      toast({ variant: "destructive", title: "Jumlah minimal 1" });
      return false;
    }
    if (!rmDuplicateMode) {
      const availableStock = roomMedicines.find((rm) => rm.medicine.id === row.medicine_id)?.quantity || 0;
      if (availableStock > 0 && row.quantity > availableStock) {
        toast({ variant: "destructive", title: "Jumlah melebihi stok tersedia" });
        return false;
      }
    }
    if (!row.dosage?.trim()) {
      toast({ variant: "destructive", title: "Dosis wajib diisi" });
      return false;
    }
    if (!row.instructions?.trim()) {
      toast({ variant: "destructive", title: "Signa wajib diisi" });
      return false;
    }

    setSavingRowId(item.id);
    try {
      let res;
      if (item.id === -1) {
        res = await orderApi.addItem(selectedOrder.id, {
          medicine_id: row.medicine_id,
          quantity: row.quantity,
          unit: row.unit,
          dosage: row.dosage,
          frequency: row.instructions?.trim() ? row.instructions : row.frequency,
          route: row.route,
          duration: row.duration,
          instructions: row.instructions,
          notes: row.notes,
        });
      } else {
        res = await orderApi.updateItem(selectedOrder.id, item.id, {
          medicine_id: row.medicine_id,
          quantity: row.quantity,
          unit: row.unit,
          dosage: row.dosage,
          frequency: row.instructions?.trim() ? row.instructions : row.frequency,
          route: row.route,
          duration: row.duration,
          instructions: row.instructions,
          notes: row.notes,
          item_type: row.item_type,
          racikan_group: row.racikan_group,
          racikan_name: row.racikan_name,
          racikan_type: row.racikan_type,
          racikan_qty: row.racikan_qty,
          racikan_unit: row.racikan_unit,
        });
      }

      if (rmDuplicateMode) {
        const updatedItem = res.data;
        applyLocalOrderUpdate({
          ...selectedOrder,
          items: item.id === -1
            ? [...(selectedOrder.items || []), updatedItem]
            : (selectedOrder.items || []).map((candidate) =>
                candidate.id === item.id ? { ...candidate, ...updatedItem } : candidate,
              ),
        });
      }

      toast({ title: "Berhasil", description: "Obat berhasil diperbarui" });
      if (!rmDuplicateMode) {
        await loadOrders(true, selectedOrder.id);
        window.dispatchEvent(new CustomEvent("refresh-print-options"));
        window.dispatchEvent(new CustomEvent("refresh-final-visit"));
      }
      return true;
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.response?.data?.error || "Gagal memperbarui obat",
      });
      return false;
    } finally {
      setSavingRowId(null);
    }
  };

  const applyDuplicateDoctor = () => {
    if (!selectedOrder) return;
    const doctorName = pendingDoctorName.trim();
    setSelectedOrder((prev) =>
      prev
        ? {
          ...prev,
          prescriber: doctorName
            ? { id: 0, nama_lengkap: doctorName, tipe_karyawan: "dokter" }
            : undefined,
        }
        : prev,
    );
    onUpdateDuplicateOrderMeta?.(selectedOrder.id, { doctor_name: doctorName });
    setDoctorModalOpen(false);
  };

  const applyDuplicateDate = () => {
    if (!selectedOrder) return;
    const nextDate = pendingOrderDate ? `${pendingOrderDate}:00` : "";
    if (!nextDate) {
      setDateModalOpen(false);
      return;
    }
    setSelectedOrder((prev) =>
      prev
        ? {
          ...prev,
          created_at: nextDate,
          updated_at: nextDate,
        }
        : prev,
    );
    onUpdateDuplicateOrderMeta?.(selectedOrder.id, { fake_date: nextDate });
    setDateModalOpen(false);
  };

  const handleSaveRacikanGroup = async (groupItems: MedicineOrderItem[]): Promise<boolean> => {
    if (!selectedOrder || groupItems.length === 0) return false;
    const racikanKey = groupItems[0].racikan_group || `racikan-${groupItems[0].id || 0}`;
    const firstRow = getRowEditData(groupItems[0], 0);

    setSavingGroupKey(racikanKey);
    try {
      const responses = await Promise.all(
        groupItems.map((item, index) => {
          const row = getRowEditData(item, index);
          const payload = {
            quantity: row.quantity,
            unit: row.unit,
            dosage: row.dosage,
            frequency: row.instructions?.trim() ? row.instructions : row.frequency,
            route: "",
            duration: "",
            instructions: row.instructions,
            notes: row.notes,
            item_type: row.item_type,
            racikan_group: row.racikan_group || firstRow.racikan_group || racikanKey,
            racikan_name: row.racikan_name || firstRow.racikan_name,
            racikan_type: row.racikan_type || firstRow.racikan_type,
            racikan_qty: Number(row.racikan_qty || firstRow.racikan_qty || 1),
            racikan_unit: row.racikan_unit || firstRow.racikan_unit || "bungkus",
          };

          if (item.id) {
            return orderApi.updateItem(selectedOrder.id, item.id, payload);
          }

          return orderApi.addItem(selectedOrder.id, {
            medicine_id: item.medicine_id,
            ...payload,
          });
        }),
      );

      if (rmDuplicateMode) {
        const updatesById = new Map(responses.map((response) => [response.data.id, response.data]));
        applyLocalOrderUpdate({
          ...selectedOrder,
          items: [
            ...(selectedOrder.items || []).map((candidate) => updatesById.get(candidate.id) || candidate),
            ...responses
              .map((response) => response.data)
              .filter((item) => !(selectedOrder.items || []).some((candidate) => candidate.id === item.id)),
          ],
        });
      }

      toast({ title: "Berhasil", description: "Racikan berhasil diperbarui" });
      if (!rmDuplicateMode) {
        await loadOrders(true, selectedOrder.id);
        window.dispatchEvent(new CustomEvent("refresh-print-options"));
        window.dispatchEvent(new CustomEvent("refresh-final-visit"));
      }
      return true;
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error",
        description: error?.response?.data?.error || error?.message || "Gagal memperbarui racikan",
      });
      return false;
    } finally {
      setSavingGroupKey(null);
    }
  };

  const handleDeleteRacikanGroup = async (groupItems: MedicineOrderItem[]) => {
    if (!selectedOrder || groupItems.length === 0) return;

    const racikanKey = groupItems[0].racikan_group || `racikan-${groupItems[0].id || 0}`;

    try {
      await Promise.all(
        groupItems.map((item) => {
          if (!item.id) {
            throw new Error("Komponen racikan tidak memiliki ID");
          }
          return orderApi.deleteItem(selectedOrder.id, item.id);
        }),
      );

      if (rmDuplicateMode) {
        const deletedIds = new Set(groupItems.map((item) => item.id));
        applyLocalOrderUpdate({
          ...selectedOrder,
          items: (selectedOrder.items || []).filter((candidate) => !deletedIds.has(candidate.id)),
        });
      }

      setExpandedRacikanGroups((prev) => {
        const next = { ...prev };
        delete next[racikanKey];
        return next;
      });

      toast({ title: "Berhasil", description: "Racikan berhasil dihapus" });
      if (!rmDuplicateMode) {
        await loadOrders(true, selectedOrder.id);
        window.dispatchEvent(new CustomEvent("refresh-print-options"));
        window.dispatchEvent(new CustomEvent("refresh-final-visit"));
      }
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error",
        description: error?.response?.data?.error || error?.message || "Gagal menghapus racikan",
      });
    }
  };

  const handleSubmitEditItem = async () => {
    if (!editingItem) return;
    const currentActiveItems = (selectedOrder?.items || []).filter((item) => item.status !== "cancelled");
    const fallbackIndex = currentActiveItems.findIndex((item) => item.id === editingItem.id);
    const rowKey = getRowKey(editingItem, fallbackIndex >= 0 ? fallbackIndex : 0);
    const success = await handleSaveRow(editingItem, rowKey);
    if (!success) return;

    setEditItemDialogOpen(false);
    setEditingItem(null);
  };

  const handleSubmitEditRacikan = async () => {
    if (!editingRacikanItems.length) return;
    const success = await handleSaveRacikanGroup(editingRacikanItems);
    if (!success) return;

    setEditRacikanDialogOpen(false);
    setEditingRacikanItems([]);
    setEditingRacikanKey(null);
  };

  const patient = selectedOrder?.source_visit?.registration?.patient || selectedOrder?.registration?.patient;
  const canEdit =
    !readOnly &&
    (hasPermission("pharmacy.edit") || (rmDuplicateMode && hasPermission("eklaim.edit")));
  const isEditable =
    rmDuplicateMode ||
    selectedOrder?.status === "pending" ||
    selectedOrder?.status === "reviewed";
  const canModify = canEdit && Boolean(selectedOrder) && isEditable;
  const activeItems = selectedOrder?.items?.filter((item) => item.status !== "cancelled") || [];
  const groupedActiveItems = groupMedicineOrderItems(activeItems);
  const grandTotal = activeItems.reduce((total, item) => {
    return total + getUnitPrice(item) * Number(item.quantity || 0);
  }, 0);
  const editingItemIndex = editingItem
    ? activeItems.findIndex((candidate) => candidate.id === editingItem.id)
    : -1;
  const editingItemRowKey = editingItem
    ? getRowKey(editingItem, editingItemIndex >= 0 ? editingItemIndex : 0)
    : null;
  const editingItemRow =
    editingItem && editingItemRowKey !== null
      ? getRowEditData(editingItem, editingItemIndex >= 0 ? editingItemIndex : 0)
      : null;
  const editingItemAvailableStock = editingItem
    ? roomMedicines.find((rm) => rm.medicine.id === (editingItemRow?.medicine_id || editingItem.medicine_id))?.quantity || 0
    : 0;
  const editingItemLocked = editingItem ? Boolean(editingItem.dispensed_qty) && editingItem.dispensed_qty > 0 : false;
  const editItemMedicineOptions = useMemo(() => {
    if (!editingItem) return [];

    const source = rmDuplicateMode ? searchResults : roomMedicines;
    const usedMedicineIds = new Set(
      activeItems
        .filter((candidate) => candidate.id !== editingItem.id)
        .map((candidate) => candidate.medicine_id),
    );

    return source
      .filter((roomMedicine) => !usedMedicineIds.has(roomMedicine.medicine.id))
      .map((roomMedicine) => ({
        value: String(roomMedicine.medicine.id),
        label: roomMedicine.medicine.name,
      }));
  }, [activeItems, editingItem, rmDuplicateMode, roomMedicines, searchResults]);
  const selectedEditingMedicine = useMemo(() => {
    if (!editingItemRow) return null;
    const source = rmDuplicateMode ? searchResults : roomMedicines;
    return source.find((roomMedicine) => roomMedicine.medicine.id === editingItemRow.medicine_id) || null;
  }, [editingItemRow, rmDuplicateMode, roomMedicines, searchResults]);
  const editingRacikanFirstItem = editingRacikanItems[0] || null;
  const editingRacikanFirstIndex = editingRacikanFirstItem
    ? activeItems.findIndex((candidate) => candidate.id === editingRacikanFirstItem.id)
    : -1;
  const editingRacikanRow = editingRacikanFirstItem
    ? getRowEditData(editingRacikanFirstItem, editingRacikanFirstIndex >= 0 ? editingRacikanFirstIndex : 0)
    : null;
  const editingRacikanLocked = editingRacikanItems.some((item) => Boolean(item.dispensed_qty) && item.dispensed_qty > 0);
  const showEmptyOrderState = !selectedOrder && (!rmDuplicateMode || orders.length === 0);
  const showSelectedOrderEditor = Boolean(selectedOrder) && (!rmDuplicateMode || expandedOrderId === selectedOrder?.id);
  const getOrderActiveItemCount = (order: MedicineOrder) =>
    (order.items || []).filter((item) => item.status !== "cancelled").length;

  const getOrderComputedData = (order: MedicineOrder) => {
    const orderActiveItems = (order.items || []).filter((item) => item.status !== "cancelled");
    const orderGrouped = groupMedicineOrderItems(orderActiveItems);
    const orderTotal = orderActiveItems.reduce((total, item) => total + getUnitPrice(item) * Number(item.quantity || 0), 0);
    return { orderActiveItems, orderGrouped, orderTotal };
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12 gap-2">
        <Loader2 className="h-4 w-4 animate-spin" />
        <span className="text-muted-foreground">Memuat data...</span>
      </div>
    );
  }

  return (
    <>
      <div className="space-y-5 min-w-0">
        {rmDuplicateMode && orders.length > 0 && (
          <section className="space-y-3 min-w-0">
            <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
              Daftar Resep ({orders.length})
            </div>
            <div className="border border-neutral-200 dark:border-neutral-800 bg-background overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse text-xs">
                <thead>
                  <tr className="bg-neutral-50 dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800 text-left text-[10px] font-semibold uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
                    <th className="px-3 py-2">No. Resep</th>
                    <th className="px-3 py-2">Dokter</th>
                    <th className="px-3 py-2">Tanggal</th>
                    <th className="px-3 py-2">Item</th>
                    <th className="px-3 py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                  {orders.map((order) => {
                    const isExpanded = expandedOrderId === order.id;
                    const isSelected = selectedOrder?.id === order.id;
                    const dupStatusMeta = rmDuplicateMode ? getDuplicateOrderStatusMeta(order.status) : getPharmacyOrderStatusMeta(order.status);
                    return (
                      <Fragment key={order.id}>
                        <tr
                          className={cn(
                            "cursor-pointer hover:bg-neutral-50/70 dark:hover:bg-neutral-900/40 transition-colors",
                            isSelected && "bg-neutral-100/70 dark:bg-neutral-900/60",
                          )}
                          onClick={() => {
                            setSelectedOrder(order);
                            setExpandedOrderId((prev) => (prev === order.id ? null : order.id));
                          }}
                        >
                          <td className="px-3 py-2 font-mono font-medium">{order.order_number || "-"}</td>
                          <td className="px-3 py-2">{order.prescriber?.nama_lengkap || "-"}</td>
                          <td className="px-3 py-2 font-mono">{order.created_at ? new Date(order.created_at).toLocaleString("id-ID") : "-"}</td>
                          <td className="px-3 py-2 font-mono">{getOrderActiveItemCount(order)}</td>
                          <td className="px-3 py-2">
                            <div className="flex items-center gap-2">
                              <span className={cn("h-1.5 w-1.5 rounded-full", rmDuplicateMode ? getDuplicateStatusDotClass(order.status) : getStatusDotClass(order.status))} />
                              <span>{dupStatusMeta.label}</span>
                              <span className="text-xs text-muted-foreground">{isExpanded ? "▼" : "▶"}</span>
                            </div>
                          </td>
                        </tr>
                        {/* Inline collapsible medicine list directly below the order row */}
                        {isExpanded && isSelected && selectedOrder && (() => {
                          const { orderActiveItems: expandedActiveItems, orderGrouped: expandedGrouped, orderTotal: expandedTotal } = getOrderComputedData(selectedOrder);
                          return (
                            <tr>
                              <td colSpan={5} className="p-0">
                                <div className="border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50/40 dark:bg-neutral-900/30 border-b-2 border-b-neutral-900 dark:border-b-neutral-100">
                                  {/* Toolbar for this order's medicines */}
                                  <div className="flex items-center justify-between gap-3 overflow-x-auto border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 px-3 py-2">
                                    <span className="flex shrink-0 items-center gap-2 whitespace-nowrap text-[11px] font-bold uppercase tracking-wider text-neutral-700 dark:text-neutral-300">
                                      <Pill className="h-3.5 w-3.5" />
                                      Daftar Obat ({expandedGrouped.length} entri)
                                    </span>
                                    <div className="flex shrink-0 items-center gap-2 whitespace-nowrap">
                                      <Badge variant="outline" className="text-[10px] h-6 px-2 rounded-none font-semibold uppercase tracking-wider">Mode RM Duplikat</Badge>
                                      <Badge
                                        variant={dupStatusMeta.variant}
                                        className={cn("h-6 px-2 text-[10px] rounded-none font-semibold uppercase tracking-wider", dupStatusMeta.className)}
                                      >
                                        {dupStatusMeta.label}
                                      </Badge>
                                      {canModify && (
                                        <>
                                          <Button
                                            type="button"
                                            size="icon"
                                            variant="outline"
                                            onClick={(e) => { e.stopPropagation(); openRacikanDialog(); }}
                                            className="h-7 w-7 rounded-none border-neutral-200 dark:border-neutral-800"
                                            title="Tambah Racikan"
                                          >
                                            <Pill className="h-3.5 w-3.5" />
                                          </Button>
                                          <Button
                                            type="button"
                                            size="icon"
                                            onClick={(e) => { e.stopPropagation(); openAddDialog(); }}
                                            className="h-7 w-7 rounded-none"
                                            title="Tambah Obat"
                                          >
                                            <Plus className="h-3.5 w-3.5" />
                                          </Button>
                                        </>
                                      )}
                                    </div>
                                  </div>
                                  {/* Medicine items table */}
                                  <div className="overflow-x-auto bg-background">
                                    <table className="w-full min-w-[900px] border-collapse text-xs">
                                      <thead>
                                        <tr className="bg-neutral-50 dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800 text-[10px] font-semibold uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
                                          <th className="py-2 px-3 text-left">Nama Item</th>
                                          <th className="py-2 px-3 text-left">Detail Resep</th>
                                          <th className="py-2 px-3 text-left w-[120px]">Jumlah</th>
                                          <th className="py-2 px-3 text-right w-[140px]">Harga</th>
                                          <th className="py-2 px-3 text-left w-[110px]">Status</th>
                                          {canModify && <th className="py-2 px-3 text-center w-[100px]">Aksi</th>}
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                                        {expandedGrouped.length === 0 ? (
                                          <tr>
                                            <td colSpan={canModify ? 6 : 5} className="py-6 text-center text-muted-foreground text-xs">
                                              Belum ada obat dalam resep
                                            </td>
                                          </tr>
                                        ) : (
                                          expandedGrouped.map((group, groupIndex) => {
                                            if (group.type === "racikan") {
                                              const firstItem = group.items[0];
                                              const firstIndex = expandedActiveItems.findIndex((c) => c === firstItem);
                                              const firstRow = getRowEditData(firstItem, firstIndex);
                                              const groupKey = group.racikanGroup || group.key;
                                              const isRacikanExpanded = expandedRacikanGroups[groupKey] ?? false;
                                              const groupTotal = group.items.reduce((sum, item) => {
                                                const itemIndex = expandedActiveItems.findIndex((c) => c === item);
                                                const row = getRowEditData(item, itemIndex);
                                                return sum + getUnitPrice(item) * Number(row.quantity || 0);
                                              }, 0);
                                              const groupDisabled = group.items.some((item) => Boolean(item.dispensed_qty) && item.dispensed_qty > 0);
                                              const detailSummary = [firstRow.dosage || "-", firstRow.frequency || "-"].join(" • ");

                                              return (
                                                <Fragment key={group.key}>
                                                  <tr className="bg-neutral-50/70 dark:bg-neutral-900/40 align-top">
                                                    <td className="py-2.5 px-3">
                                                      <button
                                                        type="button"
                                                        className="flex w-full items-start gap-2 text-left"
                                                        onClick={(e) => { e.stopPropagation(); toggleRacikanGroup(groupKey); }}
                                                      >
                                                        <div className="min-w-0">
                                                          <div className="flex items-center gap-2 flex-wrap">
                                                            <span className="font-semibold truncate">{firstRow.racikan_name || group.racikanName || "Racikan"}</span>
                                                            <Badge variant="secondary" className="h-4 px-1.5 text-[9px] rounded-none">Racikan</Badge>
                                                          </div>
                                                          <p className="text-[11px] text-muted-foreground truncate">
                                                            {firstRow.racikan_type || group.racikanType || "Tanpa jenis"} • {group.items.length} komponen
                                                          </p>
                                                        </div>
                                                      </button>
                                                    </td>
                                                    <td className="py-2.5 px-3">
                                                      <p className="truncate">{detailSummary}</p>
                                                      <p className="text-[11px] text-muted-foreground truncate">Instruksi: {firstRow.instructions || "-"}</p>
                                                      {(firstRow.notes || group.sharedFields?.notes) ? (
                                                        <p className="text-[11px] text-muted-foreground truncate">Catatan: {firstRow.notes || group.sharedFields?.notes}</p>
                                                      ) : null}
                                                    </td>
                                                    <td className="py-2.5 px-3 font-mono font-medium">{firstRow.racikan_qty || 1} {firstRow.racikan_unit || "bungkus"}</td>
                                                    <td className="py-2.5 px-3 text-right">
                                                      <p className="font-mono font-semibold leading-5">{new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 0 }).format(groupTotal)}</p>
                                                    </td>
                                                    <td className="py-2.5 px-3">
                                                      <Badge variant={groupDisabled ? "outline" : "default"} className="h-5 px-1.5 text-[10px] rounded-none">
                                                        {groupDisabled ? "Sudah Diproses" : "Aktif"}
                                                      </Badge>
                                                    </td>
                                                    {canModify && (
                                                      <td className="py-2.5 px-3">
                                                        <div className="flex items-center justify-center gap-1">
                                                          <Button
                                                            variant="ghost" size="icon" className="h-7 w-7 rounded-none"
                                                            onClick={(e) => { e.stopPropagation(); openEditRacikanDialog(group.items, groupKey); }}
                                                            disabled={groupDisabled}
                                                          >
                                                            <Pencil className="h-3.5 w-3.5" />
                                                          </Button>
                                                          <Button
                                                            variant="ghost" size="icon" className="h-7 w-7 rounded-none text-destructive hover:text-destructive"
                                                            onClick={(e) => { e.stopPropagation(); handleDeleteRacikanGroup(group.items); }}
                                                            disabled={groupDisabled}
                                                          >
                                                            <Trash2 className="h-3.5 w-3.5" />
                                                          </Button>
                                                        </div>
                                                      </td>
                                                    )}
                                                  </tr>
                                                  {isRacikanExpanded && group.items.map((item, index) => {
                                                    const actualIndex = expandedActiveItems.findIndex((c) => c === item);
                                                    const row = getRowEditData(item, actualIndex);
                                                    const unitPrice = getUnitPrice(item);
                                                    return (
                                                      <tr key={item.id || index} className="bg-background">
                                                        <td className="py-2 px-3 pl-10">
                                                          <div className="flex items-center gap-2 min-w-0">
                                                            <span className="h-px w-4 bg-border" />
                                                            <span className="truncate text-muted-foreground">{item.medicine?.name || "Komponen"}</span>
                                                          </div>
                                                        </td>
                                                        <td className="py-2 px-3 text-[11px] text-muted-foreground">
                                                          {row.dosage ? `Dosis: ${row.dosage}` : "Bahan racikan"}
                                                        </td>
                                                        <td className="py-2 px-3 text-xs">
                                                          {canModify && !groupDisabled ? (
                                                            <div className="flex items-center gap-1.5">
                                                              <Input
                                                                type="number"
                                                                min={1}
                                                                value={row.quantity}
                                                                onChange={(e) => updateRowEdit(getRowKey(item, actualIndex), "quantity", Number(e.target.value) || 1)}
                                                                className="h-7 w-20 rounded-none font-mono text-xs"
                                                                title="Qty bahan yang dipotong dari stok"
                                                              />
                                                              <span className="text-muted-foreground">{row.unit || item.unit}</span>
                                                            </div>
                                                          ) : (
                                                            <span className="font-mono">{row.quantity} {row.unit || item.unit}</span>
                                                          )}
                                                        </td>
                                                        <td className="py-2 px-3 text-right font-mono text-xs">{new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 0 }).format(Number(row.quantity || 0) * unitPrice)}</td>
                                                        <td className="py-2 px-3 text-muted-foreground text-xs">Komponen</td>
                                                        {canModify && <td className="py-2 px-3 text-center">-</td>}
                                                      </tr>
                                                    );
                                                  })}
                                                </Fragment>
                                              );
                                            }

                                            const item = group.items[0];
                                            const actualIndex = expandedActiveItems.findIndex((c) => c === item);
                                            const row = getRowEditData(item, actualIndex);
                                            const unitPrice = getUnitPrice(item);
                                            const itemDisabled = Boolean(item.dispensed_qty) && item.dispensed_qty > 0;
                                            const detailSummary = [row.dosage || "-", row.frequency || "-"].join(" • ");

                                            return (
                                              <tr key={item.id || groupIndex} className="align-top bg-background">
                                                <td className="py-2.5 px-3">
                                                  <p className="font-medium truncate">{item.medicine?.name || "Obat"}</p>
                                                  <p className="text-[11px] font-mono text-muted-foreground truncate">{item.medicine?.code || "-"}</p>
                                                </td>
                                                <td className="py-2.5 px-3">
                                                  <p className="truncate">{detailSummary}</p>
                                                  <p className="text-[11px] text-muted-foreground truncate">Instruksi: {row.instructions || "-"}</p>
                                                </td>
                                                <td className="py-2.5 px-3 font-mono font-medium">{row.quantity} {row.unit || item.unit}</td>
                                                <td className="py-2.5 px-3 text-right">
                                                  <p className="font-mono font-semibold leading-4">{new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 0 }).format(Number(row.quantity || 0) * unitPrice)}</p>
                                                </td>
                                                <td className="py-2.5 px-3">
                                                  <Badge
                                                    variant={rmDuplicateMode ? dupStatusMeta.variant : getPharmacyItemStatusMeta(item.status || "ordered").variant}
                                                    className={cn("h-5 px-1.5 text-[10px] rounded-none", rmDuplicateMode ? dupStatusMeta.className : getPharmacyItemStatusMeta(item.status || "ordered").className)}
                                                  >
                                                    {rmDuplicateMode ? dupStatusMeta.label : getPharmacyItemStatusMeta(item.status || "ordered").label}
                                                  </Badge>
                                                </td>
                                                {canModify && (
                                                  <td className="py-2.5 px-3">
                                                    <div className="flex items-center justify-center gap-1">
                                                      <Button
                                                        variant="ghost" size="icon" className="h-7 w-7 rounded-none"
                                                        onClick={(e) => { e.stopPropagation(); openEditItemDialog(item); }}
                                                        disabled={itemDisabled}
                                                      >
                                                        <Pencil className="h-3.5 w-3.5" />
                                                      </Button>
                                                      <Button
                                                        variant="ghost" size="icon" className="h-7 w-7 rounded-none text-destructive hover:text-destructive"
                                                        onClick={(e) => { e.stopPropagation(); setDeleteConfirmItem(item); }}
                                                        disabled={itemDisabled}
                                                      >
                                                        <Trash2 className="h-3.5 w-3.5" />
                                                      </Button>
                                                    </div>
                                                  </td>
                                                )}
                                              </tr>
                                            );
                                          })
                                        )}
                                      </tbody>
                                    </table>
                                  </div>
                                  {/* Footer with total and delete button */}
                                  <div className="border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/40 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                          <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            className="h-8 rounded-none text-xs gap-1"
                                            onClick={(e) => e.stopPropagation()}
                                            disabled={printingResep}
                                          >
                                            {printingResep ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Printer className="h-3.5 w-3.5" />}
                                            <span>Cetak Resep</span>
                                            <ChevronDown className="h-3 w-3 opacity-60" />
                                          </Button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent align="start" className="w-56 rounded-none" onClick={(e) => e.stopPropagation()}>
                                          <DropdownMenuItem
                                            className="cursor-pointer rounded-none"
                                            onClick={() => handlePrintResep(selectedOrder, "doctor")}
                                          >
                                            <FileText className="h-3.5 w-3.5 mr-2 text-blue-600" />
                                            <div>
                                              <div className="font-medium text-xs">Resep Dokter (Asli)</div>
                                              <div className="text-[10px] text-muted-foreground">Sesuai resep awal dokter</div>
                                            </div>
                                          </DropdownMenuItem>
                                          <DropdownMenuItem
                                            className="cursor-pointer rounded-none"
                                            onClick={() => handlePrintResep(selectedOrder, "edited")}
                                          >
                                            <FileCheck className="h-3.5 w-3.5 mr-2 text-emerald-600" />
                                            <div>
                                              <div className="font-medium text-xs">Resep Hasil Edit (Farmasi)</div>
                                              <div className="text-[10px] text-muted-foreground">Sesuai telaah & penyesuaian farmasi</div>
                                            </div>
                                          </DropdownMenuItem>
                                        </DropdownMenuContent>
                                      </DropdownMenu>
                                      <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                          <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            className="h-8 rounded-none text-xs gap-1"
                                            onClick={(e) => e.stopPropagation()}
                                            disabled={printingEtiket}
                                          >
                                            {printingEtiket ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Printer className="h-3.5 w-3.5" />}
                                            <span>Cetak Etiket</span>
                                            <ChevronDown className="h-3 w-3 opacity-60" />
                                          </Button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent align="start" className="w-56 rounded-none" onClick={(e) => e.stopPropagation()}>
                                          <DropdownMenuItem
                                            className="cursor-pointer rounded-none"
                                            onClick={() => handlePrintEtiket(selectedOrder, "doctor")}
                                          >
                                            <Tag className="h-3.5 w-3.5 mr-2 text-blue-600" />
                                            <div>
                                              <div className="font-medium text-xs">Etiket Resep Dokter</div>
                                              <div className="text-[10px] text-muted-foreground">Etiket resep awal dokter</div>
                                            </div>
                                          </DropdownMenuItem>
                                          <DropdownMenuItem
                                            className="cursor-pointer rounded-none"
                                            onClick={() => handlePrintEtiket(selectedOrder, "edited")}
                                          >
                                            <Tag className="h-3.5 w-3.5 mr-2 text-emerald-600" />
                                            <div>
                                              <div className="font-medium text-xs">Etiket Resep Edit (Farmasi)</div>
                                              <div className="text-[10px] text-muted-foreground">Etiket penyesuaian farmasi</div>
                                            </div>
                                          </DropdownMenuItem>
                                        </DropdownMenuContent>
                                      </DropdownMenu>
                                      {canEdit && (
                                        <Button
                                          variant="destructive"
                                          size="sm"
                                          className="h-8 rounded-none text-xs"
                                          onClick={(e) => { e.stopPropagation(); setCancelConfirmOrder(true); }}
                                        >
                                          <AlertCircle className="h-3.5 w-3.5 mr-1" />
                                          Hapus Resep
                                        </Button>
                                      )}
                                    </div>
                                    <div className="text-right">
                                      <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Grand Total</p>
                                      <p className="text-sm font-mono font-bold text-primary">{new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 0 }).format(expandedTotal)}</p>
                                    </div>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          );
                        })()}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {showEmptyOrderState ? (
          <div className="border border-dashed border-neutral-300 dark:border-neutral-700 py-10 text-center bg-background text-muted-foreground">
            <Pill className="h-9 w-9 mx-auto mb-2 opacity-40" />
            <p className="text-xs">Belum ada resep obat.</p>
          </div>
        ) : !rmDuplicateMode && showSelectedOrderEditor && selectedOrder ? (
          <>
            {/* {!isEditable && (
              <div className="border border-yellow-200 bg-yellow-50 dark:bg-yellow-950/30 rounded p-3 mb-4">
                <div className="flex items-center gap-2 text-yellow-800 dark:text-yellow-200">
                  <AlertCircle className="h-4 w-4" />
                  <span className="text-sm font-medium">Order sudah diproses, tidak dapat diedit</span>
                </div>
              </div>
            )} */}

            <section className="space-y-3 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 flex items-center gap-2">
                  <Pill className="h-3.5 w-3.5 text-neutral-600 dark:text-neutral-400" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
                    Daftar Obat ({groupedActiveItems.length} entri)
                  </h3>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {rmDuplicateMode && <Badge variant="outline" className="text-[10px] h-6 px-2 rounded-none font-semibold uppercase tracking-wider">Mode RM Duplikat</Badge>}
                  <Badge
                    variant={getPharmacyOrderStatusMeta(selectedOrder.status).variant}
                    className={cn("h-6 px-2 text-[10px] rounded-none font-semibold uppercase tracking-wider", getPharmacyOrderStatusMeta(selectedOrder.status).className)}
                  >
                    {getPharmacyOrderStatusMeta(selectedOrder.status).label}
                  </Badge>
                  {canModify && (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={openAddDialog}
                        className="h-8 px-2.5 text-xs font-medium gap-1.5 rounded-none border-neutral-200 dark:border-neutral-800"
                        title="Tambah Obat Non-Racikan"
                        aria-label="Tambah Obat Non-Racikan"
                      >
                        <Pill className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                        <span>Non-Racikan</span>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="default"
                        onClick={openRacikanDialog}
                        className="h-8 px-2.5 text-xs font-medium gap-1.5 rounded-none"
                        title="Tambah Obat Racikan"
                        aria-label="Tambah Obat Racikan"
                      >
                        <FlaskConical className="h-3.5 w-3.5" />
                        <span>Racikan</span>
                      </Button>
                    </>
                  )}
                  <OrderDetailInfoButton
                    title="Detail Order Farmasi"
                    tooltip="Lihat detail order farmasi"
                    className="h-8 w-8 rounded-none border-neutral-200 dark:border-neutral-800"
                  >
                    <table className="w-full table-fixed text-xs">
                      <tbody>
                        <tr className="border-b border-neutral-200 dark:border-neutral-800">
                          <td className="w-28 py-1.5 align-top text-muted-foreground">Nama Pasien</td>
                          <td className="py-1.5 font-medium break-words">{patient?.nama_lengkap || "-"}</td>
                        </tr>
                        <tr className="border-b border-neutral-200 dark:border-neutral-800">
                          <td className="w-28 py-1.5 align-top text-muted-foreground">No. RM</td>
                          <td className="py-1.5 font-medium font-mono break-words">{patient?.no_rm || "-"}</td>
                        </tr>
                        <tr className="border-b border-neutral-200 dark:border-neutral-800">
                          <td className="w-28 py-1.5 align-top text-muted-foreground">Dokter</td>
                          <td className="py-1.5 font-medium break-words">
                            {rmDuplicateMode ? (
                              <span className="inline-flex items-center gap-1">
                                <span className="font-medium">{selectedOrder.prescriber?.nama_lengkap || "-"}</span>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-5 w-5 rounded-none"
                                  title="Pilih dokter"
                                  onClick={() => setDoctorModalOpen(true)}
                                >
                                  <User className="h-3 w-3" />
                                </Button>
                              </span>
                            ) : (
                              <span className="font-medium">{selectedOrder.prescriber?.nama_lengkap || "-"}</span>
                            )}
                          </td>
                        </tr>
                        <tr className="border-b border-neutral-200 dark:border-neutral-800">
                          <td className="w-28 py-1.5 align-top text-muted-foreground">Tanggal Order</td>
                          <td className="py-1.5 font-medium break-words">
                            {rmDuplicateMode ? (
                              <span className="inline-flex items-center gap-1">
                                <span className="font-medium">
                                  {selectedOrder.created_at
                                    ? new Date(selectedOrder.created_at).toLocaleString("id-ID")
                                    : "-"}
                                </span>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-5 w-5 rounded-none"
                                  title="Set tanggal order"
                                  onClick={() => setDateModalOpen(true)}
                                >
                                  <Clock className="h-3 w-3" />
                                </Button>
                              </span>
                            ) : (
                              <span className="font-medium">
                                {selectedOrder.created_at
                                  ? new Date(selectedOrder.created_at).toLocaleString("id-ID")
                                  : "-"}
                              </span>
                            )}
                          </td>
                        </tr>
                        <tr className="border-b border-neutral-200 dark:border-neutral-800">
                          <td className="w-28 py-1.5 align-top text-muted-foreground">No. Resep</td>
                          <td className="py-1.5 font-medium font-mono break-words">{selectedOrder.order_number || "-"}</td>
                        </tr>
                        {selectedOrder.pharmacy_visit?.room_queue && (
                          <tr className="border-b border-neutral-200 dark:border-neutral-800">
                            <td className="w-28 py-1.5 align-top text-muted-foreground">Antrean Farmasi</td>
                            <td className="py-1.5 font-medium break-words">
                              <div className="flex items-center gap-2">
                                <span className="font-bold font-mono text-sm text-primary">
                                  {selectedOrder.pharmacy_visit.room_queue.queue_number}
                                </span>
                                <Badge
                                  variant={selectedOrder.pharmacy_visit.room_queue.status === "called" ? "default" : "outline"}
                                  className="text-[10px] h-5 px-1.5 rounded-none"
                                >
                                  {selectedOrder.pharmacy_visit.room_queue.status === "called"
                                    ? "Dipanggil"
                                    : selectedOrder.pharmacy_visit.room_queue.status === "waiting"
                                      ? "Menunggu"
                                      : selectedOrder.pharmacy_visit.room_queue.status}
                                </Badge>
                                {!rmDuplicateMode && (
                                  <PharmacyQueueCallButton
                                    visitId={visitId}
                                    order={selectedOrder}
                                    patientName={patient?.nama_lengkap}
                                    size="sm"
                                    className="h-7 text-xs px-2 rounded-none"
                                  />
                                )}
                              </div>
                            </td>
                          </tr>
                        )}
                        <tr className="border-b border-neutral-200 dark:border-neutral-800">
                          <td className="py-1.5 align-top text-muted-foreground">Jumlah Item</td>
                          <td className="py-1.5 font-medium font-mono break-words">{groupedActiveItems.length}</td>
                        </tr>
                        {selectedOrder.diagnosis && (
                          <tr className="border-b border-neutral-200 dark:border-neutral-800">
                            <td className="py-1.5 align-top text-muted-foreground">Diagnosis</td>
                            <td className="py-1.5 font-medium break-words">{selectedOrder.diagnosis}</td>
                          </tr>
                        )}
                        {selectedOrder.notes && (
                          <tr>
                            <td className="py-1.5 align-top text-muted-foreground">Catatan Resep</td>
                            <td className="py-1.5 font-medium break-words">{selectedOrder.notes}</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </OrderDetailInfoButton>
                </div>
              </div>

              <div className="border border-neutral-200 dark:border-neutral-800 bg-background overflow-hidden">
                <div className="p-0 overflow-x-auto">
                  <table className="w-full min-w-[820px] border-collapse text-xs">
                    <thead>
                      <tr className="bg-neutral-50 dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800 text-[10px] font-semibold uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
                        <th className="py-2 px-3 text-left">Nama Item</th>
                        <th className="py-2 px-3 text-left">Detail Resep</th>
                        <th className="py-2 px-3 text-left w-[130px]">Jumlah</th>
                        <th className="py-2 px-3 text-right w-[150px]">Harga</th>
                        <th className="py-2 px-3 text-left w-[120px]">Status</th>
                        {canModify && <th className="py-2 px-3 text-center w-[100px]">Aksi</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                      {groupedActiveItems.length === 0 ? (
                        <tr>
                          <td colSpan={canModify ? 6 : 5} className="py-8 text-center text-muted-foreground text-xs">
                            Belum ada obat dalam resep
                          </td>
                        </tr>
                      ) : (
                        groupedActiveItems.map((group, groupIndex) => {
                          if (group.type === "racikan") {
                            const firstItem = group.items[0];
                            const firstIndex = activeItems.findIndex((candidate) => candidate === firstItem);
                            const firstRow = getRowEditData(firstItem, firstIndex);
                            const groupKey = group.racikanGroup || group.key;
                            const isExpanded = expandedRacikanGroups[groupKey] ?? false;
                            const groupTotal = group.items.reduce((sum, item) => {
                              const itemIndex = activeItems.findIndex((candidate) => candidate === item);
                              const row = getRowEditData(item, itemIndex);
                              return sum + getUnitPrice(item) * Number(row.quantity || 0);
                            }, 0);
                            const groupDisabled = group.items.some((item) => Boolean(item.dispensed_qty) && item.dispensed_qty > 0);
                            const detailSummary = [
                              firstRow.dosage || "-",
                              firstRow.frequency || "-",
                            ].join(" • ");

                            return (
                              <Fragment key={group.key}>
                                <tr className="bg-neutral-50/70 dark:bg-neutral-900/40 align-top">
                                  <td className="py-2.5 px-3">
                                    <button
                                      type="button"
                                      className="flex w-full items-start gap-2 text-left"
                                      onClick={() => toggleRacikanGroup(groupKey)}
                                    >
                                      <div className="min-w-0">
                                        <div className="flex items-center gap-2 flex-wrap">
                                          <span className="font-semibold text-neutral-900 dark:text-neutral-100 truncate">{firstRow.racikan_name || group.racikanName || "Racikan"}</span>
                                          <Badge variant="secondary" className="h-4 px-1.5 text-[9px] rounded-none">Racikan</Badge>
                                        </div>
                                        <p className="text-[11px] text-muted-foreground truncate">
                                          {firstRow.racikan_type || group.racikanType || "Tanpa jenis"} • {group.items.length} komponen
                                        </p>
                                      </div>
                                    </button>
                                  </td>
                                  <td className="py-2.5 px-3">
                                    <p className="truncate">{detailSummary}</p>
                                    <p className="text-[11px] text-muted-foreground truncate">Instruksi: {firstRow.instructions || "-"}</p>
                                    {(firstRow.notes || group.sharedFields?.notes) ? (
                                      <p className="text-[11px] text-muted-foreground truncate">Catatan: {firstRow.notes || group.sharedFields?.notes}</p>
                                    ) : null}
                                  </td>
                                  <td className="py-2.5 px-3 font-mono font-medium">{firstRow.racikan_qty || 1} {firstRow.racikan_unit || "bungkus"}</td>
                                  <td className="py-2.5 px-3 text-right">
                                    <p className="font-mono font-semibold leading-5">{formatRupiah(groupTotal)}</p>
                                  </td>
                                  <td className="py-2.5 px-3">
                                    <Badge variant={groupDisabled ? "outline" : "default"} className="h-5 px-1.5 text-[10px] rounded-none">
                                      {groupDisabled ? "Sudah Diproses" : "Aktif"}
                                    </Badge>
                                  </td>
                                  {canModify && (
                                    <td className="py-2.5 px-3">
                                      <div className="flex items-center justify-center gap-1">
                                        <Button
                                          variant="ghost"
                                          size="icon"
                                          className="h-7 w-7 rounded-none"
                                          title="Edit detail racikan"
                                          onClick={() => openEditRacikanDialog(group.items, groupKey)}
                                          disabled={groupDisabled}
                                        >
                                          <Pencil className="h-3.5 w-3.5" />
                                        </Button>
                                        <Button
                                          variant="ghost"
                                          size="icon"
                                          className="h-7 w-7 rounded-none text-destructive hover:text-destructive"
                                          title="Hapus racikan"
                                          onClick={() => handleDeleteRacikanGroup(group.items)}
                                          disabled={groupDisabled}
                                        >
                                          <Trash2 className="h-3.5 w-3.5" />
                                        </Button>
                                      </div>
                                    </td>
                                  )}
                                </tr>
                                {isExpanded &&
                                  group.items.map((item, index) => {
                                    const actualIndex = activeItems.findIndex((candidate) => candidate === item);
                                    const row = getRowEditData(item, actualIndex);
                                    const unitPrice = getUnitPrice(item);

                                    return (
                                      <tr key={`${group.key}-${item.id || index}`} className="bg-background">
                                        <td className="py-2 px-3 pl-10">
                                          <div className="flex items-center gap-2 min-w-0">
                                            <span className="h-px w-4 bg-border" />
                                            <span className="truncate text-muted-foreground">{item.medicine?.name || "Komponen"}</span>
                                          </div>
                                          <p className="text-[11px] font-mono text-muted-foreground pl-6 truncate">{item.medicine?.code || "-"}</p>
                                        </td>
                                        <td className="py-2 px-3 text-[11px] text-muted-foreground">
                                          {row.dosage ? `Dosis: ${row.dosage}` : "Bahan racikan"}
                                        </td>
                                        <td className="py-2 px-3">
                                          {canModify && !groupDisabled ? (
                                            <div className="flex items-center gap-1.5">
                                              <Input
                                                type="number"
                                                min={1}
                                                value={row.quantity}
                                                onChange={(e) => updateRowEdit(getRowKey(item, actualIndex), "quantity", Number(e.target.value) || 1)}
                                                className="h-7 w-20 rounded-none font-mono text-xs"
                                                title="Qty bahan yang dipotong dari stok"
                                              />
                                              <span className="text-[11px] text-muted-foreground">{row.unit || item.unit}</span>
                                            </div>
                                          ) : (
                                            <span className="font-mono">{row.quantity} {row.unit || item.unit}</span>
                                          )}
                                        </td>
                                        <td className="py-2 px-3 text-right font-mono">{formatRupiah(Number(row.quantity || 0) * unitPrice)}</td>
                                        <td className="py-2 px-3 text-muted-foreground text-[11px]">Komponen</td>
                                        {canModify && <td className="py-2 px-3 text-center text-muted-foreground">-</td>}
                                      </tr>
                                    );
                                  })}
                              </Fragment>
                            );
                          }

                          const item = group.items[0];
                          const actualIndex = activeItems.findIndex((candidate) => candidate === item);
                          const row = getRowEditData(item, actualIndex);
                          const availableStock = rmDuplicateMode
                            ? 0
                            : roomMedicines.find((rm) => rm.medicine.id === item.medicine_id)?.quantity || 0;
                          const unitPrice = getUnitPrice(item);
                          const itemDisabled = Boolean(item.dispensed_qty) && item.dispensed_qty > 0;
                          const detailSummary = [row.dosage || "-", row.frequency || "-"].join(" • ");

                          return (
                            <tr key={item.id || groupIndex} className="hover:bg-neutral-50/70 dark:hover:bg-neutral-900/40 transition-colors align-top">
                              <td className="py-2.5 px-3">
                                <p className="font-medium text-neutral-900 dark:text-neutral-100 truncate">{item.medicine?.name || "Obat"}</p>
                                <p className="text-[11px] font-mono text-muted-foreground truncate">
                                  {item.medicine?.code || "-"}
                                  {!rmDuplicateMode && ` • Stok ${availableStock} ${item.unit}`}
                                </p>
                              </td>
                              <td className="py-2.5 px-3">
                                <p className="truncate">{detailSummary}</p>
                                <p className="text-[11px] text-muted-foreground truncate">Instruksi: {row.instructions || "-"}</p>
                                {row.notes ? <p className="text-[11px] text-muted-foreground truncate">Catatan: {row.notes}</p> : null}
                              </td>
                              <td className="py-2.5 px-3 font-mono font-medium">{row.quantity} {row.unit || item.unit}</td>
                              <td className="py-2.5 px-3 text-right">
                                <p className="text-[11px] font-mono text-muted-foreground">@ {formatRupiah(unitPrice)}</p>
                                <p className="font-mono font-semibold leading-4">{formatRupiah(Number(row.quantity || 0) * unitPrice)}</p>
                              </td>
                              <td className="py-2.5 px-3">
                                <Badge
                                  variant={getPharmacyItemStatusMeta(item.status || "ordered").variant}
                                  className={cn("h-5 px-1.5 text-[10px] rounded-none", getPharmacyItemStatusMeta(item.status || "ordered").className)}
                                >
                                  {getPharmacyItemStatusMeta(item.status || "ordered").label}
                                </Badge>
                              </td>
                              {canModify && (
                                <td className="py-2.5 px-3">
                                  <div className="flex items-center justify-center gap-1">
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-7 w-7 rounded-none"
                                      title="Edit detail resep"
                                      onClick={() => openEditItemDialog(item)}
                                      disabled={itemDisabled}
                                    >
                                      <Pencil className="h-3.5 w-3.5" />
                                    </Button>
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-7 w-7 rounded-none text-destructive hover:text-destructive"
                                      title="Hapus obat"
                                      onClick={() => setDeleteConfirmItem(item)}
                                      disabled={itemDisabled}
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </Button>
                                  </div>
                                </td>
                              )}
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/40 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={printingResep || !selectedOrder}
                          className="h-8 rounded-none text-xs gap-1.5 border-neutral-200 dark:border-neutral-800"
                        >
                          {printingResep ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Printer className="h-3.5 w-3.5" />
                          )}
                          <span>{printingResep ? "Mencetak..." : "Cetak Resep"}</span>
                          <ChevronDown className="h-3 w-3 opacity-60" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="start" className="w-60 rounded-none">
                        <DropdownMenuItem
                          className="cursor-pointer py-2 rounded-none"
                          onClick={() => handlePrintResep(selectedOrder, "doctor")}
                        >
                          <FileText className="h-4 w-4 mr-2.5 text-blue-600 shrink-0" />
                          <div>
                            <div className="font-medium text-xs">Cetak Resep Dokter (Asli)</div>
                            <div className="text-[10px] text-muted-foreground">Sesuai resep awal dokter</div>
                          </div>
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          className="cursor-pointer py-2 rounded-none"
                          onClick={() => handlePrintResep(selectedOrder, "edited")}
                        >
                          <FileCheck className="h-4 w-4 mr-2.5 text-emerald-600 shrink-0" />
                          <div>
                            <div className="font-medium text-xs">Cetak Resep yang Diedit (Farmasi)</div>
                            <div className="text-[10px] text-muted-foreground">Sesuai telaah & penyesuaian farmasi</div>
                          </div>
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>

                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={printingEtiket || !selectedOrder}
                          className="h-8 rounded-none text-xs gap-1.5 border-neutral-200 dark:border-neutral-800"
                        >
                          {printingEtiket ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Printer className="h-3.5 w-3.5" />
                          )}
                          <span>{printingEtiket ? "Mencetak..." : "Cetak Etiket"}</span>
                          <ChevronDown className="h-3 w-3 opacity-60" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="start" className="w-60 rounded-none">
                        <DropdownMenuItem
                          className="cursor-pointer py-2 rounded-none"
                          onClick={() => handlePrintEtiket(selectedOrder, "doctor")}
                        >
                          <Tag className="h-4 w-4 mr-2.5 text-blue-600 shrink-0" />
                          <div>
                            <div className="font-medium text-xs">Cetak Etiket Resep Dokter</div>
                            <div className="text-[10px] text-muted-foreground">Etiket sesuai resep awal dokter</div>
                          </div>
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          className="cursor-pointer py-2 rounded-none"
                          onClick={() => handlePrintEtiket(selectedOrder, "edited")}
                        >
                          <Tag className="h-4 w-4 mr-2.5 text-emerald-600 shrink-0" />
                          <div>
                            <div className="font-medium text-xs">Cetak Etiket Resep Edit (Farmasi)</div>
                            <div className="text-[10px] text-muted-foreground">Etiket sesuai resep telaah farmasi</div>
                          </div>
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                    {canEdit && (
                      <Button
                        variant={rmDuplicateMode ? "destructive" : "outline"}
                        size="sm"
                        className="h-8 rounded-none text-xs"
                        onClick={() => setCancelConfirmOrder(true)}
                      >
                        <AlertCircle className="h-3.5 w-3.5 mr-1.5" />
                        {rmDuplicateMode ? "Hapus Resep" : "Batalkan Order"}
                      </Button>
                    )}
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Grand Total</p>
                    <p className="text-sm font-mono font-bold text-primary">{formatRupiah(grandTotal)}</p>
                  </div>
                </div>
              </div>
            </section>
          </>
        ) : (
          <div className="border border-dashed border-neutral-300 dark:border-neutral-700 py-8 text-center text-xs text-muted-foreground bg-background">
            Klik resep pada tabel untuk membuka detail.
          </div>
        )}
      </div>

      <Dialog open={showAddDialog} onOpenChange={setShowAddDialog}>
        <DialogContent className="w-[calc(100vw-1rem)] sm:max-w-2xl max-h-[80vh] rounded-none p-0 gap-0 border-neutral-200 dark:border-neutral-800 overflow-hidden flex flex-col">
          <DialogHeader className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 shrink-0">
            <div className="flex items-center gap-3">
              <div className="size-8 bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 flex items-center justify-center shrink-0">
                <Pill className="h-4 w-4" />
              </div>
              <div className="min-w-0 text-left">
                <DialogTitle className="text-sm font-bold tracking-tight">Pilih Obat</DialogTitle>
                <DialogDescription className="text-[11px]">
                  Pilih obat, lalu ubah detail resep langsung di row tabel
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/40 shrink-0">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Cari obat..."
                className="pl-9 h-9 rounded-none bg-background text-xs"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </div>
          <ScrollArea className="flex-1 max-h-[400px]">
            <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {filteredMedicines.length === 0 ? (
                <div className="text-center py-10 text-xs text-muted-foreground">
                  {searchTerm ? "Tidak ada obat yang sesuai" : "Semua obat yang tersedia sudah dipilih"}
                </div>
              ) : (
                filteredMedicines.map((rm) => (
                  <button
                    key={rm.id}
                    type="button"
                    className="w-full px-4 py-2.5 hover:bg-neutral-50 dark:hover:bg-neutral-900/60 transition-colors flex items-center justify-between gap-3 text-left"
                    onClick={() => handleAddItemFromMedicine(rm)}
                    disabled={submitting}
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-xs text-neutral-900 dark:text-neutral-100 truncate">{rm.medicine.name}</p>
                      <p className="text-[11px] font-mono text-muted-foreground truncate">
                        {rm.medicine.code} • {rm.medicine.form || "-"} • {rm.medicine.strength || "-"}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Badge variant={rm.quantity > rm.min_quantity ? "default" : "destructive"} className="rounded-none font-mono text-[10px] h-5 px-1.5">
                        {rmDuplicateMode ? `Harga ${formatRupiah(rm.unit_price || 0)}` : `Stok: ${rm.quantity}`}
                      </Badge>
                    </div>
                  </button>
                ))
              )}
            </div>
          </ScrollArea>

          <DialogFooter className="px-4 py-3 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/40 shrink-0 sm:justify-end">
            <Button variant="outline" className="h-8 rounded-none text-xs" onClick={() => setShowAddDialog(false)}>
              Tutup
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={showRacikanDialog}
        onOpenChange={(open) => {
          setShowRacikanDialog(open);
          if (!open) {
            resetRacikanDraft();
          }
        }}
      >
        <DialogContent className="w-[calc(100vw-1rem)] sm:max-w-[96vw] 2xl:max-w-[1440px] max-h-[92vh] rounded-none p-0 gap-0 border-neutral-200 dark:border-neutral-800 overflow-hidden flex flex-col">
          <DialogHeader className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 shrink-0">
            <div className="flex items-center gap-3">
              <div className="size-8 bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 flex items-center justify-center shrink-0">
                <FlaskConical className="h-4 w-4" />
              </div>
              <div className="min-w-0 text-left">
                <DialogTitle className="text-sm font-bold tracking-tight">Tambah Racikan</DialogTitle>
                <DialogDescription className="text-[11px]">
                  Tambahkan racikan baru ke resep ini. Stok akan tetap dihitung dari tiap komponen bahan.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="grid flex-1 min-h-0 overflow-y-auto xl:overflow-hidden xl:grid-cols-[minmax(0,1.2fr)_minmax(400px,0.8fr)] divide-y xl:divide-y-0 xl:divide-x divide-neutral-200 dark:divide-neutral-800">
            <div className="xl:overflow-y-auto divide-y divide-neutral-200 dark:divide-neutral-800">
              <div className="p-4 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">Informasi Racikan</h4>
                    <p className="text-[11px] text-muted-foreground">Isi identitas racikan dan aturan pakai utamanya.</p>
                  </div>
                  <Badge variant="outline" className="rounded-none font-mono text-[10px] h-5 px-2">{racikanItems.length} komponen</Badge>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-[11px] font-semibold uppercase tracking-wider text-neutral-700 dark:text-neutral-300">Nama Racikan</Label>
                    <Input
                      className="h-9 rounded-none text-xs"
                      value={racikanDraft.name}
                      onChange={(e) => setRacikanDraft((prev) => ({ ...prev, name: e.target.value }))}
                      placeholder="Contoh: Racikan Demam Anak"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-[11px] font-semibold uppercase tracking-wider text-neutral-700 dark:text-neutral-300">Jenis Racikan</Label>
                    <Select value={racikanDraft.type} onValueChange={(value) => setRacikanDraft((prev) => ({ ...prev, type: value }))}>
                      <SelectTrigger className="h-9 rounded-none text-xs">
                        <SelectValue placeholder="Pilih jenis racikan" />
                      </SelectTrigger>
                      <SelectContent className="rounded-none">
                        {RACIKAN_TYPE_OPTIONS.map((option) => (
                          <SelectItem key={option} value={option} className="text-xs">{option}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-[11px] font-semibold uppercase tracking-wider text-neutral-700 dark:text-neutral-300">Jumlah Hasil</Label>
                    <Input
                      type="number"
                      min={1}
                      className="h-9 rounded-none font-mono text-xs"
                      value={racikanDraft.quantity}
                      onChange={(e) => setRacikanDraft((prev) => ({ ...prev, quantity: Number(e.target.value) || 1 }))}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-[11px] font-semibold uppercase tracking-wider text-neutral-700 dark:text-neutral-300">Satuan Hasil</Label>
                    <Input
                      className="h-9 rounded-none text-xs"
                      value={racikanDraft.unit}
                      onChange={(e) => setRacikanDraft((prev) => ({ ...prev, unit: e.target.value }))}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-[11px] font-semibold uppercase tracking-wider text-neutral-700 dark:text-neutral-300">Dosis</Label>
                    <Input
                      className="h-9 rounded-none text-xs"
                      value={racikanDraft.dosage}
                      onChange={(e) => setRacikanDraft((prev) => ({ ...prev, dosage: e.target.value }))}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-[11px] font-semibold uppercase tracking-wider text-neutral-700 dark:text-neutral-300">Signa</Label>
                    <Combobox allowCustomValue
                      options={SIGNA_OPTIONS}
                      value={racikanDraft.instructions}
                      onValueChange={(value) => setRacikanDraft((prev) => ({ ...prev, instructions: value, frequency: value }))}
                      placeholder="Pilih atau ketik signa (contoh: 3 x 1 Setelah Makan)"
                      searchPlaceholder="Cari atau ketik signa..."
                      emptyText="Tekan enter untuk menggunakan signa ini"
                      className="w-full h-9 rounded-none text-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-[11px] font-semibold uppercase tracking-wider text-neutral-700 dark:text-neutral-300">Catatan</Label>
                    <Input
                      className="h-9 rounded-none text-xs"
                      value={racikanDraft.notes}
                      onChange={(e) => setRacikanDraft((prev) => ({ ...prev, notes: e.target.value }))}
                      placeholder="Catatan racikan (opsional)"
                    />
                  </div>
                </div>
              </div>

              <div className="p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">Komponen Terpilih</h4>
                    <p className="text-[11px] text-muted-foreground">Atur dosis resep dan jumlah bahan yang diambil dari stok farmasi.</p>
                  </div>
                  <Badge variant="secondary" className="rounded-none font-mono text-[10px] h-5 px-2">{racikanItems.length}</Badge>
                </div>

                {racikanItems.length > 0 ? (
                  <div className="overflow-x-auto border border-neutral-200 dark:border-neutral-800">
                    <table className="w-full min-w-[700px] border-collapse text-xs">
                      <thead>
                        <tr className="bg-neutral-50 dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800 text-[10px] font-semibold uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
                          <th className="py-2 px-3 text-left">Nama Bahan</th>
                          <th className="py-2 px-3 text-left w-[150px]">Dosis Resep</th>
                          <th className="py-2 px-3 text-left w-[150px]">Qty Ambil Stok</th>
                          <th className="py-2 px-3 text-left w-[150px]">Info Stok</th>
                          <th className="py-2 px-3 text-center w-[64px]">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                        {racikanItems.map((item, index) => (
                          <tr key={`racikan-item-${item.id}-${index}`} className="align-top">
                            <td className="py-2 px-3">
                              <p className="font-medium truncate">{item.medicine.name}</p>
                              <p className="text-[11px] font-mono text-muted-foreground truncate">{item.medicine.code}</p>
                            </td>
                            <td className="py-2 px-3">
                              <Input
                                value={item.dosage || ""}
                                onChange={(e) => handleUpdateRacikanItemDosage(index, e.target.value)}
                                placeholder="Contoh: 1/2 tablet"
                                className="h-8 rounded-none text-xs"
                              />
                            </td>
                            <td className="py-2 px-3">
                              <div className="flex items-center gap-1.5">
                                <Input
                                  type="number"
                                  min={1}
                                  max={rmDuplicateMode ? undefined : item.available_stock}
                                  value={item.quantity}
                                  onChange={(e) => handleUpdateRacikanItemQuantity(index, Number(e.target.value))}
                                  className="h-8 w-20 rounded-none font-mono text-xs"
                                />
                                <span className="text-[11px] text-muted-foreground">{item.medicine.unit}</span>
                              </div>
                            </td>
                            <td className="py-2 px-3 text-[11px] font-mono text-muted-foreground">
                              {rmDuplicateMode ? `Harga ${formatRupiah(item.unit_price || 0)}` : `Stok: ${item.available_stock ?? item.quantity} ${item.medicine.unit}`}
                            </td>
                            <td className="py-2 px-3 text-center">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 rounded-none text-destructive"
                                onClick={() => handleRemoveRacikanItem(index)}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="border border-dashed border-neutral-300 dark:border-neutral-700 p-6 text-center text-xs text-muted-foreground">
                    Belum ada komponen racikan. Pilih bahan dari panel kanan.
                  </div>
                )}
              </div>
            </div>

            <div className="p-4 space-y-3 flex flex-col min-h-0 bg-neutral-50/30 dark:bg-neutral-950/30">
              <div className="flex items-center justify-between gap-2 shrink-0">
                <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">Pilih Bahan Obat</h4>
                  <p className="text-[11px] text-muted-foreground">Daftar dipersingkat saat belum mencari supaya modal lebih fokus.</p>
                </div>
                <Badge variant="outline" className="rounded-none font-mono text-[10px] h-5 px-2">{filteredRacikanMedicines.length} kandidat</Badge>
              </div>
              <div className="relative shrink-0">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Cari nama atau kode obat..."
                  className="pl-9 h-9 rounded-none bg-background text-xs"
                  value={racikanSearchTerm}
                  onChange={(e) => setRacikanSearchTerm(e.target.value)}
                />
              </div>
              <ScrollArea className="h-[24rem] xl:flex-1 xl:h-auto border border-neutral-200 dark:border-neutral-800 bg-background">
                <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
                  {filteredRacikanMedicines.length === 0 ? (
                    <div className="text-center py-8 text-xs text-muted-foreground">
                      {racikanSearchTerm ? "Tidak ada obat yang sesuai" : "Semua bahan sudah dipilih"}
                    </div>
                  ) : (
                    filteredRacikanMedicines.map((rm) => (
                      <button
                        key={`racikan-pick-${rm.id}`}
                        type="button"
                        className="w-full px-3 py-2.5 hover:bg-neutral-50 dark:hover:bg-neutral-900/60 transition-colors flex items-start justify-between gap-3 text-left"
                        onClick={() => handleAddRacikanItem(rm)}
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-xs truncate">{rm.medicine.name}</p>
                          <p className="text-[11px] font-mono text-muted-foreground truncate">
                            {rm.medicine.code} • {rm.medicine.form || "-"} • {rm.medicine.strength || "-"}
                          </p>
                        </div>
                        <Badge variant={rm.quantity > rm.min_quantity ? "default" : "destructive"} className="shrink-0 rounded-none font-mono text-[10px] h-5 px-1.5">
                          {rmDuplicateMode ? `Harga ${formatRupiah(rm.unit_price || 0)}` : `Stok ${rm.quantity}`}
                        </Badge>
                      </button>
                    ))
                  )}
                </div>
              </ScrollArea>
            </div>
          </div>

          <DialogFooter className="px-4 py-3 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/40 shrink-0 sm:justify-end gap-2">
            <Button variant="outline" className="h-8 rounded-none text-xs" onClick={() => setShowRacikanDialog(false)}>
              Tutup
            </Button>
            <Button className="h-8 rounded-none text-xs" onClick={handleSaveNewRacikan} disabled={submitting || racikanItems.length === 0}>
              Simpan Racikan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={editItemDialogOpen}
        onOpenChange={(open) => {
          setEditItemDialogOpen(open);
          if (!open) {
            setEditingItem(null);
            setEditItemMedicineSearchTerm("");
          }
        }}
      >
        <DialogContent className="w-[calc(100vw-1rem)] sm:max-w-2xl max-h-[90vh] rounded-none p-0 gap-0 border-neutral-200 dark:border-neutral-800 overflow-hidden flex flex-col">
          <DialogHeader className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 shrink-0">
            <div className="flex items-center gap-3">
              <div className="size-8 bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 flex items-center justify-center shrink-0">
                <Pencil className="h-4 w-4" />
              </div>
              <div className="min-w-0 text-left">
                <DialogTitle className="text-sm font-bold tracking-tight">Edit Detail Obat</DialogTitle>
                <DialogDescription className="text-[11px]">
                  Ubah obat, jumlah, dosis, signa, dan catatan tambahan dari tombol aksi.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {editingItem && editingItemRow ? (
            <div className="p-4 space-y-4 overflow-y-auto">
              <div className="border border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/40 px-3 py-2">
                <p className="font-medium text-xs text-neutral-900 dark:text-neutral-100">{selectedEditingMedicine?.medicine.name || editingItem.medicine?.name || "Obat"}</p>
                <p className="text-[11px] font-mono text-muted-foreground">{selectedEditingMedicine?.medicine.code || editingItem.medicine?.code || "-"}</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="space-y-1.5 md:col-span-2">
                  <Label className="text-[11px] font-semibold uppercase tracking-wider text-neutral-700 dark:text-neutral-300">Ganti Obat</Label>
                  <Combobox
                    options={editItemMedicineOptions}
                    value={String(editingItemRow.medicine_id)}
                    onValueChange={(value) => {
                      if (editingItemRowKey === null) return;
                      const nextMedicine = (rmDuplicateMode ? searchResults : roomMedicines).find(
                        (roomMedicine) => roomMedicine.medicine.id === Number(value),
                      );
                      if (!nextMedicine) return;
                      updateRowEdit(editingItemRowKey, "medicine_id", nextMedicine.medicine.id);
                      updateRowEdit(editingItemRowKey, "unit", nextMedicine.medicine.unit);
                      updateRowEdit(editingItemRowKey, "dosage", nextMedicine.medicine.strength || "");
                      updateRowEdit(
                        editingItemRowKey,
                        "quantity",
                        rmDuplicateMode ? editingItemRow.quantity : Math.min(editingItemRow.quantity, Math.max(1, nextMedicine.quantity)),
                      );
                    }}
                    onSearchChange={setEditItemMedicineSearchTerm}
                    placeholder="Pilih obat pengganti"
                    searchPlaceholder="Cari obat..."
                    emptyText="Obat tidak ditemukan"
                    disabled={editingItemLocked}
                    className="w-full h-9 rounded-none text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[11px] font-semibold uppercase tracking-wider text-neutral-700 dark:text-neutral-300">Jumlah</Label>
                  <Input
                    type="number"
                    min={1}
                    max={!rmDuplicateMode && editingItemAvailableStock > 0 ? editingItemAvailableStock : undefined}
                    className="h-9 rounded-none font-mono text-xs"
                    value={editingItemRow.quantity}
                    onChange={(e) => {
                      if (editingItemRowKey === null) return;
                      updateRowEdit(editingItemRowKey, "quantity", Number(e.target.value) || 1);
                    }}
                    disabled={editingItemLocked}
                  />
                  {!rmDuplicateMode && editingItemAvailableStock > 0 && (
                    <p className="text-[11px] font-mono text-muted-foreground">Maks stok: {editingItemAvailableStock}</p>
                  )}
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[11px] font-semibold uppercase tracking-wider text-neutral-700 dark:text-neutral-300">Dosis</Label>
                  <Input
                    className="h-9 rounded-none text-xs"
                    value={editingItemRow.dosage}
                    onChange={(e) => {
                      if (editingItemRowKey === null) return;
                      updateRowEdit(editingItemRowKey, "dosage", e.target.value);
                    }}
                    disabled={editingItemLocked}
                  />
                </div>
                <div className="space-y-1.5 md:col-span-2">
                  <Label className="text-[11px] font-semibold uppercase tracking-wider text-neutral-700 dark:text-neutral-300">Signa</Label>
                  <Combobox allowCustomValue
                    options={SIGNA_OPTIONS}
                    value={editingItemRow.instructions}
                    onValueChange={(value) => {
                      if (editingItemRowKey === null) return;
                      updateRowEdit(editingItemRowKey, "instructions", value);
                      updateRowEdit(editingItemRowKey, "frequency", value);
                    }}
                    placeholder="Pilih atau ketik signa (contoh: 3 x 1 Setelah Makan)"
                    searchPlaceholder="Cari atau ketik signa..."
                    emptyText="Tekan enter untuk menggunakan signa ini"
                    disabled={editingItemLocked}
                    className="w-full h-9 rounded-none text-xs"
                  />
                </div>
                <div className="space-y-1.5 md:col-span-2">
                  <Label className="text-[11px] font-semibold uppercase tracking-wider text-neutral-700 dark:text-neutral-300">Catatan Tambahan</Label>
                  <Input
                    className="h-9 rounded-none text-xs"
                    value={editingItemRow.notes}
                    onChange={(e) => {
                      if (editingItemRowKey === null) return;
                      updateRowEdit(editingItemRowKey, "notes", e.target.value);
                    }}
                    disabled={editingItemLocked}
                    placeholder="Opsional"
                  />
                </div>
              </div>
            </div>
          ) : null}

          <DialogFooter className="px-4 py-3 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/40 shrink-0 sm:justify-end gap-2">
            <Button variant="outline" className="h-8 rounded-none text-xs" onClick={() => setEditItemDialogOpen(false)}>
              Batal
            </Button>
            <Button
              className="h-8 rounded-none text-xs"
              onClick={handleSubmitEditItem}
              disabled={
                !editingItem ||
                !editingItemRow ||
                editingItemLocked ||
                (editingItem?.id ? savingRowId === editingItem.id : false)
              }
            >
              {editingItem?.id && savingRowId === editingItem.id ? (
                <Loader2 className="h-3.5 w-3.5 mr-2 animate-spin" />
              ) : null}
              Simpan Perubahan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={editRacikanDialogOpen}
        onOpenChange={(open) => {
          setEditRacikanDialogOpen(open);
          if (!open) {
            setEditingRacikanKey(null);
            setEditingRacikanItems([]);
            setEditRacikanSearchTerm("");
          }
        }}
      >
        <DialogContent className="w-[calc(100vw-1rem)] sm:max-w-[96vw] 2xl:max-w-[1440px] max-h-[92vh] rounded-none p-0 gap-0 border-neutral-200 dark:border-neutral-800 overflow-hidden flex flex-col">
          <DialogHeader className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 shrink-0">
            <div className="flex items-center gap-3">
              <div className="size-8 bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 flex items-center justify-center shrink-0">
                <FlaskConical className="h-4 w-4" />
              </div>
              <div className="min-w-0 text-left">
                <DialogTitle className="text-sm font-bold tracking-tight">Edit Detail Racikan</DialogTitle>
                <DialogDescription className="text-[11px]">
                  Atur detail racikan dan jumlah bahan dari satu tombol aksi.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {editingRacikanRow ? (
            <div className="grid flex-1 min-h-0 overflow-y-auto xl:overflow-hidden xl:grid-cols-[minmax(0,1.2fr)_minmax(400px,0.8fr)] divide-y xl:divide-y-0 xl:divide-x divide-neutral-200 dark:divide-neutral-800">
              <div className="xl:overflow-y-auto divide-y divide-neutral-200 dark:divide-neutral-800">
                <div className="p-4 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">Detail Racikan</h4>
                      <p className="text-[11px] text-muted-foreground">Atur identitas racikan dan aturan pakai tanpa field yang tidak diperlukan.</p>
                    </div>
                    <Badge variant="outline" className="rounded-none font-mono text-[10px] h-5 px-2">{editingRacikanItems.length} komponen</Badge>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-[11px] font-semibold uppercase tracking-wider text-neutral-700 dark:text-neutral-300">Nama Racikan</Label>
                      <Input
                        className="h-9 rounded-none text-xs"
                        value={editingRacikanRow.racikan_name || ""}
                        onChange={(e) => updateRacikanGroupEdit(editingRacikanItems, "racikan_name", e.target.value)}
                        disabled={editingRacikanLocked}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-[11px] font-semibold uppercase tracking-wider text-neutral-700 dark:text-neutral-300">Jenis Racikan</Label>
                      <Select
                        value={editingRacikanRow.racikan_type || RACIKAN_TYPE_OPTIONS[0]}
                        onValueChange={(value) => updateRacikanGroupEdit(editingRacikanItems, "racikan_type", value)}
                        disabled={editingRacikanLocked}
                      >
                        <SelectTrigger className="h-9 rounded-none text-xs"><SelectValue placeholder="Pilih jenis" /></SelectTrigger>
                        <SelectContent className="rounded-none">
                          {RACIKAN_TYPE_OPTIONS.map((option) => (
                            <SelectItem key={`edit-group-type-${option}`} value={option} className="text-xs">{option}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-[11px] font-semibold uppercase tracking-wider text-neutral-700 dark:text-neutral-300">Jumlah Hasil</Label>
                      <Input
                        type="number"
                        min={1}
                        className="h-9 rounded-none font-mono text-xs"
                        value={editingRacikanRow.racikan_qty || 1}
                        onChange={(e) => updateRacikanGroupEdit(editingRacikanItems, "racikan_qty", Number(e.target.value) || 1)}
                        disabled={editingRacikanLocked}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-[11px] font-semibold uppercase tracking-wider text-neutral-700 dark:text-neutral-300">Satuan Hasil</Label>
                      <Input
                        className="h-9 rounded-none text-xs"
                        value={editingRacikanRow.racikan_unit || "bungkus"}
                        onChange={(e) => updateRacikanGroupEdit(editingRacikanItems, "racikan_unit", e.target.value)}
                        disabled={editingRacikanLocked}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-[11px] font-semibold uppercase tracking-wider text-neutral-700 dark:text-neutral-300">Dosis</Label>
                      <Input
                        className="h-9 rounded-none text-xs"
                        value={editingRacikanRow.dosage}
                        onChange={(e) => updateRacikanGroupEdit(editingRacikanItems, "dosage", e.target.value)}
                        disabled={editingRacikanLocked}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-[11px] font-semibold uppercase tracking-wider text-neutral-700 dark:text-neutral-300">Signa</Label>
                      <Combobox allowCustomValue
                        options={SIGNA_OPTIONS}
                        value={editingRacikanRow.instructions}
                        onValueChange={(value) => {
                          updateRacikanGroupEdit(editingRacikanItems, "instructions", value);
                          updateRacikanGroupEdit(editingRacikanItems, "frequency", value);
                        }}
                        placeholder="Pilih atau ketik signa (contoh: 3 x 1 Setelah Makan)"
                        searchPlaceholder="Cari atau ketik signa..."
                        emptyText="Tekan enter untuk menggunakan signa ini"
                        disabled={editingRacikanLocked}
                        className="w-full h-9 rounded-none text-xs"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-[11px] font-semibold uppercase tracking-wider text-neutral-700 dark:text-neutral-300">Catatan</Label>
                      <Input
                        className="h-9 rounded-none text-xs"
                        value={editingRacikanRow.notes || ""}
                        onChange={(e) => updateRacikanGroupEdit(editingRacikanItems, "notes", e.target.value)}
                        placeholder="Catatan racikan (opsional)"
                        disabled={editingRacikanLocked}
                      />
                    </div>
                  </div>
                </div>

                <div className="p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">Komponen Racikan</h4>
                      <p className="text-[11px] text-muted-foreground">Atur dosis resep dan jumlah bahan yang dipotong dari stok farmasi.</p>
                    </div>
                    <Badge variant="secondary" className="rounded-none font-mono text-[10px] h-5 px-2">{editingRacikanItems.length}</Badge>
                  </div>

                  <div className="overflow-x-auto border border-neutral-200 dark:border-neutral-800">
                    <table className="w-full min-w-[700px] border-collapse text-xs">
                      <thead>
                        <tr className="bg-neutral-50 dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800 text-[10px] font-semibold uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
                          <th className="py-2 px-3 text-left">Nama Bahan</th>
                          <th className="py-2 px-3 text-left w-[150px]">Dosis Resep</th>
                          <th className="py-2 px-3 text-left w-[150px]">Qty Ambil Stok</th>
                          <th className="py-2 px-3 text-left w-[140px]">Info Stok</th>
                          <th className="py-2 px-3 text-right w-[120px]">Subtotal</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                        {editingRacikanItems.map((item, index) => {
                          const actualIndex = activeItems.findIndex((candidate) => candidate.id === item.id);
                          const rowKey = getRowKey(item, actualIndex >= 0 ? actualIndex : index);
                          const row = getRowEditData(item, actualIndex >= 0 ? actualIndex : index);
                          const stock = roomMedicines.find((rm) => rm.medicine.id === item.medicine_id)?.quantity || 0;
                          const unitPrice = getUnitPrice(item);

                          return (
                            <tr key={`edit-racikan-component-${item.id || index}`} className="align-top">
                              <td className="py-2 px-3">
                                <p className="font-medium truncate">{item.medicine?.name || "Komponen"}</p>
                                <p className="text-[11px] font-mono text-muted-foreground truncate">{item.medicine?.code || "-"}</p>
                              </td>
                              <td className="py-2 px-3">
                                <Input
                                  value={row.dosage || ""}
                                  onChange={(e) => updateRowEdit(rowKey, "dosage", e.target.value)}
                                  placeholder="Contoh: 1/2 tablet"
                                  disabled={editingRacikanLocked}
                                  className="h-8 rounded-none text-xs"
                                />
                              </td>
                              <td className="py-2 px-3">
                                <div className="flex items-center gap-1.5">
                                  <Input
                                    type="number"
                                    min={1}
                                    max={!rmDuplicateMode && stock > 0 ? stock : undefined}
                                    value={row.quantity}
                                    onChange={(e) => updateRowEdit(rowKey, "quantity", Number(e.target.value) || 1)}
                                    disabled={editingRacikanLocked}
                                    className="h-8 w-20 rounded-none font-mono text-xs"
                                  />
                                  <span className="text-[11px] text-muted-foreground">{row.unit || item.unit}</span>
                                </div>
                              </td>
                              <td className="py-2 px-3 text-[11px] font-mono text-muted-foreground">
                                {rmDuplicateMode ? formatRupiah(unitPrice) : `Stok: ${stock} ${row.unit || item.unit}`}
                              </td>
                              <td className="py-2 px-3 text-right font-mono font-semibold">{formatRupiah(Number(row.quantity || 0) * unitPrice)}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {!editingRacikanLocked ? (
                <div className="p-4 space-y-3 flex flex-col min-h-0 bg-neutral-50/30 dark:bg-neutral-950/30">
                  <div className="flex items-center justify-between gap-2 shrink-0">
                    <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">Tambah Bahan</h4>
                      <p className="text-[11px] text-muted-foreground">Pilih komponen tambahan tanpa menambah tinggi modal.</p>
                    </div>
                    <Badge variant="outline" className="rounded-none font-mono text-[10px] h-5 px-2">{filteredEditRacikanMedicines.length} kandidat</Badge>
                  </div>
                  <div className="relative shrink-0">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      placeholder="Cari nama atau kode obat..."
                      className="pl-9 h-9 rounded-none bg-background text-xs"
                      value={editRacikanSearchTerm}
                      onChange={(e) => setEditRacikanSearchTerm(e.target.value)}
                    />
                  </div>
                  <ScrollArea className="h-[24rem] xl:flex-1 xl:h-auto border border-neutral-200 dark:border-neutral-800 bg-background">
                    <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
                      {filteredEditRacikanMedicines.length === 0 ? (
                        <div className="text-center py-6 text-xs text-muted-foreground">
                          {editRacikanSearchTerm ? "Obat tidak ditemukan" : "Tidak ada kandidat obat"}
                        </div>
                      ) : (
                        filteredEditRacikanMedicines.map((rm) => (
                          <button
                            key={`edit-racikan-add-${rm.id}`}
                            type="button"
                            className="w-full px-3 py-2.5 hover:bg-neutral-50 dark:hover:bg-neutral-900/60 transition-colors flex items-start justify-between gap-3 text-left"
                            onClick={() => handleAddEditRacikanItem(rm)}
                          >
                            <div className="min-w-0">
                              <p className="font-medium text-xs truncate">{rm.medicine.name}</p>
                              <p className="text-[11px] font-mono text-muted-foreground truncate">{rm.medicine.code} • {rm.medicine.strength || "-"}</p>
                            </div>
                            <Badge variant={rm.quantity > rm.min_quantity ? "default" : "destructive"} className="shrink-0 rounded-none font-mono text-[10px] h-5 px-1.5">
                              {rmDuplicateMode ? `Harga ${formatRupiah(rm.unit_price || 0)}` : `Stok ${rm.quantity}`}
                            </Badge>
                          </button>
                        ))
                      )}
                    </div>
                  </ScrollArea>
                </div>
              ) : (
                <div className="p-4 flex items-center justify-center text-xs text-muted-foreground bg-neutral-50/30 dark:bg-neutral-950/30">
                  Komponen racikan sudah diproses sehingga perubahan bahan tidak dapat dilakukan.
                </div>
              )}
            </div>
          ) : null}

          <DialogFooter className="px-4 py-3 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/40 shrink-0 sm:justify-end gap-2">
            <Button variant="outline" className="h-8 rounded-none text-xs" onClick={() => setEditRacikanDialogOpen(false)}>
              Batal
            </Button>
            <Button
              className="h-8 rounded-none text-xs"
              onClick={handleSubmitEditRacikan}
              disabled={
                editingRacikanItems.length === 0 ||
                editingRacikanLocked ||
                (editingRacikanKey ? savingGroupKey === editingRacikanKey : false)
              }
            >
              {editingRacikanKey && savingGroupKey === editingRacikanKey ? (
                <Loader2 className="h-3.5 w-3.5 mr-2 animate-spin" />
              ) : null}
              Simpan Racikan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteConfirmItem} onOpenChange={(open) => !open && setDeleteConfirmItem(null)}>
        <AlertDialogContent className="max-w-sm rounded-none p-0 gap-0 border-neutral-200 dark:border-neutral-800 overflow-hidden">
          <AlertDialogHeader className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950">
            <div className="flex items-center gap-3">
              <div className="size-8 bg-destructive text-destructive-foreground flex items-center justify-center shrink-0">
                <Trash2 className="h-4 w-4" />
              </div>
              <div className="min-w-0 text-left">
                <AlertDialogTitle className="text-sm font-bold tracking-tight">Hapus Obat?</AlertDialogTitle>
                <AlertDialogDescription className="text-xs">
                  Yakin ingin menghapus {deleteConfirmItem?.medicine?.name}?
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

      <AlertDialog open={cancelConfirmOrder} onOpenChange={setCancelConfirmOrder}>
        <AlertDialogContent className="max-w-sm rounded-none p-0 gap-0 border-neutral-200 dark:border-neutral-800 overflow-hidden">
          <AlertDialogHeader className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950">
            <div className="flex items-center gap-3">
              <div className="size-8 bg-destructive text-destructive-foreground flex items-center justify-center shrink-0">
                <AlertCircle className="h-4 w-4" />
              </div>
              <div className="min-w-0 text-left">
                <AlertDialogTitle className="text-sm font-bold tracking-tight">
                  {rmDuplicateMode ? "Hapus Resep?" : "Batalkan Order?"}
                </AlertDialogTitle>
                <AlertDialogDescription className="text-xs">
                  {rmDuplicateMode
                    ? `Yakin ingin menghapus resep ${selectedOrder?.order_number}? Semua item pada resep ini akan ikut dihapus.`
                    : `Yakin ingin membatalkan order ${selectedOrder?.order_number}? Semua item akan dibatalkan.`}
                </AlertDialogDescription>
              </div>
            </div>
          </AlertDialogHeader>
          <AlertDialogFooter className="px-4 py-3 bg-neutral-50/60 dark:bg-neutral-900/40 sm:justify-end gap-2">
            <AlertDialogCancel className="h-8 rounded-none text-xs">Batal</AlertDialogCancel>
            <AlertDialogAction
              className="h-8 rounded-none text-xs bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={handleConfirmCancelOrder}
            >
              Ya
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {rmDuplicateMode && (
        <Dialog open={createOrderDialogOpen} onOpenChange={setCreateOrderDialogOpen}>
          <DialogContent className="sm:max-w-md rounded-none p-0 gap-0 border-neutral-200 dark:border-neutral-800 overflow-hidden flex flex-col">
            <DialogHeader className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 shrink-0">
              <div className="flex items-center gap-3">
                <div className="size-8 bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 flex items-center justify-center shrink-0">
                  <Plus className="h-4 w-4" />
                </div>
                <div className="min-w-0 text-left">
                  <DialogTitle className="text-sm font-bold tracking-tight">Tambah Resep Duplikat</DialogTitle>
                  <DialogDescription className="text-[11px]">
                    Isi detail resep terlebih dulu, lalu tambah obat dari resep yang sudah dibuat.
                  </DialogDescription>
                </div>
              </div>
            </DialogHeader>
            <div className="p-4 space-y-3">
              <div className="space-y-1.5">
                <Label className="text-[11px] font-semibold uppercase tracking-wider text-neutral-700 dark:text-neutral-300">Dokter Pengirim</Label>
                <Select value={pendingCreateDoctorId} onValueChange={setPendingCreateDoctorId}>
                  <SelectTrigger className="h-9 rounded-none text-xs">
                    <SelectValue placeholder="Pilih dokter" />
                  </SelectTrigger>
                  <SelectContent className="rounded-none">
                    <SelectItem value="auto" className="text-xs">Ikuti dokter visit asal</SelectItem>
                    {duplicateDoctorOptions.map((doc) => (
                      <SelectItem key={doc.id} value={String(doc.id)} className="text-xs">
                        {doc.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-[11px] font-semibold uppercase tracking-wider text-neutral-700 dark:text-neutral-300">Tanggal Pengirim</Label>
                <Input
                  type="datetime-local"
                  className="h-9 rounded-none font-mono text-xs"
                  value={pendingCreateOrderDate}
                  onChange={(e) => setPendingCreateOrderDate(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter className="px-4 py-3 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/40 shrink-0 sm:justify-end gap-2">
              <Button type="button" variant="outline" className="h-8 rounded-none text-xs" onClick={() => setCreateOrderDialogOpen(false)}>
                Batal
              </Button>
              <Button type="button" className="h-8 rounded-none text-xs" onClick={handleCreateOrderFromDialog} disabled={submitting}>
                {submitting && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
                Simpan Resep
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {rmDuplicateMode && selectedOrder && (
        <Dialog open={orderPickerOpen} onOpenChange={setOrderPickerOpen}>
          <DialogContent className="sm:max-w-md rounded-none p-0 gap-0 border-neutral-200 dark:border-neutral-800 overflow-hidden flex flex-col">
            <DialogHeader className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 shrink-0">
              <div className="flex items-center gap-3">
                <div className="size-8 bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 flex items-center justify-center shrink-0">
                  <FileText className="h-4 w-4" />
                </div>
                <div className="min-w-0 text-left">
                  <DialogTitle className="text-sm font-bold tracking-tight">Pilih Resep</DialogTitle>
                </div>
              </div>
            </DialogHeader>
            <div className="max-h-64 overflow-y-auto divide-y divide-neutral-200 dark:divide-neutral-800">
              {orders.map((order) => {
                const isSelected = selectedOrder.id === order.id;
                return (
                  <button
                    key={order.id}
                    type="button"
                    onClick={() => {
                      setSelectedOrder(order);
                      setOrderPickerOpen(false);
                    }}
                    className={cn(
                      "w-full px-4 py-2.5 text-left text-xs transition-colors",
                      isSelected
                        ? "bg-neutral-100 dark:bg-neutral-900"
                        : "hover:bg-neutral-50 dark:hover:bg-neutral-900/50",
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 font-mono font-medium">
                        <span className={cn("h-1.5 w-1.5 rounded-full", getStatusDotClass(order.status))} />
                        {order.order_number}
                      </span>
                      <Badge
                        variant={getPharmacyOrderStatusMeta(order.status).variant}
                        className={cn("h-5 px-1.5 text-[10px] rounded-none", getPharmacyOrderStatusMeta(order.status).className)}
                      >
                        {getPharmacyOrderStatusMeta(order.status).label}
                      </Badge>
                    </div>
                  </button>
                );
              })}
            </div>
          </DialogContent>
        </Dialog>
      )}

      {rmDuplicateMode && selectedOrder && (
        <Dialog open={doctorModalOpen} onOpenChange={setDoctorModalOpen}>
          <DialogContent className="sm:max-w-md rounded-none p-0 gap-0 border-neutral-200 dark:border-neutral-800 overflow-hidden flex flex-col">
            <DialogHeader className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 shrink-0">
              <div className="flex items-center gap-3">
                <div className="size-8 bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 flex items-center justify-center shrink-0">
                  <User className="h-4 w-4" />
                </div>
                <div className="min-w-0 text-left">
                  <DialogTitle className="text-sm font-bold tracking-tight">Pilih Dokter Resep</DialogTitle>
                </div>
              </div>
            </DialogHeader>
            <div className="p-4 space-y-3">
              <Input
                className="h-9 rounded-none text-xs"
                value={pendingDoctorName}
                onChange={(e) => setPendingDoctorName(e.target.value)}
                placeholder="Nama dokter"
              />
              <Input
                className="h-9 rounded-none text-xs"
                value={doctorSearch}
                onChange={(e) => setDoctorSearch(e.target.value)}
                placeholder="Cari dari daftar dokter..."
              />
              <div className="max-h-52 overflow-y-auto border border-neutral-200 dark:border-neutral-800 divide-y divide-neutral-200 dark:divide-neutral-800">
                <button
                  type="button"
                  className="w-full px-3 py-2 text-left text-xs hover:bg-neutral-50 dark:hover:bg-neutral-900/50"
                  onClick={() => setPendingDoctorName("")}
                >
                  -
                </button>
                {duplicateDoctorOptions
                  .filter((doc) => doc.name.toLowerCase().includes(doctorSearch.toLowerCase()))
                  .map((doc) => (
                    <button
                      key={doc.id}
                      type="button"
                      className="w-full px-3 py-2 text-left text-xs hover:bg-neutral-50 dark:hover:bg-neutral-900/50"
                      onClick={() => setPendingDoctorName(doc.name)}
                    >
                      {doc.name}
                    </button>
                  ))}
              </div>
            </div>
            <DialogFooter className="px-4 py-3 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/40 shrink-0 sm:justify-end gap-2">
              <Button type="button" variant="outline" className="h-8 rounded-none text-xs" onClick={() => setDoctorModalOpen(false)}>
                Batal
              </Button>
              <Button type="button" className="h-8 rounded-none text-xs" onClick={applyDuplicateDoctor}>
                Simpan
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {rmDuplicateMode && selectedOrder && (
        <Dialog open={dateModalOpen} onOpenChange={setDateModalOpen}>
          <DialogContent className="sm:max-w-sm rounded-none p-0 gap-0 border-neutral-200 dark:border-neutral-800 overflow-hidden flex flex-col">
            <DialogHeader className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 shrink-0">
              <div className="flex items-center gap-3">
                <div className="size-8 bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 flex items-center justify-center shrink-0">
                  <Clock className="h-4 w-4" />
                </div>
                <div className="min-w-0 text-left">
                  <DialogTitle className="text-sm font-bold tracking-tight">Set Tanggal Order</DialogTitle>
                </div>
              </div>
            </DialogHeader>
            <div className="p-4">
              <Input
                type="datetime-local"
                className="h-9 rounded-none font-mono text-xs"
                value={pendingOrderDate}
                onChange={(e) => setPendingOrderDate(e.target.value)}
              />
            </div>
            <DialogFooter className="px-4 py-3 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/40 shrink-0 sm:justify-end gap-2">
              <Button type="button" variant="outline" className="h-8 rounded-none text-xs" onClick={() => setDateModalOpen(false)}>
                Batal
              </Button>
              <Button type="button" className="h-8 rounded-none text-xs" onClick={applyDuplicateDate}>
                Simpan
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}


