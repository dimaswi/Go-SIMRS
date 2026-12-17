import { useState, useEffect, useCallback, useMemo } from "react";
import { useParams, Link, useSearchParams, useNavigate } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageShell, PageHeader, PageToolbar, PageContent } from "@/components/layout/page-shell";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { roomsApi, type Room, type RoomUnit, type Bed, masterDataApi, type MasterData } from "@/lib/api";
import { useToast } from "@/hooks/use-toast";
import { setPageTitle } from "@/lib/page-title";
import {
  BedDouble,
  User,
  Calendar,
  ChevronLeft,
  RefreshCw,
  Building2,
  Layers,
  ExternalLink,
  Copy,
  Loader2,
  Search,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";

const STATUS_META: Record<
  string,
  {
    label: string;
    tileClass: string;
    iconBgClass: string;
    dotClass: string;
    textClass: string;
  }
> = {
  available: {
    label: "Tersedia",
    tileClass: "border-emerald-200 bg-emerald-50/40 hover:border-emerald-400 hover:bg-emerald-50/80 dark:border-emerald-900/60 dark:bg-emerald-950/20",
    iconBgClass: "bg-emerald-500 text-white",
    dotClass: "bg-emerald-500",
    textClass: "text-emerald-700 dark:text-emerald-400",
  },
  occupied: {
    label: "Terisi",
    tileClass: "border-sky-300 bg-sky-50/50 hover:border-sky-500 hover:bg-sky-50/90 dark:border-sky-900/70 dark:bg-sky-950/30",
    iconBgClass: "bg-sky-600 text-white",
    dotClass: "bg-sky-600",
    textClass: "text-sky-700 dark:text-sky-400",
  },
  reserved: {
    label: "Dipesan",
    tileClass: "border-amber-200 bg-amber-50/40 hover:border-amber-400 dark:border-amber-900/60 dark:bg-amber-950/20",
    iconBgClass: "bg-amber-500 text-white",
    dotClass: "bg-amber-500",
    textClass: "text-amber-700 dark:text-amber-400",
  },
  cleaning: {
    label: "Cleaning",
    tileClass: "border-purple-200 bg-purple-50/40 hover:border-purple-400 dark:border-purple-900/60 dark:bg-purple-950/20",
    iconBgClass: "bg-purple-500 text-white",
    dotClass: "bg-purple-500",
    textClass: "text-purple-700 dark:text-purple-400",
  },
  maintenance: {
    label: "Maintenance",
    tileClass: "border-neutral-200 bg-neutral-100/60 hover:border-neutral-400 dark:border-neutral-800 dark:bg-neutral-900/50",
    iconBgClass: "bg-neutral-400 text-white",
    dotClass: "bg-neutral-400",
    textClass: "text-neutral-600 dark:text-neutral-400",
  },
};

function getStatusMeta(status?: string) {
  return STATUS_META[(status || "").toLowerCase()] || STATUS_META.maintenance;
}

export default function RoomMonitoring() {
  const { id: roomId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { toast } = useToast();

  const [room, setRoom] = useState<Room | null>(null);
  const [units, setUnits] = useState<RoomUnit[]>([]);
  const [masterData, setMasterData] = useState<Record<string, MasterData[]>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [selectedFloor, setSelectedFloor] = useState<number>(() => {
    const floorParam = searchParams.get("floor");
    return floorParam ? parseInt(floorParam, 10) || 1 : 1;
  });
  const [selectedUnitId, setSelectedUnitId] = useState<number | null>(() => {
    const unitParam = searchParams.get("unit");
    return unitParam ? parseInt(unitParam, 10) || null : null;
  });
  const [selectedBed, setSelectedBed] = useState<Bed | null>(null);
  const [selectedBedUnitName, setSelectedBedUnitName] = useState<string>("");
  const [patientDialogOpen, setPatientDialogOpen] = useState(false);
  const [initialLoadDone, setInitialLoadDone] = useState(false);

  const updateUrlParams = useCallback(
    (floor: number, unitId: number | null, bedId: number | null) => {
      const params = new URLSearchParams();
      params.set("floor", floor.toString());
      if (unitId) params.set("unit", unitId.toString());
      if (bedId) params.set("bed", bedId.toString());
      setSearchParams(params, { replace: true });
    },
    [setSearchParams]
  );

  const loadData = useCallback(
    async (isRefresh = false) => {
      if (!roomId) return;
      if (isRefresh) setRefreshing(true);

      try {
        const [roomRes, masterDataRes] = await Promise.all([
          roomsApi.getById(parseInt(roomId, 10)),
          masterDataApi.getMultiple(["bed_status", "bed_type", "room_class"]),
        ]);

        const roomData = roomRes.data.data;
        setRoom(roomData);
        setUnits(roomData.units || []);
        setMasterData(masterDataRes.data.data || {});
        setPageTitle(`Monitoring - ${roomData.name}`);

        if (!initialLoadDone) {
          const bedParam = searchParams.get("bed");
          if (bedParam) {
            const bedId = parseInt(bedParam, 10);
            for (const unit of roomData.units || []) {
              const bed = (unit.beds || []).find((b: Bed) => b.id === bedId);
              if (bed) {
                setSelectedBed(bed);
                setSelectedBedUnitName(unit.name);
                setPatientDialogOpen(true);
                break;
              }
            }
          }
          setInitialLoadDone(true);
        }
      } catch {
        toast({
          variant: "destructive",
          title: "Error!",
          description: "Gagal memuat data ruangan.",
        });
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [roomId, toast, searchParams, initialLoadDone]
  );

  useEffect(() => {
    loadData();
    const dataInterval = setInterval(() => loadData(false), 30000);
    return () => clearInterval(dataInterval);
  }, [loadData]);

  const copyPublicUrl = () => {
    const publicUrl = `${window.location.origin}/display/bed-monitoring/${roomId}`;
    navigator.clipboard
      .writeText(publicUrl)
      .then(() => {
        toast({
          variant: "success",
          title: "URL Disalin!",
          description: "URL publik berhasil disalin ke clipboard.",
        });
      })
      .catch(() => {
        toast({
          variant: "destructive",
          title: "Gagal!",
          description: "Gagal menyalin URL ke clipboard.",
        });
      });
  };

  const openPublicUrl = () => {
    const publicUrl = `${window.location.origin}/display/bed-monitoring/${roomId}`;
    window.open(publicUrl, "_blank");
  };

  const getMasterDataName = (category: string, code: string): string => {
    const items = masterData[category] || [];
    const item = items.find((i) => i.code === code);
    return item?.name || code;
  };

  const availableFloors = useMemo(
    () => (room ? Array.from({ length: Math.max(1, room.total_floors || 1) }, (_, i) => i + 1) : [1]),
    [room]
  );

  const floorUnits = useMemo(() => {
    return units
      .filter((unit) => (unit.floor || 1) === selectedFloor)
      .map((unit) => ({
        ...unit,
        beds: [...(unit.beds || [])].sort((a, b) =>
          (a.bed_number || "").localeCompare(b.bed_number || "", undefined, { numeric: true, sensitivity: "base" })
        ),
      }))
      .sort((a, b) =>
        (a.name || "").localeCompare(b.name || "", undefined, { numeric: true, sensitivity: "base" })
      );
  }, [units, selectedFloor]);

  const visibleUnits = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return floorUnits
      .filter((u) => (selectedUnitId ? u.id === selectedUnitId : true))
      .map((u) => {
        const beds = u.beds.filter((bed) => {
          if (statusFilter !== "all" && bed.status !== statusFilter) return false;
          if (!q) return true;
          const unitMatch = (u.name || "").toLowerCase().includes(q);
          const bedMatch = (bed.bed_number || "").toLowerCase().includes(q);
          const patientMatch = (bed.current_patient?.name || "").toLowerCase().includes(q);
          const rmMatch = (bed.current_patient?.medical_record_number || "").toLowerCase().includes(q);
          return unitMatch || bedMatch || patientMatch || rmMatch;
        });
        return { ...u, beds };
      })
      .filter((u) => u.beds.length > 0);
  }, [floorUnits, selectedUnitId, statusFilter, searchQuery]);

  const stats = useMemo(() => {
    let total = 0;
    let available = 0;
    let occupied = 0;
    let reserved = 0;
    let maintenance = 0;

    units.forEach((unit) => {
      (unit.beds || []).forEach((bed) => {
        total++;
        switch (bed.status) {
          case "available":
            available++;
            break;
          case "occupied":
            occupied++;
            break;
          case "reserved":
            reserved++;
            break;
          case "maintenance":
          case "cleaning":
            maintenance++;
            break;
        }
      });
    });

    const occupancyPct = total > 0 ? Math.round((occupied / total) * 100) : 0;
    return { total, available, occupied, reserved, maintenance, occupancyPct };
  }, [units]);

  const handleBedClick = (bed: Bed, unitName: string) => {
    setSelectedBed(bed);
    setSelectedBedUnitName(unitName);
    setPatientDialogOpen(true);
    updateUrlParams(selectedFloor, selectedUnitId, bed.id);
  };

  const handleDialogClose = (open: boolean) => {
    setPatientDialogOpen(open);
    if (!open) {
      updateUrlParams(selectedFloor, selectedUnitId, null);
    }
  };

  const handleFloorChange = (floor: number) => {
    setSelectedFloor(floor);
    setSelectedUnitId(null);
    updateUrlParams(floor, null, null);
  };

  const handleUnitChange = (unitId: number | null) => {
    setSelectedUnitId(unitId);
    updateUrlParams(selectedFloor, unitId, null);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!room) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center p-4 gap-3">
        <p className="text-sm text-muted-foreground">Ruangan tidak ditemukan</p>
        <Button variant="outline" size="sm" className="rounded-none" asChild>
          <Link to="/bed-monitoring">
            <ChevronLeft className="h-4 w-4 mr-1.5" />
            Kembali
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <PageShell>
      <PageHeader
        icon={Building2}
        title={room.name}
        description={`Monitoring Bed • ${room.code} • Okupansi ${stats.occupancyPct}%`}
        count={stats.total}
        onBack={() => navigate("/bed-monitoring")}
        badges={
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
            <Badge variant="outline" className="rounded-none border-emerald-300 bg-emerald-50 text-emerald-700">
              Tersedia: {stats.available}
            </Badge>
            <Badge variant="outline" className="rounded-none border-sky-300 bg-sky-50 text-sky-700">
              Terisi: {stats.occupied}
            </Badge>
            {stats.reserved > 0 && (
              <Badge variant="outline" className="rounded-none border-amber-300 bg-amber-50 text-amber-700">
                Dipesan: {stats.reserved}
              </Badge>
            )}
          </div>
        }
        actions={
          <div className="flex items-center gap-1.5">
            <Button variant="outline" size="sm" onClick={copyPublicUrl} className="hidden sm:flex h-8 rounded-none text-xs">
              <Copy className="h-3.5 w-3.5 mr-1.5" />
              Salin URL
            </Button>
            <Button variant="outline" size="sm" onClick={openPublicUrl} className="h-8 rounded-none text-xs">
              <ExternalLink className="h-3.5 w-3.5 md:mr-1.5" />
              <span className="hidden md:inline">Display</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => loadData(true)}
              disabled={refreshing}
              className="h-8 rounded-none text-xs"
            >
              <RefreshCw className={cn("h-3.5 w-3.5 md:mr-1.5", refreshing && "animate-spin")} />
              <span className="hidden md:inline">Refresh</span>
            </Button>
          </div>
        }
      />

      <PageToolbar className="flex-col items-stretch gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
            <div className="relative w-full max-w-xs">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-neutral-400" />
              <Input
                placeholder="Cari kamar, nomor bed, nama pasien, No. RM..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-8 h-8 text-xs rounded-none border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 shadow-none"
              />
            </div>

            {availableFloors.length > 1 && (
              <div className="flex items-center gap-1 border-l border-neutral-200 dark:border-neutral-800 pl-2">
                {availableFloors.map((floor) => (
                  <Button
                    key={floor}
                    type="button"
                    size="sm"
                    variant={selectedFloor === floor ? "default" : "outline"}
                    className="h-7 rounded-none px-2.5 text-xs"
                    onClick={() => handleFloorChange(floor)}
                  >
                    Lt. {floor}
                  </Button>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {[
              { key: "all", label: "Semua Status" },
              { key: "occupied", label: "Terisi", dot: "bg-sky-600" },
              { key: "available", label: "Tersedia", dot: "bg-emerald-500" },
              { key: "reserved", label: "Dipesan", dot: "bg-amber-500" },
              { key: "cleaning", label: "Cleaning", dot: "bg-purple-500" },
              { key: "maintenance", label: "Maintenance", dot: "bg-neutral-400" },
            ].map((item) => (
              <Button
                key={item.key}
                type="button"
                size="sm"
                variant={statusFilter === item.key ? "secondary" : "ghost"}
                className={cn(
                  "h-7 rounded-none px-2 text-xs border",
                  statusFilter === item.key
                    ? "border-neutral-400 dark:border-neutral-600 font-semibold"
                    : "border-transparent"
                )}
                onClick={() => setStatusFilter(item.key)}
              >
                {item.dot && <span className={cn("mr-1.5 inline-block h-2 w-2 rounded-full", item.dot)} />}
                {item.label}
              </Button>
            ))}
          </div>
        </div>

        {floorUnits.length > 0 && (
          <div className="flex flex-wrap items-center gap-1 pt-1 border-t border-neutral-200/70 dark:border-neutral-800/70">
            <Button
              type="button"
              size="sm"
              variant={selectedUnitId === null ? "default" : "outline"}
              className="h-7 rounded-none px-2.5 text-xs"
              onClick={() => handleUnitChange(null)}
            >
              Semua Kamar ({floorUnits.length})
            </Button>
            {floorUnits.map((unit) => {
              const avail = unit.beds.filter((b) => b.status === "available").length;
              const tot = unit.beds.length;
              const isSelected = selectedUnitId === unit.id;
              return (
                <Button
                  key={unit.id}
                  type="button"
                  size="sm"
                  variant={isSelected ? "default" : "outline"}
                  className="h-7 rounded-none px-2.5 text-xs gap-1.5"
                  onClick={() => handleUnitChange(unit.id)}
                >
                  <span>{unit.name}</span>
                  <span
                    className={cn(
                      "font-mono text-[10px]",
                      isSelected ? "opacity-80" : avail > 0 ? "text-emerald-600" : "text-red-600"
                    )}
                  >
                    {avail}/{tot}
                  </span>
                </Button>
              );
            })}
          </div>
        )}
      </PageToolbar>

      <PageContent noPadding>
        {visibleUnits.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center py-14 text-center">
            <BedDouble className="h-10 w-10 text-muted-foreground mb-3" />
            <p className="text-sm text-muted-foreground">
              {searchQuery || statusFilter !== "all" || selectedUnitId !== null
                ? "Tidak ada bed yang sesuai dengan filter pencarian"
                : "Tidak ada unit/kamar pada lantai ini"}
            </p>
          </div>
        ) : (
          <TooltipProvider delayDuration={150}>
            <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {visibleUnits.map((unit) => {
                const availCount = unit.beds.filter((b) => b.status === "available").length;
                return (
                  <div key={unit.id} className="px-4 py-4">
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-neutral-800 dark:text-neutral-200">
                        <Layers className="size-3.5 text-muted-foreground" />
                        <span>{unit.name}</span>
                        <span className="font-mono font-normal text-[11px] text-muted-foreground normal-case">
                          (Lt. {unit.floor || 1})
                        </span>
                      </div>
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {availCount}/{unit.beds.length} tersedia
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2.5">
                      {unit.beds.map((bed) => {
                        const meta = getStatusMeta(bed.status);
                        const hasPatient = bed.status === "occupied" && Boolean(bed.current_patient);

                        return (
                          <Tooltip key={bed.id}>
                            <TooltipTrigger asChild>
                              <button
                                type="button"
                                onClick={() => handleBedClick(bed, unit.name)}
                                className={cn(
                                  "group flex flex-col items-center justify-between border p-2.5 text-center transition-colors cursor-pointer",
                                  meta.tileClass
                                )}
                              >
                                <div className="w-full flex items-center gap-1.5 mb-2">
                                  <span className={cn("h-1.5 w-1.5 rounded-full shrink-0", meta.dotClass)} />
                                  <span className={cn("text-[10px] font-bold uppercase tracking-wider truncate", meta.textClass)}>
                                    {meta.label}
                                  </span>
                                </div>

                                <div className={cn("size-10 flex items-center justify-center mb-2", meta.iconBgClass)}>
                                  <BedDouble className="size-5" />
                                </div>

                                <div className="w-full min-w-0">
                                  <div className="font-mono text-xs font-bold text-neutral-900 dark:text-white truncate">
                                    {bed.bed_number}
                                  </div>
                                  <div className="text-[11px] text-muted-foreground truncate mt-0.5">
                                    {hasPatient ? bed.current_patient?.name || "Terisi" : "Kosong"}
                                  </div>
                                </div>
                              </button>
                            </TooltipTrigger>
                            <TooltipContent side="top" className="max-w-xs">
                              <p className="font-semibold">
                                {unit.name} • Bed {bed.bed_number}
                              </p>
                              <p className="text-xs capitalize">{getMasterDataName("bed_status", bed.status)}</p>
                              {hasPatient && (
                                <div className="mt-1 pt-1 border-t">
                                  <p className="text-xs flex items-center gap-1">
                                    <User className="h-3 w-3" />
                                    {bed.current_patient?.name || "N/A"}
                                  </p>
                                  <p className="text-xs text-muted-foreground">Klik untuk detail pasien</p>
                                </div>
                              )}
                            </TooltipContent>
                          </Tooltip>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </TooltipProvider>
        )}
      </PageContent>

      {/* Patient Detail Dialog */}
      <Dialog open={patientDialogOpen} onOpenChange={handleDialogClose}>
        <DialogContent className="sm:max-w-lg rounded-none p-0 gap-0 overflow-hidden">
          <DialogHeader className="px-5 py-3.5 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/40">
            <DialogTitle className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider">
              <BedDouble className="h-4 w-4" />
              {selectedBedUnitName ? `${selectedBedUnitName} • ` : ""}Bed {selectedBed?.bed_number}
            </DialogTitle>
          </DialogHeader>
          {selectedBed && (
            <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
              {selectedBed.current_patient ? (
                <>
                  <div className="flex items-center gap-3 pb-3 border-b border-neutral-200 dark:border-neutral-800">
                    <div className="size-11 bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 flex items-center justify-center shrink-0">
                      <User className="size-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-base text-foreground truncate">
                        {selectedBed.current_patient.name || "N/A"}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground font-mono">
                        <span>RM: {selectedBed.current_patient.medical_record_number || "-"}</span>
                        {selectedBed.current_patient.gender && (
                          <>
                            <span>•</span>
                            <span className="font-sans">
                              {selectedBed.current_patient.gender === "L" ? "Laki-laki" : "Perempuan"}
                            </span>
                          </>
                        )}
                        {selectedBed.current_patient.age !== undefined && selectedBed.current_patient.age > 0 && (
                          <>
                            <span>•</span>
                            <span className="font-sans">{selectedBed.current_patient.age} thn</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    {selectedBed.current_patient.nik && (
                      <div className="border border-neutral-200 dark:border-neutral-800 p-2.5">
                        <p className="text-[10px] uppercase tracking-wider text-muted-foreground">NIK</p>
                        <p className="font-mono font-medium mt-0.5">{selectedBed.current_patient.nik}</p>
                      </div>
                    )}
                    {selectedBed.current_patient.birth_date && (
                      <div className="border border-neutral-200 dark:border-neutral-800 p-2.5">
                        <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Tanggal Lahir</p>
                        <p className="font-medium mt-0.5">
                          {format(new Date(selectedBed.current_patient.birth_date), "dd MMMM yyyy", { locale: idLocale })}
                        </p>
                      </div>
                    )}
                    {selectedBed.current_patient.phone && (
                      <div className="border border-neutral-200 dark:border-neutral-800 p-2.5">
                        <p className="text-[10px] uppercase tracking-wider text-muted-foreground">No. Telepon</p>
                        <p className="font-mono font-medium mt-0.5">{selectedBed.current_patient.phone}</p>
                      </div>
                    )}
                    {selectedBed.current_patient.insurance_type && (
                      <div className="border border-neutral-200 dark:border-neutral-800 p-2.5">
                        <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Jaminan</p>
                        <p className="font-medium mt-0.5">{selectedBed.current_patient.insurance_type}</p>
                        {selectedBed.current_patient.insurance_number && (
                          <p className="font-mono text-[11px] text-muted-foreground">
                            {selectedBed.current_patient.insurance_number}
                          </p>
                        )}
                      </div>
                    )}
                    {selectedBed.current_patient.admission_date && (
                      <div className="border border-neutral-200 dark:border-neutral-800 p-2.5">
                        <p className="text-[10px] uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                          <Calendar className="h-3 w-3" /> Tanggal Masuk
                        </p>
                        <p className="font-medium mt-0.5">
                          {format(new Date(selectedBed.current_patient.admission_date), "dd MMM yyyy, HH:mm", { locale: idLocale })}
                        </p>
                      </div>
                    )}
                    {selectedBed.current_patient.doctor_name && (
                      <div className="border border-neutral-200 dark:border-neutral-800 p-2.5">
                        <p className="text-[10px] uppercase tracking-wider text-muted-foreground">DPJP</p>
                        <p className="font-medium mt-0.5">{selectedBed.current_patient.doctor_name}</p>
                      </div>
                    )}
                  </div>

                  {selectedBed.current_patient.address && (
                    <div className="border border-neutral-200 dark:border-neutral-800 p-2.5 text-xs">
                      <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Alamat</p>
                      <p className="font-medium mt-0.5">{selectedBed.current_patient.address}</p>
                    </div>
                  )}

                  {selectedBed.current_patient.diagnosis && (
                    <div className="border border-neutral-200 dark:border-neutral-800 p-2.5 text-xs">
                      <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Diagnosis</p>
                      <p className="font-medium mt-0.5">{selectedBed.current_patient.diagnosis}</p>
                    </div>
                  )}

                  <div className="flex items-center gap-2 pt-3 border-t border-neutral-200 dark:border-neutral-800">
                    {selectedBed.current_patient.visit_id && (
                      <Button asChild size="sm" className="flex-1 rounded-none h-8 text-xs">
                        <Link to={`/visits/${selectedBed.current_patient.visit_id}`}>
                          <ExternalLink className="h-3.5 w-3.5 mr-1.5" />
                          Lihat Kunjungan
                        </Link>
                      </Button>
                    )}
                    {selectedBed.current_patient.patient_id && (
                      <Button asChild variant="outline" size="sm" className="rounded-none h-8 text-xs">
                        <Link to={`/patient-search/${selectedBed.current_patient.patient_id}`}>
                          Profil Pasien
                        </Link>
                      </Button>
                    )}
                    <Button variant="outline" size="sm" className="rounded-none h-8 text-xs" onClick={() => handleDialogClose(false)}>
                      Tutup
                    </Button>
                  </div>
                </>
              ) : (
                <div className="text-center py-6">
                  <div className="size-12 mx-auto bg-neutral-100 dark:bg-neutral-900 flex items-center justify-center mb-3">
                    <BedDouble className="size-6 text-muted-foreground" />
                  </div>
                  <p className="text-sm font-medium text-foreground">Bed ini sedang kosong</p>
                  <p className="text-xs text-muted-foreground mt-1 capitalize">
                    Status: {getMasterDataName("bed_status", selectedBed.status)}
                  </p>
                  <Button variant="outline" size="sm" className="mt-4 rounded-none h-8 text-xs" onClick={() => handleDialogClose(false)}>
                    Tutup
                  </Button>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </PageShell>
  );
}
