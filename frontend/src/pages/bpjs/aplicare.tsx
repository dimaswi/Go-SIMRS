import { useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { setPageTitle } from "@/lib/page-title";
import {
  Loader2,
  RefreshCw,
  Plus,
  Trash2,
  BedDouble,
  Link2,
  Unlink,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { bpjsApi, type AplicareBedItem, type AplicareRefKelasItem, type AplicareRoom } from "@/lib/api/bpjs";
import { BPJSPageFrame, BPJSSectionPanel } from "./shared-page-chrome";

export default function AplicarePage() {
  const { toast } = useToast();

  // State: BPJS bed data
  const [bedData, setBedData] = useState<AplicareBedItem[]>([]);
  const [bedLoading, setBedLoading] = useState(false);

  // State: SIMRS rooms (for assign dialog)
  const [rooms, setRooms] = useState<AplicareRoom[]>([]);
  const [roomsLoading, setRoomsLoading] = useState(false);
  const [refKelas, setRefKelas] = useState<AplicareRefKelasItem[]>([]);

  // State: Assign kamar/bed dialog
  const [showAssign, setShowAssign] = useState(false);
  const [assignRoomId, setAssignRoomId] = useState("");
  const [assignUnitIds, setAssignUnitIds] = useState<number[]>([]);
  const [assignKodeKelas, setAssignKodeKelas] = useState("");
  const [assignKodeRuang, setAssignKodeRuang] = useState("");
  const [assignNamaRuang, setAssignNamaRuang] = useState("");
  const [assignKapasitas, setAssignKapasitas] = useState("");
  const [assignTersedia, setAssignTersedia] = useState("");
  const [assignSubmitting, setAssignSubmitting] = useState(false);

  // State: Delete confirm
  const [deleteItem, setDeleteItem] = useState<AplicareBedItem | null>(null);
  const [deleteSubmitting, setDeleteSubmitting] = useState(false);

  // State: Update loading per item
  const [updatingRoom, setUpdatingRoom] = useState<string | null>(null);

  // State: Link Aplicare room to SIMRS RoomUnit(s)
  const [linkTargetItem, setLinkTargetItem] = useState<AplicareBedItem | null>(null);
  const [linkRoomId, setLinkRoomId] = useState("");
  const [linkUnitIds, setLinkUnitIds] = useState<number[]>([]);
  const [linkSubmitting, setLinkSubmitting] = useState(false);

  useEffect(() => {
    setPageTitle("BPJS Aplicare");
  }, []);

  // Load bed data from BPJS
  const loadBedData = useCallback(async () => {
    setBedLoading(true);
    try {
      const res = await bpjsApi.aplicareReadBed(1, 200);
      setBedData(res.data.data || []);
    } catch (error: any) {
      toast({ variant: "destructive", title: "Gagal", description: error.response?.data?.error || "Gagal memuat data tempat tidur dari BPJS" });
    } finally {
      setBedLoading(false);
    }
  }, [toast]);

  // Load SIMRS rooms
  const loadRooms = useCallback(async () => {
    setRoomsLoading(true);
    try {
      const res = await bpjsApi.aplicareGetRooms();
      setRooms(res.data.data || []);
    } catch (error: any) {
      toast({ variant: "destructive", title: "Gagal", description: error.response?.data?.error || "Gagal memuat data ruangan" });
    } finally {
      setRoomsLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadBedData();
    loadRooms();
  }, [loadBedData, loadRooms]);

  const findSimrsMatchForAplicare = useCallback(
    (itemOrCode: AplicareBedItem | string) => {
      const kodeRuang = (typeof itemOrCode === "string" ? itemOrCode : itemOrCode.koderuang).toLowerCase().trim();
      const kodeKelas = (typeof itemOrCode === "string" ? "" : itemOrCode.kodekelas || "").toLowerCase().trim();
      const namaRuang = (typeof itemOrCode === "string" ? "" : itemOrCode.namaruang || "").toLowerCase().trim();

      // 1. Prioritaskan tautan eksplisit di RoomUnit (aplicare_kode_ruang + aplicare_kode_kelas)
      for (const room of rooms) {
        const matchedUnits = (room.units || []).filter((u) => {
          const uKode = (u.aplicare_kode_ruang || "").toLowerCase().trim();
          const uKelas = (u.aplicare_kode_kelas || "").toLowerCase().trim();
          if (!uKode || uKode !== kodeRuang) return false;
          if (kodeKelas && uKelas && uKelas !== kodeKelas) return false;
          return true;
        });
        if (matchedUnits.length > 0) {
          return { room, units: matchedUnits, isExplicit: true };
        }
      }

      // 2. Fallback kecocokan kode unit (termasuk 10 karakter terakhir)
      for (const room of rooms) {
        const matchedUnits = (room.units || []).filter((u) => {
          const code = (u.code || "").toLowerCase().trim();
          const shortCode = code.length > 10 ? code.slice(code.length - 10) : code;
          return code === kodeRuang || shortCode === kodeRuang;
        });
        if (matchedUnits.length > 0) {
          return { room, units: matchedUnits, isExplicit: false };
        }
      }

      // 3. Fallback kecocokan kode / nama ruangan induk
      const fallbackRoom = rooms.find((room) => {
        const roomCode = room.code.toLowerCase().trim();
        const roomName = room.name.toLowerCase().trim();
        return (
          roomCode === kodeRuang ||
          roomCode.substring(0, 10) === kodeRuang ||
          (!!namaRuang && roomName === namaRuang)
        );
      });
      if (fallbackRoom) {
        return { room: fallbackRoom, units: [], isExplicit: false };
      }

      return null;
    },
    [rooms]
  );

  const mapClassToAplicare = (roomClass?: string) => {
    switch ((roomClass || "").toLowerCase()) {
      case "vvip": return "VVP";
      case "vip": return "VIP";
      case "kelas_1": return "KL1";
      case "kelas_2": return "KL2";
      case "kelas_3": return "KL3";
      case "icu": return "ICU";
      default: return "NON";
    }
  };

  const prefillSingleAssignUnit = (room: AplicareRoom, unitId: number) => {
    const unit = (room.units || []).find((u) => u.id === unitId);
    if (!unit) return;
    const rawCode = unit.aplicare_kode_ruang || unit.code || `${room.code}-${unit.id}`;
    const shortCode = unit.aplicare_kode_ruang
      ? unit.aplicare_kode_ruang
      : rawCode.length > 10
        ? rawCode.slice(rawCode.length - 10)
        : rawCode;
    const beds = unit.beds || [];
    const total = beds.length > 0 ? beds.length : unit.capacity || 0;
    const available = beds.filter((b) => b.status === "available").length;

    setAssignKodeKelas(unit.aplicare_kode_kelas || mapClassToAplicare(unit.class || room.room_class));
    setAssignKodeRuang(shortCode);
    setAssignNamaRuang(unit.aplicare_nama_ruang || unit.name || room.name);
    setAssignKapasitas(String(total));
    setAssignTersedia(String(available));
  };

  const handleAssignRoomChange = (val: string) => {
    setAssignRoomId(val);
    const room = rooms.find((r) => String(r.id) === val);
    if (!room) {
      setAssignUnitIds([]);
      return;
    }
    const activeUnits = (room.units || []).filter((u) => u.is_active);
    const ids = activeUnits.map((u) => u.id);
    setAssignUnitIds(ids);
    if (ids.length === 1) {
      prefillSingleAssignUnit(room, ids[0]);
    } else {
      setAssignKodeKelas("");
      setAssignKodeRuang("");
      setAssignNamaRuang("");
      setAssignKapasitas("");
      setAssignTersedia("");
    }
  };

  const toggleAssignUnit = (unitId: number) => {
    const room = rooms.find((r) => String(r.id) === assignRoomId);
    setAssignUnitIds((prev) => {
      const next = prev.includes(unitId) ? prev.filter((id) => id !== unitId) : [...prev, unitId];
      if (room && next.length === 1) {
        prefillSingleAssignUnit(room, next[0]);
      }
      return next;
    });
  };

  // Assign kamar/bed to Aplicare
  const handleAssignRoom = async () => {
    if (!assignRoomId) {
      toast({ variant: "destructive", title: "Gagal", description: "Pilih ruangan terlebih dahulu" });
      return;
    }
    if (assignUnitIds.length === 0) {
      toast({ variant: "destructive", title: "Gagal", description: "Pilih minimal satu kamar/bed yang akan didaftarkan" });
      return;
    }
    setAssignSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        room_id: parseInt(assignRoomId, 10),
        room_unit_ids: assignUnitIds,
      };
      if (assignUnitIds.length === 1) {
        if (assignKodeKelas.trim()) payload.kodekelas = assignKodeKelas.trim();
        if (assignKodeRuang.trim()) payload.koderuang = assignKodeRuang.trim();
        if (assignNamaRuang.trim()) payload.namaruang = assignNamaRuang.trim();
        if (assignKapasitas.trim()) payload.kapasitas = assignKapasitas.trim();
        if (assignTersedia.trim()) payload.tersedia = assignTersedia.trim();
      }
      const res = await bpjsApi.aplicareCreateRoom(payload as any);
      toast({ title: "Berhasil", description: res.data.message });
      setShowAssign(false);
      setAssignRoomId("");
      setAssignUnitIds([]);
      loadBedData();
      loadRooms();
    } catch (error: any) {
      toast({ variant: "destructive", title: "Gagal", description: error.response?.data?.error || "Gagal mendaftarkan kamar ke Aplicare" });
    } finally {
      setAssignSubmitting(false);
    }
  };

  // Delete room from Aplicare
  const handleDeleteRoom = async () => {
    if (!deleteItem) return;

    const match = findSimrsMatchForAplicare(deleteItem);

    setDeleteSubmitting(true);
    try {
      const res = await bpjsApi.aplicareDeleteRoom(match?.room.id, {
        koderuang: deleteItem.koderuang,
        kodekelas: deleteItem.kodekelas,
      });
      toast({ title: "Berhasil", description: res.data.message });
      setDeleteItem(null);
      loadBedData();
      loadRooms();
    } catch (error: any) {
      toast({ variant: "destructive", title: "Gagal", description: error.response?.data?.error || "Gagal menghapus ruangan" });
    } finally {
      setDeleteSubmitting(false);
    }
  };

  // Manual update room availability
  const handleUpdateRoom = async (item: AplicareBedItem) => {
    const match = findSimrsMatchForAplicare(item);
    if (!match) {
      toast({
        variant: "destructive",
        title: "Belum Tertaut ke Kamar SIMRS",
        description: `Tautkan ${item.koderuang} (${item.namaruang}) ke kamar SIMRS terlebih dahulu sebelum sinkronisasi.`,
      });
      return;
    }
    const itemKey = `${item.kodekelas}|${item.koderuang}`;
    setUpdatingRoom(itemKey);
    try {
      const res = await bpjsApi.aplicareUpdateRoom(match.room.id, {
        koderuang: item.koderuang,
        kodekelas: item.kodekelas,
      });
      toast({ title: "Berhasil", description: res.data.message });
      loadBedData();
    } catch (error: any) {
      toast({ variant: "destructive", title: "Gagal", description: error.response?.data?.error || "Gagal mengupdate ketersediaan" });
    } finally {
      setUpdatingRoom(null);
    }
  };

  const openLinkDialog = (item: AplicareBedItem) => {
    if (rooms.length === 0) {
      loadRooms();
    }
    const existingMatch = findSimrsMatchForAplicare(item);
    setLinkTargetItem(item);
    if (existingMatch) {
      setLinkRoomId(String(existingMatch.room.id));
      setLinkUnitIds(existingMatch.units.map((u) => u.id));
    } else {
      setLinkRoomId("");
      setLinkUnitIds([]);
    }
  };

  const handleLinkRoomSelect = (val: string) => {
    setLinkRoomId(val);
    const selected = rooms.find((r) => String(r.id) === val);
    if (!selected || !linkTargetItem) {
      setLinkUnitIds([]);
      return;
    }
    const preMatched = (selected.units || [])
      .filter((u) => u.aplicare_kode_ruang === linkTargetItem.koderuang && (!u.aplicare_kode_kelas || u.aplicare_kode_kelas === linkTargetItem.kodekelas))
      .map((u) => u.id);
    if (preMatched.length > 0) {
      setLinkUnitIds(preMatched);
    } else if ((selected.units || []).length === 1) {
      setLinkUnitIds([selected.units![0].id]);
    } else {
      setLinkUnitIds([]);
    }
  };

  const toggleLinkUnit = (unitId: number) => {
    setLinkUnitIds((prev) =>
      prev.includes(unitId) ? prev.filter((id) => id !== unitId) : [...prev, unitId]
    );
  };

  const handleSaveLink = async () => {
    if (!linkTargetItem || linkUnitIds.length === 0) {
      toast({ variant: "destructive", title: "Pilih Kamar", description: "Pilih minimal satu kamar SIMRS untuk ditautkan." });
      return;
    }
    setLinkSubmitting(true);
    try {
      const res = await bpjsApi.aplicareLinkRoom({
        room_unit_ids: linkUnitIds,
        koderuang: linkTargetItem.koderuang,
        kodekelas: linkTargetItem.kodekelas,
        namaruang: linkTargetItem.namaruang,
        replace_existing: true,
      });
      toast({ title: "Berhasil", description: res.data.message });
      setLinkTargetItem(null);
      await loadRooms();
    } catch (error: any) {
      toast({ variant: "destructive", title: "Gagal", description: error.response?.data?.error || "Gagal menautkan kamar SIMRS" });
    } finally {
      setLinkSubmitting(false);
    }
  };

  const handleUnlink = async () => {
    if (!linkTargetItem) return;
    setLinkSubmitting(true);
    try {
      const res = await bpjsApi.aplicareUnlinkRoom({
        koderuang: linkTargetItem.koderuang,
        kodekelas: linkTargetItem.kodekelas,
      });
      toast({ title: "Berhasil", description: res.data.message });
      setLinkTargetItem(null);
      await loadRooms();
    } catch (error: any) {
      toast({ variant: "destructive", title: "Gagal", description: error.response?.data?.error || "Gagal melepas tautan" });
    } finally {
      setLinkSubmitting(false);
    }
  };

  // Open assign dialog (loads rooms and ref kelas)
  const openAssignDialog = () => {
    setShowAssign(true);
    if (rooms.length === 0) {
      loadRooms();
    }
    if (refKelas.length === 0) {
      bpjsApi.aplicareGetRefKelas().then((res) => setRefKelas(res.data.data || [])).catch(() => {});
    }
  };

  // Map kode kelas to badge color
  const getKelasBadge = (kodeKelas: string) => {
    switch (kodeKelas) {
      case "VVP": return <Badge className="bg-purple-100 text-purple-700 border-purple-300 dark:bg-purple-950/30 dark:text-purple-400">VVIP</Badge>;
      case "VIP": return <Badge className="bg-blue-100 text-blue-700 border-blue-300 dark:bg-blue-950/30 dark:text-blue-400">VIP</Badge>;
      case "KL1": return <Badge className="bg-green-100 text-green-700 border-green-300 dark:bg-green-950/30 dark:text-green-400">Kelas 1</Badge>;
      case "KL2": return <Badge className="bg-yellow-100 text-yellow-700 border-yellow-300 dark:bg-yellow-950/30 dark:text-yellow-400">Kelas 2</Badge>;
      case "KL3": return <Badge className="bg-orange-100 text-orange-700 border-orange-300 dark:bg-orange-950/30 dark:text-orange-400">Kelas 3</Badge>;
      case "ICU": return <Badge className="bg-red-100 text-red-700 border-red-300 dark:bg-red-950/30 dark:text-red-400">ICU</Badge>;
      case "ICCU": return <Badge className="bg-red-200 text-red-800 border-red-400 dark:bg-red-900/40 dark:text-red-300">ICCU</Badge>;
      case "ISO": return <Badge className="bg-gray-100 text-gray-700 border-gray-300 dark:bg-gray-900/30 dark:text-gray-400">Isolasi</Badge>;
      default: return <Badge variant="secondary">{kodeKelas}</Badge>;
    }
  };

  return (
    <BPJSPageFrame
      icon={BedDouble}
      title="Aplicare"
      description="Kelola ketersediaan tempat tidur BPJS dengan ringkasan yang padat dan area data yang tetap lega."
      actions={
        <>
          <Button variant="outline" size="sm" onClick={loadBedData} disabled={bedLoading} className="rounded-none h-8 px-3 text-xs font-semibold shadow-none">
            {bedLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" /> : <RefreshCw className="h-3.5 w-3.5 mr-1.5" />}
            Refresh
          </Button>
          <Button size="sm" onClick={openAssignDialog} className="bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 hover:bg-neutral-800 rounded-none h-8 px-3 text-xs font-semibold shadow-none">
            <Plus className="h-3.5 w-3.5 mr-1.5" />
            Daftarkan Kamar / Bed
          </Button>
        </>
      }
    >
      <div className="space-y-4">

        {/* Bed Data */}
        <BPJSSectionPanel title="Data Ketersediaan Tempat Tidur">
          {bedLoading && bedData.length === 0 ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : bedData.length === 0 ? (
            <div className="text-center py-16">
              <BedDouble className="h-12 w-12 mx-auto mb-3 text-muted-foreground/30" />
              <p className="text-sm text-muted-foreground">Belum ada kamar yang terdaftar di Aplicare</p>
              <p className="text-xs text-muted-foreground mt-1">Klik "Daftarkan Kamar / Bed" untuk mendaftarkan kamar & tempat tidur</p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 border-t border-l border-neutral-200 dark:border-neutral-800 [&>*]:border-r [&>*]:border-b [&>*]:border-neutral-200 dark:[&>*]:border-neutral-800">
                {bedData.map((item) => {
                  const occupiedBeds = item.kapasitas - item.tersedia;
                  const simrsMatch = findSimrsMatchForAplicare(item);
                  const itemKey = `${item.kodekelas}|${item.koderuang}`;
                  return (
                    <div
                      key={`${item.koderuang}-${item.kodekelas}`}
                      className="relative flex flex-col bg-white dark:bg-neutral-950 text-card-foreground overflow-hidden"
                    >
                      {/* Ticket Header */}
                      <div className="flex items-start justify-between p-4 bg-neutral-50/70 dark:bg-neutral-900/40 border-b border-neutral-200 dark:border-neutral-800">
                        <div className="space-y-1 min-w-0 pr-2">
                          <h3 className="font-semibold text-sm leading-tight tracking-tight text-foreground truncate" title={item.namaruang}>{item.namaruang}</h3>
                          <div className="text-xs text-muted-foreground flex items-center gap-1.5">
                            Kode: <span className="font-mono bg-background px-1.5 py-0.5 border border-neutral-200 dark:border-neutral-800">{item.koderuang}</span>
                          </div>
                        </div>
                        <div className="shrink-0">{getKelasBadge(item.kodekelas)}</div>
                      </div>

                      {/* SIMRS Link Status Bar */}
                      <div className="px-4 py-2 border-b border-neutral-200 dark:border-neutral-800 bg-background flex items-center justify-between gap-2 text-xs">
                        {simrsMatch ? (
                          <div className="flex items-center gap-1.5 min-w-0">
                            <CheckCircle2 className={cn("h-3.5 w-3.5 shrink-0", simrsMatch.isExplicit ? "text-emerald-600" : "text-sky-600")} />
                            <span className="truncate text-foreground font-medium" title={`${simrsMatch.room.name}${simrsMatch.units.length > 0 ? `: ${simrsMatch.units.map((u) => u.name).join(", ")}` : ""}`}>
                              {simrsMatch.isExplicit ? "Tertaut:" : "Cocok:"} {simrsMatch.room.name}
                              {simrsMatch.units.length > 0 && ` (${simrsMatch.units.map((u) => u.name).join(", ")})`}
                            </span>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5 min-w-0 text-amber-700 dark:text-amber-400">
                            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">Belum tertaut ke kamar SIMRS</span>
                          </div>
                        )}
                        <Button
                          type="button"
                          variant={simrsMatch?.isExplicit ? "ghost" : "outline"}
                          size="sm"
                          onClick={() => openLinkDialog(item)}
                          className="h-6 px-2 text-[11px] rounded-none shrink-0"
                        >
                          <Link2 className="h-3 w-3 mr-1" />
                          {simrsMatch?.isExplicit ? "Ubah" : "Tautkan"}
                        </Button>
                      </div>

                      {/* Ticket Body: Seat Map */}
                      <div className="p-4 flex-1">
                        <div className="flex items-center justify-between mb-4">
                          <div className="font-medium text-xs uppercase tracking-wider text-muted-foreground">Denah Bed</div>
                          <div className="text-xs font-mono font-semibold bg-neutral-100 dark:bg-neutral-800 px-2 py-0.5">Kapasitas: {item.kapasitas}</div>
                        </div>

                        <div className="flex flex-wrap gap-1.5 max-h-[140px] overflow-y-auto pr-1 custom-scrollbar">
                          {/* Generate seats: Occupied first, then Available */}
                          {Array.from({ length: item.kapasitas }).map((_, i) => {
                            const isAvailable = i >= occupiedBeds; // First occupiedBeds are occupied
                            return (
                              <div
                                key={i}
                                className={cn(
                                  "h-7 w-7 rounded border flex items-center justify-center transition-all",
                                  isAvailable
                                    ? "bg-green-50 border-green-200 text-green-600 dark:bg-green-950/30 dark:border-green-900/50 dark:text-green-400"
                                    : "bg-blue-50 border-blue-200 text-blue-600 dark:bg-blue-950/30 dark:border-blue-900/50 dark:text-blue-400"
                                )}
                                title={isAvailable ? "Kosong" : "Terisi"}
                              >
                                {isAvailable ? (
                                  <span className="text-xs font-semibold">{i + 1}</span>
                                ) : (
                                  <BedDouble className="h-3.5 w-3.5 opacity-70" />
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Ticket Footer */}
                      <div className="flex items-center justify-between p-3 bg-muted/30 border-t border-border/70">
                        <div className="flex gap-4 text-sm">
                          <div className="flex flex-col">
                            <span className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">Tersedia</span>
                            <span className="font-bold text-green-600 dark:text-green-400">{item.tersedia}</span>
                          </div>
                          <div className="flex flex-col">
                            <span className="text-xs text-muted-foreground uppercase tracking-wider font-semibold">Terisi</span>
                            <span className="font-bold text-blue-600 dark:text-blue-400">{occupiedBeds}</span>
                          </div>
                        </div>

                        <div className="flex justify-end gap-1.5">
                          <Button
                            variant="outline"
                            size="icon"
                            className="h-8 w-8 bg-background shadow-sm hover:bg-muted"
                            disabled={updatingRoom === itemKey || !simrsMatch}
                            onClick={() => handleUpdateRoom(item)}
                            title={simrsMatch ? "Sinkronkan ketersediaan dari SIMRS" : "Tautkan ke kamar SIMRS dahulu untuk sinkronisasi"}
                          >
                            {updatingRoom === itemKey ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <RefreshCw className="h-3.5 w-3.5" />
                            )}
                          </Button>
                          <Button
                            variant="outline"
                            size="icon"
                            className="h-8 w-8 bg-background shadow-sm text-destructive hover:bg-destructive/10 hover:text-destructive border-destructive/20"
                            onClick={() => setDeleteItem(item)}
                            title="Hapus dari Aplicare"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </BPJSSectionPanel>
      </div>

      {/* Assign Kamar / Bed Dialog */}
      <Dialog open={showAssign} onOpenChange={setShowAssign}>
        <DialogContent className="sm:max-w-lg rounded-none">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider">
              <BedDouble className="h-4 w-4" />
              Daftarkan Kamar / Bed ke Aplicare
            </DialogTitle>
            <DialogDescription className="text-xs">
              Pilih ruangan lalu pilih kamar/unit SIMRS yang akan didaftarkan ke BPJS Aplicare beserta jumlah tempat tidurnya.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            {roomsLoading ? (
              <div className="flex items-center justify-center py-6">
                <Loader2 className="h-5 w-5 animate-spin" />
              </div>
            ) : (
              <>
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Ruangan SIMRS</Label>
                  <Select value={assignRoomId} onValueChange={handleAssignRoomChange}>
                    <SelectTrigger className="rounded-none h-9 text-xs">
                      <SelectValue placeholder="Pilih ruangan..." />
                    </SelectTrigger>
                    <SelectContent>
                      {rooms.map((r) => (
                        <SelectItem key={r.id} value={String(r.id)}>
                          {r.name} ({r.code}) — {r.units?.length || 0} kamar · {r.available_beds}/{r.total_beds} bed
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {assignRoomId && (() => {
                  const selectedRoom = rooms.find((r) => String(r.id) === assignRoomId);
                  const activeUnits = (selectedRoom?.units || []).filter((u) => u.is_active);
                  return (
                    <div className="space-y-3">
                      <div className="space-y-1.5">
                        <Label className="text-xs font-semibold">
                          Pilih Kamar / Bed SIMRS ({assignUnitIds.length}/{activeUnits.length} dipilih)
                        </Label>
                        {activeUnits.length === 0 ? (
                          <div className="border border-dashed p-3 text-xs text-muted-foreground text-center">
                            Ruangan ini belum memiliki kamar (unit) aktif.
                          </div>
                        ) : (
                          <div className="max-h-48 overflow-y-auto border border-neutral-200 dark:border-neutral-800 divide-y divide-neutral-200 dark:divide-neutral-800">
                            {activeUnits.map((u) => {
                              const checked = assignUnitIds.includes(u.id);
                              const beds = u.beds || [];
                              const total = beds.length > 0 ? beds.length : u.capacity || 0;
                              const available = beds.filter((b) => b.status === "available").length;
                              const targetCode = u.aplicare_kode_ruang || (u.code.length > 10 ? u.code.slice(u.code.length - 10) : u.code);
                              const isAlreadyInAplicare = bedData.some(
                                (b) => b.koderuang.toLowerCase() === targetCode.toLowerCase()
                              );
                              return (
                                <label
                                  key={u.id}
                                  className="flex items-center gap-3 px-3 py-2 cursor-pointer hover:bg-muted/40 text-xs"
                                >
                                  <Checkbox
                                    checked={checked}
                                    onCheckedChange={() => toggleAssignUnit(u.id)}
                                  />
                                  <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <span className="font-medium text-foreground truncate">{u.name}</span>
                                      {isAlreadyInAplicare && (
                                        <Badge variant="outline" className="rounded-none h-4 px-1 text-[10px] border-emerald-300 text-emerald-700 bg-emerald-50">
                                          Terdaftar
                                        </Badge>
                                      )}
                                    </div>
                                    <div className="text-[11px] font-mono text-muted-foreground">
                                      Kode: {targetCode} &middot; {u.class || selectedRoom?.room_class || "-"} &middot; {available}/{total} bed tersedia
                                    </div>
                                  </div>
                                </label>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {assignUnitIds.length === 1 && (
                        <div className="border border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-900/30 p-3 space-y-2.5">
                          <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                            Detail Data Kamar Aplicare
                          </div>
                          <div className="grid grid-cols-2 gap-2.5">
                            <div className="space-y-1">
                              <Label className="text-[10px] font-semibold uppercase text-muted-foreground">Kode Kelas</Label>
                              {refKelas.length > 0 ? (
                                <Select value={assignKodeKelas} onValueChange={setAssignKodeKelas}>
                                  <SelectTrigger className="rounded-none h-8 text-xs bg-background">
                                    <SelectValue placeholder="Pilih kelas..." />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {refKelas.map((k) => (
                                      <SelectItem key={k.kodekelas} value={k.kodekelas}>
                                        {k.kodekelas} — {k.namakelas}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              ) : (
                                <Input
                                  value={assignKodeKelas}
                                  onChange={(e) => setAssignKodeKelas(e.target.value.toUpperCase())}
                                  className="rounded-none h-8 font-mono text-xs bg-background"
                                />
                              )}
                            </div>
                            <div className="space-y-1">
                              <Label className="text-[10px] font-semibold uppercase text-muted-foreground">Kode Ruang (Max 10 Char)</Label>
                              <Input
                                value={assignKodeRuang}
                                onChange={(e) => setAssignKodeRuang(e.target.value)}
                                maxLength={10}
                                className="rounded-none h-8 font-mono text-xs bg-background"
                              />
                            </div>
                          </div>
                          <div className="grid grid-cols-12 gap-2.5">
                            <div className="col-span-6 space-y-1">
                              <Label className="text-[10px] font-semibold uppercase text-muted-foreground">Nama Ruang</Label>
                              <Input
                                value={assignNamaRuang}
                                onChange={(e) => setAssignNamaRuang(e.target.value)}
                                className="rounded-none h-8 text-xs bg-background"
                              />
                            </div>
                            <div className="col-span-3 space-y-1">
                              <Label className="text-[10px] font-semibold uppercase text-muted-foreground">Kapasitas</Label>
                              <Input
                                type="number"
                                min={0}
                                value={assignKapasitas}
                                onChange={(e) => setAssignKapasitas(e.target.value)}
                                className="rounded-none h-8 font-mono text-xs bg-background"
                              />
                            </div>
                            <div className="col-span-3 space-y-1">
                              <Label className="text-[10px] font-semibold uppercase text-muted-foreground">Tersedia</Label>
                              <Input
                                type="number"
                                min={0}
                                value={assignTersedia}
                                onChange={(e) => setAssignTersedia(e.target.value)}
                                className="rounded-none h-8 font-mono text-xs bg-background"
                              />
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={() => setShowAssign(false)} className="rounded-none">
              Batal
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleAssignRoom}
              disabled={assignSubmitting || !assignRoomId || assignUnitIds.length === 0}
              className="rounded-none"
            >
              {assignSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />}
              Daftarkan Kamar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Link Aplicare Room to SIMRS RoomUnit Dialog */}
      <Dialog open={!!linkTargetItem} onOpenChange={(open) => !open && setLinkTargetItem(null)}>
        <DialogContent className="sm:max-w-lg rounded-none">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider">
              <Link2 className="h-4 w-4" />
              Tautkan Kamar Aplicare ke SIMRS
            </DialogTitle>
            <DialogDescription className="text-xs">
              Pilih ruangan dan kamar SIMRS yang ditautkan dengan entri Aplicare ini agar sinkronisasi ketersediaan bed berjalan akurat.
            </DialogDescription>
          </DialogHeader>

          {linkTargetItem && (
            <div className="space-y-4 py-2">
              <div className="grid grid-cols-3 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800 text-xs">
                <div className="bg-background px-3 py-2">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Kode Ruang</div>
                  <div className="font-mono font-semibold mt-0.5">{linkTargetItem.koderuang}</div>
                </div>
                <div className="bg-background px-3 py-2">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Kelas</div>
                  <div className="font-mono font-semibold mt-0.5">{linkTargetItem.kodekelas}</div>
                </div>
                <div className="bg-background px-3 py-2">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Nama Aplicare</div>
                  <div className="font-medium mt-0.5 truncate" title={linkTargetItem.namaruang}>{linkTargetItem.namaruang}</div>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Ruangan SIMRS</Label>
                <Select value={linkRoomId} onValueChange={handleLinkRoomSelect}>
                  <SelectTrigger className="rounded-none h-9 text-xs">
                    <SelectValue placeholder="Pilih ruangan SIMRS..." />
                  </SelectTrigger>
                  <SelectContent>
                    {rooms.map((r) => (
                      <SelectItem key={r.id} value={String(r.id)}>
                        {r.name} ({r.code}) · {r.total_beds} bed
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {linkRoomId && (() => {
                const selectedRoom = rooms.find((r) => String(r.id) === linkRoomId);
                const units = selectedRoom?.units || [];
                return (
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">
                      Pilih Kamar SIMRS ({units.length} kamar tersedia)
                    </Label>
                    {units.length === 0 ? (
                      <div className="border border-dashed p-3 text-xs text-muted-foreground text-center">
                        Ruangan ini belum memiliki daftar kamar (unit).
                      </div>
                    ) : (
                      <div className="max-h-56 overflow-y-auto border border-neutral-200 dark:border-neutral-800 divide-y divide-neutral-200 dark:divide-neutral-800">
                        {units.map((u) => {
                          const checked = linkUnitIds.includes(u.id);
                          const unitTotal = u.beds?.length ?? u.capacity ?? 0;
                          const unitAvailable = u.beds ? u.beds.filter((b) => b.status === "available").length : 0;
                          return (
                            <label
                              key={u.id}
                              className="flex items-center gap-3 px-3 py-2 cursor-pointer hover:bg-muted/40 text-xs"
                            >
                              <Checkbox
                                checked={checked}
                                onCheckedChange={() => toggleLinkUnit(u.id)}
                              />
                              <div className="flex-1 min-w-0">
                                <div className="font-medium text-foreground truncate">{u.name}</div>
                                <div className="text-[11px] font-mono text-muted-foreground">
                                  ID #{u.id} &middot; {u.code} &middot; {u.class || "-"} &middot; {unitAvailable}/{unitTotal} bed
                                </div>
                              </div>
                              {u.aplicare_kode_ruang && (
                                <Badge variant="outline" className="rounded-none font-mono text-[10px] shrink-0">
                                  {u.aplicare_kode_ruang} ({u.aplicare_kode_kelas || "-"})
                                </Badge>
                              )}
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          )}

          <DialogFooter className="flex flex-wrap items-center justify-between gap-2 sm:justify-between">
            {linkTargetItem && findSimrsMatchForAplicare(linkTargetItem)?.isExplicit ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleUnlink}
                disabled={linkSubmitting}
                className="rounded-none text-destructive hover:text-destructive"
              >
                <Unlink className="h-3.5 w-3.5 mr-1.5" />
                Lepas Tautan
              </Button>
            ) : (
              <div />
            )}
            <div className="flex gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setLinkTargetItem(null)} className="rounded-none">
                Batal
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={handleSaveLink}
                disabled={linkSubmitting || linkUnitIds.length === 0}
                className="rounded-none"
              >
                {linkSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />}
                Simpan Tautan
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirm Dialog */}
      <AlertDialog open={!!deleteItem} onOpenChange={(open) => !open && setDeleteItem(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus Ruangan dari Aplicare?</AlertDialogTitle>
            <AlertDialogDescription>
              Ruangan <strong>{deleteItem?.namaruang}</strong> ({deleteItem?.koderuang}) kelas {deleteItem?.namakelas || deleteItem?.kodekelas} akan dihapus dari BPJS Aplicare. Tindakan ini tidak dapat dibatalkan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteRoom}
              disabled={deleteSubmitting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteSubmitting && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
              Hapus
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </BPJSPageFrame>
  );
}
