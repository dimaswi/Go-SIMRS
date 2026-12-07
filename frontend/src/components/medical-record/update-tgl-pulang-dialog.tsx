import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Loader2, CalendarCheck, AlertTriangle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { vclaimApi, type SEPLocal } from "@/lib/api/vclaim";

interface UpdateTglPulangDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  visitId: number;
  registrationId?: number;
  defaultDischargeDate?: string;
  onSuccess?: () => void;
}

const STATUS_PULANG_OPTIONS = [
  { value: "1", label: "1 - Atas Persetujuan Dokter" },
  { value: "3", label: "3 - Atas Permintaan Sendiri" },
  { value: "4", label: "4 - Meninggal" },
  { value: "5", label: "5 - Lain-lain" },
];

export function UpdateTglPulangDialog({
  open,
  onOpenChange,
  visitId,
  registrationId,
  defaultDischargeDate,
  onSuccess,
}: UpdateTglPulangDialogProps) {
  const { toast } = useToast();
  const today = new Date().toISOString().split("T")[0];

  const [loadingSEP, setLoadingSEP] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [activeSEP, setActiveSEP] = useState<SEPLocal | null>(null);

  const [noSep, setNoSep] = useState("");
  const [statusPulang, setStatusPulang] = useState("1");
  const [tglPulang, setTglPulang] = useState(defaultDischargeDate || today);
  const [noSuratMeninggal, setNoSuratMeninggal] = useState("");
  const [tglMeninggal, setTglMeninggal] = useState(today);
  const [noLPManual, setNoLPManual] = useState("");

  useEffect(() => {
    if (!open) return;

    setTglPulang(defaultDischargeDate ? defaultDischargeDate.split("T")[0] : today);

    const loadSEP = async () => {
      setLoadingSEP(true);
      let sep: SEPLocal | null = null;
      try {
        const res = await vclaimApi.getSEPByVisit(visitId);
        if (res.data?.data) sep = res.data.data;
      } catch {
        if (registrationId) {
          try {
            const regRes = await vclaimApi.getSEPByRegistration(registrationId);
            if (regRes.data?.data) sep = regRes.data.data;
          } catch {
            sep = null;
          }
        }
      } finally {
        setActiveSEP(sep);
        if (sep?.no_sep) {
          setNoSep(sep.no_sep);
        }
        setLoadingSEP(false);
      }
    };

    loadSEP();
  }, [open, visitId, registrationId, defaultDischargeDate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!noSep.trim()) {
      toast({
        variant: "destructive",
        title: "Validasi",
        description: "Nomor SEP wajib diisi.",
      });
      return;
    }
    if (!tglPulang) {
      toast({
        variant: "destructive",
        title: "Validasi",
        description: "Tanggal pulang wajib diisi.",
      });
      return;
    }
    if (statusPulang === "4" && (!noSuratMeninggal.trim() || !tglMeninggal)) {
      toast({
        variant: "destructive",
        title: "Validasi",
        description: "No. Surat Meninggal dan Tanggal Meninggal wajib diisi untuk status Meninggal.",
      });
      return;
    }

    setSubmitting(true);
    try {
      const res = await vclaimApi.updateTglPulangSEP2({
        noSep: noSep.trim(),
        statusPulang,
        tglPulang,
        noSuratMeninggal: statusPulang === "4" ? noSuratMeninggal.trim() : "",
        tglMeninggal: statusPulang === "4" ? tglMeninggal : "",
        noLPManual: noLPManual.trim(),
      });

      toast({
        title: "Berhasil Update Tgl Pulang SEP",
        description: `No. SEP ${res.data?.data || noSep.trim()} telah diperbarui di BPJS VClaim.`,
      });
      onOpenChange(false);
      onSuccess?.();
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Gagal Update Tanggal Pulang",
        description: err?.response?.data?.error || err?.message || "Gagal menghubungi server VClaim.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[520px] p-0 gap-0 rounded-none overflow-hidden">
        <DialogHeader className="px-5 py-4 border-b border-neutral-200 dark:border-neutral-800 space-y-1">
          <DialogTitle className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider">
            <CalendarCheck className="h-4 w-4 text-primary" />
            Update Tanggal Pulang SEP (VClaim 2.0)
          </DialogTitle>
          <DialogDescription className="text-xs">
            Wajib dilakukan pada pasien rawat inap sebelum menerbitkan Surat Kontrol BPJS.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit}>
          <div className="p-5 space-y-4">
            {loadingSEP ? (
              <div className="flex items-center gap-2 text-xs text-muted-foreground py-2">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Mencari data SEP kunjungan...</span>
              </div>
            ) : !activeSEP ? (
              <div className="border-l-4 border-amber-500 bg-amber-50/60 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 px-3 py-2 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
                <span>
                  SEP belum terhubung otomatis pada kunjungan ini. Anda tetap dapat memasukkan Nomor SEP rawat inap secara manual.
                </span>
              </div>
            ) : (
              <div className="border-l-4 border-emerald-600 bg-emerald-50/50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 px-3 py-2 text-xs grid grid-cols-2 gap-2">
                <div>
                  <span className="text-[10px] uppercase tracking-wider text-muted-foreground">No. SEP Aktif</span>
                  <div className="font-mono font-semibold text-foreground">{activeSEP.no_sep}</div>
                </div>
                <div>
                  <span className="text-[10px] uppercase tracking-wider text-muted-foreground">No. Kartu BPJS</span>
                  <div className="font-mono font-semibold text-foreground">{activeSEP.no_kartu || "-"}</div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1 sm:col-span-2">
                <Label className="text-xs font-medium">
                  Nomor SEP <span className="text-destructive">*</span>
                </Label>
                <Input
                  value={noSep}
                  onChange={(e) => setNoSep(e.target.value)}
                  placeholder="Masukkan nomor SEP rawat inap..."
                  className="h-8 rounded-none font-mono text-xs"
                  disabled={submitting}
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-medium">
                  Status Pulang <span className="text-destructive">*</span>
                </Label>
                <Select value={statusPulang} onValueChange={setStatusPulang} disabled={submitting}>
                  <SelectTrigger className="h-8 rounded-none text-xs">
                    <SelectValue placeholder="Pilih status pulang..." />
                  </SelectTrigger>
                  <SelectContent>
                    {STATUS_PULANG_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-medium">
                  Tanggal Pulang <span className="text-destructive">*</span>
                </Label>
                <Input
                  type="date"
                  value={tglPulang}
                  onChange={(e) => setTglPulang(e.target.value)}
                  className="h-8 rounded-none text-xs"
                  disabled={submitting}
                />
              </div>

              {statusPulang === "4" && (
                <>
                  <div className="space-y-1">
                    <Label className="text-xs font-medium">
                      No. Surat Meninggal <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      value={noSuratMeninggal}
                      onChange={(e) => setNoSuratMeninggal(e.target.value)}
                      placeholder="Nomor surat keterangan meninggal"
                      className="h-8 rounded-none text-xs"
                      disabled={submitting}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs font-medium">
                      Tanggal Meninggal <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      type="date"
                      value={tglMeninggal}
                      onChange={(e) => setTglMeninggal(e.target.value)}
                      className="h-8 rounded-none text-xs"
                      disabled={submitting}
                    />
                  </div>
                </>
              )}

              <div className="space-y-1 sm:col-span-2">
                <Label className="text-xs font-medium">No. LP Manual (Khusus KLL / Opsional)</Label>
                <Input
                  value={noLPManual}
                  onChange={(e) => setNoLPManual(e.target.value)}
                  placeholder="Kosongkan bila bukan kasus KLL"
                  className="h-8 rounded-none text-xs"
                  disabled={submitting}
                />
              </div>
            </div>
          </div>

          <DialogFooter className="px-5 py-3 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-900/30 flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
              className="h-8 rounded-none text-xs"
            >
              Batal
            </Button>
            <Button type="submit" disabled={submitting} className="h-8 rounded-none text-xs gap-1.5">
              {submitting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Mengirim...
                </>
              ) : (
                <>
                  <CalendarCheck className="h-3.5 w-3.5" />
                  Simpan Update Tgl Pulang
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
