import { useState, useRef, useMemo } from "react";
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
import { Upload, FileCode2, Maximize2, Square, Check, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Strips scripts, foreignObject, and inline event handlers from raw SVG strings.
 */
export function sanitizeSvgMarkup(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";

  const startIdx = trimmed.search(/<svg[\s>]/i);
  const endIdx = trimmed.search(/<\/svg>/i);
  if (startIdx === -1 || endIdx === -1) return "";

  let svg = trimmed.slice(startIdx, endIdx + 6);
  // Strip <script> and <foreignObject> blocks
  svg = svg.replace(/<script[\s\S]*?<\/script>/gi, "");
  svg = svg.replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "");
  // Strip inline event handlers (onload, onclick, onerror, etc.)
  svg = svg.replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");
  // Strip javascript: URIs
  svg = svg.replace(/javascript\s*:/gi, "");

  // Ensure xmlns is present so data:image/svg+xml renders in all browsers
  if (!/xmlns\s*=/i.test(svg)) {
    svg = svg.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }

  return svg;
}

export function svgToDataUri(svgMarkup: string): string {
  const clean = sanitizeSvgMarkup(svgMarkup);
  if (!clean) return "";
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(clean)}`;
}

interface AddSvgDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAdd: (payload: {
    label: string;
    svgContent: string;
    preset: "object" | "full";
    preserveAspect: boolean;
  }) => void;
}

export function AddSvgDialog({ open, onOpenChange, onAdd }: AddSvgDialogProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [label, setLabel] = useState("");
  const [rawSvg, setRawSvg] = useState("");
  const [preset, setPreset] = useState<"object" | "full">("object");
  const [preserveAspect, setPreserveAspect] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const previewUri = useMemo(() => svgToDataUri(rawSvg), [rawSvg]);
  const sanitized = useMemo(() => sanitizeSvgMarkup(rawSvg), [rawSvg]);

  const resetForm = () => {
    setLabel("");
    setRawSvg("");
    setPreset("object");
    setPreserveAspect(true);
    setError(null);
  };

  const handleOpenChange = (next: boolean) => {
    if (!next) resetForm();
    onOpenChange(next);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);

    if (!file.name.toLowerCase().endsWith(".svg") && file.type !== "image/svg+xml") {
      setError("Pilih file berformat .svg");
      return;
    }

    if (file.size > 1024 * 1024) {
      setError("Ukuran file SVG maksimal 1 MB agar denah tetap ringan.");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === "string" ? reader.result : "";
      const clean = sanitizeSvgMarkup(content);
      if (!clean) {
        setError("File SVG tidak valid atau tidak memiliki tag <svg>...</svg>.");
        return;
      }
      setRawSvg(content);
      if (!label.trim()) {
        setLabel(file.name.replace(/\.svg$/i, "").slice(0, 32));
      }
    };
    reader.onerror = () => setError("Gagal membaca file SVG.");
    reader.readAsText(file);
    e.target.value = "";
  };

  const handleSubmit = () => {
    if (!sanitized) {
      setError("Upload file .svg atau tempel kode <svg>...</svg> yang valid terlebih dahulu.");
      return;
    }
    onAdd({
      label: label.trim() || "SVG Kustom",
      svgContent: sanitized,
      preset,
      preserveAspect,
    });
    resetForm();
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-[560px] p-0 gap-0 overflow-hidden bg-[var(--canvas)] border-[var(--line-strong)]">
        <DialogHeader className="bg-[var(--subtle)] border-b border-[var(--line)] px-5 py-3.5">
          <DialogTitle className="text-[14px] font-bold text-[var(--ink)]">
            Tambah Elemen / Denah SVG
          </DialogTitle>
          <DialogDescription className="text-[12px] text-[var(--ink-2)]">
            Upload file <span className="font-mono text-[var(--ink)]">.svg</span> atau tempel kode SVG langsung ke lantai aktif. Setelah ditambahkan, SVG dapat digeser, diubah ukurannya dari semua sisi, atau dihapus.
          </DialogDescription>
        </DialogHeader>

        <div className="px-5 py-4 space-y-4 max-h-[75vh] overflow-y-auto">
          {/* Upload + Label Row */}
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-3 items-end">
            <div className="space-y-1.5">
              <Label
                htmlFor="svg-item-label"
                className="text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[var(--ink-3)]"
              >
                Nama Elemen SVG
              </Label>
              <Input
                id="svg-item-label"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Mis. Denah Lt. 2, Simbol Tangga, Logo..."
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
                onChange={handleFileChange}
              />
              <Button
                type="button"
                variant="outline"
                onClick={() => fileInputRef.current?.click()}
                className="h-9 px-3 text-[12px] rounded-[5px] w-full sm:w-auto"
              >
                <Upload className="h-3.5 w-3.5 mr-1.5" />
                <span>Upload File .SVG</span>
              </Button>
            </div>
          </div>

          {/* Placement Size Preset */}
          <div className="space-y-1.5">
            <Label className="text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[var(--ink-3)]">
              Ukuran Awal di Kanvas
            </Label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPreset("object")}
                className={cn(
                  "flex items-center gap-2 rounded-[6px] border px-3 py-2 text-left transition-colors",
                  preset === "object"
                    ? "border-[var(--wa)] bg-[var(--wa-tint)] text-[var(--ink)]"
                    : "border-[var(--line)] bg-[var(--subtle)] text-[var(--ink-2)] hover:border-[var(--line-strong)]"
                )}
              >
                <Square className={cn("h-4 w-4 shrink-0", preset === "object" ? "text-[var(--wa)]" : "text-[var(--ink-3)]")} />
                <div>
                  <div className="text-[12px] font-semibold leading-tight">Objek / Ikon (240×180)</div>
                  <div className="text-[11px] text-[var(--ink-3)]">Untuk simbol, bentuk, atau bagian ruangan</div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => setPreset("full")}
                className={cn(
                  "flex items-center gap-2 rounded-[6px] border px-3 py-2 text-left transition-colors",
                  preset === "full"
                    ? "border-[var(--wa)] bg-[var(--wa-tint)] text-[var(--ink)]"
                    : "border-[var(--line)] bg-[var(--subtle)] text-[var(--ink-2)] hover:border-[var(--line-strong)]"
                )}
              >
                <Maximize2 className={cn("h-4 w-4 shrink-0", preset === "full" ? "text-[var(--wa)]" : "text-[var(--ink-3)]")} />
                <div>
                  <div className="text-[12px] font-semibold leading-tight">Denah Penuh (1000×660)</div>
                  <div className="text-[11px] text-[var(--ink-3)]">Latar belakang full 1 lantai klinik</div>
                </div>
              </button>
            </div>
          </div>

          {/* Paste SVG Code */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label
                htmlFor="svg-raw-code"
                className="text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[var(--ink-3)] flex items-center gap-1.5"
              >
                <FileCode2 className="h-3.5 w-3.5" />
                <span>Kode SVG (Upload otomatis mengisi ini atau tempel manual)</span>
              </Label>
            </div>
            <Textarea
              id="svg-raw-code"
              value={rawSvg}
              onChange={(e) => {
                setRawSvg(e.target.value);
                setError(null);
              }}
              placeholder='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100">...</svg>'
              className="font-mono text-[11.5px] min-h-[110px] resize-y"
            />
          </div>

          {/* Preserve Aspect Toggle */}
          <label className="flex items-center gap-2 text-[12px] text-[var(--ink-2)] cursor-pointer select-none">
            <Checkbox
              checked={preserveAspect}
              onCheckedChange={(checked) => setPreserveAspect(Boolean(checked))}
            />
            <span>Jaga proporsi gambar saat diubah ukuran (matikan jika ingin bebas tarik lebar/tinggi)</span>
          </label>

          {/* Live Vector Preview */}
          {previewUri && (
            <div className="space-y-1.5">
              <Label className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--ink-3)]">
                Pratinjau SVG
              </Label>
              <div className="h-[140px] rounded-[6px] border border-[var(--line)] bg-[#FBF9F5] flex items-center justify-center p-2 overflow-hidden">
                <img
                  src={previewUri}
                  alt="Pratinjau SVG"
                  className="max-h-full max-w-full object-contain"
                />
              </div>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-1.5 rounded-[5px] border border-rose-200 bg-rose-50 px-3 py-2 text-[12px] text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
        </div>

        <DialogFooter className="bg-[var(--subtle)] border-t border-[var(--line)] px-5 py-3 flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => handleOpenChange(false)}
            className="h-8 px-3 text-[12px] rounded-[5px]"
          >
            Batal
          </Button>
          <Button
            type="button"
            variant="brand"
            size="sm"
            disabled={!sanitized}
            onClick={handleSubmit}
            className="h-8 px-3.5 text-[12px] rounded-[5px]"
          >
            <Check className="h-3.5 w-3.5 mr-1" />
            <span>Tambahkan ke Denah</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
