import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Combobox, type ComboboxOption } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { medicineOrdersApi, medicinesApi } from "@/lib/api";
import type {
  Medicine,
  MedicineOrderItem,
  MedicationTimesheetEntry,
  MedicationTimesheetItem,
  MedicationTimesheetReasonCode,
  MedicationTimesheetStatus,
} from "@/lib/api";
import { emitMedicalRecordTabIndicator, emitMedicalRecordTabSaved } from "@/components/medical-record/tab-indicator";
import { CalendarClock, ChevronLeft, ChevronRight, Clock, Eye, Loader2, Lock, Pencil, Pill, Plus, Trash2 } from "lucide-react";

interface MedicineTimesheetFormProps {
  visitId: number;
  readOnly?: boolean;
}

interface SelectedTimesheetCell {
  itemId: number;
  hour: number;
}

interface TimesheetEditorState {
  status: MedicationTimesheetStatus | "";
  reasonCode: MedicationTimesheetReasonCode | "";
  reasonDetail: string;
  notes: string;
}

interface TimesheetStatusOption {
  value: MedicationTimesheetStatus;
  label: string;
  shortLabel: string;
}

interface TimesheetReasonOption {
  value: MedicationTimesheetReasonCode;
  label: string;
}

const TIMESHEET_HOURS = Array.from({ length: 24 }, (_, i) => i);

const TIMESHEET_STATUS_OPTIONS: TimesheetStatusOption[] = [
  { value: "given", label: "Diberikan", shortLabel: "OK" },
  { value: "held", label: "Ditahan", shortLabel: "HLD" },
  { value: "skipped", label: "Dilewati", shortLabel: "SKP" },
  { value: "refused", label: "Ditolak Pasien", shortLabel: "RFS" },
  { value: "not_available", label: "Obat Tidak Tersedia", shortLabel: "N/A" },
  { value: "contraindicated", label: "Kontraindikasi", shortLabel: "KON" },
  { value: "patient_absent", label: "Pasien Tidak di Ruangan", shortLabel: "ABS" },
  { value: "scheduled", label: "Terjadwal", shortLabel: "SCH" },
  { value: "stopped", label: "Stop Pemberian Obat", shortLabel: "STOP" },
];

const TIMESHEET_REASON_OPTIONS: TimesheetReasonOption[] = [
  { value: "clinical_hold", label: "Pertimbangan klinis sementara" },
  { value: "contraindication", label: "Kontraindikasi" },
  { value: "patient_refused", label: "Pasien menolak" },
  { value: "drug_unavailable", label: "Stok/obat tidak tersedia" },
  { value: "patient_unavailable", label: "Pasien tidak ada di tempat" },
  { value: "other", label: "Lainnya" },
];

const emptyEditorState: TimesheetEditorState = {
  status: "",
  reasonCode: "",
  reasonDetail: "",
  notes: "",
};

const emptyItemForm = {
  medicineId: "",
  medicineName: "",
  quantity: "1",
  unit: "",
  dosage: "",
  frequency: "",
  instructions: "",
  notes: "",
};

const getTimesheetStatusShortLabel = (status?: MedicationTimesheetStatus) => {
  if (!status) return "-";
  return TIMESHEET_STATUS_OPTIONS.find((option) => option.value === status)?.shortLabel || "-";
};

const getTimesheetStatusLabel = (status?: MedicationTimesheetStatus) => {
  if (!status) return "Belum diisi";
  return TIMESHEET_STATUS_OPTIONS.find((option) => option.value === status)?.label || status;
};

const getTimesheetReasonLabel = (reasonCode?: MedicationTimesheetReasonCode) => {
  if (!reasonCode) return "-";
  return TIMESHEET_REASON_OPTIONS.find((option) => option.value === reasonCode)?.label || reasonCode;
};

const requiresReason = (status: MedicationTimesheetStatus | "") => {
  return status !== "" && status !== "given" && status !== "scheduled" && status !== "stopped";
};

const getAllowedReasonOptions = (status: MedicationTimesheetStatus | "") => {
  if (!requiresReason(status)) return [];

  if (status === "refused") {
    return TIMESHEET_REASON_OPTIONS.filter((option) => ["patient_refused", "other"].includes(option.value));
  }

  if (status === "not_available") {
    return TIMESHEET_REASON_OPTIONS.filter((option) => ["drug_unavailable", "other"].includes(option.value));
  }

  if (status === "contraindicated") {
    return TIMESHEET_REASON_OPTIONS.filter((option) =>
      ["contraindication", "clinical_hold", "other"].includes(option.value),
    );
  }

  if (status === "patient_absent") {
    return TIMESHEET_REASON_OPTIONS.filter((option) => ["patient_unavailable", "other"].includes(option.value));
  }

  return TIMESHEET_REASON_OPTIONS;
};

const getCellButtonClassName = (status: MedicationTimesheetStatus | undefined, selected: boolean) => {
  const base = "h-10 w-full rounded-none border p-1 text-[11px] font-semibold transition-colors";
  const stateClass = (() => {
    switch (status) {
      case "given":
        return "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900/40 dark:bg-emerald-950/30 dark:text-emerald-300";
      case "held":
        return "border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-300";
      case "skipped":
        return "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-300";
      case "refused":
        return "border-red-200 bg-red-50 text-red-700 hover:bg-red-100 dark:border-red-900/40 dark:bg-red-950/30 dark:text-red-300";
      case "not_available":
        return "border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-900/40 dark:text-slate-300";
      case "contraindicated":
        return "border-violet-200 bg-violet-50 text-violet-700 hover:bg-violet-100 dark:border-violet-900/40 dark:bg-violet-950/30 dark:text-violet-300";
      case "patient_absent":
        return "border-orange-200 bg-orange-50 text-orange-700 hover:bg-orange-100 dark:border-orange-900/40 dark:bg-orange-950/30 dark:text-orange-300";
      case "scheduled":
        return "border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-100 dark:border-sky-900/40 dark:bg-sky-950/30 dark:text-sky-300";
      case "stopped":
        return "border-rose-400 bg-rose-100 text-rose-800 hover:bg-rose-200 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200";
      default:
        return "bg-background text-muted-foreground border-dashed border-neutral-300 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-900/40";
    }
  })();
  const selectedClass = selected ? "ring-1 ring-neutral-900 dark:ring-neutral-100" : "";
  return cn(base, stateClass, selectedClass);
};

const getStatusLegendClass = (status: MedicationTimesheetStatus) => {
  switch (status) {
    case "given":
      return "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/40 dark:bg-emerald-950/30 dark:text-emerald-300";
    case "held":
      return "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-300";
    case "skipped":
      return "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-300";
    case "refused":
      return "border-red-200 bg-red-50 text-red-700 dark:border-red-900/40 dark:bg-red-950/30 dark:text-red-300";
    case "not_available":
      return "border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-900/40 dark:text-slate-300";
    case "contraindicated":
      return "border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-900/40 dark:bg-violet-950/30 dark:text-violet-300";
    case "patient_absent":
      return "border-orange-200 bg-orange-50 text-orange-700 dark:border-orange-900/40 dark:bg-orange-950/30 dark:text-orange-300";
    case "scheduled":
      return "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-900/40 dark:bg-sky-950/30 dark:text-sky-300";
    case "stopped":
      return "border-rose-400 bg-rose-100 text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200";
    default:
      return "border-border bg-background text-foreground";
  }
};

export function MedicineTimesheetForm({ visitId, readOnly = false }: MedicineTimesheetFormProps) {
  const { toast } = useToast();
  const [inFlightKeys, setInFlightKeys] = useState<Set<string>>(new Set());
  const tableScrollRef = useRef<HTMLDivElement | null>(null);

  const [timesheetDate, setTimesheetDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [timesheetLoading, setTimesheetLoading] = useState(false);
  const [timesheetItems, setTimesheetItems] = useState<MedicationTimesheetItem[]>([]);
  const [timesheetEntries, setTimesheetEntries] = useState<Record<string, MedicationTimesheetEntry>>({});
  const [timesheetSavingKey, setTimesheetSavingKey] = useState<string | null>(null);
  const [selectedCell, setSelectedCell] = useState<SelectedTimesheetCell | null>(null);
  const [editorState, setEditorState] = useState<TimesheetEditorState>(emptyEditorState);

  const [isItemDialogOpen, setIsItemDialogOpen] = useState(false);
  const [itemSourceMode, setItemSourceMode] = useState<"order" | "master">("order");
  const [selectedOrderItemKey, setSelectedOrderItemKey] = useState("");
  const [orderItemRows, setOrderItemRows] = useState<Array<{
    key: string;
    orderNumber: string;
    item: MedicineOrderItem;
    isRacikan?: boolean;
    displayName: string;
    subtitle?: string;
    quantity: number;
    unit: string;
    ingredientsText?: string;
  }>>([]);
  const [orderItemsLoading, setOrderItemsLoading] = useState(false);
  const [itemForm, setItemForm] = useState(emptyItemForm);
  const [itemSubmitting, setItemSubmitting] = useState(false);
  const [deletingItemId, setDeletingItemId] = useState<number | null>(null);
  const [medicineOptions, setMedicineOptions] = useState<ComboboxOption[]>([]);
  const [medicineResults, setMedicineResults] = useState<Medicine[]>([]);
  const [medicineSearch, setMedicineSearch] = useState("");
  const [medicineLoading, setMedicineLoading] = useState(false);
  const [editingTimesheetItem, setEditingTimesheetItem] = useState<MedicationTimesheetItem | null>(null);

  const isSlotLockedByStop = (item: MedicationTimesheetItem, hour: number) => {
    if (!item.stopped_at) return false;
    const stoppedMs = new Date(item.stopped_at).getTime();
    if (Number.isNaN(stoppedMs)) return false;
    const cellMs = new Date(`${timesheetDate}T${String(hour).padStart(2, "0")}:00:00`).getTime();
    return cellMs > stoppedMs;
  };

  const getCellKey = (itemId: number, hour: number) => `${itemId}-${hour}`;

  const getCellEntry = (itemId: number, hour: number) => {
    return timesheetEntries[getCellKey(itemId, hour)];
  };

  const selectedItem = useMemo(() => {
    if (!selectedCell) return null;
    return timesheetItems.find((item) => item.item_id === selectedCell.itemId) || null;
  }, [selectedCell, timesheetItems]);

  const loggedSlotCount = useMemo(() => Object.keys(timesheetEntries).length, [timesheetEntries]);
  const selectedCellKey = selectedCell ? getCellKey(selectedCell.itemId, selectedCell.hour) : null;
  const allowedReasonOptions = useMemo(() => getAllowedReasonOptions(editorState.status), [editorState.status]);

  const scrollTableHours = (direction: "left" | "right") => {
    const container = tableScrollRef.current;
    if (!container) return;
    container.scrollBy({
      left: direction === "left" ? -420 : 420,
      behavior: "smooth",
    });
  };

  const closeEditor = () => {
    setSelectedCell(null);
    setEditorState(emptyEditorState);
  };

  const resetItemForm = () => {
    setItemForm(emptyItemForm);
    setSelectedOrderItemKey("");
    setMedicineSearch("");
  };

  const loadOrderMedicineItems = async () => {
    setOrderItemsLoading(true);
    try {
      const res = await medicineOrdersApi.getAll({ source_visit_id: visitId });
      const orders = Array.isArray(res.data) ? res.data : (res.data as any)?.data || [];
      const flattened: Array<{
        key: string;
        orderNumber: string;
        item: MedicineOrderItem;
        isRacikan?: boolean;
        displayName: string;
        subtitle?: string;
        quantity: number;
        unit: string;
        ingredientsText?: string;
      }> = [];
      for (const order of orders) {
        if (order?.status === "cancelled") continue;
        const orderNumber = order?.order_number || `RX-${order?.id || ""}`;
        const racikanGroups = new Map<string, {
          key: string;
          orderNumber: string;
          firstItem: MedicineOrderItem;
          racikanName: string;
          racikanType: string;
          racikanQty: number;
          racikanUnit: string;
          ingredients: string[];
        }>();

        const orderIsRacikanOnly =
          String(order?.prescription_type || "").toLowerCase() === "racikan" &&
          !(order?.items || []).some((it: any) => Boolean(it?.racikan_group?.trim() || it?.racikan_name?.trim()));
        let racikanGroupIndex = 0;

        for (const item of order?.items || []) {
          const medId = item?.medicine_id || item?.medicine?.id;
          if (item?.status === "cancelled" || !medId) continue;
          const isRacikan =
            item?.item_type === "racikan" ||
            Boolean(item?.racikan_group?.trim() || item?.racikan_name?.trim()) ||
            orderIsRacikanOnly;

          if (isRacikan) {
            const rawGroupId = item.racikan_group?.trim() || item.racikan_name?.trim() || `order-${order.id}-racikan`;
            const mapKey = `${order.id}::${rawGroupId.toLowerCase()}`;
            const ingName = item.medicine?.name || "Obat";
            const ingDose = item.dosage ? ` ${item.dosage}` : "";
            const ingLabel = `${ingName}${ingDose}`.trim();
            const existing = racikanGroups.get(mapKey);
            if (existing) {
              if (ingLabel) existing.ingredients.push(ingLabel);
            } else {
              racikanGroupIndex += 1;
              racikanGroups.set(mapKey, {
                key: `${order.id}-racikan-${racikanGroupIndex}`,
                orderNumber,
                firstItem: { ...item, medicine_id: medId },
                racikanName: item.racikan_name?.trim() || item.racikan_group?.trim() || "Racikan",
                racikanType: item.racikan_type?.trim() || "",
                racikanQty: item.racikan_qty || item.quantity || 1,
                racikanUnit: item.racikan_unit?.trim() || item.unit || "bungkus",
                ingredients: ingLabel ? [ingLabel] : [],
              });
            }
          } else {
            flattened.push({
              key: `${order.id}-${item.id || flattened.length}`,
              orderNumber,
              item: { ...item, medicine_id: medId },
              isRacikan: false,
              displayName: item.medicine?.name || "Obat",
              quantity: item.quantity || 1,
              unit: item.unit || item.medicine?.unit || "",
            });
          }
        }

        for (const grp of racikanGroups.values()) {
          const ingredientsText = grp.ingredients.length > 0 ? `Komposisi: ${grp.ingredients.join(", ")}` : "";
          flattened.push({
            key: grp.key,
            orderNumber: grp.orderNumber,
            item: grp.firstItem,
            isRacikan: true,
            displayName: `Racikan: ${grp.racikanName}`,
            subtitle: [grp.racikanType, `${grp.racikanQty} ${grp.racikanUnit}`].filter(Boolean).join(" • "),
            quantity: grp.racikanQty,
            unit: grp.racikanUnit,
            ingredientsText,
          });
        }
      }
      setOrderItemRows(flattened);
      if (flattened.length === 0) {
        setItemSourceMode("master");
      }
    } catch {
      setOrderItemRows([]);
      setItemSourceMode("master");
    } finally {
      setOrderItemsLoading(false);
    }
  };

  const loadMedicineOptions = async (search: string) => {
    setMedicineLoading(true);
    try {
      const response = await medicinesApi.getAll({
        page: 1,
        limit: 20,
        is_active: true,
        search: search.trim() || undefined,
      });
      const rows = Array.isArray(response.data?.data)
        ? response.data.data
        : Array.isArray(response.data)
          ? response.data
          : [];
      setMedicineResults(rows);
      setMedicineOptions(
        rows.map((medicine: Medicine) => ({
          value: String(medicine.id),
          label: medicine.name,
        })),
      );
    } catch {
      setMedicineResults([]);
      setMedicineOptions([]);
    } finally {
      setMedicineLoading(false);
    }
  };

  const loadTimesheet = async () => {
    setTimesheetLoading(true);
    try {
      const res = await medicineOrdersApi.getTimesheet(visitId, timesheetDate);
      const data = res.data;
      setTimesheetItems(data.items || []);

      const mappedEntries: Record<string, MedicationTimesheetEntry> = {};
      (data.entries || []).forEach((entry) => {
        const hour = new Date(entry.scheduled_at).getHours();
        mappedEntries[getCellKey(entry.timesheet_item_id, hour)] = entry;
      });
      setTimesheetEntries(mappedEntries);
      closeEditor();
    } catch (error: any) {
      emitMedicalRecordTabIndicator("medicine-timesheet", "0");
      emitMedicalRecordTabSaved("medicine-timesheet", false);
      toast({
        variant: "destructive",
        title: "Error",
        description: error.response?.data?.error || "Gagal memuat timesheet obat",
      });
    } finally {
      setTimesheetLoading(false);
    }
  };

  const openCellEditor = (itemId: number, hour: number) => {
    const entry = getCellEntry(itemId, hour);
    setSelectedCell({ itemId, hour });
    setEditorState({
      status: entry?.status || "",
      reasonCode: entry?.reason_code || "",
      reasonDetail: entry?.reason_detail || "",
      notes: entry?.notes || "",
    });
  };

  const handleCreateItem = async () => {
    if (!itemForm.medicineId) {
      toast({
        variant: "destructive",
        title: "Validasi",
        description:
          itemSourceMode === "order"
            ? "Pilih obat dari order ruangan terlebih dahulu."
            : "Pilih obat dari master obat terlebih dahulu.",
      });
      return;
    }

    const combinedInstructions = [itemForm.instructions.trim(), itemForm.notes.trim()]
      .filter(Boolean)
      .join(" • ");

    setItemSubmitting(true);
    try {
      if (editingTimesheetItem) {
        await medicineOrdersApi.updateTimesheetItem(editingTimesheetItem.item_id, {
          visit_id: visitId,
          medicine_id: Number(itemForm.medicineId),
          medicine_name: itemForm.medicineName.trim() || undefined,
          quantity: Number(itemForm.quantity) || 1,
          unit: itemForm.unit.trim() || undefined,
          dosage: itemForm.dosage.trim() || undefined,
          frequency: (itemForm.frequency || itemForm.instructions).trim(),
          instructions: combinedInstructions,
        });
      } else {
        await medicineOrdersApi.createTimesheetItem({
          visit_id: visitId,
          medicine_id: Number(itemForm.medicineId),
          medicine_name: itemForm.medicineName.trim() || undefined,
          quantity: Number(itemForm.quantity) || 1,
          unit: itemForm.unit.trim() || undefined,
          dosage: itemForm.dosage.trim() || undefined,
          frequency: (itemForm.frequency || itemForm.instructions).trim() || undefined,
          instructions: combinedInstructions || undefined,
        });
      }
      setIsItemDialogOpen(false);
      setEditingTimesheetItem(null);
      resetItemForm();
      await loadTimesheet();
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error",
        description:
          error.response?.data?.error ||
          (editingTimesheetItem ? "Gagal memperbarui obat timesheet" : "Gagal menambahkan obat timesheet"),
      });
    } finally {
      setItemSubmitting(false);
    }
  };

  const handleDeleteItem = async (itemId: number) => {
    setDeletingItemId(itemId);
    try {
      await medicineOrdersApi.deleteTimesheetItem(visitId, itemId);
      setTimesheetItems((prev) => prev.filter((item) => item.item_id !== itemId));
      setTimesheetEntries((prev) => {
        const next = { ...prev };
        Object.keys(next).forEach((key) => {
          if (key.startsWith(`${itemId}-`)) {
            delete next[key];
          }
        });
        return next;
      });
      if (selectedCell?.itemId === itemId) {
        closeEditor();
      }
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.response?.data?.error || "Gagal menghapus item timesheet",
      });
    } finally {
      setDeletingItemId(null);
    }
  };

  const openDetailEditDialog = (item: MedicationTimesheetItem) => {
    const freq = (item.frequency || "").trim();
    const instr = (item.instructions || "").trim();
    let parsedNotes = "";
    if (instr) {
      if (freq && instr.startsWith(`${freq} • `)) {
        parsedNotes = instr.slice(`${freq} • `.length).trim();
      } else if (instr !== freq) {
        parsedNotes = instr;
      }
    }
    const signaText = freq || (parsedNotes ? "" : instr);
    setEditingTimesheetItem(item);
    setSelectedOrderItemKey("");
    setItemSourceMode("order");
    setMedicineSearch("");
    setItemForm({
      medicineId: String(item.medicine_id),
      medicineName: item.medicine_name || "",
      quantity: String(item.quantity || 1),
      unit: item.unit || "",
      dosage: item.dosage || "",
      frequency: signaText,
      instructions: signaText,
      notes: parsedNotes,
    });
    setIsItemDialogOpen(true);
  };

  const persistSelectedCell = async (clearSlot = false) => {
    if (!selectedCell) return;

    const key = getCellKey(selectedCell.itemId, selectedCell.hour);
    if (inFlightKeys.has(key)) return;

    const nextStatus: MedicationTimesheetStatus | "" = clearSlot ? "" : editorState.status;
    const reasonRequired = requiresReason(nextStatus);
    const allowedReasons = getAllowedReasonOptions(nextStatus);
    const isReasonAllowed = !reasonRequired
      ? true
      : allowedReasons.some((option) => option.value === editorState.reasonCode);

    if (reasonRequired && !editorState.reasonCode) {
      toast({
        variant: "destructive",
        title: "Validasi",
        description: "Alasan wajib diisi untuk status selain Diberikan/Terjadwal.",
      });
      return;
    }

    if (reasonRequired && !isReasonAllowed) {
      toast({
        variant: "destructive",
        title: "Validasi",
        description: "Alasan tidak sesuai dengan status yang dipilih.",
      });
      return;
    }

    if (reasonRequired && editorState.reasonCode === "other" && !editorState.reasonDetail.trim()) {
      toast({
        variant: "destructive",
        title: "Validasi",
        description: "Rincian alasan wajib diisi jika alasan Lainnya.",
      });
      return;
    }

    if (reasonRequired && !editorState.notes.trim()) {
      toast({
        variant: "destructive",
        title: "Validasi",
        description: "Catatan klinis wajib diisi untuk status selain Diberikan/Terjadwal.",
      });
      return;
    }

    setInFlightKeys((prev) => new Set(prev).add(key));
    setTimesheetSavingKey(key);

    try {
      const existingEntry = getCellEntry(selectedCell.itemId, selectedCell.hour);
      const response = await medicineOrdersApi.upsertTimesheetEntry({
        visit_id: visitId,
        timesheet_item_id: selectedCell.itemId,
        date: timesheetDate,
        hour: selectedCell.hour,
        status: nextStatus,
        reason_code: reasonRequired ? editorState.reasonCode : "",
        reason_detail: reasonRequired ? editorState.reasonDetail.trim() : "",
        notes: clearSlot ? "" : editorState.notes.trim(),
      });

      const result = response.data as MedicationTimesheetEntry | { message: string };
      if ("status" in result) {
        setTimesheetEntries((prev) => ({
          ...prev,
          [key]: result,
        }));
      } else {
        setTimesheetEntries((prev) => {
          const updated = { ...prev };
          delete updated[key];
          return updated;
        });
      }

      closeEditor();
      if (nextStatus === "stopped" || existingEntry?.status === "stopped") {
        await loadTimesheet();
      }
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.response?.data?.error || "Gagal menyimpan timesheet",
      });
    } finally {
      setInFlightKeys((prev) => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
      setTimesheetSavingKey(null);
    }
  };

  useEffect(() => {
    void loadTimesheet();
  }, [visitId, timesheetDate]);

  useEffect(() => {
    if (!isItemDialogOpen) return;
    void loadOrderMedicineItems();
  }, [isItemDialogOpen, visitId]);

  useEffect(() => {
    if (!isItemDialogOpen) return;
    const timer = setTimeout(() => {
      void loadMedicineOptions(medicineSearch);
    }, 250);
    return () => clearTimeout(timer);
  }, [isItemDialogOpen, medicineSearch]);

  useEffect(() => {
    emitMedicalRecordTabIndicator("medicine-timesheet", `${loggedSlotCount}`);
    emitMedicalRecordTabSaved("medicine-timesheet", loggedSlotCount > 0);
  }, [loggedSlotCount]);

  return (
    <div className="-mx-4 sm:-mx-5 -my-4 sm:-my-5 divide-y divide-neutral-200 dark:divide-neutral-800 border-b border-neutral-200 dark:border-neutral-800">
      {/* Header & Legend */}
      <div className="p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
              Timesheet Pemberian Obat Ruangan
            </h3>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Pilih satu slot jam untuk mengisi status, alasan klinis, dan catatan pemberian obat.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 px-2 py-1 text-[11px] font-mono text-muted-foreground">
              Slot tercatat: {loggedSlotCount}
            </span>
            <div className="flex items-center gap-2">
              <Label htmlFor="timesheet-date" className="text-xs text-muted-foreground">
                Tanggal
              </Label>
              <Input
                id="timesheet-date"
                type="date"
                value={timesheetDate}
                onChange={(e) => setTimesheetDate(e.target.value)}
                className="h-8 text-xs rounded-none w-[160px]"
              />
            </div>
            {!readOnly && (
              <Button
                type="button"
                className="h-8 rounded-none text-xs gap-1.5 bg-neutral-900 hover:bg-neutral-800 text-white dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200"
                onClick={() => {
                  setEditingTimesheetItem(null);
                  resetItemForm();
                  setIsItemDialogOpen(true);
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                Tambah Obat
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Table / Loading / Empty State */}
      <div className="p-4 sm:p-5">
        {timesheetLoading ? (
          <div className="flex items-center justify-center h-40 border border-dashed border-neutral-300 dark:border-neutral-700">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : timesheetItems.length === 0 ? (
          <div className="border border-dashed border-neutral-300 dark:border-neutral-700 py-8 px-4 flex items-center justify-center gap-2 text-xs text-muted-foreground">
            <CalendarClock className="h-4 w-4 opacity-60 shrink-0" />
            <span>
              Belum ada obat pada timesheet — tambahkan obat dari master obat untuk mulai mencatat pemberian per jam.
            </span>
          </div>
        ) : (
          <div className="space-y-2.5">
            <div ref={tableScrollRef} className="border border-neutral-200 dark:border-neutral-800 overflow-x-auto overflow-y-hidden">
              <table className="w-max min-w-full text-xs">
                <thead className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900">
                  <tr>
                    <th className="py-2 px-3 text-left text-[11px] font-semibold uppercase tracking-wider text-muted-foreground sticky left-0 bg-neutral-50 dark:bg-neutral-900 z-20 w-[280px] min-w-[280px] max-w-[280px] border-r border-neutral-200 dark:border-neutral-800">
                      Obat
                    </th>
                    {TIMESHEET_HOURS.map((hour) => (
                      <th
                        key={`hour-head-${hour}`}
                        className="py-2 px-1 text-center text-[11px] font-semibold font-mono text-muted-foreground min-w-[54px] w-[54px] bg-neutral-50 dark:bg-neutral-900"
                      >
                        {String(hour).padStart(2, "0")}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                  {timesheetItems.map((item) => (
                    <tr key={`timesheet-row-${item.item_id}`} className="align-middle hover:bg-neutral-50/40 dark:hover:bg-neutral-900/20">
                      <td className="py-2.5 px-3 align-middle border-r border-neutral-200 dark:border-neutral-800 sticky left-0 bg-background z-10 w-[280px] min-w-[280px] max-w-[280px]">
                        <div className="flex items-center justify-between gap-2 w-full">
                          <div className="min-w-0 flex-1 overflow-hidden space-y-0.5">
                            <div className="flex items-center gap-1.5">
                              <p className="font-medium text-xs leading-snug truncate" title={item.medicine_name}>
                                {item.medicine_name}
                              </p>
                              {item.stopped_at && (
                                <span className="inline-flex items-center border border-rose-400 bg-rose-100 text-rose-800 px-1 py-0 text-[9px] font-semibold uppercase shrink-0">
                                  STOP
                                </span>
                              )}
                            </div>
                            {(item.instructions || item.frequency) && (
                              <p
                                className="text-[11px] text-muted-foreground leading-tight truncate"
                                title={item.instructions || item.frequency}
                              >
                                {item.instructions || item.frequency}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center gap-0.5 shrink-0">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 rounded-none shrink-0 text-muted-foreground hover:text-foreground"
                              title={readOnly ? "Lihat detail obat" : "Lihat / edit detail obat"}
                              onClick={() => openDetailEditDialog(item)}
                            >
                              {readOnly ? <Eye className="h-3.5 w-3.5" /> : <Pencil className="h-3.5 w-3.5" />}
                            </Button>
                            {!readOnly && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 rounded-none shrink-0 text-destructive hover:text-destructive hover:bg-destructive/10"
                                disabled={deletingItemId === item.item_id}
                                onClick={() => handleDeleteItem(item.item_id)}
                              >
                                {deletingItemId === item.item_id ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Trash2 className="h-3.5 w-3.5" />
                                )}
                              </Button>
                            )}
                          </div>
                        </div>
                      </td>
                      {TIMESHEET_HOURS.map((hour) => {
                        const key = getCellKey(item.item_id, hour);
                        const entry = getCellEntry(item.item_id, hour);
                        const status = entry?.status;
                        const isSelected = selectedCellKey === key;
                        const isLocked = isSlotLockedByStop(item, hour);

                        return (
                          <td key={key} className="py-1 px-1 min-w-[54px] w-[54px]">
                            <Button
                              type="button"
                              variant="ghost"
                              title={isLocked ? "Pemberian obat sudah dihentikan" : undefined}
                              className={cn(
                                getCellButtonClassName(status, isSelected),
                                "flex flex-col items-center justify-center",
                                isLocked && "opacity-45 cursor-not-allowed bg-neutral-100 dark:bg-neutral-900 hover:bg-neutral-100"
                              )}
                              disabled={readOnly || isLocked || timesheetSavingKey === key}
                              onClick={() => {
                                if (!isLocked) openCellEditor(item.item_id, hour);
                              }}
                            >
                              {timesheetSavingKey === key ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : isLocked ? (
                                <>
                                  <span className="text-[10px] leading-none font-mono font-normal">{String(hour).padStart(2, "0")}</span>
                                  <Lock className="h-3 w-3 mt-1 text-muted-foreground" />
                                </>
                              ) : (
                                <>
                                  <span className="text-[10px] leading-none font-mono font-normal">{String(hour).padStart(2, "0")}</span>
                                  <span className="leading-none mt-1">{getTimesheetStatusShortLabel(status)}</span>
                                </>
                              )}
                            </Button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="h-8 w-8 rounded-none"
                  onClick={() => scrollTableHours("left")}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="h-8 w-8 rounded-none"
                  onClick={() => scrollTableHours("right")}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
              <span className="text-[11px] font-mono text-muted-foreground">
                Rentang waktu: 00:00 – 23:00
              </span>
            </div>

            <Dialog
              open={Boolean(selectedCell && selectedItem)}
              onOpenChange={(open) => {
                if (!open) closeEditor();
              }}
            >
              <DialogContent className="sm:max-w-lg rounded-none p-0 gap-0 border-neutral-200 dark:border-neutral-800 overflow-hidden">
                <DialogHeader className="px-5 py-4 border-b border-neutral-200 dark:border-neutral-800 flex flex-row items-center gap-3 space-y-0 text-left">
                  <div className="size-8 bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 flex items-center justify-center shrink-0">
                    <Clock className="h-4 w-4" />
                  </div>
                  <div>
                    <DialogTitle className="text-sm font-bold uppercase tracking-tight">
                      Editor Slot Timesheet
                    </DialogTitle>
                    <DialogDescription className="text-xs mt-0.5">
                      Isi status dan catatan klinis untuk slot jam yang dipilih.
                    </DialogDescription>
                  </div>
                </DialogHeader>

                {selectedCell && selectedItem ? (
                  <>
                    <div className="p-5 space-y-4">
                      <div className="border border-neutral-200 dark:border-neutral-800 border-l-2 border-l-neutral-900 dark:border-l-neutral-100 bg-neutral-50/70 dark:bg-neutral-900/40 px-3 py-2 space-y-0.5">
                        <p className="text-xs font-semibold text-foreground">
                          {selectedItem.medicine_name} • Jam {String(selectedCell.hour).padStart(2, "0")}:00
                        </p>
                        {(selectedItem.dosage || selectedItem.instructions || selectedItem.frequency) && (
                          <p className="text-[11px] text-muted-foreground">
                            {[selectedItem.dosage ? `Dosis: ${selectedItem.dosage}` : "", selectedItem.instructions || selectedItem.frequency].filter(Boolean).join(" • ")}
                          </p>
                        )}
                        <p className="text-[11px] text-muted-foreground">
                          Status saat ini: {getTimesheetStatusLabel(getCellEntry(selectedCell.itemId, selectedCell.hour)?.status)}
                        </p>
                      </div>

                      <div className="grid gap-3 md:grid-cols-2">
                        <div className="space-y-1.5">
                          <Label className="text-xs">Status Slot</Label>
                          <Select
                            disabled={readOnly}
                            value={editorState.status || "none"}
                            onValueChange={(value) => {
                              const nextStatus = value === "none" ? "" : (value as MedicationTimesheetStatus);
                              const nextReasons = getAllowedReasonOptions(nextStatus);
                              const keepReason = nextReasons.some((option) => option.value === editorState.reasonCode);
                              setEditorState((prev) => ({
                                ...prev,
                                status: nextStatus,
                                reasonCode: keepReason ? prev.reasonCode : "",
                                reasonDetail: keepReason ? prev.reasonDetail : "",
                              }));
                            }}
                          >
                            <SelectTrigger className="h-9 text-xs rounded-none">
                              <SelectValue placeholder="Pilih status" />
                            </SelectTrigger>
                            <SelectContent className="rounded-none">
                              <SelectItem value="none">Kosongkan slot</SelectItem>
                              {TIMESHEET_STATUS_OPTIONS.map((option) => (
                                <SelectItem key={`status-${option.value}`} value={option.value}>
                                  <span className="inline-flex items-center gap-1.5">
                                    <span className={cn("inline-block border px-1 py-0 text-[10px] font-mono font-semibold leading-tight", getStatusLegendClass(option.value))}>
                                      {option.shortLabel}
                                    </span>
                                    <span>{option.label}</span>
                                  </span>
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="space-y-1.5">
                          <Label className="text-xs">
                            Alasan Klinis {requiresReason(editorState.status) ? "*" : "(opsional)"}
                          </Label>
                          <Select
                            disabled={readOnly || !requiresReason(editorState.status)}
                            value={editorState.reasonCode || "none"}
                            onValueChange={(value) =>
                              setEditorState((prev) => ({
                                ...prev,
                                reasonCode: value === "none" ? "" : (value as MedicationTimesheetReasonCode),
                              }))
                            }
                          >
                            <SelectTrigger className="h-9 text-xs rounded-none">
                              <SelectValue placeholder="Pilih alasan" />
                            </SelectTrigger>
                            <SelectContent className="rounded-none">
                              <SelectItem value="none">Tidak ada</SelectItem>
                              {allowedReasonOptions.map((option) => (
                                <SelectItem key={`reason-${option.value}`} value={option.value}>
                                  {option.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      </div>

                      {editorState.reasonCode === "other" && (
                        <div className="space-y-1.5">
                          <Label className="text-xs">Rincian Alasan *</Label>
                          <Input
                            disabled={readOnly}
                            value={editorState.reasonDetail}
                            onChange={(event) => setEditorState((prev) => ({ ...prev, reasonDetail: event.target.value }))}
                            placeholder="Tuliskan rincian alasan"
                            className="h-9 text-xs rounded-none"
                          />
                        </div>
                      )}

                      <div className="space-y-1.5">
                        <Label className="text-xs">
                          Catatan Klinis {requiresReason(editorState.status) ? "*" : "(opsional)"}
                        </Label>
                        <Textarea
                          disabled={readOnly}
                          value={editorState.notes}
                          onChange={(event) => setEditorState((prev) => ({ ...prev, notes: event.target.value }))}
                          placeholder="Contoh: TD 86/54, dosis ditahan, observasi ulang 30 menit"
                          className="min-h-[84px] text-xs rounded-none resize-none"
                        />
                        <p className="text-[11px] text-muted-foreground">
                          Alasan dan catatan wajib untuk status selain Diberikan/Terjadwal.
                        </p>
                      </div>

                      {selectedCellKey && getCellEntry(selectedCell.itemId, selectedCell.hour)?.status && (
                        <div className="border border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-900/30 p-2.5 text-[11px] text-muted-foreground space-y-1">
                          <p>
                            Alasan tersimpan: {getTimesheetReasonLabel(getCellEntry(selectedCell.itemId, selectedCell.hour)?.reason_code)}
                          </p>
                          {getCellEntry(selectedCell.itemId, selectedCell.hour)?.reason_detail && (
                            <p>
                              Rincian: {getCellEntry(selectedCell.itemId, selectedCell.hour)?.reason_detail}
                            </p>
                          )}
                          {getCellEntry(selectedCell.itemId, selectedCell.hour)?.administered_at && (
                            <p>
                              Waktu eksekusi: {new Date(getCellEntry(selectedCell.itemId, selectedCell.hour)!.administered_at!).toLocaleString("id-ID")}
                            </p>
                          )}
                        </div>
                      )}
                    </div>

                    <DialogFooter className="px-5 py-3 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/40 flex flex-wrap items-center justify-between gap-2 sm:justify-between">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 rounded-none text-xs"
                        disabled={readOnly || (selectedCellKey !== null && timesheetSavingKey === selectedCellKey)}
                        onClick={() => persistSelectedCell(true)}
                      >
                        Kosongkan Slot
                      </Button>
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-8 rounded-none text-xs"
                          onClick={closeEditor}
                        >
                          Tutup
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          className="h-8 rounded-none text-xs bg-neutral-900 hover:bg-neutral-800 text-white dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200"
                          disabled={readOnly || (selectedCellKey !== null && timesheetSavingKey === selectedCellKey)}
                          onClick={() => persistSelectedCell(false)}
                        >
                          {selectedCellKey !== null && timesheetSavingKey === selectedCellKey && (
                            <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                          )}
                          Simpan Slot
                        </Button>
                      </div>
                    </DialogFooter>
                  </>
                ) : null}
              </DialogContent>
            </Dialog>
          </div>
        )}
      </div>

      <Dialog
        open={isItemDialogOpen}
        onOpenChange={(open) => {
          setIsItemDialogOpen(open);
          if (!open) setEditingTimesheetItem(null);
        }}
      >
        <DialogContent className="w-[calc(100vw-1rem)] sm:max-w-2xl max-h-[90vh] rounded-none p-0 gap-0 border-neutral-200 dark:border-neutral-800 overflow-hidden flex flex-col">
          <DialogHeader className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="size-8 bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 flex items-center justify-center shrink-0">
                <Pill className="h-4 w-4" />
              </div>
              <div className="text-left min-w-0">
                <DialogTitle className="text-sm font-bold uppercase tracking-tight">
                  {editingTimesheetItem
                    ? readOnly
                      ? "Detail Obat Timesheet"
                      : "Detail & Edit Obat Timesheet"
                    : "Tambah Obat Timesheet"}
                </DialogTitle>
                <DialogDescription className="text-xs mt-0.5">
                  {editingTimesheetItem
                    ? readOnly
                      ? "Informasi lengkap obat dan aturan pakai pada timesheet."
                      : "Lihat atau ganti obat, lalu lengkapi aturan pakai (signa) dan catatan tambahan."
                    : "Pilih obat, lalu lengkapi aturan pakai (signa) dan catatan tambahan."}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto p-4 space-y-4 [&_input]:h-9 [&_[role=combobox]]:h-9 [&_input]:rounded-none [&_textarea]:rounded-none [&_[role=combobox]]:rounded-none [&_input]:text-xs [&_[role=combobox]]:text-xs">
            <div className="flex items-center gap-2 border-b border-neutral-200 dark:border-neutral-800 pb-3">
              <Button
                type="button"
                size="sm"
                variant={itemSourceMode === "order" ? "default" : "outline"}
                className="h-8 rounded-none text-xs"
                onClick={() => {
                  setItemSourceMode("order");
                  resetItemForm();
                }}
              >
                Obat Order Ruangan ({orderItemRows.length})
              </Button>
              <Button
                type="button"
                size="sm"
                variant={itemSourceMode === "master" ? "default" : "outline"}
                className="h-8 rounded-none text-xs"
                onClick={() => {
                  setItemSourceMode("master");
                  resetItemForm();
                }}
              >
                Master Data Obat
              </Button>
            </div>

            {(() => {
              const selectedOrderRow = orderItemRows.find((r) => r.key === selectedOrderItemKey);
              const selectedMedicine =
                itemSourceMode === "master"
                  ? medicineResults.find((medicine: Medicine) => String(medicine.id) === itemForm.medicineId)
                  : selectedOrderRow?.item.medicine;
              if (!selectedMedicine && !selectedOrderRow && !editingTimesheetItem) return null;
              const previewTitle = selectedOrderRow
                ? selectedOrderRow.displayName
                : selectedMedicine?.name || itemForm.medicineName || editingTimesheetItem?.medicine_name || "";
              const previewUnit = selectedOrderRow
                ? selectedOrderRow.unit
                : selectedMedicine?.unit || itemForm.unit || editingTimesheetItem?.unit || "";
              const previewCode = selectedOrderRow?.isRacikan
                ? "RACIKAN"
                : selectedMedicine?.code || editingTimesheetItem?.medicine_code;
              return (
                <div className="border-l-4 border-l-neutral-900 dark:border-l-neutral-100 border border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/40 px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-xs text-foreground truncate">{previewTitle}</p>
                    <p className="text-[11px] font-mono text-muted-foreground truncate">
                      {previewCode}
                      {selectedOrderRow ? ` • ${selectedOrderRow.orderNumber}` : ""}
                      {selectedOrderRow?.subtitle ? ` • ${selectedOrderRow.subtitle}` : ""}
                      {!selectedOrderRow?.isRacikan && selectedMedicine && "form" in selectedMedicine && selectedMedicine.form ? ` • ${selectedMedicine.form}` : ""}
                      {!selectedOrderRow?.isRacikan && selectedMedicine && "strength" in selectedMedicine && selectedMedicine.strength ? ` • ${selectedMedicine.strength}` : ""}
                    </p>
                    {selectedOrderRow?.ingredientsText && (
                      <p className="text-[11px] text-muted-foreground truncate mt-0.5">{selectedOrderRow.ingredientsText}</p>
                    )}
                  </div>
                  {previewUnit && (
                    <span className="border border-neutral-200 dark:border-neutral-700 bg-background text-[10px] h-5 px-1.5 font-mono inline-flex items-center shrink-0">
                      Satuan: {previewUnit}
                    </span>
                  )}
                </div>
              );
            })()}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="space-y-1.5 md:col-span-2">
                <Label className="text-xs font-medium">
                  {itemSourceMode === "order" ? "Obat dari Order Ruangan *" : "Obat dari Master Data *"}
                </Label>
                {itemSourceMode === "order" ? (
                  <Combobox
                    options={orderItemRows.map((entry) => ({
                      value: entry.key,
                      label: `${entry.displayName} (${entry.orderNumber}${entry.subtitle ? ` • ${entry.subtitle}` : ""}${entry.isRacikan && entry.ingredientsText ? ` • ${entry.ingredientsText}` : ""}${!entry.isRacikan && entry.item.dosage ? ` • ${entry.item.dosage}` : ""}${entry.item.instructions || entry.item.frequency ? ` • ${entry.item.instructions || entry.item.frequency}` : ""})`,
                    }))}
                    value={selectedOrderItemKey}
                    onValueChange={(value) => {
                      setSelectedOrderItemKey(value);
                      const picked = orderItemRows.find((r) => r.key === value);
                      if (!picked) return;
                      const it = picked.item;
                      setItemForm({
                        medicineId: String(it.medicine_id || it.medicine?.id || ""),
                        medicineName: picked.isRacikan ? picked.displayName : "",
                        quantity: String(picked.quantity || 1),
                        unit: picked.unit || "",
                        dosage: picked.isRacikan ? "" : (it.dosage || ""),
                        frequency: it.frequency || it.instructions || "",
                        instructions: it.instructions || it.frequency || "",
                        notes: picked.isRacikan
                          ? [picked.ingredientsText, it.notes].filter(Boolean).join(" • ")
                          : (it.notes || ""),
                      });
                    }}
                    placeholder={orderItemsLoading ? "Memuat obat order ruangan..." : "Pilih obat dari order ruangan..."}
                    searchPlaceholder="Cari obat order ruangan..."
                    emptyText="Belum ada obat order ruangan pada kunjungan ini."
                    loading={orderItemsLoading}
                    className="w-full"
                  />
                ) : (
                  <Combobox
                    options={medicineOptions}
                    value={itemForm.medicineId}
                    onValueChange={(value) => {
                      const selectedMedicine = medicineResults.find((medicine: Medicine) => String(medicine.id) === value);
                      setItemForm((prev) => ({
                        ...prev,
                        medicineId: value,
                        medicineName: "",
                        unit: selectedMedicine?.unit || prev.unit,
                        dosage: selectedMedicine?.strength || prev.dosage,
                      }));
                    }}
                    onSearchChange={setMedicineSearch}
                    placeholder="Pilih obat dari master obat..."
                    searchPlaceholder="Cari master obat..."
                    emptyText="Tidak ada obat yang cocok."
                    loading={medicineLoading}
                    className="w-full"
                  />
                )}
              </div>

              <div className="space-y-1.5 md:col-span-2">
                <Label className="text-xs font-medium">Signa / Aturan Pakai</Label>
                <Input
                  value={itemForm.instructions}
                  onChange={(e) => {
                    const value = e.target.value;
                    setItemForm((prev) => ({
                      ...prev,
                      instructions: value,
                      frequency: value,
                    }));
                  }}
                  placeholder="Contoh: 3 x 1 Setelah Makan"
                  className="h-9 rounded-none text-xs"
                />
              </div>

              <div className="space-y-1.5 md:col-span-2">
                <Label className="text-xs font-medium">Catatan Tambahan</Label>
                <Textarea
                  value={itemForm.notes}
                  onChange={(event) => setItemForm((prev) => ({ ...prev, notes: event.target.value }))}
                  placeholder="Catatan khusus pemakaian obat ini (opsional)..."
                  className="min-h-[68px] resize-none text-xs rounded-none"
                />
              </div>
            </div>
          </div>

          <DialogFooter className="px-4 py-3 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/40 shrink-0 gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 rounded-none px-4 text-xs"
              onClick={() => {
                setIsItemDialogOpen(false);
                setEditingTimesheetItem(null);
              }}
              disabled={itemSubmitting}
            >
              {readOnly ? "Tutup" : "Batal"}
            </Button>
            {!readOnly && (
              <Button
                type="button"
                size="sm"
                className="h-8 rounded-none px-4 text-xs bg-neutral-900 hover:bg-neutral-800 text-white dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200"
                onClick={() => void handleCreateItem()}
                disabled={itemSubmitting}
              >
                {itemSubmitting && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                {editingTimesheetItem ? "Simpan Perubahan" : "Simpan Obat"}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
