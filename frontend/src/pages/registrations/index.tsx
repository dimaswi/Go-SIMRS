import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { SimpleTooltip } from "@/components/ui/tooltip";
import { PageShell, PageHeader, PageContent } from "@/components/layout/page-shell";
import { DataTable } from "@/components/ui/data-table";
import type { ColumnDef } from "@tanstack/react-table";
import { createRegistrationColumns } from "./columns";
import { registrationApi, type Registration } from "@/lib/api/queue";
import { bpjsApi, type BPJSQueue } from "@/lib/api/bpjs";
import { patientsApi, type Patient } from "@/lib/api";
import { visitsApi, type Visit } from "@/lib/api/visits";
import { vclaimApi, type SEPLocal, type SPRILocal } from "@/lib/api/vclaim";
import { admissionRequestApi, type AdmissionRequest } from "@/lib/api/admission-request";
import { SPRIFormSheet } from "@/components/sep/spri-form-sheet";
import { SEPFormSheet } from "@/components/sep/sep-form-sheet";
import { SEPDetailSheet } from "@/components/sep/sep-detail-sheet";

import { usePermission } from "@/hooks/usePermission";
import { useToast } from "@/hooks/use-toast";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { EditPaymentDialog } from "./edit-payment-dialog";
import { NewbornRegisterDrawer } from "@/components/newborn/newborn-register-drawer";
import { printApi } from "@/lib/api";
import { setPageTitle } from "@/lib/page-title";
import {
  Loader2,
  Plus,
  RefreshCcw,
  Check,
  ChevronsUpDown,
  CalendarClock,
  Clock,
  Eye,
  SlidersHorizontal,
  XCircle,
  X,
  ArrowRight,
  ExternalLink,
  Printer,
  Pencil,
  Trash2,
  Save,
  Shield,
  Link2,
  Baby,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Sheet, SheetContent, SheetFooter, SheetHeader } from "@/components/ui/sheet";
import { api } from "@/lib/api/client";
import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import {
  BPJS_FOOTER_CLASS,
  BPJSStatePanel,
} from "@/components/sep/bpjs-sheet-chrome";

interface Room {
  id: number;
  code: string;
  name: string;
  service_type?: string;
  room_type?: string;
}

// ── Tab definitions ─────────────────────────────────────────────────────────
interface RegTab {
  key: string;
  label: string;        // displayed label
  serviceTypes: string[]; // service_type values used to filter room dropdown
  mode?: "registrations" | "admission_requests";
}

const REGISTRATION_STATUS_OPTIONS = [
  { value: "all", label: "Semua" },
  { value: "scheduled", label: "Terjadwal" },
  { value: "registered", label: "Terdaftar" },
  { value: "in_queue", label: "Dalam Antrean" },
  { value: "in_progress", label: "Diproses" },
  { value: "completed", label: "Selesai" },
  { value: "discharged", label: "Pulang" },
  { value: "cancelled", label: "Dibatalkan" },
];

const ADMISSION_STATUS_OPTIONS = [
  { value: "all", label: "Semua" },
  { value: "pending", label: "Menunggu" },
  { value: "approved", label: "Disetujui" },
  { value: "rejected", label: "Ditolak" },
  { value: "cancelled", label: "Dibatalkan" },
];

const REG_TAB_ALL = "__all__";

const normalizeRegTabKey = (value: string | null | undefined) => {
  if (!value) return REG_TAB_ALL;
  return REG_TABS.some((tab) => tab.key === value) ? value : REG_TAB_ALL;
};

const normalizeRegistrationStatus = (value: string | null | undefined) => {
  if (!value) return "all";
  return REGISTRATION_STATUS_OPTIONS.some((option) => option.value === value) ? value : "all";
};

const normalizeAdmissionStatus = (value: string | null | undefined) => {
  if (!value) return "all";
  return ADMISSION_STATUS_OPTIONS.some((option) => option.value === value) ? value : "all";
};

const REG_TABS: RegTab[] = [
  {
    key: REG_TAB_ALL,
    label: "Semua",
    serviceTypes: [],
  },
  {
    key: "rawat_jalan",
    label: "Rawat Jalan",
    serviceTypes: ["rawat_jalan"],
  },
  {
    key: "gawat_darurat",
    label: "UGD / IGD",
    serviceTypes: ["gawat_darurat"],
  },
  {
    key: "laboratory",
    label: "Laboratorium",
    serviceTypes: ["laboratorium", "laboratorium_pk", "laboratorium_pa", "lab", "laboratory"],
  },
  {
    key: "radiology",
    label: "Radiologi",
    serviceTypes: ["radiologi", "radiology"],
  },
  {
    key: "pharmacy",
    label: "Farmasi",
    serviceTypes: ["farmasi", "depo_farmasi", "gudang_farmasi", "apotek", "pharmacy"],
  },
  {
    key: "admission_requests",
    label: "Permintaan Rawat Inap",
    serviceTypes: [],
    mode: "admission_requests",
  },
];

export default function RegistrationIndex() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { hasPermission } = usePermission();
  const { toast } = useToast();
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [regPageIndex, setRegPageIndex] = useState(0);
  const [regPageSize, setRegPageSize] = useState(10);
  const [regTotalRows, setRegTotalRows] = useState(0);
  const [regSearchInput, setRegSearchInput] = useState("");
  const [regSearchQuery, setRegSearchQuery] = useState("");
  const [tabCounts, setTabCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(false);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [activeTab, setActiveTab] = useState<string>(() => normalizeRegTabKey(searchParams.get("tab") || sessionStorage.getItem("reg_tab")));
  const [selectedRoom, setSelectedRoom] = useState<string>(() => searchParams.get("room") || sessionStorage.getItem("reg_room") || "");
  const [selectedStatus, setSelectedStatus] = useState<string>(() => normalizeRegistrationStatus(searchParams.get("status") || sessionStorage.getItem("reg_status")));
  const [selectedAdmissionStatus, setSelectedAdmissionStatus] = useState<string>(() => normalizeAdmissionStatus(searchParams.get("admissionStatus") || sessionStorage.getItem("reg_admission_status")));
  const [selectedDate, setSelectedDate] = useState<string>(() => searchParams.get("date") || sessionStorage.getItem("reg_date") || ""); // Empty = show all data
  const [filterDialogOpen, setFilterDialogOpen] = useState(false);
  const [newbornDrawerOpen, setNewbornDrawerOpen] = useState(false);
  const [draftSelectedRoom, setDraftSelectedRoom] = useState<string>("");
  const [draftSelectedStatus, setDraftSelectedStatus] = useState<string>("all");
  const [draftSelectedAdmissionStatus, setDraftSelectedAdmissionStatus] = useState<string>("all");
  const [draftSelectedDate, setDraftSelectedDate] = useState<string>("");
  const [cancelId, setCancelId] = useState<number | null>(null);
  const [cancelMjknId, setCancelMjknId] = useState<number | null>(null);
  const [printingType, setPrintingType] = useState<{ regId: number; type: 'queue' | 'label' } | null>(null);
  const [roomPopoverOpen, setRoomPopoverOpen] = useState(false);
  const [mjknQueueMap, setMjknQueueMap] = useState<Map<number, BPJSQueue>>(new Map());
  const [activatingCheckin, setActivatingCheckin] = useState<number | null>(null);

  const [scheduledTodayCount, setScheduledTodayCount] = useState(0);
  const [editPaymentReg, setEditPaymentReg] = useState<Registration | null>(null);
  const [bpjsDocModalReg, setBpjsDocModalReg] = useState<Registration | null>(null);
  const returnToBpjsModalRegRef = useRef<Registration | null>(null);
  const reopenBpjsTimerRef = useRef<number | null>(null);
  const reopenBpjsDocModalIfNeeded = useCallback(() => {
    const target = returnToBpjsModalRegRef.current;
    if (!target) return;
    returnToBpjsModalRegRef.current = null;
    if (reopenBpjsTimerRef.current) {
      window.clearTimeout(reopenBpjsTimerRef.current);
    }
    // Delay slightly so Radix Sheet finishes closing & releases body pointer-events/focus trap
    reopenBpjsTimerRef.current = window.setTimeout(() => {
      reopenBpjsTimerRef.current = null;
      setBpjsDocModalReg(target);
    }, 120);
  }, []);
  const [admissionRequests, setAdmissionRequests] = useState<AdmissionRequest[]>([]);
  const [admPageIndex, setAdmPageIndex] = useState(0);
  const [admPageSize, setAdmPageSize] = useState(10);
  const [admTotalRows, setAdmTotalRows] = useState(0);
  const [admSearchInput, setAdmSearchInput] = useState("");
  const [admSearchQuery, setAdmSearchQuery] = useState("");
  const [pendingAdmissionCount, setPendingAdmissionCount] = useState(0);
  const [journeyDialogOpen, setJourneyDialogOpen] = useState(false);
  const [journeyRegistration, setJourneyRegistration] = useState<Registration | null>(null);
  const [journeyLoading, setJourneyLoading] = useState(false);
  const [journeyDetailsLoaded, setJourneyDetailsLoaded] = useState(false);
  const [journeyVisitDetails, setJourneyVisitDetails] = useState<Map<number, Visit>>(new Map());
  const [journeyNodeLimit, setJourneyNodeLimit] = useState(8);
  const [journeyExpandedNodes, setJourneyExpandedNodes] = useState<Set<string>>(new Set());

  // SPRI & SEP state
  const [spriMap, setSpriMap] = useState<Map<number, { no_spri: string; is_bpjs: boolean }>>(new Map());
  const [sepRanapMap, setSepRanapMap] = useState<Map<number, string>>(new Map());
  const [spriSheetReg, setSpriSheetReg] = useState<Registration | null>(null);
  const [sepOutpatientSheetReg, setSepOutpatientSheetReg] = useState<Registration | null>(null);
  const [sepOutpatientPatient, setSepOutpatientPatient] = useState<Patient | null>(null);
  const [sepRanapSheetReg, setSepRanapSheetReg] = useState<Registration | null>(null);
  const [spriPatient, setSpriPatient] = useState<Patient | null>(null);
  const [sepRanapPatient, setSepRanapPatient] = useState<Patient | null>(null);
  const [bpjsAssignTarget, setBpjsAssignTarget] = useState<"sep-initial" | "spri" | "sep-ranap" | null>(null);
  const [bpjsAssignNumber, setBpjsAssignNumber] = useState("");
  const [bpjsAssignSaving, setBpjsAssignSaving] = useState(false);
  const [spriDetailData, setSpriDetailData] = useState<SPRILocal | null>(null);
  const [spriDetailOpen, setSpriDetailOpen] = useState(false);
  const [spriIsEditing, setSpriIsEditing] = useState(false);
  const [spriUpdating, setSpriUpdating] = useState(false);
  const [spriDeleting, setSpriDeleting] = useState(false);
  const [spriPrinting, setSpriPrinting] = useState(false);
  const [spriDeleteDialogOpen, setSpriDeleteDialogOpen] = useState(false);
  const [spriEditForm, setSpriEditForm] = useState({
    tgl_rencana_kontrol: "",
    kode_poli: "",
    nama_poli: "",
    kode_dokter: "",
    nama_dokter: "",
  });
  const [sepDetailData, setSepDetailData] = useState<SEPLocal | null>(null);
  const [sepDetailOpen, setSepDetailOpen] = useState(false);
  const [sepDetailRegId, setSepDetailRegId] = useState<number | null>(null);

  // Current tab definition
  const currentTab = REG_TABS.find((t) => t.key === activeTab) ?? REG_TABS[0];
  const isAdmissionRequestTab = currentTab.mode === "admission_requests";

  useEffect(() => {
    const nextTab = normalizeRegTabKey(searchParams.get("tab") || sessionStorage.getItem("reg_tab"));
    const nextRoom = searchParams.get("room") || sessionStorage.getItem("reg_room") || "";
    const nextStatus = normalizeRegistrationStatus(searchParams.get("status") || sessionStorage.getItem("reg_status"));
    const nextAdmissionStatus = normalizeAdmissionStatus(searchParams.get("admissionStatus") || sessionStorage.getItem("reg_admission_status"));
    const nextDate = searchParams.get("date") || sessionStorage.getItem("reg_date") || "";

    setActiveTab((prev) => (prev === nextTab ? prev : nextTab));
    setSelectedRoom((prev) => (prev === nextRoom ? prev : nextRoom));
    setSelectedStatus((prev) => (prev === nextStatus ? prev : nextStatus));
    setSelectedAdmissionStatus((prev) => (prev === nextAdmissionStatus ? prev : nextAdmissionStatus));
    setSelectedDate((prev) => (prev === nextDate ? prev : nextDate));
  }, [searchParams]);

  useEffect(() => {
    const nextParams = new URLSearchParams(searchParams);

    if (activeTab !== REG_TAB_ALL) nextParams.set("tab", activeTab);
    else nextParams.delete("tab");

    if (selectedRoom) nextParams.set("room", selectedRoom);
    else nextParams.delete("room");

    if (selectedStatus !== "all") nextParams.set("status", selectedStatus);
    else nextParams.delete("status");

    if (selectedAdmissionStatus !== "all") nextParams.set("admissionStatus", selectedAdmissionStatus);
    else nextParams.delete("admissionStatus");

    if (selectedDate) nextParams.set("date", selectedDate);
    else nextParams.delete("date");

    if (nextParams.toString() !== searchParams.toString()) {
      setSearchParams(nextParams, { replace: true });
    }

    sessionStorage.setItem("reg_tab", activeTab);
    sessionStorage.setItem("reg_room", selectedRoom);
    sessionStorage.setItem("reg_status", selectedStatus);
    sessionStorage.setItem("reg_admission_status", selectedAdmissionStatus);
    sessionStorage.setItem("reg_date", selectedDate);
  }, [activeTab, searchParams, selectedAdmissionStatus, selectedDate, selectedRoom, selectedStatus, setSearchParams]);

  useEffect(() => {
    if (!filterDialogOpen) {
      setRoomPopoverOpen(false);
      return;
    }

    setDraftSelectedDate(selectedDate);
    setDraftSelectedRoom(selectedRoom);
    setDraftSelectedStatus(selectedStatus);
    setDraftSelectedAdmissionStatus(selectedAdmissionStatus);
  }, [filterDialogOpen, selectedDate, selectedRoom, selectedStatus, selectedAdmissionStatus]);

  const handleTabChange = (tabKey: string) => {
    setActiveTab(tabKey);
    setSelectedRoom("");
    setRegPageIndex(0);
    setRoomPopoverOpen(false);
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setRegSearchQuery(regSearchInput.trim());
    }, 300);
    return () => window.clearTimeout(timer);
  }, [regSearchInput]);

  useEffect(() => {
    setRegPageIndex(0);
  }, [activeTab, selectedRoom, selectedStatus, selectedDate, regSearchQuery]);

  // Rooms filtered to match current tab's service types
  const tabRoomOptions = useMemo(() => {
    if (currentTab.serviceTypes.length === 0) return rooms;
    return rooms.filter((r) =>
      currentTab.serviceTypes.some((st) => {
        const serviceType = r.service_type?.toLowerCase();
        const roomType = r.room_type?.toLowerCase();
        return serviceType === st || roomType === st;
      })
    );
  }, [rooms, currentTab]);

  // Badge counts: active (registered, in_queue, in_progress) per tab
  const tabBadgeCounts = useMemo<Record<string, number>>(() => {
    return {
      ...tabCounts,
      admission_requests: pendingAdmissionCount,
    };
  }, [tabCounts, pendingAdmissionCount]);


  useEffect(() => {
    try {
      [
        "reg_filter_tab",
        "reg_tab_rooms",
        "dt_search_registrations",
        "dt_page_registrations",
        "dt_size_registrations",
        "dt_search_admission-requests-in-registrations",
        "dt_page_admission-requests-in-registrations",
        "dt_size_admission-requests-in-registrations",
      ].forEach((key) => localStorage.removeItem(key));
    } catch { }
  }, []);

  const applyIndexMeta = useCallback((meta?: {
    tab_counts?: Record<string, number>;
    scheduled_today_count?: number;
    pending_admission_count?: number;
  }) => {
    if (!meta) return;
    if (meta.tab_counts) {
      setTabCounts(meta.tab_counts);
    }
    if (typeof meta.scheduled_today_count === "number") {
      setScheduledTodayCount(meta.scheduled_today_count);
    }
    if (typeof meta.pending_admission_count === "number") {
      setPendingAdmissionCount(meta.pending_admission_count);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setAdmSearchQuery(admSearchInput.trim());
    }, 300);
    return () => window.clearTimeout(timer);
  }, [admSearchInput]);

  useEffect(() => {
    setAdmPageIndex(0);
  }, [selectedAdmissionStatus, admSearchQuery]);

  const loadAdmissionRequests = useCallback(async (isPolling = false) => {
    if (!isPolling) setLoading(true);
    try {
      const response = await admissionRequestApi.getAll({
        status: selectedAdmissionStatus === "all" ? undefined : selectedAdmissionStatus,
        page: admPageIndex + 1,
        limit: admPageSize,
        search: admSearchQuery || undefined,
      });
      const list = response.data.data || [];
      setAdmissionRequests(list);
      setAdmTotalRows(response.data.meta?.total ?? list.length);
    } catch {
      setAdmissionRequests([]);
      setAdmTotalRows(0);
    } finally {
      if (!isPolling) setLoading(false);
    }
  }, [admPageIndex, admPageSize, admSearchQuery, selectedAdmissionStatus]);

  const loadSummaryOnly = useCallback(async () => {
    try {
      const params: Parameters<typeof registrationApi.getAll>[0] = {
        limit: 1,
        include_index_summary: true,
      };
      if (selectedDate) {
        params.date = selectedDate;
      }
      const response = await registrationApi.getAll(params);
      applyIndexMeta(response.data.meta);
    } catch {
      // Silently fail
    }
  }, [selectedDate, applyIndexMeta]);

  const loadData = useCallback(async (isPolling = false) => {
    if (!isPolling) setLoading(true);
    try {
      const params: Parameters<typeof registrationApi.getAll>[0] = {
        page: regPageIndex + 1,
        limit: regPageSize,
        include_index_summary: true,
      };

      // Only add date filter if date is selected
      if (selectedDate) {
        params.date = selectedDate;
      }

      // Filter by tab directly in SQL
      if (activeTab !== REG_TAB_ALL) {
        params.tab = activeTab;
      }

      if (selectedRoom)
        params.destination_room_id = parseInt(selectedRoom);
      if (selectedStatus !== "all") params.status = selectedStatus;
      if (regSearchQuery) params.search = regSearchQuery;

      const response = await registrationApi.getAll(params);
      applyIndexMeta(response.data.meta);
      const registrationsData = response.data.data || [];
      setRegTotalRows(response.data.meta?.total ?? registrationsData.length);

      const nextMjknMap = new Map<number, BPJSQueue>();
      const nextSpriMap = new Map<number, { no_spri: string; is_bpjs: boolean }>();
      const nextSepRanapMap = new Map<number, string>();
      for (const reg of registrationsData) {
        const regId = reg.ID || reg.id || 0;
        if (!regId) continue;
        if (reg.bpjs_queue && (reg.bpjs_queue.is_mjkn || reg.registration_source === "mjkn")) {
          nextMjknMap.set(regId, reg.bpjs_queue as BPJSQueue);
        }
        if (reg.spri_number) {
          nextSpriMap.set(regId, {
            no_spri: reg.spri_number,
            is_bpjs: Boolean(reg.spri_is_bpjs),
          });
        }
        if (reg.sep_ranap_number) {
          nextSepRanapMap.set(regId, reg.sep_ranap_number);
        }
      }

      setMjknQueueMap(nextMjknMap);
      setSpriMap(nextSpriMap);
      setSepRanapMap(nextSepRanapMap);
      setRegistrations(registrationsData);
    } catch {
      toast({
        variant: "destructive",
        title: "Error!",
        description: "Gagal memuat data pendaftaran.",
      });
    } finally {
      if (!isPolling) setLoading(false);
    }
  }, [regPageIndex, regPageSize, selectedRoom, selectedStatus, selectedDate, activeTab, regSearchQuery, applyIndexMeta, toast]);

  const executeMjknCheckin = async (queueId: number) => {
    setActivatingCheckin(queueId);
    try {
      await bpjsApi.activateQueueCheckin(queueId);
      toast({
        title: "Berhasil!",
        description: "Check-in MJKN berhasil diaktifkan",
      });
      loadData(true);
    } catch (error: any) {
      const errorMessage = error.response?.data?.error || error.message || "Gagal mengaktifkan check-in";
      toast({
        variant: "destructive",
        title: "Error!",
        description: errorMessage,
      });
    } finally {
      setActivatingCheckin(null);
    }
  };

  const handleActivateCheckin = (_reg: Registration, queueId: number) => {
    executeMjknCheckin(queueId);
  };

  const executeWebCheckin = async (regId: number) => {
    setActivatingCheckin(regId);
    try {
      await registrationApi.checkIn(regId);
      toast({
        title: "Berhasil!",
        description: "Check-in kunjungan berhasil",
      });
      loadData(true);
    } catch (error: any) {
      const errorMessage = error.response?.data?.error || error.message || "Gagal melakukan check-in";
      toast({
        variant: "destructive",
        title: "Error!",
        description: errorMessage,
      });
    } finally {
      setActivatingCheckin(null);
    }
  };

  const handleCheckInScheduled = (reg: Registration) => {
    const regId = reg.id || reg.ID || 0;
    executeWebCheckin(regId);
  };

  const handleCancelMjkn = async () => {
    if (!cancelMjknId) return;
    try {
      await bpjsApi.cancelQueue(cancelMjknId);
      toast({
        title: "Antrian MJKN Dibatalkan",
        description: "Antrian MJKN berhasil dibatalkan.",
      });
      loadData(true);
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error",
        description:
          error.response?.data?.error || "Gagal membatalkan antrian MJKN.",
      });
    } finally {
      setCancelMjknId(null);
    }
  };

  const loadRooms = useCallback(async () => {
    try {
      const response = await api.get("/rooms", {
        params: { limit: 100, lite: true },
      });
      // Include all service types except depo farmasi
      const filteredRooms = (response.data.data || []).filter(
        (room: Room) =>
          room.service_type &&
          [
            "rawat_jalan",
            "gawat_darurat",
            "penunjang_medis",
            "farmasi",
            "rawat_inap",
          ].includes(room.service_type) &&
          room.room_type !== "depo_farmasi"
      );
      setRooms(filteredRooms);
    } catch (error) {
      console.error("Failed to load rooms:", error);
    }
  }, []);

  useEffect(() => {
    setPageTitle("Pendaftaran");
    loadRooms();
  }, [loadRooms]);

  useEffect(() => {
    if (!isAdmissionRequestTab) {
      loadData();
    } else {
      loadAdmissionRequests();
      loadSummaryOnly();
    }

    const interval = setInterval(() => {
      if (!isAdmissionRequestTab) {
        loadData(true);
      } else {
        loadAdmissionRequests(true);
        loadSummaryOnly();
      }
    }, 60000);

    return () => clearInterval(interval);
  }, [
    loadData,
    isAdmissionRequestTab,
    loadAdmissionRequests,
    loadSummaryOnly,
  ]);

  const handleOpenSPRI = async (reg: Registration) => {
    // Load patient — that's all we need, activeSEP is optional now
    try {
      const patRes = await patientsApi.getById(reg.patient_id);
      setSpriPatient(patRes.data);
    } catch {
      toast({ variant: "destructive", title: "Error", description: "Gagal memuat data pasien" });
      reopenBpjsDocModalIfNeeded();
      return;
    }
    setSpriSheetReg(reg);
  };

  const handleOpenSEPOutpatient = async (reg: Registration) => {
    try {
      const patRes = await patientsApi.getById(reg.patient_id);
      setSepOutpatientPatient(patRes.data);
    } catch {
      toast({ variant: "destructive", title: "Error", description: "Gagal memuat data pasien" });
      reopenBpjsDocModalIfNeeded();
      return;
    }
    setSepOutpatientSheetReg(reg);
  };

  const handleOpenSEPRanap = async (reg: Registration) => {
    try {
      const patRes = await patientsApi.getById(reg.patient_id);
      setSepRanapPatient(patRes.data);
    } catch {
      toast({ variant: "destructive", title: "Error", description: "Gagal memuat data pasien" });
      reopenBpjsDocModalIfNeeded();
      return;
    }
    setSepRanapSheetReg(reg);
  };

  const handleAssignBPJSDoc = async (
    reg: Registration,
    target: "sep-initial" | "spri" | "sep-ranap"
  ) => {
    const docNo = bpjsAssignNumber.trim();
    if (!docNo) {
      toast({
        variant: "destructive",
        title: "Nomor Wajib Diisi",
        description: target === "spri" ? "Masukkan nomor SPRI terlebih dahulu." : "Masukkan nomor SEP terlebih dahulu.",
      });
      return;
    }

    const regId = reg.ID || reg.id || 0;
    const initialVisit = reg.visits?.find(
      (v) => v.visit_type !== "inpatient" && v.status !== "cancelled"
    );
    const inpatientVisit = reg.visits?.find(
      (v) => v.visit_type === "inpatient" && v.status !== "cancelled"
    );
    const initialVisitId = initialVisit?.id || initialVisit?.ID || undefined;
    const inpatientVisitId = inpatientVisit?.id || inpatientVisit?.ID || undefined;
    const bpjsNo = reg.bpjs_number || reg.patient?.no_bpjs || "";
    const patientName = reg.patient?.nama_lengkap || reg.patient?.name || "";

    setBpjsAssignSaving(true);
    try {
      if (target === "spri") {
        await vclaimApi.importSPRI({
          no_spri: docNo,
          no_kartu: bpjsNo,
          nama: patientName,
          patient_id: reg.patient_id,
          registration_id: regId,
          visit_id: initialVisitId,
        });
        setSpriMap((prev) => new Map(prev).set(regId, { no_spri: docNo, is_bpjs: true }));
        toast({
          title: "SPRI Berhasil Di-assign",
          description: `Nomor SPRI ${docNo} berhasil dihubungkan ke pendaftaran ini.`,
        });
      } else {
        const jnsPelayanan = target === "sep-ranap" ? "1" : "2";
        let vclaimDetail: any = null;
        try {
          const res = await vclaimApi.getSEP(docNo);
          vclaimDetail = res.data?.data || null;
        } catch {
          // Tetap lanjutkan import lokal meskipun lookup VClaim gagal
        }

        await vclaimApi.importSEP({
          no_sep: docNo,
          no_kartu: vclaimDetail?.peserta?.noKartu || bpjsNo,
          nama_pasien: vclaimDetail?.peserta?.nama || patientName,
          tgl_sep: vclaimDetail?.tglSep || new Date().toISOString().split("T")[0],
          jns_pelayanan: jnsPelayanan,
          kls_rawat_hak: vclaimDetail?.klsRawat?.klsRawatHak || "",
          no_mr: vclaimDetail?.peserta?.noMr || reg.patient?.no_rm || "",
          no_rujukan: vclaimDetail?.noRujukan || "",
          nama_poli: vclaimDetail?.poli || "",
          nama_dpjp: vclaimDetail?.dpjp?.nmDPJP || "",
          kode_dpjp: vclaimDetail?.dpjp?.kdDPJP || "",
          nama_diagnosa: vclaimDetail?.diagnosa || "",
          catatan: vclaimDetail?.catatan || "",
          patient_id: reg.patient_id,
          registration_id: regId,
          visit_id: target === "sep-ranap" ? inpatientVisitId : initialVisitId,
        });

        if (target === "sep-ranap") {
          setSepRanapMap((prev) => new Map(prev).set(regId, docNo));
        } else {
          setBpjsDocModalReg((prev) => (prev ? { ...prev, sep_number: docNo } : prev));
        }
        toast({
          title: target === "sep-ranap" ? "SEP Rawat Inap Di-assign" : "SEP Berhasil Di-assign",
          description: `Nomor SEP ${docNo} berhasil dihubungkan ke pendaftaran ini.`,
        });
      }

      setBpjsAssignTarget(null);
      setBpjsAssignNumber("");
      loadData(true);
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Gagal Assign Dokumen",
        description: error.response?.data?.error || "Tidak dapat menyimpan nomor dokumen BPJS.",
      });
    } finally {
      setBpjsAssignSaving(false);
    }
  };

  const handleViewSPRI = async (reg: Registration) => {
    const regId = reg.ID || reg.id || 0;
    if (!regId) return;
    try {
      const res = await vclaimApi.getSPRIByRegistration(regId);
      if (!res.data?.data) {
        toast({ variant: "destructive", title: "Error", description: "Detail SPRI tidak ditemukan" });
        reopenBpjsDocModalIfNeeded();
        return;
      }
      setSpriDetailData(res.data.data);
      setSpriDetailOpen(true);
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.response?.data?.error || "Gagal memuat detail SPRI",
      });
      reopenBpjsDocModalIfNeeded();
    }
  };

  const handleViewSEPRanap = async (reg: Registration) => {
    const regId = reg.ID || reg.id || 0;
    if (!regId) return;
    try {
      let sepData: SEPLocal | null = null;
      const inpatientVisitId = reg.visits?.find((v) => v.visit_type === "inpatient" && v.status !== "cancelled")?.id
        || reg.visits?.find((v) => v.visit_type === "inpatient" && v.status !== "cancelled")?.ID;

      if (inpatientVisitId) {
        try {
          const byVisit = await vclaimApi.getSEPByVisit(inpatientVisitId);
          if (byVisit.data?.data?.jns_pelayanan === "1") {
            sepData = byVisit.data.data;
          }
        } catch {
          // fallback below
        }
      }

      if (!sepData) {
        try {
          const byReg = await vclaimApi.getSEPByRegistration(regId);
          if (byReg.data?.data?.jns_pelayanan === "1") {
            sepData = byReg.data.data;
          }
        } catch {
          // fallback below
        }
      }

      if (!sepData) {
        const list = await vclaimApi.getSEPList({ registration_id: regId, status: "active" });
        sepData = (list.data?.data || []).find((item) => item.jns_pelayanan === "1") || null;
      }

      if (!sepData) {
        toast({ variant: "destructive", title: "Error", description: "Detail SEP tidak ditemukan" });
        reopenBpjsDocModalIfNeeded();
        return;
      }

      setSepDetailData(sepData);
      setSepDetailRegId(regId);
      setSepDetailOpen(true);
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.response?.data?.error || "Gagal memuat detail SEP",
      });
      reopenBpjsDocModalIfNeeded();
    }
  };

  const handleViewSEPOutpatient = async (reg: Registration) => {
    const regId = reg.ID || reg.id || 0;
    if (!regId) return;
    try {
      let sepData: SEPLocal | null = null;

      if (reg.sep_number) {
        try {
          const list = await vclaimApi.getSEPList({ no_sep: reg.sep_number, limit: 1 });
          if (list.data?.data?.length > 0) {
            sepData = list.data.data[0];
          }
        } catch {
          // fallback
        }
      }

      if (!sepData) {
        try {
          const byReg = await vclaimApi.getSEPByRegistration(regId);
          if (byReg.data?.data?.jns_pelayanan === "2") {
            sepData = byReg.data.data;
          }
        } catch {
          // fallback below
        }
      }

      if (!sepData) {
        const list = await vclaimApi.getSEPList({ registration_id: regId, status: "active" });
        sepData = (list.data?.data || []).find((item) => item.jns_pelayanan === "2") || null;
      }

      if (!sepData) {
        toast({ variant: "destructive", title: "Error", description: "Detail SEP Rawat Jalan tidak ditemukan" });
        reopenBpjsDocModalIfNeeded();
        return;
      }

      setSepDetailData(sepData);
      setSepDetailRegId(regId);
      setSepDetailOpen(true);
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.response?.data?.error || "Gagal memuat detail SEP",
      });
      reopenBpjsDocModalIfNeeded();
    }
  };

  useEffect(() => {
    if (!spriDetailOpen || !spriDetailData) {
      setSpriIsEditing(false);
      return;
    }
    setSpriIsEditing(false);
    setSpriEditForm({
      tgl_rencana_kontrol: spriDetailData.tgl_rencana_kontrol || "",
      kode_poli: spriDetailData.kode_poli || "",
      nama_poli: spriDetailData.nama_poli || "",
      kode_dokter: spriDetailData.kode_dokter || "",
      nama_dokter: spriDetailData.nama_dokter || "",
    });
  }, [spriDetailOpen, spriDetailData]);

  const handlePrintSPRI = async () => {
    if (!spriDetailData?.id) return;
    setSpriPrinting(true);
    try {
      await printApi.spri(spriDetailData.id);
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.response?.data?.error || "Gagal mencetak SPRI",
      });
    } finally {
      setSpriPrinting(false);
    }
  };

  const handleUpdateSPRI = async () => {
    if (!spriDetailData?.no_spri) return;
    if (!spriEditForm.tgl_rencana_kontrol || !spriEditForm.kode_poli || !spriEditForm.kode_dokter) {
      toast({
        variant: "destructive",
        title: "Field belum lengkap",
        description: "Tanggal, poli, dan dokter wajib diisi.",
      });
      return;
    }

    setSpriUpdating(true);
    try {
      await vclaimApi.updateSPRI(spriDetailData.no_spri, {
        tgl_rencana_kontrol: spriEditForm.tgl_rencana_kontrol,
        poli_kontrol: spriEditForm.kode_poli,
        nama_poli: spriEditForm.nama_poli || spriEditForm.kode_poli,
        kode_dokter: spriEditForm.kode_dokter,
        nama_dokter: spriEditForm.nama_dokter || spriEditForm.kode_dokter,
      });

      let refreshedData: SPRILocal | null = null;
      if ((spriDetailData.registration_id || 0) > 0) {
        try {
          const refreshed = await vclaimApi.getSPRIByRegistration(spriDetailData.registration_id || 0);
          refreshedData = refreshed.data?.data || null;
        } catch {
          // fallback below
        }
      }
      if (!refreshedData && (spriDetailData.visit_id || 0) > 0) {
        try {
          const refreshed = await vclaimApi.getSPRIByVisit(spriDetailData.visit_id || 0);
          refreshedData = refreshed.data?.data || null;
        } catch {
          // fallback below
        }
      }
      setSpriDetailData(
        refreshedData || {
          ...spriDetailData,
          tgl_rencana_kontrol: spriEditForm.tgl_rencana_kontrol,
          kode_poli: spriEditForm.kode_poli,
          nama_poli: spriEditForm.nama_poli || spriEditForm.kode_poli,
          kode_dokter: spriEditForm.kode_dokter,
          nama_dokter: spriEditForm.nama_dokter || spriEditForm.kode_dokter,
        },
      );
      setSpriIsEditing(false);
      toast({
        title: "Berhasil",
        description: "SPRI berhasil diupdate.",
      });
      loadData(true);
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.response?.data?.error || "Gagal mengupdate SPRI",
      });
    } finally {
      setSpriUpdating(false);
    }
  };

  const handleDeleteSPRI = async () => {
    if (!spriDetailData?.no_spri) return;
    setSpriDeleting(true);
    try {
      await vclaimApi.deleteSPRI(spriDetailData.no_spri);
      const regId = spriDetailData.registration_id || 0;
      if (regId) {
        setSpriMap((prev) => {
          const next = new Map(prev);
          next.delete(regId);
          return next;
        });
      }
      setSpriDeleteDialogOpen(false);
      setSpriDetailOpen(false);
      setSpriDetailData(null);
      setSpriIsEditing(false);
      reopenBpjsDocModalIfNeeded();
      toast({
        title: "Berhasil",
        description: "SPRI berhasil dihapus.",
      });
      loadData(true);
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.response?.data?.error || "Gagal menghapus SPRI",
      });
    } finally {
      setSpriDeleting(false);
    }
  };

  const handleCancel = async () => {
    if (!cancelId) return;
    try {
      await registrationApi.cancel(cancelId);
      toast({
        title: "Pendaftaran Dibatalkan",
        description: "Pendaftaran berhasil dibatalkan.",
      });
      loadData(true);
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error",
        description:
          error.response?.data?.error || "Gagal membatalkan pendaftaran.",
      });
    } finally {
      setCancelId(null);
    }
  };

  const handleView = (id: number) => {
    navigate(`/registrations/show/${id}`);
  };

  const handleOpenJourney = (registration: Registration) => {
    setJourneyLoading(false);
    setJourneyDetailsLoaded(false);
    setJourneyNodeLimit(8);
    setJourneyExpandedNodes(new Set());
    setJourneyVisitDetails(new Map());
    setJourneyRegistration(registration);
    setJourneyDialogOpen(true);
  };

  const toggleJourneyNode = (nodeKey: string) => {
    const shouldExpand = !journeyExpandedNodes.has(nodeKey);
    if (shouldExpand && !journeyDetailsLoaded && !journeyLoading) {
      void loadJourneyDetails();
    }

    setJourneyExpandedNodes((prev) => {
      const next = new Set(prev);
      if (next.has(nodeKey)) next.delete(nodeKey);
      else next.add(nodeKey);
      return next;
    });
  };

  const loadJourneyDetails = useCallback(async () => {
    if (!journeyRegistration || journeyLoading || journeyDetailsLoaded) return;

    const visitIds = (journeyRegistration.visits || [])
      .map((v) => v.ID || v.id)
      .filter((id): id is number => typeof id === "number" && id > 0);

    if (visitIds.length === 0) {
      setJourneyVisitDetails(new Map());
      setJourneyDetailsLoaded(true);
      return;
    }

    setJourneyLoading(true);
    const results = await Promise.allSettled(visitIds.map((visitId) => visitsApi.getById(visitId)));

    const nextMap = new Map<number, Visit>();
    results.forEach((result, index) => {
      const visitId = visitIds[index];
      if (result.status === "fulfilled" && result.value?.data) {
        nextMap.set(visitId, result.value.data);
      }
    });

    setJourneyVisitDetails(nextMap);
    setJourneyDetailsLoaded(true);
    setJourneyLoading(false);
  }, [journeyRegistration, journeyLoading, journeyDetailsLoaded]);

  const getVisitTypeLabel = (visitType?: string) => {
    switch ((visitType || "").toLowerCase()) {
      case "outpatient":
        return "Rawat Jalan";
      case "emergency":
        return "UGD / IGD";
      case "inpatient":
        return "Rawat Inap";
      case "radiology":
        return "Order Radiologi";
      case "lab":
      case "laboratory":
        return "Order Laboratorium";
      case "pharmacy":
        return "Order Farmasi";
      case "consultation":
        return "Konsultasi";
      case "surgery":
        return "Operasi";
      default:
        return visitType || "Kunjungan";
    }
  };

  const getVisitStatusBadge = (status?: string) => {
    const value = (status || "").toLowerCase();
    if (value === "completed" || value === "done") {
      return <Badge className="bg-green-100 text-green-700">Selesai</Badge>;
    }
    if (value === "in_progress" || value === "serving") {
      return <Badge className="bg-blue-100 text-blue-700">Berjalan</Badge>;
    }
    if (value === "cancelled") {
      return <Badge className="bg-red-100 text-red-700">Batal</Badge>;
    }
    if (value === "waiting" || value === "in_queue") {
      return <Badge className="bg-amber-100 text-amber-700">Menunggu</Badge>;
    }
    return <Badge variant="outline">{status || "-"}</Badge>;
  };

  const getDoctorName = (visit?: Partial<Visit>) => {
    const doctor = visit?.doctor as any;
    return doctor?.nama_lengkap || doctor?.nama || doctor?.name || "-";
  };

  const handlePrintQueueTicket = async (registration: Registration) => {
    if (!registration.visit?.room_queue) {
      toast({
        title: "Error",
        description: "Nomor antrian tidak tersedia",
        variant: "destructive",
      });
      return;
    }

    const regId = registration.ID || registration.id || 0;
    setPrintingType({ regId, type: 'queue' });
    try {
      const url = await printApi.queueTicket(registration.visit.room_queue.id);
      window.open(url, "_blank");
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.response?.data?.error || "Gagal mencetak tiket antrian",
        variant: "destructive",
      });
    } finally {
      setPrintingType(null);
    }
  };

  const handlePrintPatientLabel = async (registration: Registration) => {
    if (!registration.patient?.id) {
      toast({
        title: "Error",
        description: "Data pasien tidak tersedia",
        variant: "destructive",
      });
      return;
    }

    const regId = registration.ID || registration.id || 0;
    setPrintingType({ regId, type: 'label' });
    try {
      const url = await printApi.patientLabel(registration.patient.id, 4);
      window.open(url, "_blank");
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.response?.data?.error || "Gagal mencetak label pasien",
        variant: "destructive",
      });
    } finally {
      setPrintingType(null);
    }
  };

  const columns = createRegistrationColumns({
    onView: handleView,
    onViewJourney: handleOpenJourney,
    onPrintQueueTicket: handlePrintQueueTicket,
    onPrintPatientLabel: handlePrintPatientLabel,
    onCancel: setCancelId,
    onCancelMjkn: setCancelMjknId,
    onActivateMjkn: handleActivateCheckin,
    onEditPayment: (reg: Registration) => setEditPaymentReg(reg),
    onOpenBPJSDocs: (reg: Registration) => setBpjsDocModalReg(reg),
    onCheckInScheduled: handleCheckInScheduled,
    hasViewPermission: hasPermission("registrations.view"),
    hasDeletePermission: hasPermission("registrations.delete"),
    printingType,
    mjknQueueMap,
    activatingCheckin,
    spriMap,
    sepRanapMap,
  });

  const getSpriStatusBadge = (status?: string) => {
    const normalized = (status || "").toLowerCase();
    if (normalized === "active") {
      return <Badge className="bg-green-100 text-green-700 border-green-300">Aktif</Badge>;
    }
    if (normalized === "used") {
      return <Badge className="bg-blue-100 text-blue-700 border-blue-300">Terpakai</Badge>;
    }
    if (normalized === "cancelled") {
      return <Badge variant="destructive">Dibatalkan</Badge>;
    }
    return <Badge variant="outline">{status || "-"}</Badge>;
  };

  const getAdmissionStatusBadge = (status: string) => {
    switch (status) {
      case "pending":
        return <Badge variant="outline" className="bg-yellow-50 text-yellow-700 border-yellow-300"><Clock className="h-3 w-3 mr-1" /> Menunggu</Badge>;
      case "approved":
        return <Badge variant="outline" className="bg-green-50 text-green-700 border-green-300">Disetujui</Badge>;
      case "rejected":
        return <Badge variant="outline" className="bg-red-50 text-red-700 border-red-300"><XCircle className="h-3 w-3 mr-1" /> Ditolak</Badge>;
      case "cancelled":
        return <Badge variant="outline" className="bg-gray-50 text-gray-700 border-gray-300">Dibatalkan</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const admissionColumns: ColumnDef<AdmissionRequest>[] = [
    {
      accessorKey: "request_number",
      header: () => <div className="w-[185px]">No. Request</div>,
      cell: ({ row }) => {
        const req = row.original;
        const dateStr = req.requested_at
          ? format(new Date(req.requested_at), "dd MMM yyyy HH:mm", { locale: idLocale })
          : "-";
        const typeLabel = req.admission_type
          ? req.admission_type.charAt(0).toUpperCase() + req.admission_type.slice(1)
          : "-";
        return (
          <div className="min-w-0 space-y-0.5">
            <div className="font-mono text-xs font-semibold text-foreground whitespace-nowrap">
              {req.request_number}
            </div>
            <div className="text-[11px] text-muted-foreground flex items-center gap-1.5 flex-wrap">
              <span className="whitespace-nowrap">{dateStr}</span>
              <span>•</span>
              <span className="capitalize whitespace-nowrap">{typeLabel}</span>
              {req.priority && req.priority !== "normal" && (
                <Badge
                  variant="outline"
                  className={cn(
                    "rounded-none h-4 px-1 text-[9px] uppercase leading-none",
                    req.priority === "emergency"
                      ? "bg-red-50 text-red-700 border-red-200"
                      : "bg-amber-50 text-amber-800 border-amber-200"
                  )}
                >
                  {req.priority === "emergency" ? "Darurat" : "Mendesak"}
                </Badge>
              )}
            </div>
          </div>
        );
      },
    },
    {
      id: "patient",
      header: () => <div className="w-[240px]">Pasien</div>,
      cell: ({ row }) => {
        const req = row.original;
        const patient = req.patient || req.registration?.patient || req.source_visit?.registration?.patient;
        const paymentMethod = req.registration?.payment_method || "cash";
        const paymentLabel =
          paymentMethod === "bpjs" ? "BPJS" : paymentMethod === "insurance" ? "Asuransi" : "Tunai";
        const paymentBadgeClass =
          paymentMethod === "bpjs"
            ? "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300"
            : paymentMethod === "insurance"
              ? "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300"
              : "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300";

        return (
          <div className="min-w-0 max-w-[260px] space-y-0.5">
            <Link
              to={`/patient-search/${patient?.id}`}
              className="font-medium text-xs leading-snug hover:underline hover:text-primary block truncate"
            >
              {patient?.name || patient?.nama_lengkap || "N/A"}
            </Link>
            <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <span className="font-mono">{patient?.medical_record_number || patient?.no_rm || "-"}</span>
              <Badge
                variant="outline"
                className={cn(paymentBadgeClass, "rounded-none h-4 px-1.5 text-[10px] py-0 leading-none font-medium")}
              >
                {paymentLabel}
              </Badge>
            </div>
          </div>
        );
      },
    },
    {
      accessorKey: "source_visit",
      header: () => <div className="w-[200px]">Asal Unit &amp; Dokter</div>,
      cell: ({ row }) => {
        const req = row.original;
        const visit = req.source_visit;
        const unitName =
          visit?.room?.name || req.registration?.destination_room?.name || "-";
        const visitIdLink = visit?.id || req.source_visit_id;
        const doctorName =
          (req.doctor as any)?.nama_lengkap ||
          (req.doctor as any)?.name ||
          (visit as any)?.doctor?.nama_lengkap ||
          req.requested_by?.name ||
          req.requested_by?.username ||
          "-";

        return (
          <div className="min-w-0 max-w-[220px] space-y-0.5">
            {visitIdLink ? (
              <Link
                to={`/visits/${visitIdLink}`}
                className="text-xs font-medium text-foreground hover:underline hover:text-primary inline-flex items-center gap-1 max-w-full"
              >
                <span className="truncate">{unitName}</span>
                <ExternalLink className="h-3 w-3 shrink-0" />
              </Link>
            ) : (
              <div className="text-xs font-medium text-foreground truncate">{unitName}</div>
            )}
            <div className="text-[11px] text-muted-foreground truncate" title={doctorName}>
              {doctorName}
            </div>
          </div>
        );
      },
    },
    {
      id: "target_room_bed",
      header: () => <div className="w-[230px]">Kamar / Bed &amp; Alasan</div>,
      cell: ({ row }) => {
        const req = row.original;
        const approvedRoom = req.approved_room?.name;
        const approvedBed = req.approved_bed?.bed_number;
        const approvedUnit = (req.approved_bed as any)?.room_unit?.name;
        const suggestedRoom = req.suggested_bed?.room_unit?.room?.name;
        const suggestedUnit = req.suggested_bed?.room_unit?.name;
        const suggestedBed = req.suggested_bed?.bed_number;

        let bedSummary = "";
        let isSuggested = false;
        if (approvedRoom) {
          bedSummary = [approvedRoom, approvedUnit, approvedBed ? `Bed ${approvedBed}` : ""]
            .filter(Boolean)
            .join(" • ");
        } else if (suggestedRoom || suggestedBed) {
          isSuggested = true;
          bedSummary = [suggestedRoom, suggestedUnit, suggestedBed ? `Bed ${suggestedBed}` : ""]
            .filter(Boolean)
            .join(" • ");
        } else if (req.preferred_class) {
          isSuggested = true;
          bedSummary = `Kelas: ${req.preferred_class.replace(/_/g, " ")}`;
        }

        const reason = req.admission_reason || req.diagnosis || "";

        return (
          <div className="min-w-0 max-w-[250px] space-y-0.5">
            {bedSummary ? (
              <div className="text-xs font-medium text-foreground truncate" title={bedSummary}>
                {isSuggested && (
                  <span className="text-[10px] font-normal text-muted-foreground mr-1">Saran:</span>
                )}
                {bedSummary}
              </div>
            ) : (
              <div className="text-xs text-muted-foreground">Belum dipilih</div>
            )}
            <div className="text-[11px] text-muted-foreground truncate" title={reason || undefined}>
              {reason || "-"}
            </div>
          </div>
        );
      },
    },
    {
      accessorKey: "status",
      header: () => <div className="w-[115px]">Status</div>,
      cell: ({ row }) => getAdmissionStatusBadge(row.original.status),
    },
    {
      id: "actions",
      header: () => <div className="w-[88px] text-right">Aksi</div>,
      cell: ({ row }) => {
        const request = row.original;
        if (request.status === "pending") {
          return (
            <div className="flex items-center justify-end gap-1">
              <SimpleTooltip content="Proses Permintaan Rawat Inap">
                <Button
                  variant="outline"
                  size="icon"
                  className="h-7 w-7 rounded-[5px] border-[var(--wa)]/35 text-[var(--wa)] hover:bg-[var(--wa-tint)] hover:text-[var(--wa)]"
                  asChild
                >
                  <Link to={`/admisi/${request.id}`}>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              </SimpleTooltip>
            </div>
          );
        }
        return (
          <div className="flex items-center justify-end gap-1">
            {request.inpatient_visit_id ? (
              <SimpleTooltip content="Lihat Kunjungan Rawat Inap">
                <Button
                  variant="outline"
                  size="icon"
                  className="h-7 w-7 rounded-[5px]"
                  asChild
                >
                  <Link to={`/visits/${request.inpatient_visit_id}`}>
                    <Eye className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              </SimpleTooltip>
            ) : (
              <SimpleTooltip content="Lihat Detail Permintaan">
                <Button
                  variant="outline"
                  size="icon"
                  className="h-7 w-7 rounded-[5px]"
                  asChild
                >
                  <Link to={`/admisi/${request.id}`}>
                    <Eye className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              </SimpleTooltip>
            )}
          </div>
        );
      },
    },
  ];

  const renderRoomFilterSlot = (
    roomValue: string,
    onRoomChange: (roomId: string) => void,
  ) => (
    <div className="flex items-center gap-2">
      <Popover open={roomPopoverOpen} onOpenChange={setRoomPopoverOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            role="combobox"
            className={cn(
              "h-9 w-[220px] justify-between font-normal",
              !roomValue && "text-muted-foreground"
            )}
          >
            <span className="truncate">
              {roomValue
                ? (() => {
                  const r = rooms.find((r) => r.id.toString() === roomValue);
                  return r ? r.name : "Semua Ruangan";
                })()
                : "Semua Ruangan"}
            </span>
            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[260px] p-0" align="start">
          <Command>
            <CommandInput placeholder="Cari ruangan..." />
            <CommandList>
              <CommandEmpty>Ruangan tidak ditemukan.</CommandEmpty>
              <CommandGroup>
                <CommandItem
                  value="Semua Ruangan"
                  onSelect={() => { onRoomChange(""); setRoomPopoverOpen(false); }}
                >
                  <Check className={cn("mr-2 h-4 w-4", !roomValue ? "opacity-100" : "opacity-0")} />
                  Semua Ruangan
                </CommandItem>
                {(tabRoomOptions.length > 0 ? tabRoomOptions : rooms).map((room) => (
                  <CommandItem
                    key={room.id}
                    value={`${room.code} ${room.name}`}
                    onSelect={() => { onRoomChange(room.id.toString()); setRoomPopoverOpen(false); }}
                  >
                    <Check className={cn("mr-2 h-4 w-4", roomValue === room.id.toString() ? "opacity-100" : "opacity-0")} />
                    {room.name}
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>

      {roomValue && (
        <Button
          variant="ghost"
          size="icon"
          className="h-9 w-9 text-muted-foreground hover:text-foreground"
          onClick={() => onRoomChange("")}
        >
          <RefreshCcw className="h-3.5 w-3.5" />
        </Button>
      )}
      {loading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
    </div>
  );

  const hasActiveFilters =
    selectedDate !== "" ||
    selectedRoom !== "" ||
    (!isAdmissionRequestTab && selectedStatus !== "all") ||
    (isAdmissionRequestTab && selectedAdmissionStatus !== "all");

  return (
    <PageShell>
      <PageHeader
        title="Pendaftaran Pasien"
        description="Kelola registrasi pasien dan permintaan rawat inap"
        count={isAdmissionRequestTab ? admissionRequests.length : registrations.length}
        actions={
          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate("/registrations/scheduled")}
              className="relative h-8 text-xs"
            >
              <CalendarClock className="mr-1.5 h-3.5 w-3.5" />
              Jadwal Kontrol
              {scheduledTodayCount > 0 && (
                <Badge className="ml-1.5 h-5 min-w-5 rounded-full bg-blue-500 px-1.5 text-[10px] font-semibold text-white hover:bg-blue-500">
                  {scheduledTodayCount}
                </Badge>
              )}
            </Button>
            {hasPermission("registrations.create") && (
              <>
                <Button
                  variant="outline"
                  onClick={() => setNewbornDrawerOpen(true)}
                  size="sm"
                  className="h-8 text-xs"
                >
                  <Baby className="mr-1.5 h-3.5 w-3.5" />
                  Bayi Baru Lahir
                </Button>
                <Button onClick={() => navigate("/registrations/create")} size="sm" className="h-8 text-xs">
                  <Plus className="mr-1.5 h-3.5 w-3.5" />
                  Tambah Pendaftaran
                </Button>
              </>
            )}
            <Button
              variant={filterDialogOpen ? "secondary" : "outline"}
              size="sm"
              className="h-8 text-xs"
              onClick={() => setFilterDialogOpen(true)}
            >
              <SlidersHorizontal className="mr-1.5 h-3.5 w-3.5" />
              Filter
              {hasActiveFilters && <span className="ml-1.5 h-1.5 w-1.5 rounded-full bg-primary" />}
            </Button>
            <SimpleTooltip content="Muat Ulang Data">
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={() => {
                  if (isAdmissionRequestTab) {
                    loadAdmissionRequests();
                    loadSummaryOnly();
                  } else {
                    loadData();
                  }
                }}
              >
                <RefreshCcw className={cn("h-4 w-4", loading && "animate-spin")} />
              </Button>
            </SimpleTooltip>
          </div>
        }
      />

      <div className="border-b border-[var(--line)] bg-[var(--canvas)] px-4 py-2.5 flex items-center justify-between gap-3">
        <div className="inline-flex min-w-0 max-w-full overflow-x-auto items-center gap-0.5 rounded-[6px] border border-[var(--line)] bg-[var(--rail)] p-0.5">
          {REG_TABS.map((tab) => {
            const isActive = activeTab === tab.key;
            const tabCount = tabBadgeCounts[tab.key] ?? 0;

            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => handleTabChange(tab.key)}
                className={cn(
                  "h-7 flex items-center gap-1.5 rounded-[4px] px-2.5 text-xs transition-colors shrink-0",
                  isActive
                    ? "bg-[var(--canvas)] text-[var(--ink)] font-semibold shadow-[0_1px_2px_rgba(24,23,21,0.06)]"
                    : "text-[var(--ink-2)] font-medium hover:text-[var(--ink)]",
                )}
              >
                <span>{tab.label}</span>
                <span
                  className={cn(
                    "h-4 min-w-4 inline-flex items-center justify-center rounded-[4px] px-1 font-mono text-[10px] font-semibold",
                    isActive
                      ? "bg-[var(--wa-tint)] text-[var(--wa)]"
                      : tabCount > 0
                        ? "bg-[var(--canvas)] text-[var(--ink-2)] border border-[var(--line)]"
                        : "text-[var(--ink-3)]"
                  )}
                >
                  {tabCount}
                </span>
              </button>
            );
          })}
        </div>
        {hasActiveFilters && (
          <div className="text-[11px] font-mono text-[var(--wa)] shrink-0">Filter aktif</div>
        )}
      </div>

      <Dialog open={filterDialogOpen} onOpenChange={setFilterDialogOpen}>
        <DialogContent className="max-w-xl p-0 gap-0 overflow-hidden">
          <DialogHeader className="px-5 py-3.5 border-b border-[var(--line)] bg-[var(--canvas)] space-y-0.5 text-left">
            <DialogTitle className="text-sm font-bold uppercase tracking-tight text-[var(--ink)]">
              Filter Pendaftaran
            </DialogTitle>
            <DialogDescription className="text-[11px] font-mono text-[var(--ink-3)]">
              Fokus pada parameter operasional. Jenis layanan dipilih dari strip tab utama.
            </DialogDescription>
          </DialogHeader>

          <div className="divide-y divide-[var(--line)] bg-[var(--subtle)]">
            <div className="grid gap-3 px-5 py-3.5 sm:grid-cols-[140px_minmax(0,1fr)] sm:items-start">
              <div className="pt-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">Tanggal</p>
              </div>
              <div className="space-y-2">
                <Input
                  type="date"
                  value={draftSelectedDate}
                  onChange={(e) => setDraftSelectedDate(e.target.value)}
                  className="h-8 w-full rounded-[5px] bg-[var(--canvas)] text-xs font-mono"
                />
                <div className="flex flex-wrap gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 rounded-[5px] px-2.5 text-[11px]"
                    onClick={() => setDraftSelectedDate(new Date().toISOString().split("T")[0])}
                  >
                    Hari Ini
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 rounded-[5px] px-2.5 text-[11px] text-[var(--ink-3)]"
                    onClick={() => setDraftSelectedDate("")}
                  >
                    Kosongkan Tanggal
                  </Button>
                </div>
              </div>
            </div>

            {isAdmissionRequestTab ? (
              <div className="grid gap-3 px-5 py-3.5 sm:grid-cols-[140px_minmax(0,1fr)] sm:items-start">
                <div className="pt-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">Status Permintaan</p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {ADMISSION_STATUS_OPTIONS.map((option) => {
                    const isActive = draftSelectedAdmissionStatus === option.value;

                    return (
                      <Button
                        key={option.value}
                        type="button"
                        variant="ghost"
                        size="sm"
                        className={cn(
                          "h-7 rounded-[5px] border px-2.5 text-xs transition-colors",
                          isActive
                            ? "border-[var(--wa)] bg-[var(--wa-tint)] text-[var(--wa)] font-semibold hover:bg-[var(--wa-tint)] hover:text-[var(--wa)]"
                            : "border-[var(--line)] bg-[var(--canvas)] text-[var(--ink-2)] hover:border-[var(--line-strong)] hover:text-[var(--ink)]",
                        )}
                        onClick={() => setDraftSelectedAdmissionStatus(option.value)}
                      >
                        {option.label}
                      </Button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <>
                <div className="grid gap-3 px-5 py-3.5 sm:grid-cols-[140px_minmax(0,1fr)] sm:items-start">
                  <div className="pt-1.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">Ruangan</p>
                  </div>
                  <div className="space-y-1.5">
                    {renderRoomFilterSlot(draftSelectedRoom, setDraftSelectedRoom)}
                    <p className="text-[11px] text-[var(--ink-3)]">Biarkan kosong bila ingin melihat semua ruangan pada layanan ini.</p>
                  </div>
                </div>

                <div className="grid gap-3 px-5 py-3.5 sm:grid-cols-[140px_minmax(0,1fr)] sm:items-start">
                  <div className="pt-1">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">Status</p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {REGISTRATION_STATUS_OPTIONS.map((option) => {
                      const isActive = draftSelectedStatus === option.value;

                      return (
                        <Button
                          key={option.value}
                          type="button"
                          variant="ghost"
                          size="sm"
                          className={cn(
                            "h-7 rounded-[5px] border px-2.5 text-xs transition-colors",
                            isActive
                              ? "border-[var(--wa)] bg-[var(--wa-tint)] text-[var(--wa)] font-semibold hover:bg-[var(--wa-tint)] hover:text-[var(--wa)]"
                              : "border-[var(--line)] bg-[var(--canvas)] text-[var(--ink-2)] hover:border-[var(--line-strong)] hover:text-[var(--ink)]",
                          )}
                          onClick={() => setDraftSelectedStatus(option.value)}
                        >
                          {option.label}
                        </Button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-[var(--line)] bg-[var(--canvas)] px-5 py-3">
            <Button
              variant="ghost"
              size="sm"
              className="h-8 rounded-[5px] px-2.5 text-xs text-[var(--ink-3)] hover:text-[var(--ink)]"
              onClick={() => {
                setDraftSelectedDate("");
                setDraftSelectedRoom("");
                setDraftSelectedStatus("all");
                setDraftSelectedAdmissionStatus("all");
              }}
            >
              Reset Filter
            </Button>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" className="h-8 rounded-[5px] px-3 text-xs" onClick={() => setFilterDialogOpen(false)}>
                Batal
              </Button>
              <Button
                variant="brand"
                size="sm"
                className="h-8 rounded-[5px] px-3.5 text-xs"
                onClick={() => {
                  setSelectedDate(draftSelectedDate);
                  setSelectedRoom(draftSelectedRoom);
                  setSelectedStatus(draftSelectedStatus);
                  setSelectedAdmissionStatus(draftSelectedAdmissionStatus);
                  setFilterDialogOpen(false);
                }}
              >
                Terapkan
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <PageContent noPadding>
        {isAdmissionRequestTab ? (
          <DataTable
            columns={admissionColumns}
            data={admissionRequests}
            loading={loading}
            searchPlaceholder="Cari no. request, nama pasien, atau RM..."
            pageSize={admPageSize}
            onPageSizeChange={setAdmPageSize}
            pageIndex={admPageIndex}
            onPageIndexChange={setAdmPageIndex}
            manualPagination
            totalRows={admTotalRows}
            globalFilterValue={admSearchInput}
            onGlobalFilterValueChange={setAdmSearchInput}
            tableId="registrations-admission-requests"
            hideRowCount
          />
        ) : (
          <DataTable
            columns={columns}
            data={registrations}
            loading={loading}
            searchPlaceholder="Cari no. registrasi, nama pasien, atau no. RM..."
            pageSize={regPageSize}
            onPageSizeChange={setRegPageSize}
            pageIndex={regPageIndex}
            onPageIndexChange={setRegPageIndex}
            manualPagination
            totalRows={regTotalRows}
            globalFilterValue={regSearchInput}
            onGlobalFilterValueChange={setRegSearchInput}
            tableId={`registrations-${activeTab}`}
            hideRowCount
          />
        )}
      </PageContent>

      {/* Confirm dialog for regular registration cancellation */}
      <ConfirmDialog
        open={cancelId !== null}
        onOpenChange={(open) => !open && setCancelId(null)}
        onConfirm={handleCancel}
        title="Batalkan Pendaftaran?"
        description="Apakah Anda yakin ingin membatalkan pendaftaran ini?"
        confirmText="Ya, Batalkan"
        cancelText="Tidak"
        variant="destructive"
      />

      {/* Confirm dialog for MJKN queue cancellation */}
      <ConfirmDialog
        open={cancelMjknId !== null}
        onOpenChange={(open) => !open && setCancelMjknId(null)}
        onConfirm={handleCancelMjkn}
        title="Batalkan Antrian MJKN?"
        description="Apakah Anda yakin ingin membatalkan antrian Mobile JKN ini? Pendaftaran dan kunjungan terkait juga akan dibatalkan."
        confirmText="Ya, Batalkan"
        cancelText="Tidak"
        variant="destructive"
      />

      {/* Edit Payment Dialog */}
      {editPaymentReg && (
        <EditPaymentDialog
          open={!!editPaymentReg}
          onOpenChange={(open) => !open && setEditPaymentReg(null)}
          registrationId={editPaymentReg.ID || editPaymentReg.id || 0}
          currentPaymentMethod={editPaymentReg.payment_method}
          currentBpjsNumber={editPaymentReg.bpjs_number}
          currentInsuranceName={editPaymentReg.insurance_name}
          currentInsuranceNumber={editPaymentReg.insurance_number}
          patientBpjsNumber={editPaymentReg.patient?.no_bpjs}
          onSuccess={() => { loadData(true); }}
        />
      )}

      {/* BPJS Documents Flow Modal (SEP RJ/UGD → SPRI → SEP Rawat Inap) */}
      <Dialog
        open={!!bpjsDocModalReg}
        onOpenChange={(open) => {
          if (!open) {
            setBpjsDocModalReg(null);
            setBpjsAssignTarget(null);
            setBpjsAssignNumber("");
          }
        }}
      >
        <DialogContent className="sm:max-w-[660px] p-0 gap-0 rounded-none overflow-hidden border-neutral-300 dark:border-neutral-700">
          {bpjsDocModalReg && (() => {
            const modalRegId = bpjsDocModalReg.ID || bpjsDocModalReg.id || 0;
            const reg =
              registrations.find((r) => (r.ID || r.id) === modalRegId) || bpjsDocModalReg;
            const regId = reg.ID || reg.id || 0;
            const destServiceType = reg.destination_room?.service_type || "";
            const isUGD = destServiceType === "gawat_darurat" || reg.registration_type === "emergency";
            const isDirectInpatient = destServiceType === "rawat_inap";
            const inpatientVisit = reg.visits?.find(
              (v) => v.visit_type === "inpatient" && v.status !== "cancelled"
            );
            const hasInpatientFlow = Boolean(
              inpatientVisit ||
                reg.registration_type === "inpatient" ||
                isDirectInpatient
            );

            const spriData = spriMap.get(regId);
            const sepRanapNo = sepRanapMap.get(regId) || "";
            const sepInitialNo =
              reg.sep_number && reg.sep_number !== sepRanapNo ? reg.sep_number : "";
            const hasBpjsSpri = Boolean(
              spriData && (spriData.is_bpjs || !spriData.no_spri.startsWith("LOCAL-"))
            );

            const patientName = reg.patient?.nama_lengkap || reg.patient?.name || "-";
            const patientRM = reg.patient?.no_rm || reg.patient?.medical_record_number || "-";
            const routeLabel = inpatientVisit
              ? `${reg.destination_room?.name || "UGD/Poli"} → ${inpatientVisit.room?.name || "Rawat Inap"}`
              : reg.destination_room?.name || "-";

            type DocStep = {
              key: "sep-initial" | "spri" | "sep-ranap";
              title: string;
              subtitle: string;
              docNumber?: string;
              status: "done" | "draft" | "pending";
              statusLabel: string;
              actionLabel: string;
              actionVariant: "default" | "outline";
              actionDisabled?: boolean;
              assignPlaceholder: string;
              onAction: () => void;
            };

            const steps: DocStep[] = [];

            // Step 1: SEP UGD / Rawat Jalan
            if (!isDirectInpatient) {
              steps.push({
                key: "sep-initial",
                title: isUGD ? "SEP UGD / IGD" : "SEP Rawat Jalan",
                subtitle: sepInitialNo
                  ? "SEP pelayanan awal sudah terbit di BPJS VClaim."
                  : isUGD
                    ? "SEP kunjungan gawat darurat (opsional jika langsung lanjut rawat inap)."
                    : "SEP kunjungan poliklinik rawat jalan.",
                docNumber: sepInitialNo || undefined,
                status: sepInitialNo ? "done" : "pending",
                statusLabel: sepInitialNo ? "Terbit" : "Belum Terbit",
                actionLabel: sepInitialNo ? "Lihat Detail" : "Buat SEP",
                actionVariant: sepInitialNo ? "outline" : "default",
                assignPlaceholder: "Tempel nomor SEP UGD / Rawat Jalan...",
                onAction: () => {
                  returnToBpjsModalRegRef.current = reg;
                  setBpjsDocModalReg(null);
                  setBpjsAssignTarget(null);
                  setBpjsAssignNumber("");
                  if (sepInitialNo) {
                    handleViewSEPOutpatient(reg);
                  } else {
                    handleOpenSEPOutpatient(reg);
                  }
                },
              });
            }

            // Step 2: SPRI
            if (isUGD || hasInpatientFlow || spriData) {
              steps.push({
                key: "spri",
                title: "SPRI (Surat Perintah Rawat Inap)",
                subtitle: hasBpjsSpri
                  ? "SPRI BPJS aktif dan siap digunakan untuk penerbitan SEP Rawat Inap."
                  : spriData
                    ? "Draft SPRI lokal tersimpan — kirim ke BPJS VClaim untuk aktivasi."
                    : "Syarat wajib dari UGD / Rawat Jalan sebelum menerbitkan SEP Rawat Inap.",
                docNumber: spriData?.no_spri,
                status: hasBpjsSpri ? "done" : spriData ? "draft" : "pending",
                statusLabel: hasBpjsSpri ? "Terbit BPJS" : spriData ? "Draft Lokal" : "Belum Terbit",
                actionLabel: hasBpjsSpri
                  ? "Lihat Detail"
                  : spriData
                    ? "Kirim ke BPJS"
                    : "Buat SPRI",
                actionVariant: hasBpjsSpri ? "outline" : "default",
                assignPlaceholder: "Tempel nomor SPRI dari VClaim...",
                onAction: () => {
                  returnToBpjsModalRegRef.current = reg;
                  setBpjsDocModalReg(null);
                  setBpjsAssignTarget(null);
                  setBpjsAssignNumber("");
                  if (hasBpjsSpri) {
                    handleViewSPRI(reg);
                  } else {
                    handleOpenSPRI(reg);
                  }
                },
              });
            }

            // Step 3: SEP Rawat Inap
            if (hasInpatientFlow || sepRanapNo) {
              steps.push({
                key: "sep-ranap",
                title: "SEP Rawat Inap",
                subtitle: sepRanapNo
                  ? "SEP Rawat Inap aktif dan terhubung dengan pendaftaran ini."
                  : spriData
                    ? "SPRI tersedia — lanjutkan penerbitan SEP Rawat Inap."
                    : "Terbitkan SPRI terlebih dahulu untuk membuat SEP Rawat Inap, atau assign nomor SEP RI.",
                docNumber: sepRanapNo || undefined,
                status: sepRanapNo ? "done" : "pending",
                statusLabel: sepRanapNo ? "Terbit" : "Belum Terbit",
                actionLabel: sepRanapNo ? "Lihat Detail" : "Buat SEP RI",
                actionVariant: sepRanapNo ? "outline" : "default",
                actionDisabled: !sepRanapNo && !spriData,
                assignPlaceholder: "Tempel nomor SEP Rawat Inap...",
                onAction: () => {
                  returnToBpjsModalRegRef.current = reg;
                  setBpjsDocModalReg(null);
                  setBpjsAssignTarget(null);
                  setBpjsAssignNumber("");
                  if (sepRanapNo) {
                    handleViewSEPRanap(reg);
                  } else {
                    handleOpenSEPRanap(reg);
                  }
                },
              });
            }

            const completedCount = steps.filter((s) => s.status === "done").length;

            return (
              <>
                {/* Warm Paper Header */}
                <DialogHeader className="px-5 py-3.5 border-b border-[var(--line)] bg-[var(--canvas)] space-y-0.5 text-left">
                  <div className="flex items-center gap-2.5 pr-7">
                    <div className="size-7 rounded-[6px] bg-[var(--wa-tint)] text-[var(--wa)] border border-[var(--wa)]/15 flex items-center justify-center shrink-0">
                      <Shield className="h-3.5 w-3.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <DialogTitle className="text-sm font-bold uppercase tracking-tight text-[var(--ink)]">
                          Dokumen BPJS
                        </DialogTitle>
                        <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-[4px] border border-[var(--wa)]/25 bg-[var(--wa-tint)] text-[var(--wa)] font-semibold">
                          {completedCount}/{steps.length} Terbit
                        </span>
                      </div>
                      <DialogDescription className="text-[11px] font-mono text-[var(--ink-3)] truncate">
                        {patientName} • RM {patientRM} • {reg.registration_number}
                      </DialogDescription>
                    </div>
                  </div>
                </DialogHeader>

                {/* Patient & Registration Strip */}
                <div className="grid grid-cols-3 divide-x divide-[var(--line)] border-b border-[var(--line)] bg-[var(--rail)] text-[11px]">
                  <div className="px-4 py-2 min-w-0">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">Pasien</div>
                    <div className="font-semibold text-[var(--ink)] truncate">{patientName}</div>
                    <div className="font-mono text-[10px] text-[var(--ink-3)]">RM {patientRM}</div>
                  </div>
                  <div className="px-4 py-2 min-w-0">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">No. Registrasi</div>
                    <div className="font-mono font-semibold text-[var(--ink)] truncate">{reg.registration_number}</div>
                    <div className="font-mono text-[10px] text-[var(--ink-3)] truncate">
                      BPJS: {reg.bpjs_number || reg.patient?.no_bpjs || "-"}
                    </div>
                  </div>
                  <div className="px-4 py-2 min-w-0">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">Alur Layanan</div>
                    <div className="font-medium text-[var(--ink)] truncate" title={routeLabel}>{routeLabel}</div>
                    <div className="text-[10px] text-[var(--ink-3)]">
                      {hasInpatientFlow ? "Lanjut Rawat Inap" : isUGD ? "Gawat Darurat" : "Rawat Jalan"}
                    </div>
                  </div>
                </div>

                {/* Structured Warm Paper Document List */}
                <div className="p-4 bg-[var(--subtle)]">
                  <div className="rounded-[6px] border border-[var(--line)] bg-[var(--canvas)] divide-y divide-[var(--line)] overflow-hidden">
                    {steps.map((step, idx) => {
                      const isDone = step.status === "done";
                      const isAssignOpen = bpjsAssignTarget === step.key;

                      return (
                        <div key={step.key} className="bg-[var(--canvas)]">
                          <div className="px-3.5 py-3 flex items-center justify-between gap-3">
                            <div className="flex items-start gap-3 min-w-0">
                              <div
                                className={cn(
                                  "h-6 w-6 shrink-0 mt-0.5 rounded-[5px] flex items-center justify-center text-[11px] font-mono font-semibold border",
                                  isDone
                                    ? "bg-[var(--wa)] border-[var(--wa)] text-white"
                                    : "bg-[var(--rail)] border-[var(--line)] text-[var(--ink-3)]"
                                )}
                              >
                                {isDone ? <Check className="h-3.5 w-3.5" /> : idx + 1}
                              </div>

                              <div className="min-w-0 space-y-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-xs font-semibold text-[var(--ink)]">
                                    {step.title}
                                  </span>
                                  <Badge
                                    variant="outline"
                                    className={cn(
                                      "rounded-[4px] h-4 px-1.5 text-[10px] font-semibold uppercase tracking-wide",
                                      isDone
                                        ? "border-[var(--wa)]/25 bg-[var(--wa-tint)] text-[var(--wa)]"
                                        : step.status === "draft"
                                          ? "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                                          : "border-[var(--line)] bg-[var(--rail)] text-[var(--ink-3)]"
                                    )}
                                  >
                                    {step.statusLabel}
                                  </Badge>
                                </div>

                                {step.docNumber ? (
                                  <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] bg-[var(--subtle)] border border-[var(--line)] text-[11px] font-mono font-semibold text-[var(--ink)]">
                                    {step.docNumber}
                                  </div>
                                ) : (
                                  <p className="text-[11px] text-[var(--ink-3)] leading-snug">
                                    {step.subtitle}
                                  </p>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {!isDone && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant={isAssignOpen ? "secondary" : "outline"}
                                  onClick={() => {
                                    if (isAssignOpen) {
                                      setBpjsAssignTarget(null);
                                      setBpjsAssignNumber("");
                                    } else {
                                      setBpjsAssignTarget(step.key);
                                      setBpjsAssignNumber("");
                                    }
                                  }}
                                  className="h-7 rounded-[5px] text-[11px] px-2.5 gap-1"
                                  title="Hubungkan nomor yang dibuat di VClaim / luar sistem"
                                >
                                  <Link2 className="h-3 w-3" />
                                  Assign
                                </Button>
                              )}
                              <Button
                                type="button"
                                size="sm"
                                variant={isDone ? "outline" : "brand"}
                                disabled={step.actionDisabled}
                                onClick={step.onAction}
                                className="h-7 rounded-[5px] text-[11px] px-2.5 gap-1 min-w-[92px]"
                              >
                                {isDone ? (
                                  <Eye className="h-3 w-3" />
                                ) : (
                                  <Plus className="h-3 w-3" />
                                )}
                                {step.actionLabel}
                              </Button>
                            </div>
                          </div>

                          {/* Clean Inline Assign Panel */}
                          {!isDone && isAssignOpen && (
                            <div className="px-3.5 py-2.5 pl-12 border-t border-dashed border-[var(--line)] bg-[var(--subtle)] space-y-1.5">
                              <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
                                Assign Nomor {step.key === "spri" ? "SPRI" : "SEP"} dari Luar Sistem / VClaim
                              </div>
                              <div className="flex items-center gap-1.5">
                                <Input
                                  autoFocus
                                  value={bpjsAssignNumber}
                                  onChange={(e) => setBpjsAssignNumber(e.target.value)}
                                  placeholder={step.assignPlaceholder}
                                  className="h-7 rounded-[5px] text-xs font-mono bg-[var(--canvas)] flex-1"
                                  disabled={bpjsAssignSaving}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") {
                                      e.preventDefault();
                                      handleAssignBPJSDoc(reg, step.key);
                                    }
                                  }}
                                />
                                <Button
                                  type="button"
                                  variant="brand"
                                  size="sm"
                                  disabled={bpjsAssignSaving || !bpjsAssignNumber.trim()}
                                  onClick={() => handleAssignBPJSDoc(reg, step.key)}
                                  className="h-7 rounded-[5px] text-[11px] px-3 shrink-0"
                                >
                                  {bpjsAssignSaving ? (
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                  ) : (
                                    "Simpan"
                                  )}
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={bpjsAssignSaving}
                                  onClick={() => {
                                    setBpjsAssignTarget(null);
                                    setBpjsAssignNumber("");
                                  }}
                                  className="h-7 rounded-[5px] text-[11px] px-2.5 shrink-0"
                                >
                                  Batal
                                </Button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="px-4 py-2.5 border-t border-[var(--line)] bg-[var(--canvas)] flex items-center justify-end">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setBpjsDocModalReg(null);
                      setBpjsAssignTarget(null);
                      setBpjsAssignNumber("");
                    }}
                    className="h-8 rounded-[5px] text-xs px-3.5"
                  >
                    Tutup
                  </Button>
                </div>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>

      <Dialog open={journeyDialogOpen} onOpenChange={setJourneyDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Perjalanan Pasien</DialogTitle>
            <DialogDescription>
              Alur perpindahan pasien berdasarkan kunjungan dan order pada pendaftaran ini.
            </DialogDescription>
          </DialogHeader>

          <ScrollArea className="max-h-[60vh] pr-3">
            {!journeyRegistration ? (
              <div className="text-xs text-[var(--ink-3)]">Data tidak tersedia.</div>
            ) : (
              <div className="space-y-3.5">
                <div className="rounded-[6px] border border-[var(--line)] bg-[var(--canvas)] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">Registrasi</p>
                    <p className="text-xs font-semibold text-[var(--ink)] truncate">
                      {journeyRegistration.patient?.nama_lengkap || journeyRegistration.patient?.name || "Pasien"}
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded-[4px] border border-[var(--line)] bg-[var(--subtle)] text-[var(--ink)]">
                    {journeyRegistration.registration_number}
                  </span>
                </div>

                <div className="space-y-0">
                  {journeyLoading && (
                    <div className="mb-3 flex items-center gap-2 text-xs text-[var(--ink-3)]">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Memuat detail kunjungan...
                    </div>
                  )}

                  {(journeyRegistration.visits || [])
                    .slice()
                    .sort((a, b) => {
                      const ta = new Date(a.created_at || "").getTime() || 0;
                      const tb = new Date(b.created_at || "").getTime() || 0;
                      return ta - tb;
                    })
                    .slice(0, journeyNodeLimit)
                    .map((visit, index, arr) => {
                      const visitId = visit.ID || visit.id;
                      const detailed = (visitId ? journeyVisitDetails.get(visitId) : undefined) || (visit as any);
                      const nodeKey = String(visitId || `${visit.visit_number}-${index}`);
                      const expanded = journeyExpandedNodes.has(nodeKey);
                      const isLast = index === arr.length - 1;
                      return (
                        <div key={nodeKey} className="flex gap-3">
                          <div className="flex w-5 flex-col items-center">
                            <span className="mt-2.5 h-2.5 w-2.5 rounded-full bg-[var(--wa)] ring-4 ring-[var(--wa-tint)]" />
                            {!isLast && <span className="mt-1 h-full w-px bg-[var(--line-strong)]" />}
                          </div>
                          <div className="flex-1 pb-3">
                            <div className="rounded-[6px] border border-[var(--line)] bg-[var(--canvas)] px-3.5 py-2.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-[var(--ink)]">{getVisitTypeLabel(detailed.visit_type)}</p>
                                  <p className="text-[11px] font-mono text-[var(--ink-3)] mt-0.5">
                                    {detailed.visit_number || "-"}
                                    {(detailed.room as any)?.name ? ` • ${(detailed.room as any).name}` : ""}
                                  </p>
                                </div>
                                <div className="flex items-center gap-1.5">
                                  {getVisitStatusBadge(detailed.status)}
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    className="h-6 rounded-[5px] px-2 text-[11px]"
                                    onClick={() => toggleJourneyNode(nodeKey)}
                                  >
                                    {expanded ? "Tutup" : "Detail"}
                                  </Button>
                                </div>
                              </div>

                              {journeyDetailsLoaded && expanded && (
                                <>
                                  <div className="mt-2 grid grid-cols-1 gap-1.5 text-xs text-muted-foreground sm:grid-cols-2">
                                    <p>Dokter: <span className="text-foreground">{getDoctorName(detailed)}</span></p>
                                    <p>Antrian: <span className="text-foreground">{(detailed.room_queue as any)?.queue_number || "-"}</span></p>
                                    <p>Check-in: <span className="text-foreground">{detailed.check_in_time ? format(new Date(detailed.check_in_time), "dd MMM yyyy HH:mm", { locale: idLocale }) : "-"}</span></p>
                                    <p>Mulai: <span className="text-foreground">{detailed.start_time ? format(new Date(detailed.start_time), "dd MMM yyyy HH:mm", { locale: idLocale }) : "-"}</span></p>
                                    <p>Selesai: <span className="text-foreground">{detailed.end_time ? format(new Date(detailed.end_time), "dd MMM yyyy HH:mm", { locale: idLocale }) : "-"}</span></p>
                                    <p>Masuk/Keluar RI: <span className="text-foreground">{detailed.admission_time ? format(new Date(detailed.admission_time), "dd MMM yyyy HH:mm", { locale: idLocale }) : "-"} / {detailed.discharge_time ? format(new Date(detailed.discharge_time), "dd MMM yyyy HH:mm", { locale: idLocale }) : "-"}</span></p>
                                  </div>

                                  {(detailed.complaint || detailed.diagnosis || detailed.notes) && (
                                    <div className="mt-2 rounded-sm bg-muted/40 p-2 text-xs text-muted-foreground space-y-1">
                                      {detailed.complaint && <p>Keluhan: <span className="text-foreground">{detailed.complaint}</span></p>}
                                      {detailed.diagnosis && <p>Diagnosis: <span className="text-foreground">{detailed.diagnosis}</span></p>}
                                      {detailed.notes && <p>Catatan: <span className="text-foreground">{detailed.notes}</span></p>}
                                    </div>
                                  )}

                                  {typeof detailed.referral_from === "number" && detailed.referral_from > 0 && (
                                    <p className="mt-2 text-xs text-muted-foreground">
                                      Rujukan dari Visit ID: <span className="font-mono text-foreground">{detailed.referral_from}</span>
                                    </p>
                                  )}
                                </>
                              )}

                              {expanded && !journeyDetailsLoaded && (
                                <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  Memuat detail kunjungan...
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}

                  {(journeyRegistration.visits || []).length > journeyNodeLimit && (
                    <div className="pt-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setJourneyNodeLimit((prev) => prev + 10)}
                      >
                        Tampilkan lebih banyak
                      </Button>
                    </div>
                  )}
                </div>

                {(journeyRegistration.visits || []).length === 0 && (
                  <div className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
                    Belum ada data perjalanan kunjungan untuk registrasi ini.
                  </div>
                )}
              </div>
            )}
          </ScrollArea>
        </DialogContent>
      </Dialog>

      <Sheet
        open={spriDetailOpen}
        onOpenChange={(open) => {
          setSpriDetailOpen(open);
          if (!open) {
            setSpriDetailData(null);
            setSpriIsEditing(false);
            setSpriDeleteDialogOpen(false);
            reopenBpjsDocModalIfNeeded();
          }
        }}
      >
        <SheetContent className="flex h-full w-full flex-col gap-0 p-0 sm:w-[660px] sm:max-w-[660px] bg-[var(--subtle)] border-l border-[var(--line)]">
          <div className="flex flex-col border-b border-[var(--line)] bg-[var(--canvas)] px-5 py-3.5 pr-12 shrink-0">
            <SheetHeader className="flex flex-row items-center justify-between space-y-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="size-8 rounded-[6px] bg-[var(--wa-tint)] text-[var(--wa)] border border-[var(--wa)]/15 flex items-center justify-center shrink-0">
                  <Shield className="h-4 w-4" />
                </div>
                <div className="min-w-0 space-y-0.5 text-left">
                  <div className="flex items-center gap-1.5">
                    <h4 className="text-sm font-bold uppercase tracking-tight text-[var(--ink)] leading-tight">Detail SPRI</h4>
                    <Badge variant="outline" className="h-4 rounded-[4px] px-1.5 text-[10px] font-mono">SPRI</Badge>
                    {getSpriStatusBadge(spriDetailData?.status)}
                  </div>
                  <p className="font-mono text-[11px] text-[var(--ink-3)] truncate">{spriDetailData?.no_spri || "-"}</p>
                </div>
              </div>
            </SheetHeader>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-[var(--line)]">
            {spriDetailData?.status === "cancelled" && (
              <div className="px-5 py-3 bg-[var(--subtle)]">
                <BPJSStatePanel
                  tone="danger"
                  title="SPRI ini telah dibatalkan"
                  description="Dokumen tidak dapat digunakan lagi untuk pembuatan SEP rawat inap."
                />
              </div>
            )}

            {/* Section 1: Informasi SPRI */}
            <div className="px-5 py-4 bg-[var(--subtle)] space-y-2.5">
              <div className="border-l-2 border-[var(--wa)] pl-2.5 text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                01 · Informasi SPRI
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2.5 text-xs">
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)] block">No. SPRI</span>
                  <p className="mt-0.5 font-mono font-semibold text-[var(--ink)] break-all">{spriDetailData?.no_spri || "-"}</p>
                </div>
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)] block">Tgl Rencana Rawat</span>
                  <p className="mt-0.5 font-medium text-[var(--ink)]">
                    {spriDetailData?.tgl_rencana_kontrol
                      ? format(new Date(spriDetailData.tgl_rencana_kontrol), "dd MMM yyyy", { locale: idLocale })
                      : "-"}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)] block">Sumber</span>
                  <p className="mt-0.5 font-medium text-[var(--ink)]">{spriDetailData?.is_bpjs ? "BPJS VClaim" : "Lokal"}</p>
                </div>
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)] block">User Buat</span>
                  <p className="mt-0.5 font-medium text-[var(--ink)]">{spriDetailData?.user_buat || "-"}</p>
                </div>
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)] block">Dibuat</span>
                  <p className="mt-0.5 font-mono text-[var(--ink-2)]">
                    {spriDetailData?.created_at
                      ? format(new Date(spriDetailData.created_at), "dd MMM yyyy HH:mm", { locale: idLocale })
                      : "-"}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)] block">Diupdate</span>
                  <p className="mt-0.5 font-mono text-[var(--ink-2)]">
                    {spriDetailData?.updated_at
                      ? format(new Date(spriDetailData.updated_at), "dd MMM yyyy HH:mm", { locale: idLocale })
                      : "-"}
                  </p>
                </div>
              </div>
            </div>

            {/* Section 2: Data Peserta */}
            <div className="px-5 py-4 bg-[var(--canvas)] space-y-2.5">
              <div className="border-l-2 border-[var(--wa)] pl-2.5 text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                02 · Data Peserta
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2.5 text-xs">
                <div className="col-span-2 sm:col-span-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)] block">Nama Peserta</span>
                  <p className="mt-0.5 font-semibold text-[var(--ink)]">{spriDetailData?.nama || "-"}</p>
                </div>
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)] block">No. Kartu BPJS</span>
                  <p className="mt-0.5 font-mono font-medium text-[var(--ink)]">{spriDetailData?.no_kartu || "-"}</p>
                </div>
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)] block">Jenis Kelamin / Tgl Lahir</span>
                  <p className="mt-0.5 font-medium text-[var(--ink)]">
                    {spriDetailData?.kelamin === "L" ? "Laki-laki" : spriDetailData?.kelamin === "P" ? "Perempuan" : spriDetailData?.kelamin || "-"}
                    {spriDetailData?.tgl_lahir ? ` • ${spriDetailData.tgl_lahir}` : ""}
                  </p>
                </div>
              </div>
            </div>

            {/* Section 3: Pelayanan & DPJP */}
            {!spriIsEditing ? (
              <div className="px-5 py-4 bg-[var(--subtle)] space-y-2.5">
                <div className="border-l-2 border-[var(--wa)] pl-2.5 text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                  03 · Pelayanan &amp; DPJP
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-4 gap-y-2.5 text-xs">
                  <div>
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)] block">Poli Tujuan</span>
                    <p className="mt-0.5 font-medium text-[var(--ink)]">
                      {spriDetailData?.nama_poli || "-"}
                      {spriDetailData?.kode_poli ? ` (${spriDetailData.kode_poli})` : ""}
                    </p>
                  </div>
                  <div>
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)] block">Dokter DPJP</span>
                    <p className="mt-0.5 font-medium text-[var(--ink)]">
                      {spriDetailData?.nama_dokter || "-"}
                      {spriDetailData?.kode_dokter ? ` (${spriDetailData.kode_dokter})` : ""}
                    </p>
                  </div>
                  <div>
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)] block">Diagnosa</span>
                    <p className="mt-0.5 font-medium text-[var(--ink)]">{spriDetailData?.nama_diagnosa || "-"}</p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="px-5 py-4 bg-[var(--subtle)] space-y-3">
                <div className="border-l-2 border-[var(--wa)] pl-2.5 text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                  03 · Ubah Rencana Rawat Inap
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <p className="text-[11px] text-muted-foreground">Tanggal Perintah Rawat Inap</p>
                    <Input
                      type="date"
                      value={spriEditForm.tgl_rencana_kontrol}
                      onChange={(event) => setSpriEditForm((prev) => ({ ...prev, tgl_rencana_kontrol: event.target.value }))}
                      className="h-8 rounded-none text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <p className="text-[11px] text-muted-foreground">Diagnosa</p>
                    <Input value={spriDetailData?.nama_diagnosa || "-"} disabled className="h-8 rounded-none text-xs" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-[11px] text-muted-foreground">Kode Poli</p>
                    <Input
                      value={spriEditForm.kode_poli}
                      onChange={(event) => setSpriEditForm((prev) => ({ ...prev, kode_poli: event.target.value }))}
                      className="h-8 rounded-none text-xs"
                      placeholder="Masukkan kode poli"
                    />
                  </div>
                  <div className="space-y-1">
                    <p className="text-[11px] text-muted-foreground">Nama Poli</p>
                    <Input
                      value={spriEditForm.nama_poli}
                      onChange={(event) => setSpriEditForm((prev) => ({ ...prev, nama_poli: event.target.value }))}
                      className="h-8 rounded-none text-xs"
                      placeholder="Masukkan nama poli"
                    />
                  </div>
                  <div className="space-y-1">
                    <p className="text-[11px] text-muted-foreground">Kode Dokter</p>
                    <Input
                      value={spriEditForm.kode_dokter}
                      onChange={(event) => setSpriEditForm((prev) => ({ ...prev, kode_dokter: event.target.value }))}
                      className="h-8 rounded-none text-xs"
                      placeholder="Masukkan kode dokter"
                    />
                  </div>
                  <div className="space-y-1">
                    <p className="text-[11px] text-muted-foreground">Nama Dokter</p>
                    <Input
                      value={spriEditForm.nama_dokter}
                      onChange={(event) => setSpriEditForm((prev) => ({ ...prev, nama_dokter: event.target.value }))}
                      className="h-8 rounded-none text-xs"
                      placeholder="Masukkan nama dokter"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          <SheetFooter className={`${BPJS_FOOTER_CLASS} sticky bottom-0 z-20 bg-neutral-50/80 dark:bg-neutral-900/50 border-t border-neutral-200 dark:border-neutral-800 px-5 py-3`}>
            <div className="flex w-full items-center justify-between gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 rounded-none text-xs"
                onClick={handlePrintSPRI}
                disabled={!spriDetailData?.id || spriPrinting || spriUpdating || spriDeleting}
              >
                {spriPrinting ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Printer className="mr-1.5 h-3.5 w-3.5" />}
                Cetak SPRI
              </Button>

              <div className="flex items-center gap-1.5">
                {!spriIsEditing ? (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 rounded-none text-xs"
                      onClick={() => {
                        setSpriDetailOpen(false);
                        setSpriDetailData(null);
                        setSpriIsEditing(false);
                        reopenBpjsDocModalIfNeeded();
                      }}
                    >
                      Tutup
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 rounded-none text-xs"
                      onClick={() => setSpriIsEditing(true)}
                      disabled={spriDetailData?.status === "cancelled" || spriDeleting}
                    >
                      <Pencil className="mr-1.5 h-3.5 w-3.5" />
                      Edit SPRI
                    </Button>
                    <Button
                      variant="destructive"
                      size="sm"
                      className="h-8 rounded-none text-xs"
                      onClick={() => setSpriDeleteDialogOpen(true)}
                      disabled={spriDetailData?.status === "cancelled" || spriDeleting}
                    >
                      <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                      Hapus SPRI
                    </Button>
                  </>
                ) : (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 rounded-none text-xs"
                      onClick={() => setSpriIsEditing(false)}
                      disabled={spriUpdating}
                    >
                      <X className="mr-1.5 h-3.5 w-3.5" />
                      Batal
                    </Button>
                    <Button size="sm" className="h-8 rounded-none text-xs" onClick={handleUpdateSPRI} disabled={spriUpdating}>
                      {spriUpdating ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Save className="mr-1.5 h-3.5 w-3.5" />}
                      Simpan
                    </Button>
                  </>
                )}
              </div>
            </div>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <ConfirmDialog
        open={spriDeleteDialogOpen}
        onOpenChange={setSpriDeleteDialogOpen}
        onConfirm={handleDeleteSPRI}
        title="Hapus SPRI?"
        description={`SPRI ${spriDetailData?.no_spri || ""} akan dihapus dari BPJS dan ditandai batal secara lokal.`}
        confirmText={spriDeleting ? "Menghapus..." : "Hapus SPRI"}
        cancelText="Batal"
        variant="destructive"
      />

      <SEPDetailSheet
        open={sepDetailOpen}
        onOpenChange={(open) => {
          setSepDetailOpen(open);
          if (!open) {
            setSepDetailData(null);
            setSepDetailRegId(null);
            reopenBpjsDocModalIfNeeded();
          }
        }}
        sep={sepDetailData}
        onUpdate={() => {
          loadData(true);
        }}
        onDelete={() => {
          if (sepDetailRegId) {
            setSepRanapMap((prev) => {
              const next = new Map(prev);
              next.delete(sepDetailRegId);
              return next;
            });
          }
          setSepDetailData(null);
          setSepDetailRegId(null);
          loadData(true);
          reopenBpjsDocModalIfNeeded();
        }}
      />

      {/* SPRI Form Sheet */}
      {spriSheetReg && spriPatient && (
        <SPRIFormSheet
          open={!!spriSheetReg}
          onOpenChange={(open) => {
            if (!open) {
              setSpriSheetReg(null);
              setSpriPatient(null);
              reopenBpjsDocModalIfNeeded();
            }
          }}
          patient={{
            id: spriPatient.id,
            no_rm: spriPatient.no_rm,
            nama_lengkap: spriPatient.nama_lengkap,
            nik: spriPatient.nik,
            no_bpjs: spriPatient.no_bpjs,
            tanggal_lahir: spriPatient.tanggal_lahir,
            jenis_kelamin: spriPatient.jenis_kelamin,
          }}
          visitId={spriSheetReg.visits?.find((v) => v.visit_type !== "inpatient")?.id || spriSheetReg.visits?.find((v) => v.visit_type !== "inpatient")?.ID || 0}
          registrationId={spriSheetReg.ID || spriSheetReg.id}
          onSPRICreated={(spriData) => {
            const regId = spriSheetReg.ID || spriSheetReg.id || 0;
            setSpriMap((prev) => new Map(prev).set(regId, { no_spri: spriData.noSPRI, is_bpjs: true }));
            toast({ title: "Berhasil", description: `SPRI berhasil dibuat: ${spriData.noSPRI}` });
            setSpriSheetReg(null);
            setSpriPatient(null);
            reopenBpjsDocModalIfNeeded();
          }}
        />
      )}

      {/* SEP UGD / Rawat Jalan Form Sheet */}
      {sepOutpatientSheetReg && sepOutpatientPatient && (
        <SEPFormSheet
          open={!!sepOutpatientSheetReg}
          onOpenChange={(open) => {
            if (!open) {
              setSepOutpatientSheetReg(null);
              setSepOutpatientPatient(null);
              reopenBpjsDocModalIfNeeded();
            }
          }}
          patient={{
            id: sepOutpatientPatient.id,
            no_rm: sepOutpatientPatient.no_rm,
            nama_lengkap: sepOutpatientPatient.nama_lengkap,
            nik: sepOutpatientPatient.nik,
            no_bpjs: sepOutpatientSheetReg.bpjs_number || sepOutpatientPatient.no_bpjs,
            tanggal_lahir: sepOutpatientPatient.tanggal_lahir,
            jenis_kelamin: sepOutpatientPatient.jenis_kelamin,
            no_telepon: sepOutpatientPatient.no_telepon,
            kelas_bpjs: sepOutpatientPatient.kelas_bpjs,
          }}
          visitId={
            sepOutpatientSheetReg.visits?.find((v) => v.visit_type !== "inpatient" && v.status !== "cancelled")?.id ||
            sepOutpatientSheetReg.visits?.find((v) => v.visit_type !== "inpatient" && v.status !== "cancelled")?.ID ||
            undefined
          }
          registrationId={sepOutpatientSheetReg.ID || sepOutpatientSheetReg.id}
          initialValues={{
            jenisPelayanan: "2",
          }}
          onSEPCreated={(noSEP) => {
            toast({ title: "Berhasil", description: `SEP berhasil dibuat: ${noSEP}` });
            setSepOutpatientSheetReg(null);
            setSepOutpatientPatient(null);
            loadData(true);
            reopenBpjsDocModalIfNeeded();
          }}
        />
      )}

      {/* SEP Ranap Form Sheet */}
      {sepRanapSheetReg && sepRanapPatient && (
        <SEPFormSheet
          open={!!sepRanapSheetReg}
          onOpenChange={(open) => {
            if (!open) {
              setSepRanapSheetReg(null);
              setSepRanapPatient(null);
              reopenBpjsDocModalIfNeeded();
            }
          }}
          patient={{
            id: sepRanapPatient.id,
            no_rm: sepRanapPatient.no_rm,
            nama_lengkap: sepRanapPatient.nama_lengkap,
            nik: sepRanapPatient.nik,
            no_bpjs: sepRanapPatient.no_bpjs,
            tanggal_lahir: sepRanapPatient.tanggal_lahir,
            jenis_kelamin: sepRanapPatient.jenis_kelamin,
            no_telepon: sepRanapPatient.no_telepon,
            kelas_bpjs: sepRanapPatient.kelas_bpjs,
          }}
          visitId={sepRanapSheetReg.visits?.find((v) => v.visit_type === "inpatient")?.id || sepRanapSheetReg.visits?.find((v) => v.visit_type === "inpatient")?.ID || undefined}
          registrationId={sepRanapSheetReg.ID || sepRanapSheetReg.id}
          initialValues={{
            jenisPelayanan: "1",
          }}
          onSEPCreated={(noSEP) => {
            const regId = sepRanapSheetReg.ID || sepRanapSheetReg.id || 0;
            setSepRanapMap((prev) => new Map(prev).set(regId, noSEP));
            toast({ title: "Berhasil", description: `SEP Rawat Inap berhasil dibuat: ${noSEP}` });
            setSepRanapSheetReg(null);
            setSepRanapPatient(null);
            reopenBpjsDocModalIfNeeded();
          }}
        />
      )}


      <NewbornRegisterDrawer
        open={newbornDrawerOpen}
        onOpenChange={setNewbornDrawerOpen}
        onSuccess={() => {
          loadData();
          loadSummaryOnly();
        }}
      />

    </PageShell>
  );
}
