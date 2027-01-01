import { useState, useEffect } from "react";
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
import { Checkbox } from "@/components/ui/checkbox";
import { Check, Trash2 } from "lucide-react";

export interface FloorEditTarget {
  key: string;
  label: string;
  shortLabel: string;
  elevation: string;
  description: string;
  isCustom: boolean;
  isDefault: boolean;
}

interface FloorDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: "create" | "edit";
  floor?: FloorEditTarget | null;
  canDelete?: boolean;
  saving?: boolean;
  onSubmit: (payload: {
    shortLabel: string;
    label: string;
    elevation: string;
    description: string;
    isDefault: boolean;
  }) => Promise<void> | void;
  onDelete?: (floorKey: string, isCustom: boolean) => Promise<void> | void;
}

export function FloorDialog({
  open,
  onOpenChange,
  mode,
  floor,
  canDelete = true,
  saving = false,
  onSubmit,
  onDelete,
}: FloorDialogProps) {
  const [shortLabel, setShortLabel] = useState("");
  const [label, setLabel] = useState("");
  const [labelTouched, setLabelTouched] = useState(false);
  const [elevation, setElevation] = useState("");
  const [description, setDescription] = useState("");
  const [isDefault, setIsDefault] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (mode === "edit" && floor) {
      setShortLabel(floor.shortLabel || floor.label);
      setLabel(floor.label || floor.shortLabel);
      setLabelTouched(Boolean(floor.label && floor.shortLabel && floor.label !== floor.shortLabel));
      setElevation(floor.elevation || "");
      setDescription(floor.description || "");
      setIsDefault(Boolean(floor.isDefault));
    } else {
      setShortLabel("");
      setLabel("");
      setLabelTouched(false);
      setElevation("");
      setDescription("");
      setIsDefault(false);
    }
  }, [open, mode, floor]);

  const trimmedShort = shortLabel.trim();
  const canSave = trimmedShort.length > 0 && !saving;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    await onSubmit({
      shortLabel: trimmedShort,
      label: (labelTouched ? label.trim() : trimmedShort) || trimmedShort,
      elevation: elevation.trim(),
      description: description.trim(),
      isDefault,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[440px] p-0 gap-0 overflow-hidden bg-[var(--canvas)] border-[var(--line-strong)]">
        <DialogHeader className="bg-[var(--subtle)] border-b border-[var(--line)] px-5 py-3.5">
          <DialogTitle className="text-[14px] font-bold text-[var(--ink)]">
            {mode === "create" ? "Tambah Lantai Baru" : `Edit Lantai — ${floor?.shortLabel || ""}`}
          </DialogTitle>
          <DialogDescription className="text-[12px] text-[var(--ink-2)]">
            {mode === "create"
              ? "Buat tab lantai baru pada denah visite untuk gedung tambahan, paviliun, atau lantai berikutnya."
              : "Ubah nama tab, judul lengkap, atau elevasi lantai pada denah visite."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSave}>
          <div className="px-5 py-4 space-y-3.5">
            <div className="space-y-1.5">
              <Label
                htmlFor="floor-short-label"
                className="text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[var(--ink-3)]"
              >
                Nama Lantai (Tab) <span className="text-rose-600">*</span>
              </Label>
              <Input
                id="floor-short-label"
                value={shortLabel}
                onChange={(e) => {
                  const val = e.target.value;
                  setShortLabel(val);
                  if (!labelTouched) setLabel(val);
                }}
                placeholder="Mis. Lantai 4, Paviliun, Gedung B..."
                className="h-9 text-[12.5px]"
                maxLength={28}
                autoFocus
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label
                  htmlFor="floor-full-label"
                  className="text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[var(--ink-3)]"
                >
                  Judul Lengkap (Opsional)
                </Label>
                <Input
                  id="floor-full-label"
                  value={label}
                  onChange={(e) => {
                    setLabel(e.target.value);
                    setLabelTouched(e.target.value.trim().length > 0);
                  }}
                  placeholder="Otomatis mengikuti nama tab"
                  className="h-9 text-[12.5px]"
                  maxLength={48}
                />
              </div>

              <div className="space-y-1.5">
                <Label
                  htmlFor="floor-elevation"
                  className="text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[var(--ink-3)]"
                >
                  Elevasi / Kode (Opsional)
                </Label>
                <Input
                  id="floor-elevation"
                  value={elevation}
                  onChange={(e) => setElevation(e.target.value)}
                  placeholder="Mis. Elv. +13.20"
                  className="h-9 text-[12.5px] font-mono"
                  maxLength={20}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label
                htmlFor="floor-desc"
                className="text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[var(--ink-3)]"
              >
                Keterangan (Opsional)
              </Label>
              <Input
                id="floor-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Mis. Ruang Rawat VIP, Paviliun Timur..."
                className="h-9 text-[12.5px]"
                maxLength={120}
              />
            </div>

            <label className="flex items-start gap-2.5 rounded-[6px] border border-[var(--line)] bg-[var(--subtle)] px-3 py-2.5 cursor-pointer select-none">
              <Checkbox
                checked={isDefault}
                onCheckedChange={(checked) => setIsDefault(Boolean(checked))}
                className="mt-0.5"
              />
              <div className="space-y-0.5">
                <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--ink)]">
                  <span>Jadikan lantai default saat membuka Visite</span>
                </div>
              </div>
            </label>
          </div>

          <DialogFooter className="bg-[var(--subtle)] border-t border-[var(--line)] px-5 py-3 flex items-center justify-between sm:justify-between gap-2">
            <div>
              {mode === "edit" && floor && canDelete && onDelete && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={saving}
                  onClick={() => onDelete(floor.key, floor.isCustom)}
                  className="h-8 px-2.5 text-[12px] rounded-[5px] border-rose-200 text-rose-700 hover:bg-rose-50 hover:text-rose-800"
                >
                  <Trash2 className="h-3.5 w-3.5 mr-1" />
                  <span>Hapus Lantai</span>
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
                type="submit"
                variant="brand"
                size="sm"
                disabled={!canSave}
                className="h-8 px-3.5 text-[12px] rounded-[5px]"
              >
                <Check className="h-3.5 w-3.5 mr-1" />
                <span>{saving ? "Menyimpan..." : mode === "create" ? "Tambah Lantai" : "Simpan"}</span>
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
