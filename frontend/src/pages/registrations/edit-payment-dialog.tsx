import { useState, useEffect, useMemo } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { registrationApi, type Registration } from "@/lib/api/queue";
import { vclaimApi } from "@/lib/api/vclaim";
import { SEPFormSheet } from "@/components/sep/sep-form-sheet";
import { Loader2, FileText, Link2, Check } from "lucide-react";
import { cn } from "@/lib/utils";

interface EditPaymentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  registrationId: number;
  currentPaymentMethod: string;
  currentBpjsNumber?: string;
  currentInsuranceName?: string;
  currentInsuranceNumber?: string;
  patientBpjsNumber?: string;
  onSuccess?: () => void;
}

interface TargetVisitOption {
  id: number;
  visitNumber: string;
  roomName: string;
  serviceType: string;
  visitType: string;
  isInpatient: boolean;
  isEmergency: boolean;
}

export function EditPaymentDialog({
  open,
  onOpenChange,
  registrationId,
  currentPaymentMethod,
  currentBpjsNumber,
  currentInsuranceName,
  currentInsuranceNumber,
  patientBpjsNumber,
  onSuccess,
}: EditPaymentDialogProps) {
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [regDetail, setRegDetail] = useState<Registration | null>(null);
  const [selectedVisitId, setSelectedVisitId] = useState<number | undefined>(undefined);

  const [sepSheetOpen, setSepSheetOpen] = useState(false);
  const [linkedSepNumber, setLinkedSepNumber] = useState("");
  const [sepInput, setSepInput] = useState("");
  const [assigningSep, setAssigningSep] = useState(false);

  const [form, setForm] = useState({
    payment_method: "cash",
    bpjs_number: "",
    insurance_name: "",
    insurance_number: "",
  });

  useEffect(() => {
    if (!open) return;

    setForm({
      payment_method: currentPaymentMethod || "cash",
      bpjs_number: currentBpjsNumber || patientBpjsNumber || "",
      insurance_name: currentInsuranceName || "",
      insurance_number: currentInsuranceNumber || "",
    });
    setSepInput("");
    setLinkedSepNumber("");
    setRegDetail(null);
    setSelectedVisitId(undefined);

    if (!registrationId) return;

    let cancelled = false;
    setLoadingDetail(true);
    registrationApi
      .getById(registrationId)
      .then((res) => {
        if (cancelled) return;
        const reg = res.data?.data as Registration | undefined;
        if (!reg) return;
        setRegDetail(reg);
        if (reg.sep_number) {
          setLinkedSepNumber(reg.sep_number);
          setSepInput(reg.sep_number);
        }
        if (!currentBpjsNumber && !patientBpjsNumber && reg.patient?.no_bpjs) {
          setForm((prev) => ({
            ...prev,
            bpjs_number: prev.bpjs_number || reg.patient?.no_bpjs || "",
          }));
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingDetail(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    open,
    registrationId,
    currentPaymentMethod,
    currentBpjsNumber,
    currentInsuranceName,
    currentInsuranceNumber,
    patientBpjsNumber,
  ]);

  const visitOptions: TargetVisitOption[] = useMemo(() => {
    if (!regDetail) return [];
    const list: TargetVisitOption[] = [];
    const rawVisits =
      regDetail.visits && regDetail.visits.length > 0
        ? regDetail.visits
        : regDetail.visit
          ? [regDetail.visit]
          : [];

    for (const v of rawVisits) {
      if (!v || v.status === "cancelled") continue;
      const vid = (v as any).ID || v.id;
      if (!vid) continue;
      const visitRoom = (v as any).room;
      const roomName = visitRoom?.name || regDetail.destination_room?.name || "-";
      const serviceType = visitRoom?.service_type || regDetail.destination_room?.service_type || "";
      const visitType = v.visit_type || "";
      const isInpatient = visitType === "inpatient" || serviceType === "rawat_inap";
      const isEmergency = visitType === "emergency" || serviceType === "gawat_darurat";
      if (["pharmacy", "lab", "radiology"].includes(visitType) && rawVisits.length > 1) continue;
      list.push({
        id: vid,
        visitNumber: v.visit_number || `VIS-${vid}`,
        roomName,
        serviceType,
        visitType,
        isInpatient,
        isEmergency,
      });
    }
    return list;
  }, [regDetail]);

  useEffect(() => {
    if (visitOptions.length > 0 && !selectedVisitId) {
      const inpatient = visitOptions.find((v) => v.isInpatient);
      setSelectedVisitId((inpatient || visitOptions[0]).id);
    }
  }, [visitOptions, selectedVisitId]);

  const activeVisit = useMemo(
    () => visitOptions.find((v) => v.id === selectedVisitId) || visitOptions[0] || null,
    [visitOptions, selectedVisitId]
  );

  const isTargetInpatient = activeVisit
    ? activeVisit.isInpatient
    : regDetail?.registration_type === "inpatient" ||
      regDetail?.destination_room?.service_type === "rawat_inap";

  const targetVisitLabel = activeVisit
    ? `${activeVisit.roomName} (${activeVisit.isInpatient ? "Rawat Inap" : activeVisit.isEmergency ? "UGD" : "Rawat Jalan"})`
    : regDetail?.destination_room?.name || "-";

  const sepPatient = useMemo(() => {
    const p = regDetail?.patient as any;
    if (!p) return null;
    return {
      id: p.id || p.ID || 0,
      no_rm: p.no_rm || p.medical_record_number || "",
      nama_lengkap: p.nama_lengkap || p.name || "",
      nik: p.nik || "",
      no_bpjs: form.bpjs_number || p.no_bpjs || "",
      tanggal_lahir: p.tanggal_lahir || "",
      jenis_kelamin: p.jenis_kelamin || "",
      no_telepon: p.no_telepon || "",
      kelas_bpjs: p.kelas_bpjs || "",
    };
  }, [regDetail, form.bpjs_number]);

  const handleAssignExternalSEP = async (): Promise<string | null> => {
    const cleanSep = sepInput.trim();
    if (!cleanSep) {
      toast({
        variant: "destructive",
        title: "Nomor SEP Kosong",
        description: "Masukkan nomor SEP yang sudah terbit dari luar sistem.",
      });
      return null;
    }

    setAssigningSep(true);
    try {
      const res = await vclaimApi.importSEP({
        no_sep: cleanSep,
        no_kartu: form.bpjs_number || sepPatient?.no_bpjs || undefined,
        nama_pasien: sepPatient?.nama_lengkap || undefined,
        no_mr: sepPatient?.no_rm || undefined,
        jns_pelayanan: isTargetInpatient ? "1" : "2",
        patient_id: sepPatient?.id || undefined,
        registration_id: registrationId,
        visit_id: activeVisit?.id,
      });
      const assignedNo = res.data?.data?.no_sep || cleanSep;
      setLinkedSepNumber(assignedNo);
      setSepInput(assignedNo);
      toast({
        title: "SEP Berhasil Di-assign",
        description: `SEP ${assignedNo} berhasil ditautkan ke pendaftaran ini.`,
      });
      return assignedNo;
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Gagal Assign SEP",
        description:
          err?.response?.data?.error ||
          "Gagal memverifikasi atau menautkan nomor SEP dari BPJS VClaim.",
      });
      return null;
    } finally {
      setAssigningSep(false);
    }
  };

  const handleSave = async () => {
    if (form.payment_method === "bpjs" && !form.bpjs_number.trim()) {
      toast({
        variant: "destructive",
        title: "Nomor BPJS Wajib Diisi",
        description: "Masukkan nomor kartu BPJS terlebih dahulu.",
      });
      return;
    }

    setSaving(true);
    try {
      let finalSepNo = linkedSepNumber;

      // Auto-assign if user typed a new external SEP number that isn't linked yet
      const trimmedInput = sepInput.trim();
      if (form.payment_method === "bpjs" && trimmedInput && trimmedInput !== linkedSepNumber) {
        const assigned = await handleAssignExternalSEP();
        if (!assigned) {
          setSaving(false);
          return;
        }
        finalSepNo = assigned;
      }

      await registrationApi.update(registrationId, {
        payment_method: form.payment_method,
        bpjs_number: form.payment_method === "bpjs" ? form.bpjs_number.trim() : undefined,
        sep_number: form.payment_method === "bpjs" && finalSepNo ? finalSepNo : undefined,
        insurance_name: form.payment_method === "insurance" ? form.insurance_name.trim() : undefined,
        insurance_number: form.payment_method === "insurance" ? form.insurance_number.trim() : undefined,
      } as any);

      toast({
        title: "Berhasil",
        description: "Penjamin / metode pembayaran berhasil diperbarui.",
      });
      onOpenChange(false);
      onSuccess?.();
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Gagal",
        description: error.response?.data?.error || "Gagal mengubah metode pembayaran",
      });
    } finally {
      setSaving(false);
    }
  };

  const isSepAlreadyLinked = Boolean(linkedSepNumber && sepInput.trim() === linkedSepNumber);

  return (
    <>
      <Dialog
        open={open && !sepSheetOpen}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && !sepSheetOpen) {
            onOpenChange(false);
          }
        }}
      >
        <DialogContent className="sm:max-w-[480px] p-0 gap-0 overflow-hidden">
          <DialogHeader className="px-5 py-3.5 border-b border-[var(--line)] bg-[var(--canvas)] space-y-1 text-left">
            <DialogTitle className="text-sm font-bold uppercase tracking-tight text-[var(--ink)]">
              Ubah Penjamin / Pembayaran
            </DialogTitle>
            <DialogDescription className="text-[11px] font-mono text-[var(--ink-3)]">
              {regDetail ? (
                <>
                  <span className="font-semibold text-[var(--ink)]">
                    {regDetail.patient?.nama_lengkap || regDetail.patient?.name || "-"}
                  </span>{" "}
                  • <span>{regDetail.registration_number}</span>
                  {" • "}
                  <span>{targetVisitLabel}</span>
                </>
              ) : (
                "Ubah penjamin atau asuransi untuk pendaftaran ini."
              )}
            </DialogDescription>
          </DialogHeader>

          <div className="p-5 bg-[var(--subtle)] space-y-4">
            {/* Metode Pembayaran */}
            <div className="space-y-1.5">
              <Label className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">Metode Pembayaran</Label>
              <div className="grid grid-cols-3 rounded-[6px] border border-[var(--line)] bg-[var(--rail)] p-0.5 gap-0.5">
                {(
                  [
                    { value: "cash", label: "Umum (Tunai)" },
                    { value: "bpjs", label: "BPJS" },
                    { value: "insurance", label: "Asuransi" },
                  ] as const
                ).map((opt) => {
                  const active = form.payment_method === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setForm((prev) => ({ ...prev, payment_method: opt.value }))}
                      className={cn(
                        "h-8 rounded-[4px] text-xs transition-colors",
                        active
                          ? "bg-[var(--canvas)] text-[var(--ink)] font-semibold shadow-[0_1px_2px_rgba(24,23,21,0.06)]"
                          : "text-[var(--ink-2)] font-medium hover:text-[var(--ink)]"
                      )}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {form.payment_method === "bpjs" && (
              <div className="space-y-3.5 pt-1">
                {/* Pilih Kunjungan Target — hanya tampil jika pendaftaran punya >1 kunjungan (misal UGD → RI) */}
                {visitOptions.length > 1 && (
                  <div className="space-y-1.5">
                    <Label className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">Kunjungan Target SEP</Label>
                    <div className="grid grid-cols-2 gap-2">
                      {visitOptions.map((v) => {
                        const selected = activeVisit?.id === v.id;
                        return (
                          <button
                            key={v.id}
                            type="button"
                            onClick={() => setSelectedVisitId(v.id)}
                            className={cn(
                              "px-3 py-2 rounded-[5px] text-left text-xs border transition-colors",
                              selected
                                ? "border-[var(--wa)] bg-[var(--wa-tint)] text-[var(--ink)]"
                                : "border-[var(--line)] bg-[var(--canvas)] text-[var(--ink)] hover:border-[var(--line-strong)]"
                            )}
                          >
                            <div className="font-semibold truncate">{v.roomName}</div>
                            <div className={cn("text-[10px] font-mono", selected ? "text-[var(--wa)]" : "text-[var(--ink-3)]")}>
                              {v.isInpatient ? "Rawat Inap (Jns 1)" : v.isEmergency ? "UGD (Jns 2)" : "Rawat Jalan (Jns 2)"}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Nomor Kartu BPJS */}
                <div className="space-y-1">
                  <Label htmlFor="bpjs_number" className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">
                    Nomor Kartu BPJS <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="bpjs_number"
                    placeholder="Masukkan 13 digit nomor kartu BPJS"
                    value={form.bpjs_number}
                    onChange={(e) => setForm((prev) => ({ ...prev, bpjs_number: e.target.value }))}
                    className="h-8 rounded-[5px] text-xs font-mono bg-[var(--canvas)]"
                  />
                </div>

                {/* Nomor SEP (Assign Eksternal) + Tombol Buat SEP VClaim */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="external_sep" className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)] flex items-center gap-1.5">
                      <span>Nomor SEP</span>
                      {isSepAlreadyLinked && (
                        <Badge variant="outline" className="rounded-[4px] h-4 px-1.5 text-[10px] font-medium border-[var(--wa)]/30 bg-[var(--wa-tint)] text-[var(--wa)] gap-0.5">
                          <Check className="h-2.5 w-2.5" />
                          Terhubung
                        </Badge>
                      )}
                    </Label>
                    <button
                      type="button"
                      disabled={!sepPatient || loadingDetail}
                      onClick={() => setSepSheetOpen(true)}
                      className="inline-flex items-center gap-1 rounded-[4px] border border-[var(--wa)]/30 bg-[var(--wa-tint)] px-2 py-0.5 text-[11px] font-semibold text-[var(--wa)] transition-colors hover:bg-[var(--wa)] hover:text-white disabled:opacity-40 cursor-pointer"
                    >
                      <FileText className="h-3 w-3" />
                      {linkedSepNumber ? "Buka Form SEP" : "+ Buat SEP Baru"}
                    </button>
                  </div>
                  <div className="flex items-center">
                    <Input
                      id="external_sep"
                      placeholder="Kosongkan atau tempel nomor SEP dari luar sistem..."
                      value={sepInput}
                      onChange={(e) => setSepInput(e.target.value)}
                      disabled={assigningSep}
                      className={cn(
                        "h-8 text-xs font-mono bg-[var(--canvas)]",
                        sepInput.trim() && !isSepAlreadyLinked ? "rounded-l-[5px] rounded-r-none border-r-0" : "rounded-[5px]"
                      )}
                    />
                    {sepInput.trim() && !isSepAlreadyLinked && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={assigningSep}
                        onClick={handleAssignExternalSEP}
                        className="h-8 rounded-l-none rounded-r-[5px] text-xs px-2.5 shrink-0 gap-1"
                      >
                        {assigningSep ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Link2 className="h-3.5 w-3.5" />
                        )}
                        Assign
                      </Button>
                    )}
                  </div>
                  <p className="text-[11px] text-[var(--ink-3)]">
                    Jika SEP dibuat di luar sistem, tempel nomor SEP di atas. Jika belum punya SEP, klik <strong>+ Buat SEP Baru</strong>.
                  </p>
                </div>
              </div>
            )}

            {form.payment_method === "insurance" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="space-y-1">
                  <Label htmlFor="insurance_name" className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">
                    Nama Asuransi
                  </Label>
                  <Input
                    id="insurance_name"
                    placeholder="Masukkan nama asuransi"
                    value={form.insurance_name}
                    onChange={(e) => setForm((prev) => ({ ...prev, insurance_name: e.target.value }))}
                    className="h-8 rounded-[5px] text-xs bg-[var(--canvas)]"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="insurance_number" className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">
                    Nomor Polis
                  </Label>
                  <Input
                    id="insurance_number"
                    placeholder="Masukkan nomor polis"
                    value={form.insurance_number}
                    onChange={(e) => setForm((prev) => ({ ...prev, insurance_number: e.target.value }))}
                    className="h-8 rounded-[5px] text-xs font-mono bg-[var(--canvas)]"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="px-5 py-3 border-t border-[var(--line)] bg-[var(--canvas)] flex justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              disabled={saving || assigningSep}
              className="h-8 rounded-[5px] text-xs px-3"
            >
              Batal
            </Button>
            <Button
              variant="brand"
              size="sm"
              onClick={handleSave}
              disabled={saving || assigningSep}
              className="h-8 rounded-[5px] text-xs px-3.5"
            >
              {saving && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
              Simpan Perubahan
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* SEP Form Sheet for creating SEP directly when switching to BPJS */}
      {sepPatient && (
        <SEPFormSheet
          open={sepSheetOpen}
          onOpenChange={setSepSheetOpen}
          patient={sepPatient}
          registrationId={registrationId}
          visitId={activeVisit?.id}
          initialValues={{
            jenisPelayanan: isTargetInpatient ? "1" : "2",
          }}
          onSEPCreated={(noSEP) => {
            setLinkedSepNumber(noSEP);
            setSepInput(noSEP);
            toast({
              title: "SEP Berhasil Dibuat",
              description: `SEP ${noSEP} siap ditautkan saat Anda klik Simpan Perubahan.`,
            });
          }}
        />
      )}
    </>
  );
}
