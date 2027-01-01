import { useEffect, useState, useCallback, useMemo } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { SimpleTooltip } from "@/components/ui/tooltip";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { PageShell, PageHeader, PageContent } from "@/components/layout/page-shell";
import { TableRowsSkeleton } from "@/components/ui/page-skeleton";
import { DataTable } from "@/components/ui/data-table";
import { Input } from "@/components/ui/input";
import { PharmacyReview } from "@/components/medical-record/pharmacy-review";
import { createVisitColumns } from "./columns";
import { useToast } from "@/hooks/use-toast";
import { usePermission } from "@/hooks/usePermission";
import { setPageTitle } from "@/lib/page-title";
import {
  Loader2,
  RefreshCcw,
  Check,
  ChevronsUpDown,
  SlidersHorizontal,
  Tv,
  Volume2,
  ExternalLink,
  ScreenShare,
} from "lucide-react";
import { medicineOrdersApi, roomQueuesApi, roomsApi, visitsApi } from "@/lib/api";
import type { Room } from "@/lib/api";
import { cn } from "@/lib/utils";
import { formatPatientName } from "@/lib/print-utils";
import { useAuthStore } from "@/lib/store";
import { queueSharedAnnouncement } from "@/lib/shared-queue-announcer";

const INDONESIAN_SPEECH_MAP: Record<string, string> = {
  A: "a",
  B: "be",
  C: "ce",
  D: "de",
  E: "e",
  F: "ef",
  G: "ge",
  H: "ha",
  I: "i",
  J: "je",
  K: "ka",
  L: "el",
  M: "em",
  N: "en",
  O: "o",
  P: "pe",
  Q: "kiu",
  R: "er",
  S: "es",
  T: "te",
  U: "u",
  V: "ve",
  W: "we",
  X: "eks",
  Y: "ye",
  Z: "zet",
  "0": "nol",
  "1": "satu",
  "2": "dua",
  "3": "tiga",
  "4": "empat",
  "5": "lima",
  "6": "enam",
  "7": "tujuh",
  "8": "delapan",
  "9": "sembilan",
};

const spellQueueNumberForSpeech = (value: string) =>
  value
    .trim()
    .split("")
    .map((char) => INDONESIAN_SPEECH_MAP[char.toUpperCase()] || "")
    .filter(Boolean)
    .join(" ");

const getRoomQueueAnnouncementVersion = (queue: { id: number; called_at?: string; updated_at?: string; created_at?: string }) =>
  queue.called_at || queue.updated_at || queue.created_at || new Date().toISOString();

const PHARMACY_REVIEW_REQUEST_EVENT = "pharmacy-review-request";


// ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ Tab definitions ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬
interface VisitTab {
  key: string;               // visit_type value(s) sent to API (comma-separated)
  label: string;             // displayed label
  roomTypes: string[];       // room_type values used to filter room dropdown
}

const VISIT_TABS: VisitTab[] = [
  {
    key: "outpatient",
    label: "Rawat Jalan",
    roomTypes: ["poliklinik", "poli", "rawat_jalan", "klinik"],
  },
  {
    key: "inpatient",
    label: "Rawat Inap",
    roomTypes: ["rawat_inap", "icu", "iccu", "nicu", "picu", "vk", "isolasi"],
  },
  {
    key: "emergency",
    label: "UGD / IGD",
    roomTypes: ["ugd", "igd", "emergency", "gawat_darurat"],
  },
  {
    key: "pharmacy",
    label: "Farmasi",
    roomTypes: ["depo_farmasi", "farmasi", "apotek", "pharmacy"],
  },
  {
    key: "lab",
    label: "Laboratorium",
    roomTypes: ["laboratorium", "lab"],
  },
  {
    key: "radiology",
    label: "Radiologi",
    roomTypes: ["radiologi", "radiology"],
  },
  {
    key: "consultation",
    label: "Konsul",
    roomTypes: ["poliklinik", "poli", "rawat_jalan", "klinik", "rawat_inap", "icu", "iccu"],
  },
  {
    key: "surgery",
    label: "Operasi",
    roomTypes: ["ok", "kamar_operasi", "bedah", "surgery"],
  },
];

const VISIT_DEFAULT_TAB = VISIT_TABS[0].key;
const VISIT_DEFAULT_STATUS = "active";

const normalizeVisitTab = (value: string | null | undefined) => {
  if (!value) return VISIT_DEFAULT_TAB;
  return VISIT_TABS.some((tab) => tab.key === value) ? value : VISIT_DEFAULT_TAB;
};

const normalizeVisitStatus = (value: string | null | undefined) => {
  if (!value) return VISIT_DEFAULT_STATUS;
  return VISIT_STATUS_OPTIONS.some((option) => option.value === value) ? value : VISIT_DEFAULT_STATUS;
};

interface Visit {
  id: number;
  visit_number: string;
  registration_id: number;
  room_id: number;
  doctor_id?: number;
  visit_type: string;
  status: string;
  check_in_time?: string;
  start_time?: string;
  created_at?: string;
  check_out_time?: string;
  complaint?: string;
  registration?: {
    id: number;
    registration_number: string;
    patient?: {
      id: number;
      no_rm: string;
      nama_lengkap: string;
      jenis_kelamin: string;
      tanggal_lahir?: string;
    };
  };
  room?: {
    id: number;
    code: string;
    name: string;
    service_type?: string;
  };
  doctor?: {
    id: number;
    nama_lengkap: string;
  };
  room_queue?: {
    id: number;
    queue_number: string;
    status: string;
    priority: string;
  };
}

const VISIT_STATUS_OPTIONS = [
  { value: "active", label: "Aktif" },
  { value: "all", label: "Semua" },
  { value: "waiting", label: "Menunggu" },
  { value: "in_queue", label: "Dalam Antrian" },
  { value: "in_progress", label: "Dilayani" },
  { value: "completed", label: "Selesai" },
];

export default function VisitsIndex() {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { toast } = useToast();
  const { hasPermission } = usePermission();
  const { user } = useAuthStore();
  const isDoctor = (user?.employee?.tipe_karyawan?.toLowerCase() === "dokter" || user?.role?.name?.toLowerCase().includes("dokter")) ?? false;

  // ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ All visits (no visit_type filter) used for badge counts ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬
  const [tabCounts, setTabCounts] = useState<Record<string, number>>({});
  // ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ Filtered visits displayed in table ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬
  const [visits, setVisits] = useState<Visit[]>([]);
  const [pageIndex, setPageIndex] = useState(0);
  const [pageSize, setPageSize] = useState(10);
  const [totalRows, setTotalRows] = useState(0);
  const [searchInput, setSearchInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [rooms, setRooms] = useState<Room[]>([]);

  // Active tab (visit_type key)
  const [activeTab, setActiveTab] = useState<string>(() => normalizeVisitTab(searchParams.get("tab") || sessionStorage.getItem("visits_tab")));
  const [selectedRoom, setSelectedRoom] = useState<string>(() => searchParams.get("room") || sessionStorage.getItem("visits_room") || "");

  const [selectedStatus, setSelectedStatus] = useState<string>(() => normalizeVisitStatus(searchParams.get("status") || sessionStorage.getItem("visits_status")));
  const [selectedDate, setSelectedDate] = useState<string>(() => searchParams.get("date") || sessionStorage.getItem("visits_date") || ""); // Empty = show all data
  const [showMyPatientsOnly, setShowMyPatientsOnly] = useState<boolean>(() => {
    const stored = sessionStorage.getItem("visits_my_patients");
    return stored ? stored === "true" : isDoctor;
  });
  const [loading, setLoading] = useState(false);
  const [callingId, setCallingId] = useState<number | null>(null);
  const [recallingId, setRecallingId] = useState<number | null>(null);
  const [acceptingId, setAcceptingId] = useState<number | null>(null);
  const [cancellingId, setCancellingId] = useState<number | null>(null);
  const [roomPopoverOpen, setRoomPopoverOpen] = useState(false);
  const [displayPanelOpen, setDisplayPanelOpen] = useState(false);
  const [filterDialogOpen, setFilterDialogOpen] = useState(false);
  const [draftSelectedRoom, setDraftSelectedRoom] = useState<string>("");
  const [draftSelectedStatus, setDraftSelectedStatus] = useState<string>("active");
  const [draftSelectedDate, setDraftSelectedDate] = useState<string>("");
  const [draftShowMyPatientsOnly, setDraftShowMyPatientsOnly] = useState<boolean>(false);
  const [cancelConfirmVisit, setCancelConfirmVisit] = useState<Visit | null>(null);
  const [pendingPharmacyReviewVisit, setPendingPharmacyReviewVisit] = useState<Visit | null>(null);

  // Check if user is admin
  const adminRoles = ["admin", "super admin", "system administrator", "sistem admin"];
  const isAdmin = adminRoles.includes(user?.role?.name?.toLowerCase() || "");

  // Determine available tabs based on user's rooms
  const availableTabs = useMemo(() => {
    if (isAdmin) return VISIT_TABS;

    return VISIT_TABS.filter((tab) => {
      if (tab.roomTypes.length === 0) return true;
      return rooms.some((room) =>
        tab.roomTypes.some((rt) =>
          room.room_type?.toLowerCase().includes(rt) ||
          rt.includes(room.room_type?.toLowerCase() ?? "")
        )
      );
    });
  }, [rooms, isAdmin]);

  // Current tab definition
  const currentTab = availableTabs.find((t) => t.key === activeTab) ?? availableTabs[0] ?? VISIT_TABS[0];

  // Auto-switch tab if the activeTab is no longer available after rooms load
  useEffect(() => {
    if (availableTabs.length > 0 && !availableTabs.some((t) => t.key === activeTab)) {
      setActiveTab(availableTabs[0].key);
    }
  }, [availableTabs, activeTab]);

  // Rooms filtered to match current tab's room types
  const tabRoomOptions = useMemo(() => {
    if (currentTab.roomTypes.length === 0) return rooms;
    return rooms.filter((r) =>
      currentTab.roomTypes.some(
        (rt) =>
          r.room_type?.toLowerCase().includes(rt) ||
          rt.includes(r.room_type?.toLowerCase() ?? "")
      )
    );
  }, [rooms, currentTab]);

  // Badge counts: active (waiting/in_queue/in_progress) per tab from server SQL aggregate
  const tabBadgeCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const tab of availableTabs) {
      counts[tab.key] = tabCounts[tab.key] || 0;
    }
    return counts;
  }, [tabCounts, availableTabs]);

  const buildRoomAnnouncementText = useCallback(
    (queueNumber: string, explicitRoomName?: string) => {
      const queueText = spellQueueNumberForSpeech(queueNumber);
      const roomName =
        explicitRoomName?.trim() ||
        rooms.find((room) => String(room.id) === selectedRoom)?.name ||
        "ruangan";
      return `Nomor antrean ${queueText}. Silakan menuju ${roomName}.`;
    },
    [rooms, selectedRoom]
  );

  useEffect(() => {
    try {
      [
        "visits_filter_tab",
        "visits_filter_status",
        "visits_tab_rooms",
        "dt_search_visits",
        "dt_page_visits",
        "dt_size_visits",
      ].forEach((key) => localStorage.removeItem(key));
    } catch { }
  }, []);

  useEffect(() => {
    const nextTab = normalizeVisitTab(searchParams.get("tab") || sessionStorage.getItem("visits_tab"));
    const nextRoom = searchParams.get("room") || sessionStorage.getItem("visits_room") || "";
    const nextStatus = normalizeVisitStatus(searchParams.get("status") || sessionStorage.getItem("visits_status"));
    const nextDate = searchParams.get("date") || sessionStorage.getItem("visits_date") || "";

    setActiveTab((prev) => (prev === nextTab ? prev : nextTab));
    setSelectedRoom((prev) => (prev === nextRoom ? prev : nextRoom));
    setSelectedStatus((prev) => (prev === nextStatus ? prev : nextStatus));
    setSelectedDate((prev) => (prev === nextDate ? prev : nextDate));
  }, [searchParams]);

  useEffect(() => {
    if (location.pathname !== "/visits") return;
    const nextParams = new URLSearchParams(searchParams);

    if (activeTab !== VISIT_DEFAULT_TAB) nextParams.set("tab", activeTab);
    else nextParams.delete("tab");

    if (selectedRoom) nextParams.set("room", selectedRoom);
    else nextParams.delete("room");

    if (selectedStatus !== VISIT_DEFAULT_STATUS) nextParams.set("status", selectedStatus);
    else nextParams.delete("status");

    if (selectedDate) nextParams.set("date", selectedDate);
    else nextParams.delete("date");

    if (nextParams.toString() !== searchParams.toString()) {
      setSearchParams(nextParams, { replace: true });
    }

    sessionStorage.setItem("visits_tab", activeTab);
    sessionStorage.setItem("visits_room", selectedRoom);
    sessionStorage.setItem("visits_status", selectedStatus);
    sessionStorage.setItem("visits_date", selectedDate);
    sessionStorage.setItem("visits_my_patients", showMyPatientsOnly.toString());
  }, [activeTab, location.pathname, searchParams, selectedDate, selectedRoom, selectedStatus, showMyPatientsOnly, setSearchParams]);

  useEffect(() => {
    if (!filterDialogOpen) {
      setRoomPopoverOpen(false);
      return;
    }

    setDraftSelectedDate(selectedDate);
    setDraftSelectedRoom(selectedRoom);
    setDraftSelectedStatus(selectedStatus);
    setDraftShowMyPatientsOnly(showMyPatientsOnly);
  }, [filterDialogOpen, selectedDate, selectedRoom, selectedStatus, showMyPatientsOnly]);

  useEffect(() => {
    if (isDoctor && !sessionStorage.getItem("visits_my_patients")) {
      setShowMyPatientsOnly(true);
    }
  }, [isDoctor]);

  useEffect(() => {
    setPageTitle("Kunjungan");
    loadRooms();
  }, [isAdmin]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearchQuery(searchInput.trim());
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    setPageIndex(0);
  }, [activeTab, selectedDate, selectedRoom, selectedStatus, showMyPatientsOnly, searchQuery]);

  const loadRooms = async () => {
    try {
      // Admin can see all rooms, regular users only see assigned rooms
      const response = isAdmin
        ? await roomsApi.getAll({ limit: 200, lite: true }) // Request active rooms for admin
        : await roomsApi.getMyAssignedRooms();

      // Filter: hanya yang aktif dan bukan gudang farmasi
      const allRooms = response.data.data || [];

      const filteredRooms = allRooms.filter((room: Room) => {
        const isActive = room.is_active === true;
        const notGudang = room.room_type !== "gudang_farmasi";
        return isActive && notGudang;
      });

      setRooms(filteredRooms);
    } catch (error) {
      console.error("Failed to load rooms:", error);
    }
  };

  const loadVisits = useCallback(async (isPolling = false) => {
    if (!isPolling) setLoading(true);
    try {
      const params: Parameters<typeof visitsApi.getPaginated>[0] = {
        page: pageIndex + 1,
        limit: pageSize,
        visit_type: activeTab,
        include_tab_counts: true,
      };

      // Only add date filter if date is selected
      if (selectedDate) {
        params.start_date = selectedDate;
        params.end_date = selectedDate;
      }

      // Only add room_id filter if a room is selected
      if (selectedRoom) {
        params.room_id = Number(selectedRoom);
      }

      // Handle status filter
      if (selectedStatus === "active") {
        // Active means: waiting, in_queue, in_progress (not completed)
        params.status = "waiting,in_queue,in_progress";
      } else if (selectedStatus === "all") {
        // Exclude "scheduled" (Mobile JKN pending checkin) by default when "all" status is selected
        params.exclude_status = "scheduled";
      } else {
        params.status = selectedStatus;
      }

      if (showMyPatientsOnly && user?.employee_id) {
        params.doctor_id = user.employee_id;
      }

      if (searchQuery) {
        params.search = searchQuery;
      }

      const response = await visitsApi.getPaginated(params);
      const data = response.data?.data || [];
      setVisits(data);
      setTotalRows(response.data?.meta?.total ?? data.length);
      if (response.data?.meta?.tab_counts) {
        setTabCounts(response.data.meta.tab_counts);
      }
    } catch (error: any) {
      if (!isPolling) {
        console.error("Failed to load visits:", error);
        toast({
          title: "Gagal memuat kunjungan",
          description: error.response?.data?.error || "Terjadi kesalahan",
          variant: "destructive",
        });
      }
    } finally {
      if (!isPolling) setLoading(false);
    }
  }, [activeTab, pageIndex, pageSize, searchQuery, selectedDate, selectedRoom, selectedStatus, showMyPatientsOnly, user?.employee_id, toast]);

  useEffect(() => {
    // Load visits on mount and when filters or user data changes
    loadVisits();
    // Silent auto refresh every 30 seconds
    const interval = setInterval(() => {
      loadVisits(true);
    }, 30000);
    return () => clearInterval(interval);
  }, [loadVisits]);

  const handleCallQueue = async (visit: Visit) => {
    if (!visit.room_queue) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Kunjungan ini tidak memiliki nomor antrian",
      });
      return;
    }

    setCallingId(visit.id);
    try {
      const response = await roomQueuesApi.callQueue(visit.room_queue.id);

      if (response.data) {
        queueSharedAnnouncement({
          id: `${response.data.id}-${getRoomQueueAnnouncementVersion(response.data)}`,
          kind: "room",
          speechText: buildRoomAnnouncementText(
            response.data.queue_number,
            response.data.room?.name || visit.room?.name
          ),
        });
      }

      toast({
        title: "Antrian Dipanggil",
        description: `Nomor antrian ${visit.room_queue.queue_number} - ${formatPatientName(visit.registration?.patient?.nama_lengkap, visit.registration?.patient?.jenis_kelamin, undefined, visit.registration?.patient?.tanggal_lahir)}`,
      });

      loadVisits();
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.response?.data?.error || "Gagal memanggil antrian",
      });
    } finally {
      setCallingId(null);
    }
  };

  const handleRecallQueue = async (visit: Visit) => {
    if (!visit.room_queue) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Kunjungan ini tidak memiliki nomor antrian",
      });
      return;
    }

    setRecallingId(visit.id);
    try {
      const response = await roomQueuesApi.callQueue(visit.room_queue.id);

      if (response.data) {
        queueSharedAnnouncement({
          id: `${response.data.id}-${getRoomQueueAnnouncementVersion(response.data)}`,
          kind: "room",
          speechText: buildRoomAnnouncementText(
            response.data.queue_number,
            response.data.room?.name || visit.room?.name
          ),
        });
      }

      toast({
        title: "Antrian Dipanggil Ulang",
        description: `Nomor antrian ${visit.room_queue.queue_number} - ${formatPatientName(visit.registration?.patient?.nama_lengkap, visit.registration?.patient?.jenis_kelamin, undefined, visit.registration?.patient?.tanggal_lahir)}`,
      });

      loadVisits();
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error",
        description:
          error.response?.data?.error || "Gagal memanggil ulang antrian",
      });
    } finally {
      setRecallingId(null);
    }
  };

  const handleAcceptPatient = async (visit: Visit) => {
    setAcceptingId(visit.id);
    try {
      await visitsApi.acceptVisit(visit.id);

      toast({
        title: "Pasien Diterima",
        description: `${formatPatientName(visit.registration?.patient?.nama_lengkap, visit.registration?.patient?.jenis_kelamin, undefined, visit.registration?.patient?.tanggal_lahir)} telah diterima untuk pemeriksaan`,
      });

      loadVisits();
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.response?.data?.error || "Gagal menerima pasien",
      });
    } finally {
      setAcceptingId(null);
    }
  };

  const handleViewDetail = async (visit: Visit) => {
    const isPharmacyVisit = visit.visit_type === "pharmacy" || visit.room?.service_type === "farmasi";
    if (!isPharmacyVisit) {
      navigate(`/visits/${visit.id}`);
      return;
    }

    try {
      const ordersRes = await medicineOrdersApi.getAll({ pharmacy_visit_id: visit.id });
      const activeOrders = (ordersRes.data || []).filter((order) => order.status !== "cancelled");

      let hasCompletedFinalReview = false;
      let needsInitialReview = false;

      for (const order of activeOrders) {
        let reviewData: any = null;
        try {
          const reviewRes = await medicineOrdersApi.getReview(order.id);
          reviewData = reviewRes.data;
        } catch {
          reviewData = null;
        }

        if (reviewData?.final_review_completed) {
          hasCompletedFinalReview = true;
        }

        if (order.status === "pending" && !reviewData?.initial_review_completed) {
          needsInitialReview = true;
        }
      }

      if (!hasCompletedFinalReview && needsInitialReview) {
        setPendingPharmacyReviewVisit(visit);
        return;
      }
    } catch {
      // Fall back to opening the workstation if the pre-check fails.
    }

    navigate(`/visits/${visit.id}`);
  };

  useEffect(() => {
    if (!pendingPharmacyReviewVisit) return;

    const frame = window.requestAnimationFrame(() => {
      window.dispatchEvent(
        new CustomEvent(PHARMACY_REVIEW_REQUEST_EVENT, {
          detail: { mode: "initial", lock: false },
        }),
      );
    });

    return () => window.cancelAnimationFrame(frame);
  }, [pendingPharmacyReviewVisit]);

  const handleCancelVisit = async (visit: Visit) => {
    setCancelConfirmVisit(visit);
  };

  const handleConfirmCancelVisit = async () => {
    const visit = cancelConfirmVisit;
    if (!visit) return;
    setCancelConfirmVisit(null);

    setCancellingId(visit.id);
    try {
      await visitsApi.cancelVisit(visit.id);

      toast({
        title: "Kunjungan Dibatalkan",
        description: `Kunjungan ${formatPatientName(visit.registration?.patient?.nama_lengkap, visit.registration?.patient?.jenis_kelamin, undefined, visit.registration?.patient?.tanggal_lahir)} berhasil dibatalkan`,
      });

      loadVisits();
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error",
        description: error.response?.data?.error || "Gagal membatalkan kunjungan",
      });
    } finally {
      setCancellingId(null);
    }
  };

  const columns = createVisitColumns({
    activeTab,
    onCallQueue: handleCallQueue,
    onRecallQueue: handleRecallQueue,
    onAcceptPatient: handleAcceptPatient,
    onCancelVisit: handleCancelVisit,
    onViewDetail: handleViewDetail,
    callingId,
    recallingId,
    acceptingId,
    cancellingId,
    hasCallPermission: hasPermission("room_queues.call"),
    hasAcceptPermission: hasPermission("visits.update"),
    hasViewPermission: hasPermission("medical_records.view") || hasPermission("pharmacy.dispense") || hasPermission("pharmacy.edit") || hasPermission("procedure_orders.perform"),
    hasCancelPermission: hasPermission("visits.delete"),
  });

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
              "h-8 w-[220px] justify-between font-normal text-xs",
              !roomValue && "text-muted-foreground"
            )}
          >
            <span className="truncate">
              {roomValue
                ? (() => {
                  const r = rooms.find((r) => r.id.toString() === roomValue);
                  return r ? r.name : `Semua ${currentTab.label}`;
                })()
                : `Semua ${currentTab.label}`}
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
                  Semua {currentTab.label}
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
          className="h-8 w-8 text-muted-foreground hover:text-foreground"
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
    selectedStatus !== "active";

  const handleVisitTabChange = (tabKey: string) => {
    setActiveTab(tabKey);
    setSelectedRoom("");
    setRoomPopoverOpen(false);
  };

  return (
    <PageShell>
      <PageHeader
        title="Kunjungan Pasien"
        description="Kelola antrean dan pelayanan kunjungan per unit"
        count={visits.length}
        actions={
          <div className="flex items-center gap-1.5">
            {selectedRoom && (
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-xs"
                onClick={() => window.open(`/room-queue/display/${selectedRoom}`, "_blank")}
              >
                <Tv className="mr-1.5 h-3.5 w-3.5" />
                Display Ruangan
              </Button>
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
            <SimpleTooltip content="Display Antrean Ruangan">
              <Button
                variant={displayPanelOpen ? "secondary" : "outline"}
                size="icon"
                className="h-8 w-8 rounded-[5px]"
                onClick={() => setDisplayPanelOpen(!displayPanelOpen)}
              >
                <ScreenShare className="h-3.5 w-3.5" />
              </Button>
            </SimpleTooltip>
            <SimpleTooltip content="Muat Ulang Data">
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8 rounded-[5px]"
                onClick={() => {
                  loadVisits();
                }}
              >
                <RefreshCcw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
              </Button>
            </SimpleTooltip>
          </div>
        }
      />
      <div className="border-b border-[var(--line)] bg-[var(--canvas)] px-4 py-2.5 flex items-center justify-between gap-3">
        <div className="inline-flex min-w-0 max-w-full overflow-x-auto items-center gap-0.5 rounded-[6px] border border-[var(--line)] bg-[var(--rail)] p-0.5">
          {availableTabs.map((tab) => {
            const isActive = activeTab === tab.key;
            const tabCount = tabBadgeCounts[tab.key] ?? 0;

            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => handleVisitTabChange(tab.key)}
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
          <div className="text-[11px] font-mono text-[var(--wa)] whitespace-nowrap shrink-0 flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--wa)]" />
            Filter aktif
          </div>
        )}
      </div>

      <Dialog open={filterDialogOpen} onOpenChange={setFilterDialogOpen}>
        <DialogContent className="max-w-xl p-0 gap-0 overflow-hidden">
          <DialogHeader className="px-5 py-3.5 border-b border-[var(--line)] bg-[var(--canvas)] space-y-0.5 text-left">
            <DialogTitle className="text-sm font-bold uppercase tracking-tight text-[var(--ink)]">
              Filter Kunjungan
            </DialogTitle>
            <DialogDescription className="text-[11px] font-mono text-[var(--ink-3)]">
              Jenis kunjungan dipilih dari strip tab utama. Modal ini khusus penyaringan operasional.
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
                  className="h-8 w-full rounded-[5px] bg-[var(--canvas)] font-mono text-xs"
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

            <div className="grid gap-3 px-5 py-3.5 sm:grid-cols-[140px_minmax(0,1fr)] sm:items-start">
              <div className="pt-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">Ruangan</p>
              </div>
              <div className="space-y-1.5">
                {renderRoomFilterSlot(draftSelectedRoom, setDraftSelectedRoom)}
              </div>
            </div>

            <div className="grid gap-3 px-5 py-3.5 sm:grid-cols-[140px_minmax(0,1fr)] sm:items-start">
              <div className="pt-1">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">Status</p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {VISIT_STATUS_OPTIONS.map((option) => {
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
            {isDoctor && (
              <div className="grid gap-3 px-5 py-3.5 sm:grid-cols-[140px_minmax(0,1fr)] sm:items-start">
                <div className="pt-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">Tampilan Pasien</p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className={cn(
                      "h-7 rounded-[5px] border px-2.5 text-xs transition-colors",
                      draftShowMyPatientsOnly
                        ? "border-[var(--wa)] bg-[var(--wa-tint)] text-[var(--wa)] font-semibold hover:bg-[var(--wa-tint)] hover:text-[var(--wa)]"
                        : "border-[var(--line)] bg-[var(--canvas)] text-[var(--ink-2)] hover:border-[var(--line-strong)] hover:text-[var(--ink)]"
                    )}
                    onClick={() => setDraftShowMyPatientsOnly(true)}
                  >
                    Hanya Pasien Saya
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className={cn(
                      "h-7 rounded-[5px] border px-2.5 text-xs transition-colors",
                      !draftShowMyPatientsOnly
                        ? "border-[var(--wa)] bg-[var(--wa-tint)] text-[var(--wa)] font-semibold hover:bg-[var(--wa-tint)] hover:text-[var(--wa)]"
                        : "border-[var(--line)] bg-[var(--canvas)] text-[var(--ink-2)] hover:border-[var(--line-strong)] hover:text-[var(--ink)]"
                    )}
                    onClick={() => setDraftShowMyPatientsOnly(false)}
                  >
                    Semua Pasien di Ruangan
                  </Button>
                </div>
              </div>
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
                setDraftSelectedStatus("active");
                setDraftShowMyPatientsOnly(isDoctor);
              }}
            >
              Reset Filter
            </Button>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 rounded-[5px] px-3 text-xs"
                onClick={() => setFilterDialogOpen(false)}
              >
                Batal
              </Button>
              <Button
                type="button"
                variant="brand"
                size="sm"
                onClick={() => {
                  setFilterDialogOpen(false);
                  setSelectedDate(draftSelectedDate);
                  setSelectedRoom(draftSelectedRoom);
                  setSelectedStatus(draftSelectedStatus);
                  setShowMyPatientsOnly(draftShowMyPatientsOnly);
                }}
                className="h-8 rounded-[5px] px-3.5 text-xs"
              >
                Terapkan
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {displayPanelOpen && (
        <div className="border-b border-border px-4 py-2">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold">Display Per Ruangan</h3>
              <p className="text-xs text-muted-foreground">Buka display antrean per ruangan dengan suara pengumuman</p>
            </div>
            <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => navigate("/settings/display")}>
              <Tv className="mr-1 h-3 w-3" />
              Pengaturan Display
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            {rooms.length === 0 ? (
              <span className="text-xs text-muted-foreground">Tidak ada ruangan</span>
            ) : (
              rooms.map((room) => (
                <Button
                  key={room.id}
                  variant="outline"
                  size="sm"
                  className="h-8 text-xs"
                  onClick={() => window.open(`/room-queue/display/${room.id}`, "_blank")}
                >
                  <Volume2 className="mr-1.5 h-3 w-3" />
                  {room.name}
                  <ExternalLink className="ml-1.5 h-2.5 w-2.5 text-muted-foreground" />
                </Button>
              ))
            )}
          </div>
        </div>
      )}
      <PageContent noPadding className="relative">
        {loading && visits.length === 0 ? (
          <TableRowsSkeleton rows={8} columns={6} />
        ) : (
          <>
            {loading && (
              <div className="absolute inset-0 z-10 flex items-center justify-center bg-background/50 backdrop-blur-[1px]">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
              </div>
            )}
            <DataTable
              columns={columns}
              data={visits}
              searchPlaceholder="Cari nomor RM, nama pasien, nomor kunjungan..."
              pageSize={pageSize}
              onPageSizeChange={setPageSize}
              pageIndex={pageIndex}
              onPageIndexChange={setPageIndex}
              manualPagination
              totalRows={totalRows}
              globalFilterValue={searchInput}
              onGlobalFilterValueChange={setSearchInput}
              tableId={`visits-${activeTab}`}
              hideRowCount
            />
          </>
        )}
      </PageContent>

      <AlertDialog
        open={!!cancelConfirmVisit}
        onOpenChange={(open) => !open && setCancelConfirmVisit(null)}
      >
        <AlertDialogContent className="max-w-sm">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-sm">Batalkan Kunjungan?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 text-xs">
                <p>Apakah Anda yakin ingin membatalkan kunjungan ini?</p>
                {cancelConfirmVisit && (
                  <dl className="border rounded-md px-3 py-2 space-y-1">
                    <div className="flex justify-between">
                      <dt className="text-muted-foreground">Pasien</dt>
                      <dd className="font-medium">{formatPatientName(cancelConfirmVisit.registration?.patient?.nama_lengkap, cancelConfirmVisit.registration?.patient?.jenis_kelamin, undefined, cancelConfirmVisit.registration?.patient?.tanggal_lahir)}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-muted-foreground">No. RM</dt>
                      <dd className="font-mono">{cancelConfirmVisit.registration?.patient?.no_rm}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-muted-foreground">Ruangan</dt>
                      <dd>{cancelConfirmVisit.room?.name}</dd>
                    </div>
                  </dl>
                )}
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-8 text-xs">Batal</AlertDialogCancel>
            <AlertDialogAction
              className="h-8 text-xs bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={handleConfirmCancelVisit}
            >
              Ya, Batalkan
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {pendingPharmacyReviewVisit && (
        <div className="hidden">
          <PharmacyReview
            visitId={pendingPharmacyReviewVisit.id}
            onInitialReviewSaved={() => {
              const nextVisitId = pendingPharmacyReviewVisit.id;
              setPendingPharmacyReviewVisit(null);
              navigate(`/visits/${nextVisitId}`);
            }}
          />
        </div>
      )}
    </PageShell>
  );
}
