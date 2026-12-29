import { Fragment, useState, useEffect, useMemo, useRef } from "react";
import { usePermission } from "@/hooks/usePermission";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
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
import {
  Loader2,
  FileImage,
  Play,
  Clock,
  User,
  Printer,
  ShieldCheck,
  ShieldX,
  CheckCircle2,
  Plus,
  FileText,
} from "lucide-react";
import { procedureOrdersApi, proceduresApi, visitProceduresApi, printApi, PROCEDURE_ORDER_STATUS, signatureApi, DOCUMENT_TYPES } from "@/lib/api";
import type { ProcedureOrder, ProcedureOrderItem, ProcedureParameter, Procedure } from "@/lib/api/procedure-orders";
import type { VisitProcedure } from "@/lib/api/visit-procedures";
import { usePINVerification, PINVerificationDialog } from "./edit-mode-controller";
import { SignaturePINDialog } from "@/components/signature/signature-pin-dialog";
import { RevokePINDialog } from "@/components/signature/revoke-pin-dialog";
import { OrderDetailInfoButton } from "./order-detail-info-button";
import { formatPatientName } from "@/lib/print-utils";
import { cn } from "@/lib/utils";

const FOOTER_ACTION_EVENT = "medical-record-footer-action";

interface RadiologyWorkstationProps {
  visitId: number;
  readOnly?: boolean;
  rmDuplicateMode?: boolean;
  apiAdapter?: Pick<
    typeof procedureOrdersApi,
    "getAll" | "start" | "saveResults"
  >;
  duplicateDoctorOptions?: { id: number; name: string }[];
  onUpdateDuplicateOrderMeta?: (
    runtimeOrderId: number,
    updates: { fake_date?: string; doctor_name?: string },
  ) => void;
  onCreateDuplicateOrder?: (payload?: {
    ordered_by_id?: number;
    order_date?: string;
  }) => Promise<ProcedureOrder>;
}

export function RadiologyWorkstation({
  visitId,
  readOnly: _readOnly = false,
  rmDuplicateMode = false,
  apiAdapter,
  duplicateDoctorOptions = [],
  onUpdateDuplicateOrderMeta,
  onCreateDuplicateOrder,
}: RadiologyWorkstationProps) {
  const { toast } = useToast();
  const { hasPermission } = usePermission();
  const orderApi = apiAdapter || procedureOrdersApi;

  // PIN verification for saving results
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
  const [orders, setOrders] = useState<ProcedureOrder[]>([]);
  const [directProcedures, setDirectProcedures] = useState<VisitProcedure[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<ProcedureOrder | null>(null);

  // Inline results state - keyed by item.id -> param.id -> value
  const [inlineResults, setInlineResults] = useState<Record<number, Record<number, string>>>({});

  // Result summary form
  const [resultSummary, setResultSummary] = useState("");
  const [conclusion, setConclusion] = useState("");
  const [suggestion, setSuggestion] = useState("");
  const [isCritical, setIsCritical] = useState(false);
  const [criticalNotes, setCriticalNotes] = useState("");

  // Signature state
  const [showSignatureDialog, setShowSignatureDialog] = useState(false);
  const [showRevokeDialog, setShowRevokeDialog] = useState(false);
  const [signatureStatus, setSignatureStatus] = useState<{
    is_signed: boolean;
    signed_at?: string;
    signer_name?: string;
  } | null>(null);
  const [doctorModalOpen, setDoctorModalOpen] = useState(false);
  const [dateModalOpen, setDateModalOpen] = useState(false);
  const [doctorSearch, setDoctorSearch] = useState("");
  const [pendingDoctorName, setPendingDoctorName] = useState("");
  const [pendingOrderDate, setPendingOrderDate] = useState("");
  const [orderPickerOpen, setOrderPickerOpen] = useState(false);
  const [viewMode, setViewMode] = useState<"list" | "editor">("list");
  const [createOrderOpen, setCreateOrderOpen] = useState(false);
  const [newOrderDoctorId, setNewOrderDoctorId] = useState<string>("");
  const [newOrderDate, setNewOrderDate] = useState("");
  const [addItemOpen, setAddItemOpen] = useState(false);
  const [itemSearch, setItemSearch] = useState("");
  const [availableProcedures, setAvailableProcedures] = useState<Procedure[]>([]);
  const [addingItem, setAddingItem] = useState(false);
  const selectedOrderIDRef = useRef<number | null>(null);

  const canPerform = hasPermission("procedure_orders.perform");
  const canEditDuplicate = rmDuplicateMode && hasPermission("eklaim.edit");
  const canPerformOrDuplicate = canPerform || canEditDuplicate;
  const cloneOrder = (order: ProcedureOrder | null | undefined): ProcedureOrder | null =>
    order ? (JSON.parse(JSON.stringify(order)) as ProcedureOrder) : null;
  const cloneOrders = (items: ProcedureOrder[]): ProcedureOrder[] =>
    items.map((item) => JSON.parse(JSON.stringify(item)) as ProcedureOrder);
  const casemixScope = useMemo(() => {
    if (!rmDuplicateMode) return undefined;
    const rawEklaimID = sessionStorage.getItem("casemix_eklaim_id");
    const parsedEklaimID = rawEklaimID ? Number(rawEklaimID) : NaN;
    if (Number.isFinite(parsedEklaimID) && parsedEklaimID > 0) {
      return {
        is_casemix: "true" as const,
        casemix_eklaim_id: parsedEklaimID,
      };
    }
    return { is_casemix: "true" as const };
  }, [rmDuplicateMode]);

  useEffect(() => {
    const handleFooterAction = (event: Event) => {
      const customEvent = event as CustomEvent<{
        tabId: string;
        action: "save" | "final";
        handled: boolean;
      }>;
      if (customEvent.detail?.tabId !== "radiology-workstation") return;
      customEvent.detail.handled = true;

      if (submitting) return;
      if (!selectedOrder || selectedOrder.status !== "in_progress" || !canPerformOrDuplicate) {
        toast({
          title: "Info",
          description: "Tidak ada data hasil yang dapat disimpan pada order aktif.",
        });
        return;
      }

      handleSaveAllResults();
    };

    window.addEventListener(FOOTER_ACTION_EVENT, handleFooterAction as EventListener);
    return () => {
      window.removeEventListener(FOOTER_ACTION_EVENT, handleFooterAction as EventListener);
    };
  }, [
    submitting,
    selectedOrder,
    canPerformOrDuplicate,
    inlineResults,
    resultSummary,
    conclusion,
    suggestion,
    isCritical,
    criticalNotes,
  ]);

  useEffect(() => {
    loadOrders();
  }, [visitId, apiAdapter]);

  useEffect(() => {
    const handleRefreshOrders = () => {
      const preferredOrderID = selectedOrderIDRef.current || undefined;
      loadOrders(preferredOrderID);
    };

    const handleOpenOrderPicker = () => {
      if (!rmDuplicateMode) return;
      if (orders.length <= 1) return;
      setOrderPickerOpen(true);
    };
    const handleAddOrder = () => {
      if (!canEditDuplicate) return;
      setNewOrderDoctorId("");
      setNewOrderDate(new Date().toISOString().slice(0, 16));
      setCreateOrderOpen(true);
    };

    window.addEventListener("refresh-final-visit", handleRefreshOrders);
    window.addEventListener("refresh-print-options", handleRefreshOrders);
    window.addEventListener(
      "rm-duplicate-open-radiology-order-picker",
      handleOpenOrderPicker,
    );
    window.addEventListener("rm-duplicate-add-radiology-order", handleAddOrder);

    return () => {
      window.removeEventListener("refresh-final-visit", handleRefreshOrders);
      window.removeEventListener("refresh-print-options", handleRefreshOrders);
      window.removeEventListener(
        "rm-duplicate-open-radiology-order-picker",
        handleOpenOrderPicker,
      );
      window.removeEventListener("rm-duplicate-add-radiology-order", handleAddOrder);
    };
  }, [visitId, rmDuplicateMode, orders.length, canEditDuplicate]);

  useEffect(() => {
    if (selectedOrder) {
      selectedOrderIDRef.current = selectedOrder.id;
      setResultSummary(selectedOrder.result_summary || "");
      setConclusion(selectedOrder.conclusion || "");
      setSuggestion(selectedOrder.suggestion || "");
      setIsCritical(selectedOrder.is_critical || false);
      setCriticalNotes(selectedOrder.critical_notes || "");

      // Initialize inline results from existing data
      const results: Record<number, Record<number, string>> = {};
      selectedOrder.items?.forEach((item) => {
        results[item.id!] = {};
        item.procedure?.parameters?.forEach((param) => {
          const existing = item.results?.find((r) => r.procedure_parameter_id === param.id);
          results[item.id!][param.id] = existing?.value || "";
        });
      });
      setInlineResults(results);

      // Check signature status
      checkSignatureStatus(selectedOrder.id);
      setPendingDoctorName(selectedOrder.ordered_by?.nama_lengkap || "");
      setPendingOrderDate(
        (selectedOrder.created_at || "").replace(" ", "T").slice(0, 16),
      );
      setDoctorSearch("");
    } else {
      selectedOrderIDRef.current = null;
    }
  }, [selectedOrder]);

  useEffect(() => {
    if (orders.length > 0 && !selectedOrder) {
      const activeOrder = orders.find(
        (order) => order.status === "pending" || order.status === "in_progress",
      );
      setSelectedOrder(cloneOrder(activeOrder || orders[0]));
    }
  }, [orders, selectedOrder]);

  const applyDuplicateDoctor = (doctorName: string) => {
    if (!selectedOrder) return;
    const nextDoctor = doctorName.trim();
    setSelectedOrder((prev) =>
      prev
        ? {
          ...prev,
          ordered_by: nextDoctor
            ? { id: 0, nama_lengkap: nextDoctor }
            : undefined,
        }
        : prev,
    );
    onUpdateDuplicateOrderMeta?.(selectedOrder.id, {
      doctor_name: nextDoctor,
    });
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
    onUpdateDuplicateOrderMeta?.(selectedOrder.id, {
      fake_date: nextDate,
    });
    setDateModalOpen(false);
  };

  const checkSignatureStatus = async (orderId: number) => {
    try {
      const res = await signatureApi.getDocumentSignature(DOCUMENT_TYPES.RADIOLOGY_RESULT, orderId);
      setSignatureStatus(res.data);
    } catch {
      setSignatureStatus(null);
    }
  };

  const handleSignatureSuccess = () => {
    if (selectedOrder) {
      checkSignatureStatus(selectedOrder.id);
    }
    toast({ variant: "success", title: "Berhasil", description: "Hasil radiologi berhasil ditandatangani" });
  };

  const handleRevokeSuccess = () => {
    if (selectedOrder) {
      checkSignatureStatus(selectedOrder.id);
    }
    toast({ variant: "success", title: "Berhasil", description: "Tanda tangan radiologi berhasil dibatalkan" });
  };

  const loadOrders = async (preferredOrderId?: number) => {
    setLoading(true);
    try {
      const res = await orderApi.getAll(
        rmDuplicateMode
          ? {
            source_visit_id: visitId,
            order_type: "radiology",
            ...(casemixScope || {}),
          }
          : {
            target_visit_id: visitId,
            order_type: "radiology",
          },
      );
      const data = cloneOrders(res.data || []);
      setOrders(data);
      setDirectProcedures([]);

      const directRes = await visitProceduresApi.getAll(visitId).catch(() => ({ data: { data: [] as VisitProcedure[] } }));
      const directData = directRes.data?.data || [];
      setDirectProcedures(directData.filter((item: VisitProcedure) => item.procedure?.procedure_type === "radiology"));

      // Keep currently selected order if still present after refresh.
      const activeOrderId = preferredOrderId ?? selectedOrder?.id;
      const currentSelectedOrder = activeOrderId
        ? data.find((o: ProcedureOrder) => o.id === activeOrderId)
        : null;

      if (currentSelectedOrder) {
        setSelectedOrder(cloneOrder(currentSelectedOrder));
        return;
      }

      const activeOrder = data.find(
        (o: ProcedureOrder) => o.status === "pending" || o.status === "in_progress"
      );
      if (activeOrder) {
        setSelectedOrder(cloneOrder(activeOrder));
      } else if (data.length > 0) {
        setSelectedOrder(cloneOrder(data[0]));
      } else {
        setSelectedOrder(null);
        setSignatureStatus(null);
      }
    } catch (error) {
      console.error("Error loading orders:", error);
      const directRes = await visitProceduresApi.getAll(visitId).catch(() => ({ data: { data: [] as VisitProcedure[] } }));
      const directData = directRes.data?.data || [];
      setDirectProcedures(directData.filter((item: VisitProcedure) => item.procedure?.procedure_type === "radiology"));
      setOrders([]);
      setSelectedOrder(null);
      toast({ variant: "destructive", title: "Error", description: "Gagal memuat data order, menampilkan tindakan langsung jika tersedia" });
    } finally {
      setLoading(false);
    }
  };

  const handleCreateDuplicateOrder = async () => {
    if (!rmDuplicateMode || !onCreateDuplicateOrder) return;
    try {
      setSubmitting(true);
      const payload: { ordered_by_id?: number; order_date?: string } = {};
      if (newOrderDoctorId) {
        const nextDoctorID = Number(newOrderDoctorId);
        if (Number.isFinite(nextDoctorID) && nextDoctorID > 0) {
          payload.ordered_by_id = nextDoctorID;
        }
      }
      if (newOrderDate) payload.order_date = newOrderDate;
      const created = await onCreateDuplicateOrder(payload);
      await loadOrders(created?.id);
      if (created?.id) {
        const latest = await procedureOrdersApi.getById(created.id, casemixScope);
        setSelectedOrder(cloneOrder(latest.data));
      }
      setViewMode("editor");
      setCreateOrderOpen(false);
      toast({
        title: "Berhasil",
        description: "Order radiologi duplikat berhasil dibuat",
      });
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Gagal membuat order",
        description: error?.response?.data?.error || "Order radiologi duplikat gagal dibuat.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenAddItem = async () => {
    if (!selectedOrder) return;
    try {
      setAddingItem(true);
      const roomID = selectedOrder.target_room_id || selectedOrder.source_room_id;
      const merged = new Map<number, Procedure>();

      try {
        const roomRes = await procedureOrdersApi.getProceduresByRoom(
          roomID,
          "radiology",
        );
        const roomProcedures = Array.isArray(roomRes.data) ? roomRes.data : [];
        roomProcedures.forEach((proc) => merged.set(proc.id, proc));
      } catch {
        // Fallback still continues with all radiology procedures
      }

      const allRes = await proceduresApi.getAll({
        procedure_type: "radiology",
        is_active: true,
      });
      const allProcedures = Array.isArray(allRes.data?.data) ? allRes.data.data : [];
      allProcedures.forEach((proc) => {
        if (!merged.has(proc.id)) {
          merged.set(proc.id, {
            id: proc.id,
            code: proc.code,
            name: proc.name,
            description: proc.description,
            procedure_type: proc.procedure_type,
            is_active: proc.is_active,
          } as Procedure);
        }
      });

      setAvailableProcedures(
        Array.from(merged.values()).sort((a, b) =>
          (a.name || "").localeCompare(b.name || "", "id"),
        ),
      );
      setItemSearch("");
      setAddItemOpen(true);
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Gagal memuat pemeriksaan",
        description: error?.response?.data?.error || "Daftar pemeriksaan radiologi tidak dapat dimuat.",
      });
    } finally {
      setAddingItem(false);
    }
  };

  const handleAddOrderItem = async (procedureID: number) => {
    if (!selectedOrder || !procedureID) return;
    const activeOrderId = selectedOrder.id;
    try {
      setAddingItem(true);
      await procedureOrdersApi.addItem(selectedOrder.id, { procedure_id: procedureID }, casemixScope);
      await loadOrders(activeOrderId);
      toast({ title: "Berhasil", description: "Pemeriksaan berhasil ditambahkan ke order." });
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Gagal menambahkan pemeriksaan",
        description: error?.response?.data?.error || "Pemeriksaan tidak dapat ditambahkan.",
      });
    } finally {
      setAddingItem(false);
      setAddItemOpen(false);
    }
  };

  const handleStartOrder = async () => {
    if (!selectedOrder) return;
    const activeOrderId = selectedOrder.id;
    setSubmitting(true);
    try {
      const res = await orderApi.start(selectedOrder.id, casemixScope);
      setSelectedOrder(cloneOrder(res.data));
      toast({ title: "Berhasil", description: "Pemeriksaan dimulai" });
      loadOrders(activeOrderId);
      // Trigger refresh print options dan final visit
      window.dispatchEvent(new CustomEvent("refresh-print-options"));
      window.dispatchEvent(new CustomEvent("refresh-final-visit"));
    } catch (error: any) {
      toast({ variant: "destructive", title: "Error", description: error.response?.data?.error || "Gagal memulai pemeriksaan" });
    } finally {
      setSubmitting(false);
    }
  };

  const updateInlineResult = (itemId: number, paramId: number, value: string) => {
    setInlineResults((prev) => ({
      ...prev,
      [itemId]: { ...prev[itemId], [paramId]: value },
    }));
    setSelectedOrder((prev) => {
      if (!prev) return prev;
      const nextItems = (prev.items || []).map((item) => {
        if (Number(item.id) !== Number(itemId)) return item;
        const nextResults = [...(item.results || [])];
        const existingIndex = nextResults.findIndex(
          (result) => Number(result.procedure_parameter_id) === Number(paramId),
        );
        if (existingIndex >= 0) {
          nextResults[existingIndex] = {
            ...nextResults[existingIndex],
            value,
          };
        } else {
          nextResults.push({
            procedure_order_item_id: Number(item.id || itemId),
            procedure_parameter_id: Number(paramId),
            value,
          });
        }
        return {
          ...item,
          results: nextResults,
        };
      });
      return {
        ...prev,
        items: nextItems,
      };
    });
  };

  const doSaveAllResults = async () => {
    if (!selectedOrder) return;
    const activeOrderId = selectedOrder.id;
    setSubmitting(true);
    try {
      const items = (selectedOrder.items || [])
        .map((item) => {
          const rawItemId = Number(item.id);
          if (!Number.isFinite(rawItemId) || rawItemId <= 0) return null;
          const itemId = rawItemId;
          const inlineMap = inlineResults[itemId] || {};
          const params = item.procedure?.parameters || [];
          const existingResults = Array.isArray(item.results) ? item.results : [];

          const mergedResults = params
            .map((param) => {
              const paramID = Number(param.id);
              if (!Number.isFinite(paramID) || paramID <= 0) return null;

              const hasInlineValue = Object.prototype.hasOwnProperty.call(inlineMap, paramID);
              const inlineValue = hasInlineValue ? String(inlineMap[paramID] ?? "") : undefined;
              const existingValue =
                existingResults.find((r) => Number(r.procedure_parameter_id) === paramID)?.value ?? "";
              const finalValue = hasInlineValue ? inlineValue ?? "" : String(existingValue ?? "");

              return {
                parameter_id: paramID,
                value: finalValue,
              };
            })
            .filter((result): result is { parameter_id: number; value: string } => !!result)
            .filter((result) => String(result.value ?? "").trim() !== "");

          return {
            item_id: itemId,
            notes: "",
            results: mergedResults,
          };
        })
        .filter((item): item is { item_id: number; notes: string; results: { parameter_id: number; value: string }[] } => !!item)
        .filter((item) => item.results.length > 0);

      const res = await orderApi.saveResults(selectedOrder.id, {
        result_summary: resultSummary,
        conclusion: conclusion,
        suggestion: suggestion,
        is_critical: isCritical,
        critical_notes: criticalNotes,
        items,
      }, casemixScope);

      setSelectedOrder(cloneOrder(res.data));
      const latest = await procedureOrdersApi.getById(activeOrderId, casemixScope);
      setSelectedOrder(cloneOrder(latest.data));
      toast({ title: "Berhasil", description: "Hasil pemeriksaan berhasil disimpan" });
      await loadOrders(activeOrderId);
      // Trigger refresh on print options dropdown and final visit
      window.dispatchEvent(new CustomEvent("refresh-print-options"));
      window.dispatchEvent(new CustomEvent("refresh-final-visit"));
    } catch (error: any) {
      toast({ variant: "destructive", title: "Error", description: error.response?.data?.error || "Gagal menyimpan hasil" });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveAllResults = () => {
    if (!selectedOrder) return;
    if (rmDuplicateMode) {
      void doSaveAllResults();
      return;
    }
    requestPINVerification(doSaveAllResults);
  };

  const renderInlineInput = (item: ProcedureOrderItem, param: ProcedureParameter) => {
    const value = inlineResults[item.id!]?.[param.id] || "";
    const isEditable = selectedOrder?.status === "in_progress" && canPerformOrDuplicate;

    if (!isEditable) {
      return (
        <div
          className={cn(
            "w-full rounded-[5px] border border-transparent px-2.5 text-xs whitespace-pre-wrap break-words",
            param.input_type === "textarea"
              ? "min-h-[54px] py-1.5"
              : "flex h-8 items-center",
          )}
        >
          {value ? (
            <span className="text-[var(--ink)]">{value}</span>
          ) : (
            <span className="text-[var(--ink-3)]">-</span>
          )}
        </div>
      );
    }

    if (param.input_type === "textarea") {
      return (
        <Textarea
          value={value}
          onChange={(e) => updateInlineResult(item.id!, param.id, e.target.value)}
          placeholder={param.description || "Tuliskan hasil..."}
          rows={2}
          className="min-h-[54px] w-full rounded-[5px] bg-[var(--canvas)] px-2.5 py-1.5 text-xs resize-y"
        />
      );
    }
    if (param.input_type === "select" && param.options) {
      let options: string[] = [];
      try { options = JSON.parse(param.options); } catch { options = param.options.split(",").map((o) => o.trim()); }
      return (
        <Select value={value} onValueChange={(v) => updateInlineResult(item.id!, param.id, v)}>
          <SelectTrigger className="h-8 w-full rounded-[5px] bg-[var(--canvas)] text-xs">
            <SelectValue placeholder="Pilih hasil..." />
          </SelectTrigger>
          <SelectContent>
            {options.map((opt) => (
              <SelectItem key={opt} value={opt} className="text-xs">{opt}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      );
    }
    return (
      <Input
        type={param.input_type === "number" ? "number" : "text"}
        value={value}
        onChange={(e) => updateInlineResult(item.id!, param.id, e.target.value)}
        placeholder={param.description || "Masukkan hasil..."}
        className="h-8 w-full rounded-[5px] bg-[var(--canvas)] px-2.5 text-xs"
        step={param.input_type === "number" ? "any" : undefined}
      />
    );
  };

  const getStatusDotClass = (status?: string) => {
    switch (status) {
      case "completed":
        return "bg-emerald-500";
      case "in_progress":
        return "bg-sky-500";
      case "pending":
        return "bg-amber-500";
      case "cancelled":
        return "bg-rose-500";
      default:
        return "bg-zinc-400";
    }
  };

  const getStatusBadge = (status?: string) => {
    const config = status
      ? PROCEDURE_ORDER_STATUS[
      status as keyof typeof PROCEDURE_ORDER_STATUS
      ] || { label: status, variant: "secondary" as const }
      : { label: "Unknown", variant: "secondary" as const };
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
    if (status === "completed") {
      return (
        <Badge
          variant="outline"
          className="h-5 rounded-[4px] border-[var(--wa)]/30 bg-[var(--wa-tint)] px-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--wa)]"
        >
          Selesai
        </Badge>
      );
    }
    if (status === "in_progress") {
      return (
        <Badge
          variant="outline"
          className="h-5 rounded-[4px] border-sky-200 bg-sky-50 px-1.5 text-[10px] font-semibold uppercase tracking-wider text-sky-700"
        >
          Dikerjakan
        </Badge>
      );
    }
    return (
      <Badge
        variant="outline"
        className="h-5 rounded-[4px] border-amber-200 bg-amber-50 px-1.5 text-[10px] font-semibold uppercase tracking-wider text-amber-700"
      >
        Menunggu
      </Badge>
    );
  };

  const allItemsCompleted =
    selectedOrder?.items?.length
      ? selectedOrder.items.every((item) => item.status === "completed")
      : false;
  const canShowSignatureArea =
    !!selectedOrder &&
    (selectedOrder.status === "completed" || allItemsCompleted || !!signatureStatus?.is_signed);

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-12 text-xs text-[var(--ink-3)]">
        <Loader2 className="h-4 w-4 animate-spin text-[var(--wa)]" />
        <span>Memuat data radiologi...</span>
      </div>
    );
  }

  if (!rmDuplicateMode && orders.length === 0 && directProcedures.length === 0) {
    return (
      <div className="py-12 text-center">
        <p className="text-xs font-medium text-[var(--ink-2)]">
          Tidak ada order radiologi untuk dikerjakan
        </p>
      </div>
    );
  }

  if (!rmDuplicateMode && orders.length === 0 && directProcedures.length > 0) {
    return (
      <div className="space-y-4 min-w-0">
        <div className="rounded-[6px] border border-[var(--line)] border-l-2 border-l-[var(--wa)] bg-[var(--subtle)] px-3.5 py-2.5 text-xs">
          <p className="font-bold uppercase tracking-wider text-[var(--ink)]">
            Tindakan Radiologi Langsung
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">
            Pasien terdaftar langsung ke radiologi, berikut tindakan yang tercatat pada kunjungan ini.
          </p>
        </div>
        <section className="space-y-2.5">
          <div className="border-l-2 border-[var(--wa)] pl-2.5 text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
            Daftar Tindakan ({directProcedures.length})
          </div>
          <div className="divide-y divide-[var(--line)] overflow-hidden rounded-[6px] border border-[var(--line)] bg-[var(--canvas)]">
            {directProcedures.map((procedure) => (
              <div
                key={procedure.id}
                className="flex items-center justify-between gap-3 px-3.5 py-2.5 transition-colors hover:bg-[var(--subtle)]/60"
              >
                <div className="min-w-0">
                  <div className="truncate text-xs font-medium text-[var(--ink)]">
                    {procedure.procedure?.name || "Pemeriksaan"}
                  </div>
                </div>
                {getItemStatusBadge(procedure.status || "pending")}
              </div>
            ))}
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-4 min-w-0">
      {rmDuplicateMode && viewMode === "list" && (
        <section className="space-y-3 min-w-0">
          <div className="border-l-2 border-[var(--wa)] pl-2.5 text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
            Daftar Order Radiologi Duplikat ({orders.length})
          </div>
          <div className="overflow-hidden rounded-[6px] border border-[var(--line)] bg-[var(--canvas)]">
            <table className="w-full table-fixed border-collapse text-xs">
              <colgroup>
                <col className="w-[160px]" />
                <col className="w-[170px]" />
                <col />
                <col className="w-[90px]" />
                <col className="w-[110px]" />
                <col className="w-[96px]" />
              </colgroup>
              <thead>
                <tr className="border-b border-[var(--line)] bg-[var(--subtle)] text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
                  <th className="px-3 py-2.5 text-left">No. Order</th>
                  <th className="px-3 py-2.5 text-left">Tanggal</th>
                  <th className="px-3 py-2.5 text-left">Dokter</th>
                  <th className="px-3 py-2.5 text-left">Item</th>
                  <th className="px-3 py-2.5 text-left">Status</th>
                  <th className="px-3 py-2.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {orders.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-3 py-8 text-center text-xs text-[var(--ink-3)]">
                      Belum ada order radiologi duplikat.
                    </td>
                  </tr>
                )}
                {orders.map((order) => (
                  <tr key={order.id} className="transition-colors hover:bg-[var(--subtle)]/60">
                    <td className="truncate px-3 py-2.5 font-mono font-medium text-[var(--ink)]">{order.order_number}</td>
                    <td className="truncate px-3 py-2.5 font-mono text-[var(--ink-2)]">
                      {order.created_at ? new Date(order.created_at).toLocaleString("id-ID") : "-"}
                    </td>
                    <td className="truncate px-3 py-2.5 text-[var(--ink)]">{order.ordered_by?.nama_lengkap || "-"}</td>
                    <td className="px-3 py-2.5 font-mono text-[var(--ink-2)]">{order.items?.length || 0}</td>
                    <td className="px-3 py-2.5">{getStatusBadge(order.status)}</td>
                    <td className="px-3 py-2 text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 rounded-[5px] text-xs"
                        onClick={() => {
                          setSelectedOrder(cloneOrder(order));
                          setViewMode("editor");
                        }}
                      >
                        Isi Order
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Selected Order */}
      {selectedOrder && (!rmDuplicateMode || viewMode === "editor") && (
        <div className="space-y-4 min-w-0">
          {rmDuplicateMode && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                variant="outline"
                size="sm"
                className="h-8 rounded-[5px] text-xs"
                onClick={() => setViewMode("list")}
              >
                Kembali ke List Order
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-8 rounded-[5px] text-xs gap-1.5"
                disabled={!canEditDuplicate || addingItem}
                onClick={handleOpenAddItem}
              >
                <Plus className="h-3.5 w-3.5" />
                Tambah Pemeriksaan
              </Button>
            </div>
          )}
          <div className="min-w-0">
            {/* Flat Header Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[var(--line)] pb-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex size-7 shrink-0 items-center justify-center rounded-[5px] bg-[var(--wa-tint)] text-[var(--wa)]">
                  <FileImage className="h-3.5 w-3.5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                      Hasil Radiologi
                    </h3>
                    <span className="rounded-[4px] bg-[var(--subtle)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--ink-3)]">
                      {selectedOrder.items?.filter((item) => item.status === "completed").length || 0}/
                      {selectedOrder.items?.length || 0}
                    </span>
                  </div>
                  <p className="font-mono text-[11px] text-[var(--ink-3)]">
                    {selectedOrder.order_number}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {canPerformOrDuplicate && selectedOrder.status === "pending" && (
                  <Button
                    onClick={handleStartOrder}
                    disabled={submitting}
                    variant="brand"
                    size="sm"
                    className="h-8 rounded-[5px] px-3 text-xs gap-1.5"
                  >
                    {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
                    Mulai Pemeriksaan
                  </Button>
                )}
                {getStatusBadge(selectedOrder.status)}
                <OrderDetailInfoButton
                  title="Detail Order Radiologi"
                  tooltip="Lihat detail order radiologi"
                  className="h-8 w-8 rounded-[5px] border-[var(--line)]"
                >
                  <table className="w-full table-fixed text-xs">
                    <tbody>
                      <tr className="border-b border-[var(--line)]">
                        <td className="w-28 py-1.5 align-top text-[var(--ink-3)]">Nama Pasien</td>
                        <td className="py-1.5 font-medium break-words text-[var(--ink)]">
                          {formatPatientName(
                            selectedOrder.source_visit?.registration?.patient?.nama_lengkap ||
                            selectedOrder.registration?.patient?.nama_lengkap,
                            selectedOrder.source_visit?.registration?.patient?.jenis_kelamin ||
                            selectedOrder.registration?.patient?.jenis_kelamin,
                            undefined,
                            selectedOrder.source_visit?.registration?.patient?.tanggal_lahir ||
                            selectedOrder.registration?.patient?.tanggal_lahir,
                          ) || "-"}
                        </td>
                      </tr>
                      <tr className="border-b border-[var(--line)]">
                        <td className="w-28 py-1.5 align-top text-[var(--ink-3)]">No. RM</td>
                        <td className="py-1.5 font-mono font-medium break-words text-[var(--ink)]">
                          {selectedOrder.source_visit?.registration?.patient?.no_rm ||
                            selectedOrder.registration?.patient?.no_rm || "-"}
                        </td>
                      </tr>
                      <tr className="border-b border-[var(--line)]">
                        <td className="w-28 py-1.5 align-top text-[var(--ink-3)]">Dokter</td>
                        <td className="py-1.5 font-medium break-words text-[var(--ink)]">
                          {rmDuplicateMode ? (
                            <span className="inline-flex items-center gap-1">
                              <span className="font-medium">
                                {selectedOrder.ordered_by?.nama_lengkap || "-"}
                              </span>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-5 w-5 rounded-[4px]"
                                title="Pilih dokter"
                                onClick={() => {
                                  setPendingDoctorName(
                                    selectedOrder.ordered_by?.nama_lengkap || "",
                                  );
                                  setDoctorSearch("");
                                  setDoctorModalOpen(true);
                                }}
                              >
                                <User className="h-3 w-3" />
                              </Button>
                            </span>
                          ) : (
                            selectedOrder.ordered_by?.nama_lengkap || "-"
                          )}
                        </td>
                      </tr>
                      <tr className="border-b border-[var(--line)]">
                        <td className="w-28 py-1.5 align-top text-[var(--ink-3)]">Tanggal Order</td>
                        <td className="py-1.5 font-mono font-medium break-words text-[var(--ink)]">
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
                                className="h-5 w-5 rounded-[4px]"
                                title="Set tanggal order"
                                onClick={() => {
                                  setPendingOrderDate(
                                    (selectedOrder.created_at || "")
                                      .replace(" ", "T")
                                      .slice(0, 16),
                                  );
                                  setDateModalOpen(true);
                                }}
                              >
                                <Clock className="h-3 w-3" />
                              </Button>
                            </span>
                          ) : (
                            <span>{new Date(selectedOrder.created_at).toLocaleString("id-ID")}</span>
                          )}
                          {selectedOrder.priority !== "normal" && (
                            <Badge variant="destructive" className="ml-1 rounded-[4px] text-[10px]">
                              {selectedOrder.priority.toUpperCase()}
                            </Badge>
                          )}
                        </td>
                      </tr>
                      <tr className="border-b border-[var(--line)]">
                        <td className="w-28 py-1.5 align-top text-[var(--ink-3)]">No. Order</td>
                        <td className="py-1.5 font-mono font-medium break-words text-[var(--ink)]">{selectedOrder.order_number}</td>
                      </tr>
                      <tr className="border-b border-[var(--line)]">
                        <td className="py-1.5 align-top text-[var(--ink-3)]">Jumlah Item</td>
                        <td className="py-1.5 font-mono font-medium break-words text-[var(--ink)]">
                          {selectedOrder.items?.filter((item) => item.status === "completed").length || 0}/
                          {selectedOrder.items?.length || 0} selesai
                        </td>
                      </tr>
                      {selectedOrder.diagnosis && (
                        <tr className="border-b border-[var(--line)]">
                          <td className="py-1.5 align-top text-[var(--ink-3)]">Diagnosis</td>
                          <td className="py-1.5 font-medium break-words text-[var(--ink)]">{selectedOrder.diagnosis}</td>
                        </tr>
                      )}
                      {selectedOrder.clinical_notes && (
                        <tr>
                          <td className="py-1.5 align-top text-[var(--ink-3)]">Catatan Klinis</td>
                          <td className="py-1.5 font-medium break-words text-[var(--ink)]">{selectedOrder.clinical_notes}</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </OrderDetailInfoButton>
              </div>
            </div>

            {/* Grouped Per-Procedure Fixed-Width Radiology Table (Flat, Zero Card-in-Card, Zero Layout Shift) */}
            <div className="mt-3 overflow-hidden rounded-[6px] border border-[var(--line)] bg-[var(--canvas)]">
              <table className="w-full table-fixed border-collapse text-left text-xs">
              <colgroup>
                <col className="w-[230px]" />
                <col />
              </colgroup>
              <thead>
                <tr className="border-b border-[var(--line)] bg-[var(--subtle)]/70 text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
                  <th className="px-3 py-2">Parameter</th>
                  <th className="px-3 py-2">Hasil</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {selectedOrder.items?.map((item, itemIdx) => {
                  const parameters = item.procedure?.parameters || [];
                  const indexLabel = String(itemIdx + 1).padStart(2, "0");

                  return (
                    <Fragment key={item.id}>
                      {/* Procedure Group Header Row */}
                      <tr className="bg-[var(--subtle)]">
                        <td colSpan={2} className="px-3 py-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="rounded-[4px] border border-[var(--line)] bg-[var(--canvas)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--ink-3)]">
                                {indexLabel}
                              </span>
                              <span className="truncate text-xs font-bold uppercase tracking-wide text-[var(--ink)]">
                                {item.procedure?.name}
                              </span>
                              {item.procedure?.code && (
                                <span className="shrink-0 font-mono text-[11px] text-[var(--ink-3)]">
                                  {item.procedure.code}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              {getItemStatusBadge(item.status)}
                              {item.status === "completed" && item.id && (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  className="h-7 rounded-[5px] bg-[var(--canvas)] px-2 text-[11px] text-[var(--wa)] hover:bg-[var(--wa-tint)]"
                                  onClick={() => printApi.radiologyResultItem(item.id!)}
                                  title="Cetak hasil"
                                >
                                  <Printer className="mr-1 h-3 w-3" />
                                  Cetak
                                </Button>
                              )}
                            </div>
                          </div>
                        </td>
                      </tr>

                      {parameters.length > 0 ? (
                        parameters.map((param) => (
                          <tr
                            key={`${item.id}-${param.id}`}
                            className="transition-colors hover:bg-[var(--subtle)]/40"
                          >
                            <td className="border-r border-[var(--line)] px-3 py-2 align-top font-medium text-[var(--ink-2)] break-words">
                              <div className="flex min-h-8 items-center justify-between gap-2">
                                <span>{param.name}</span>
                                {param.unit && (
                                  <span className="shrink-0 font-mono text-[10px] text-[var(--ink-3)]">
                                    {param.unit}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-3 py-1.5 align-middle">
                              {renderInlineInput(item, param)}
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={2} className="px-4 py-3 text-xs italic text-[var(--ink-3)]">
                            Tidak ada parameter untuk pemeriksaan ini.
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
              </table>
            </div>

            {/* Signature Footer Strip */}
            {canShowSignatureArea && (
              <div className="pt-3 space-y-2">
                {signatureStatus?.is_signed ? (
                  <div className="flex flex-col gap-2 rounded-[5px] border border-[var(--wa)]/30 bg-[var(--wa-tint)]/55 px-3 py-2 text-xs text-[var(--ink)] sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--wa)]" />
                      <div>
                        <span className="font-semibold">Ditandatangani oleh {signatureStatus.signer_name}</span>
                        {signatureStatus.signed_at && (
                          <span className="ml-2 font-mono text-[11px] text-[var(--ink-3)]">
                            {new Date(signatureStatus.signed_at).toLocaleString("id-ID")}
                          </span>
                        )}
                      </div>
                    </div>
                    <Button
                      onClick={() => setShowRevokeDialog(true)}
                      variant="outline"
                      size="sm"
                      className="h-7 rounded-[5px] border-red-200 bg-[var(--canvas)] text-xs text-red-700 hover:bg-red-50 hover:text-red-800"
                    >
                      <ShieldX className="mr-1 h-3.5 w-3.5" />
                      Batal TTD
                    </Button>
                  </div>
                ) : (selectedOrder.status === "completed" || allItemsCompleted) ? (
                  <Button
                    onClick={() => setShowSignatureDialog(true)}
                    variant="outline"
                    className="h-8 w-full rounded-[5px] border-[var(--line)] bg-[var(--canvas)] text-xs"
                    size="sm"
                  >
                    <ShieldCheck className="mr-1.5 h-4 w-4 text-[var(--wa)]" />
                    Tanda Tangani Hasil Radiologi
                  </Button>
                ) : null}
                {signatureStatus?.is_signed && selectedOrder.status !== "completed" && (
                  <p className="text-[11px] text-[var(--ink-3)]">
                    Dokumen sudah ditandatangani. Status order saat ini: {selectedOrder.status}.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {rmDuplicateMode && selectedOrder && (
        <Dialog open={orderPickerOpen} onOpenChange={setOrderPickerOpen}>
          <DialogContent className="sm:max-w-md p-0 gap-0 overflow-hidden">
            <DialogHeader className="!m-0 flex-row items-center gap-2.5 border-b border-[var(--line)] bg-[var(--canvas)] px-5 py-3.5 pr-12 text-left space-y-0">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-[6px] border border-[var(--wa)]/15 bg-[var(--wa-tint)] text-[var(--wa)]">
                <FileText className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <DialogTitle className="text-sm font-bold uppercase tracking-tight text-[var(--ink)]">
                  Pilih Order Radiologi
                </DialogTitle>
                <DialogDescription className="mt-0.5 font-mono text-[11px] text-[var(--ink-3)]">
                  {orders.length} order tersedia
                </DialogDescription>
              </div>
            </DialogHeader>
            <div className="max-h-64 overflow-y-auto divide-y divide-[var(--line)] bg-[var(--canvas)]">
              {orders.map((order) => {
                const isSelected = selectedOrder?.id === order.id;
                return (
                  <button
                    key={order.id}
                    type="button"
                    onClick={() => {
                      setSelectedOrder(cloneOrder(order));
                      setViewMode("editor");
                      setOrderPickerOpen(false);
                    }}
                    className={cn(
                      "w-full px-5 py-2.5 text-left text-xs transition-colors",
                      isSelected ? "bg-[var(--wa-tint)]/45" : "hover:bg-[var(--subtle)]",
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 font-mono font-medium text-[var(--ink)]">
                        <span className={cn("h-1.5 w-1.5 rounded-full", getStatusDotClass(order.status))} />
                        {order.order_number}
                      </span>
                      {getStatusBadge(order.status)}
                    </div>
                  </button>
                );
              })}
            </div>
          </DialogContent>
        </Dialog>
      )}

      {rmDuplicateMode && (
        <Dialog open={createOrderOpen} onOpenChange={setCreateOrderOpen}>
          <DialogContent className="sm:max-w-md p-0 gap-0 overflow-hidden">
            <DialogHeader className="!m-0 flex-row items-center gap-2.5 border-b border-[var(--line)] bg-[var(--canvas)] px-5 py-3.5 pr-12 text-left space-y-0">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-[6px] border border-[var(--wa)]/15 bg-[var(--wa-tint)] text-[var(--wa)]">
                <Plus className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <DialogTitle className="text-sm font-bold uppercase tracking-tight text-[var(--ink)]">
                  Buat Order Radiologi
                </DialogTitle>
                <DialogDescription className="mt-0.5 font-mono text-[11px] text-[var(--ink-3)]">
                  Tentukan dokter pengirim dan waktu order
                </DialogDescription>
              </div>
            </DialogHeader>
            <div className="space-y-3 bg-[var(--subtle)] px-5 py-4">
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">Dokter Pengirim</div>
                <Select value={newOrderDoctorId} onValueChange={setNewOrderDoctorId}>
                  <SelectTrigger className="h-8 rounded-[5px] bg-[var(--canvas)] text-xs">
                    <SelectValue placeholder="Pilih dokter (opsional)" />
                  </SelectTrigger>
                  <SelectContent>
                    {duplicateDoctorOptions.map((doc) => (
                      <SelectItem key={doc.id} value={String(doc.id)} className="text-xs">
                        {doc.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">Tanggal Order</div>
                <Input
                  type="datetime-local"
                  value={newOrderDate}
                  onChange={(e) => setNewOrderDate(e.target.value)}
                  className="h-8 rounded-[5px] bg-[var(--canvas)] font-mono text-xs"
                />
              </div>
            </div>
            <DialogFooter className="!m-0 border-t border-[var(--line)] bg-[var(--canvas)] px-5 py-3 sm:justify-end gap-2">
              <Button type="button" variant="outline" className="h-8 rounded-[5px] text-xs" onClick={() => setCreateOrderOpen(false)}>
                Batal
              </Button>
              <Button
                type="button"
                variant="brand"
                className="h-8 rounded-[5px] text-xs"
                disabled={submitting || !onCreateDuplicateOrder}
                onClick={handleCreateDuplicateOrder}
              >
                {submitting && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                Buat Order
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {rmDuplicateMode && selectedOrder && (
        <Dialog open={addItemOpen} onOpenChange={setAddItemOpen}>
          <DialogContent className="sm:max-w-lg p-0 gap-0 overflow-hidden">
            <DialogHeader className="!m-0 flex-row items-center gap-2.5 border-b border-[var(--line)] bg-[var(--canvas)] px-5 py-3.5 pr-12 text-left space-y-0">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-[6px] border border-[var(--wa)]/15 bg-[var(--wa-tint)] text-[var(--wa)]">
                <FileImage className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <DialogTitle className="text-sm font-bold uppercase tracking-tight text-[var(--ink)]">
                  Tambah Pemeriksaan Radiologi
                </DialogTitle>
                <DialogDescription className="mt-0.5 font-mono text-[11px] text-[var(--ink-3)]">
                  Pilih tindakan untuk ditambahkan ke order
                </DialogDescription>
              </div>
            </DialogHeader>
            <div className="border-b border-[var(--line)] bg-[var(--subtle)] px-5 py-3">
              <Input
                className="h-8 rounded-[5px] bg-[var(--canvas)] text-xs"
                value={itemSearch}
                onChange={(e) => setItemSearch(e.target.value)}
                placeholder="Cari nama atau kode pemeriksaan..."
              />
            </div>
            <div className="max-h-72 overflow-y-auto divide-y divide-[var(--line)] bg-[var(--canvas)]">
              {availableProcedures.length === 0 && (
                <div className="px-5 py-8 text-center text-xs text-[var(--ink-3)]">
                  Belum ada tindakan radiologi aktif.
                </div>
              )}
              {availableProcedures
                .filter((proc) => {
                  const q = itemSearch.toLowerCase();
                  if (!q) return true;
                  return (
                    proc.name.toLowerCase().includes(q) ||
                    (proc.code || "").toLowerCase().includes(q)
                  );
                })
                .map((proc) => (
                  <button
                    key={proc.id}
                    type="button"
                    className="flex w-full items-center justify-between gap-2 px-5 py-2.5 text-left text-xs transition-colors hover:bg-[var(--subtle)]"
                    onClick={() => handleAddOrderItem(proc.id)}
                    disabled={addingItem}
                  >
                    <span className="truncate font-medium text-[var(--ink)]">{proc.name}</span>
                    <span className="shrink-0 font-mono text-[11px] text-[var(--ink-3)]">{proc.code || "-"}</span>
                  </button>
                ))}
            </div>
          </DialogContent>
        </Dialog>
      )}

      {rmDuplicateMode && selectedOrder && (
        <Dialog open={doctorModalOpen} onOpenChange={setDoctorModalOpen}>
          <DialogContent className="sm:max-w-md p-0 gap-0 overflow-hidden">
            <DialogHeader className="!m-0 flex-row items-center gap-2.5 border-b border-[var(--line)] bg-[var(--canvas)] px-5 py-3.5 pr-12 text-left space-y-0">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-[6px] border border-[var(--wa)]/15 bg-[var(--wa-tint)] text-[var(--wa)]">
                <User className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <DialogTitle className="text-sm font-bold uppercase tracking-tight text-[var(--ink)]">
                  Pilih Dokter Order
                </DialogTitle>
                <DialogDescription className="mt-0.5 font-mono text-[11px] text-[var(--ink-3)]">
                  Perbarui dokter pengirim order duplikat
                </DialogDescription>
              </div>
            </DialogHeader>
            <div className="space-y-3 bg-[var(--subtle)] px-5 py-4">
              <Input
                className="h-8 rounded-[5px] bg-[var(--canvas)] text-xs"
                value={pendingDoctorName}
                onChange={(e) => setPendingDoctorName(e.target.value)}
                placeholder="Nama dokter"
              />
              <Input
                className="h-8 rounded-[5px] bg-[var(--canvas)] text-xs"
                value={doctorSearch}
                onChange={(e) => setDoctorSearch(e.target.value)}
                placeholder="Cari dari daftar dokter..."
              />
              <div className="max-h-52 overflow-y-auto rounded-[6px] border border-[var(--line)] bg-[var(--canvas)] divide-y divide-[var(--line)]">
                <button
                  type="button"
                  className="w-full px-3 py-2 text-left text-xs hover:bg-[var(--subtle)]"
                  onClick={() => setPendingDoctorName("")}
                >
                  -
                </button>
                {duplicateDoctorOptions
                  .filter((doc) =>
                    doc.name
                      .toLowerCase()
                      .includes(doctorSearch.toLowerCase()),
                  )
                  .map((doc) => (
                    <button
                      key={doc.id}
                      type="button"
                      className="w-full px-3 py-2 text-left text-xs hover:bg-[var(--subtle)]"
                      onClick={() => setPendingDoctorName(doc.name)}
                    >
                      {doc.name}
                    </button>
                  ))}
              </div>
            </div>
            <DialogFooter className="!m-0 border-t border-[var(--line)] bg-[var(--canvas)] px-5 py-3 sm:justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                className="h-8 rounded-[5px] text-xs"
                onClick={() => setDoctorModalOpen(false)}
              >
                Batal
              </Button>
              <Button
                type="button"
                variant="brand"
                className="h-8 rounded-[5px] text-xs"
                onClick={() => applyDuplicateDoctor(pendingDoctorName)}
              >
                Simpan
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {rmDuplicateMode && selectedOrder && (
        <Dialog open={dateModalOpen} onOpenChange={setDateModalOpen}>
          <DialogContent className="sm:max-w-sm p-0 gap-0 overflow-hidden">
            <DialogHeader className="!m-0 flex-row items-center gap-2.5 border-b border-[var(--line)] bg-[var(--canvas)] px-5 py-3.5 pr-12 text-left space-y-0">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-[6px] border border-[var(--wa)]/15 bg-[var(--wa-tint)] text-[var(--wa)]">
                <Clock className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <DialogTitle className="text-sm font-bold uppercase tracking-tight text-[var(--ink)]">
                  Set Tanggal Order
                </DialogTitle>
                <DialogDescription className="mt-0.5 font-mono text-[11px] text-[var(--ink-3)]">
                  Atur waktu order duplikat
                </DialogDescription>
              </div>
            </DialogHeader>
            <div className="bg-[var(--subtle)] px-5 py-4">
              <Input
                type="datetime-local"
                className="h-8 rounded-[5px] bg-[var(--canvas)] font-mono text-xs"
                value={pendingOrderDate}
                onChange={(e) => setPendingOrderDate(e.target.value)}
              />
            </div>
            <DialogFooter className="!m-0 border-t border-[var(--line)] bg-[var(--canvas)] px-5 py-3 sm:justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                className="h-8 rounded-[5px] text-xs"
                onClick={() => setDateModalOpen(false)}
              >
                Batal
              </Button>
              <Button type="button" variant="brand" className="h-8 rounded-[5px] text-xs" onClick={applyDuplicateDate}>
                Simpan
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* PIN Verification Dialog */}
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
          documentType={DOCUMENT_TYPES.RADIOLOGY_RESULT}
          documentId={selectedOrder.id}
          visitId={visitId}
          documentTitle={selectedOrder.order_number}
          patientName={selectedOrder.source_visit?.registration?.patient?.nama_lengkap}
          onSuccess={handleSignatureSuccess}
        />
      )}

      {selectedOrder && (
        <RevokePINDialog
          open={showRevokeDialog}
          onOpenChange={setShowRevokeDialog}
          documentType={DOCUMENT_TYPES.RADIOLOGY_RESULT}
          documentId={selectedOrder.id}
          documentTitle={selectedOrder.order_number}
          onSuccess={handleRevokeSuccess}
        />
      )}
    </div>
  );
}
