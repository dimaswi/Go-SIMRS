import { useState, useEffect, useMemo, useRef } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Combobox, type ComboboxOption } from "@/components/ui/combobox";
import type { BlueprintSlot, BlueprintZone } from "./blueprint-data";
import type { VisiteRoomData, VisiteSlotMapping } from "@/lib/api/visite";
import { sanitizeSvgMarkup, svgToDataUri } from "./add-svg-dialog";
import { Building2, BedDouble, Trash2, AlertCircle, Check, Unlink, Upload } from "lucide-react";
import { cn } from "@/lib/utils";

export interface EditableCanvasItem {
  id: string;
  itemType: "slot" | "zone" | "svg";
  defaultLabel: string;
  defaultSublabel?: string;
  category: BlueprintSlot["category"] | BlueprintZone["kind"] | "svg";
  svgContent?: string;
  preserveAspect?: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
  isCustom?: boolean;
}

const ZONE_KIND_OPTIONS: { value: BlueprintZone["kind"]; label: string }[] = [
  { value: "nurse", label: "Nurse Station / R. Perawat" },
  { value: "corridor", label: "Koridor / Selasar" },
  { value: "service", label: "Layanan / Farmasi / Depo / Lobby" },
  { value: "poli", label: "Poliklinik" },
  { value: "lift", label: "Lift / Tangga" },
  { value: "parking", label: "Area Parkir" },
  { value: "outdoor", label: "Area Luar / Taman / IPAL" },
  { value: "existing", label: "Area Eksisting" },
];

interface SlotMappingDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item: EditableCanvasItem | null;
  currentMapping?: VisiteSlotMapping;
  allMappings: Record<string, VisiteSlotMapping>;
  rooms: VisiteRoomData[];
  canEditLayout?: boolean;
  saving?: boolean;
  onSave: (itemId: string, mapping: VisiteSlotMapping | null) => Promise<void> | void;
  onDeleteBox?: (itemId: string, isCustom: boolean) => Promise<void> | void;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(val)));
}

export function SlotMappingDialog({
  open,
  onOpenChange,
  item,
  currentMapping,
  allMappings,
  rooms,
  canEditLayout = false,
  saving = false,
  onSave,
  onDeleteBox,
}: SlotMappingDialogProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const isZone = item?.itemType === "zone";
  const isSvg = item?.itemType === "svg";

  // Slot mapping state
  const [mode, setMode] = useState<"unit" | "room">("unit");
  const [selectedRoomId, setSelectedRoomId] = useState<string>("");
  const [selectedUnitId, setSelectedUnitId] = useState<string>("");

  // Label / Zone / SVG metadata
  const [customLabel, setCustomLabel] = useState<string>("");
  const [customSublabel, setCustomSublabel] = useState<string>("");
  const [zoneKind, setZoneKind] = useState<BlueprintZone["kind"]>("service");
  const [svgMarkup, setSvgMarkup] = useState<string>("");
  const [preserveAspect, setPreserveAspect] = useState<boolean>(true);
  const [svgError, setSvgError] = useState<string | null>(null);

  // Manual geometry controls (X, Y, W, H on 1120x720 canvas)
  const [posX, setPosX] = useState<string>("");
  const [posY, setPosY] = useState<string>("");
  const [sizeW, setSizeW] = useState<string>("");
  const [sizeH, setSizeH] = useState<string>("");

  useEffect(() => {
    if (!open || !item) return;
    setSvgError(null);

    if (item.itemType === "svg") {
      setCustomLabel(currentMapping?.label ?? item.defaultLabel);
      setSvgMarkup(currentMapping?.svg_content ?? item.svgContent ?? "");
      setPreserveAspect(currentMapping?.preserve_aspect ?? item.preserveAspect ?? true);
    } else if (item.itemType === "zone") {
      setCustomLabel(currentMapping?.label ?? item.defaultLabel);
      setCustomSublabel(currentMapping?.sublabel ?? item.defaultSublabel ?? "");
      setZoneKind((currentMapping?.category as BlueprintZone["kind"]) || (item.category as BlueprintZone["kind"]) || "service");
    } else {
      if (currentMapping?.room_unit_id) {
        setMode("unit");
        setSelectedUnitId(String(currentMapping.room_unit_id));
        setSelectedRoomId(currentMapping.room_id ? String(currentMapping.room_id) : "");
        setCustomLabel(currentMapping.label || "");
      } else if (currentMapping?.room_id) {
        setMode("room");
        setSelectedRoomId(String(currentMapping.room_id));
        setSelectedUnitId("");
        setCustomLabel(currentMapping.label || "");
      } else {
        setMode(item.category === "inpatient" ? "unit" : "room");
        setSelectedRoomId("");
        setSelectedUnitId("");
        setCustomLabel(currentMapping?.label || "");
      }
    }

    setPosX(String(Math.round(item.x)));
    setPosY(String(Math.round(item.y)));
    setSizeW(String(Math.round(item.w)));
    setSizeH(String(Math.round(item.h)));
  }, [open, item, currentMapping]);

  const unitOptions = useMemo<ComboboxOption[]>(() => {
    const opts: ComboboxOption[] = [];
    for (const room of rooms) {
      for (const unit of room.units || []) {
        opts.push({
          value: String(unit.id),
          label: `${room.name} — ${unit.name}`,
          badge: `${unit.beds?.length || 0} bed`,
        });
      }
    }
    return opts;
  }, [rooms]);

  const roomOptions = useMemo<ComboboxOption[]>(() => {
    return rooms.map((room) => {
      const totalBeds = (room.units || []).reduce((acc, u) => acc + (u.beds?.length || 0), 0);
      return {
        value: String(room.id),
        label: `${room.name} (${room.code})`,
        badge: `${totalBeds} bed`,
      };
    });
  }, [rooms]);

  const duplicateSlotId = useMemo(() => {
    if (!item || isZone || isSvg) return null;
    for (const [sid, m] of Object.entries(allMappings)) {
      if (sid === item.id || m.hidden || m.item_type === "zone" || m.item_type === "svg") continue;
      if (mode === "unit" && selectedUnitId && m.room_unit_id === Number(selectedUnitId)) {
        return sid;
      }
      if (mode === "room" && selectedRoomId && !m.room_unit_id && m.room_id === Number(selectedRoomId)) {
        return sid;
      }
    }
    return null;
  }, [item, isZone, isSvg, allMappings, mode, selectedUnitId, selectedRoomId]);

  const isMapped = !isZone && !isSvg && Boolean(currentMapping?.room_id || currentMapping?.room_unit_id);
  const svgPreviewUri = useMemo(() => (isSvg ? svgToDataUri(svgMarkup) : ""), [isSvg, svgMarkup]);

  const handleReplaceSvgFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSvgError(null);
    if (file.size > 1024 * 1024) {
      setSvgError("Ukuran file SVG maksimal 1 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === "string" ? reader.result : "";
      if (!sanitizeSvgMarkup(text)) {
        setSvgError("File SVG tidak valid.");
        return;
      }
      setSvgMarkup(text);
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const handleSubmit = async () => {
    if (!item) return;

    const minW = isZone || isSvg ? 32 : 44;
    const minH = isZone || isSvg ? 24 : 40;
    const nextW = clamp(Number(sizeW) || item.w, minW, 10000);
    const nextH = clamp(Number(sizeH) || item.h, minH, 10000);
    const parsedX = Number(posX);
    const parsedY = Number(posY);
    const nextX = Number.isFinite(parsedX) ? Math.round(parsedX) : Math.round(item.x);
    const nextY = Number.isFinite(parsedY) ? Math.round(parsedY) : Math.round(item.y);

    const next: VisiteSlotMapping = {
      ...(currentMapping || {}),
      item_type: item.itemType,
      label: customLabel.trim() || undefined,
      hidden: false,
    };

    if (canEditLayout) {
      next.x = nextX;
      next.y = nextY;
      next.w = nextW;
      next.h = nextH;
    }

    if (isSvg) {
      const cleanSvg = sanitizeSvgMarkup(svgMarkup);
      if (!cleanSvg) {
        setSvgError("Kode SVG tidak valid. Pastikan berisi tag <svg>...</svg>.");
        return;
      }
      next.svg_content = cleanSvg;
      next.preserve_aspect = preserveAspect;
      delete next.room_id;
      delete next.room_unit_id;
    } else if (isZone) {
      next.sublabel = customSublabel.trim() || undefined;
      next.category = zoneKind;
      delete next.room_id;
      delete next.room_unit_id;
    } else {
      if (mode === "unit" && selectedUnitId) {
        const unitIdNum = Number(selectedUnitId);
        let parentRoomId: number | undefined;
        for (const r of rooms) {
          if ((r.units || []).some((u) => u.id === unitIdNum)) {
            parentRoomId = r.id;
            break;
          }
        }
        next.room_id = parentRoomId;
        next.room_unit_id = unitIdNum;
      } else if (mode === "room" && selectedRoomId) {
        next.room_id = Number(selectedRoomId);
        delete next.room_unit_id;
      } else {
        delete next.room_id;
        delete next.room_unit_id;
      }
    }

    await onSave(item.id, next);
  };

  const handleUnlinkMapping = async () => {
    if (!item) return;
    if (currentMapping?.custom || currentMapping?.x !== undefined || currentMapping?.y !== undefined) {
      const preserved: VisiteSlotMapping = { ...currentMapping };
      delete preserved.room_id;
      delete preserved.room_unit_id;
      await onSave(item.id, preserved);
    } else {
      await onSave(item.id, null);
    }
  };

  if (!item) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[540px] p-0 gap-0 overflow-hidden bg-[var(--canvas)] border-[var(--line-strong)]">
        <DialogHeader className="bg-[var(--subtle)] border-b border-[var(--line)] px-5 py-3.5">
          <DialogTitle className="text-[14px] font-bold text-[var(--ink)]">
            {isSvg
              ? `Atur Elemen SVG — ${currentMapping?.label || item.defaultLabel}`
              : isZone
                ? `Atur Area Denah — ${currentMapping?.label || item.defaultLabel}`
                : `Atur Ruangan Denah — ${currentMapping?.label || item.defaultLabel}`}
          </DialogTitle>
          <DialogDescription className="text-[12px] text-[var(--ink-2)]">
            {isSvg
              ? `Ganti kode/file SVG, atur proporsi, posisi, ukuran, atau hapus elemen SVG ini.`
              : isZone
                ? `Ubah nama, jenis warna, posisi, dan ukuran area ${item.id} pada denah klinik.`
                : `Petakan slot ${item.id} ke Kamar/Ruangan SIMRS dan sesuaikan posisi atau ukurannya.`}
          </DialogDescription>
        </DialogHeader>

        <div className="px-5 py-4 space-y-4 max-h-[72vh] overflow-y-auto">
          {isSvg ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-3 items-end">
                <div className="space-y-1.5">
                  <Label
                    htmlFor="edit-svg-label"
                    className="text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[var(--ink-3)]"
                  >
                    Nama Elemen SVG
                  </Label>
                  <Input
                    id="edit-svg-label"
                    value={customLabel}
                    onChange={(e) => setCustomLabel(e.target.value)}
                    className="h-9 text-[12.5px]"
                    maxLength={40}
                  />
                </div>
                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".svg,image/svg+xml"
                    className="hidden"
                    onChange={handleReplaceSvgFile}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => fileInputRef.current?.click()}
                    className="h-9 px-3 text-[12px] rounded-[5px]"
                  >
                    <Upload className="h-3.5 w-3.5 mr-1.5" />
                    <span>Ganti File .SVG</span>
                  </Button>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label
                  htmlFor="edit-svg-code"
                  className="text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[var(--ink-3)]"
                >
                  Kode SVG
                </Label>
                <Textarea
                  id="edit-svg-code"
                  value={svgMarkup}
                  onChange={(e) => {
                    setSvgMarkup(e.target.value);
                    setSvgError(null);
                  }}
                  className="font-mono text-[11px] min-h-[96px]"
                />
              </div>

              <label className="flex items-center gap-2 text-[12px] text-[var(--ink-2)] cursor-pointer select-none">
                <Checkbox
                  checked={preserveAspect}
                  onCheckedChange={(checked) => setPreserveAspect(Boolean(checked))}
                />
                <span>Jaga proporsi gambar saat diubah ukuran</span>
              </label>

              {svgPreviewUri && (
                <div className="h-[110px] rounded-[6px] border border-[var(--line)] bg-[#FBF9F5] flex items-center justify-center p-2 overflow-hidden">
                  <img src={svgPreviewUri} alt="Pratinjau SVG" className="max-h-full max-w-full object-contain" />
                </div>
              )}

              {svgError && (
                <div className="flex items-start gap-1.5 rounded-[5px] border border-rose-200 bg-rose-50 px-3 py-2 text-[12px] text-rose-700">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{svgError}</span>
                </div>
              )}
            </>
          ) : isZone ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label
                    htmlFor="zone-label"
                    className="text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[var(--ink-3)]"
                  >
                    Nama Area
                  </Label>
                  <Input
                    id="zone-label"
                    value={customLabel}
                    onChange={(e) => setCustomLabel(e.target.value)}
                    placeholder="Contoh: R. Perawat, Koridor, Poli 1"
                    className="h-9 text-[12.5px]"
                    maxLength={48}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label
                    htmlFor="zone-sublabel"
                    className="text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[var(--ink-3)]"
                  >
                    Sub-label (Opsional)
                  </Label>
                  <Input
                    id="zone-sublabel"
                    value={customSublabel}
                    onChange={(e) => setCustomSublabel(e.target.value)}
                    placeholder="Contoh: Nurse Station, Akses Naik"
                    className="h-9 text-[12.5px]"
                    maxLength={48}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[var(--ink-3)]">
                  Jenis Area
                </Label>
                <div className="grid grid-cols-2 gap-1.5">
                  {ZONE_KIND_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setZoneKind(opt.value)}
                      className={cn(
                        "rounded-[5px] border px-2.5 py-1.5 text-left text-[12px] font-medium transition-colors",
                        zoneKind === opt.value
                          ? "border-[var(--wa)] bg-[var(--wa-tint)] text-[var(--wa)]"
                          : "border-[var(--line)] bg-[var(--subtle)] text-[var(--ink-2)] hover:border-[var(--line-strong)]"
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <>
              {/* Mode selector */}
              <div className="space-y-1.5">
                <Label className="text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[var(--ink-3)]">
                  Target Pemetaan SIMRS
                </Label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setMode("unit")}
                    className={cn(
                      "flex items-center gap-2 rounded-[6px] border px-3 py-2 text-left transition-colors",
                      mode === "unit"
                        ? "border-[var(--wa)] bg-[var(--wa-tint)] text-[var(--ink)]"
                        : "border-[var(--line)] bg-[var(--subtle)] text-[var(--ink-2)] hover:border-[var(--line-strong)]"
                    )}
                  >
                    <BedDouble
                      className={cn("h-4 w-4 shrink-0", mode === "unit" ? "text-[var(--wa)]" : "text-[var(--ink-3)]")}
                    />
                    <div>
                      <div className="text-[12.5px] font-semibold leading-tight">Kamar / Unit</div>
                      <div className="text-[11px] text-[var(--ink-3)]">1 kotak = 1 kamar rawat</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setMode("room")}
                    className={cn(
                      "flex items-center gap-2 rounded-[6px] border px-3 py-2 text-left transition-colors",
                      mode === "room"
                        ? "border-[var(--wa)] bg-[var(--wa-tint)] text-[var(--ink)]"
                        : "border-[var(--line)] bg-[var(--subtle)] text-[var(--ink-2)] hover:border-[var(--line-strong)]"
                    )}
                  >
                    <Building2
                      className={cn("h-4 w-4 shrink-0", mode === "room" ? "text-[var(--wa)]" : "text-[var(--ink-3)]")}
                    />
                    <div>
                      <div className="text-[12.5px] font-semibold leading-tight">Seluruh Ruangan</div>
                      <div className="text-[11px] text-[var(--ink-3)]">UGD, VK, ICU, NICU, Bangsal</div>
                    </div>
                  </button>
                </div>
              </div>

              {/* Target picker */}
              <div className="space-y-1.5">
                <Label className="text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[var(--ink-3)]">
                  {mode === "unit" ? "Pilih Kamar / Unit SIMRS" : "Pilih Ruangan SIMRS"}
                </Label>
                {mode === "unit" ? (
                  <Combobox
                    options={unitOptions}
                    value={selectedUnitId}
                    onValueChange={setSelectedUnitId}
                    placeholder="Cari kamar (mis. BIR ALI 1, MUSDALIFAH)..."
                    searchPlaceholder="Ketik nama bangsal atau kamar..."
                    emptyText="Kamar tidak ditemukan."
                  />
                ) : (
                  <Combobox
                    options={roomOptions}
                    value={selectedRoomId}
                    onValueChange={setSelectedRoomId}
                    placeholder="Cari ruangan (mis. UGD, ICU, VK, BIR ALI)..."
                    searchPlaceholder="Ketik nama atau kode ruangan..."
                    emptyText="Ruangan tidak ditemukan."
                  />
                )}

                {duplicateSlotId && (
                  <div className="flex items-start gap-1.5 rounded-[5px] border border-amber-300 bg-amber-50 px-2.5 py-2 text-[11.5px] text-amber-800">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                    <span>
                      Target ini juga sudah terhubung pada slot <span className="font-mono font-semibold">{duplicateSlotId}</span>.
                    </span>
                  </div>
                )}
              </div>

              {/* Optional label */}
              <div className="space-y-1.5">
                <Label
                  htmlFor="slot-custom-label"
                  className="text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[var(--ink-3)]"
                >
                  Label Singkat di Denah (Opsional)
                </Label>
                <Input
                  id="slot-custom-label"
                  value={customLabel}
                  onChange={(e) => setCustomLabel(e.target.value)}
                  placeholder={`Otomatis dari nama kamar/ruangan (default: ${item.defaultLabel})`}
                  className="h-9 text-[12.5px]"
                  maxLength={28}
                />
              </div>
            </>
          )}

          {/* Manual Position & Size Controls (Admin) */}
          {canEditLayout && (
            <div className="pt-3 border-t border-[var(--line)] space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--ink-3)]">
                  Posisi & Ukuran Manual (Koordinat Denah)
                </Label>
                <span className="text-[10.5px] font-mono text-[var(--ink-3)]">
                  Grid Bebas (Infinite)
                </span>
              </div>
              <div className="grid grid-cols-4 gap-2">
                <div className="space-y-1">
                  <Label htmlFor="slot-x" className="text-[11px] text-[var(--ink-2)]">
                    Posisi X
                  </Label>
                  <Input
                    id="slot-x"
                    type="number"
                    step={4}
                    value={posX}
                    onChange={(e) => setPosX(e.target.value)}
                    className="h-8 text-[12px] font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="slot-y" className="text-[11px] text-[var(--ink-2)]">
                    Posisi Y
                  </Label>
                  <Input
                    id="slot-y"
                    type="number"
                    step={4}
                    value={posY}
                    onChange={(e) => setPosY(e.target.value)}
                    className="h-8 text-[12px] font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="slot-w" className="text-[11px] text-[var(--ink-2)]">
                    Lebar (W)
                  </Label>
                  <Input
                    id="slot-w"
                    type="number"
                    min={isZone || isSvg ? 32 : 44}
                    step={4}
                    value={sizeW}
                    onChange={(e) => setSizeW(e.target.value)}
                    className="h-8 text-[12px] font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="slot-h" className="text-[11px] text-[var(--ink-2)]">
                    Tinggi (H)
                  </Label>
                  <Input
                    id="slot-h"
                    type="number"
                    min={isZone || isSvg ? 24 : 40}
                    step={4}
                    value={sizeH}
                    onChange={(e) => setSizeH(e.target.value)}
                    className="h-8 text-[12px] font-mono"
                  />
                </div>
              </div>
              <p className="text-[11px] text-[var(--ink-3)]">
                Anda dapat menarik sisi atas, bawah, kiri, kanan, maupun sudut kotak langsung di denah.
              </p>
            </div>
          )}
        </div>

        <DialogFooter className="bg-[var(--subtle)] border-t border-[var(--line)] px-5 py-3 flex items-center justify-between sm:justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {isMapped && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={saving}
                onClick={handleUnlinkMapping}
                className="h-8 px-2.5 text-[12px] rounded-[5px]"
                title="Putuskan tautan ruangan SIMRS tanpa menghapus kotak"
              >
                <Unlink className="h-3.5 w-3.5 mr-1" />
                <span>Lepas</span>
              </Button>
            )}
            {canEditLayout && onDeleteBox && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={saving}
                onClick={() => onDeleteBox(item.id, Boolean(item.isCustom))}
                className="h-8 px-2.5 text-[12px] rounded-[5px] border-rose-200 text-rose-700 hover:bg-rose-50 hover:text-rose-800"
              >
                <Trash2 className="h-3.5 w-3.5 mr-1" />
                <span>Hapus {isSvg ? "SVG" : isZone ? "Area" : "Kotak"}</span>
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={saving}
              onClick={() => onOpenChange(false)}
              className="h-8 px-3 text-[12px] rounded-[5px]"
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="brand"
              size="sm"
              disabled={saving}
              onClick={handleSubmit}
              className="h-8 px-3.5 text-[12px] rounded-[5px]"
            >
              <Check className="h-3.5 w-3.5 mr-1" />
              <span>{saving ? "Menyimpan..." : "Simpan"}</span>
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
