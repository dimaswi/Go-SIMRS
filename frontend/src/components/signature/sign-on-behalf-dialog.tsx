import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import Webcam from "react-webcam";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import { signatureApi } from "@/lib/api/signature";
import { employeesApi, type Employee } from "@/lib/api/employees";
import { Loader2, ShieldCheck, Check, CheckCircle2, ChevronsUpDown, MonitorSmartphone, QrCode, PenTool, RotateCcw, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import SignatureCanvas from "react-signature-canvas";
import { QRCodeSVG } from "qrcode.react";
import { api } from "@/lib/api/client";

interface SignOnBehalfDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  documentType: string;
  documentId: number;
  visitId?: number;
  signerHint: string;
  signerTypeFilter?: "Dokter" | "Perawat";
  signatureSlot?: string;
  slotLabels?: {
    left?: string;
    right?: string;
  };
  fixedRoles?: {
    left?: "dpjp" | "perawat" | "pasien" | "wali" | "kosong";
    right?: "dpjp" | "perawat" | "pasien" | "wali" | "kosong";
  };
  requiredSignatures?: number;
  documentTitle: string;
  visitDoctor?: { id: number; nama_lengkap: string; spesialisasi?: string; no_sip?: string; no_str?: string };
  onSuccess?: () => void;
  needEmployee?: boolean;
}

const ROLE_OPTIONS = [
  { value: "dpjp", label: "DPJP" },
  { value: "dokter_ruangan", label: "Dokter Ruangan" },
  { value: "dokter_igd", label: "Dokter IGD" },
  { value: "dokter", label: "Dokter" },
  { value: "perawat", label: "Perawat" },
  { value: "bidan", label: "Bidan" },
  { value: "analis_laboratorium", label: "Analis Laboratorium" },
  { value: "radiografer", label: "Radiografer" },
  { value: "apoteker", label: "Apoteker" },
  { value: "asisten_apoteker", label: "Asisten Apoteker" },
  { value: "fisioterapis", label: "Fisioterapis" },
  { value: "ahli_gizi", label: "Ahli Gizi (Nutrisionis)" },
  { value: "petugas_rm", label: "Petugas Pendaftaran / Rekam Medis" },
  { value: "administrasi", label: "Petugas Administrasi" },
  { value: "keuangan", label: "Petugas Keuangan / Kasir" },
  { value: "it", label: "Petugas IT" },
  { value: "keamanan", label: "Petugas Keamanan" },
  { value: "kebersihan", label: "Petugas Kebersihan" },
  { value: "petugas", label: "Petugas" },
  { value: "penanggung_jawab", label: "Penanggung Jawab" },
  { value: "saksi1", label: "Saksi 1" },
  { value: "saksi2", label: "Saksi 2" },
  { value: "pasien", label: "Pasien" },
  { value: "wali", label: "Wali" },
  { value: "kosong", label: "Kosong" },
];

export function SignOnBehalfDialog({
  open,
  onOpenChange,
  documentType,
  documentId,
  visitId,
  signerTypeFilter: _signerTypeFilter,
  signatureSlot,
  slotLabels,
  fixedRoles,
  requiredSignatures,
  documentTitle,
  visitDoctor,
  onSuccess,
  needEmployee: propNeedEmployee,
}: SignOnBehalfDialogProps) {
  const { toast } = useToast();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loadingEmployees, setLoadingEmployees] = useState(false);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [roleDropdownOpen, setRoleDropdownOpen] = useState(false);
  const [roleSearchQuery, setRoleSearchQuery] = useState("");
  const [pin, setPin] = useState(["", "", "", "", "", ""]);
  const [pinRequired, setPinRequired] = useState(true);
  const [slot, setSlot] = useState<"left" | "right">("left");
  const [step, setStep] = useState<"pick" | "form" | "pin" | "patient_mode" | "patient_qr" | "patient_direct">("pick");
  const [isFaceValidation, setIsFaceValidation] = useState(false);
  const [role, setRole] = useState<string>("kosong");
  const [signatureName, setSignatureName] = useState("");
  const [location, setLocation] = useState("");
  const [signatureDate, setSignatureDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [showDatePlace, setShowDatePlace] = useState(true);
  const [loading, setLoading] = useState(false);
  const [loadingStatus, setLoadingStatus] = useState(false);
  const [signedSlots, setSignedSlots] = useState<{ left: boolean; right: boolean }>({ left: false, right: false });
  const [slotDetails, setSlotDetails] = useState<Record<string, any>>({});
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const sigPad = useRef<SignatureCanvas>(null);
  const webcamRef = useRef<Webcam>(null);
  const [patientToken, setPatientToken] = useState("");
  const [isRevoking, setIsRevoking] = useState(false);
  
  const [canvasSize, setCanvasSize] = useState({ width: 0, height: 0 });
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (step === "patient_direct") {
      const updateSize = () => {
        if (wrapperRef.current) {
          setCanvasSize({
            width: wrapperRef.current.clientWidth,
            height: wrapperRef.current.clientHeight,
          });
        }
      };
      updateSize();
      window.addEventListener('resize', updateSize);
      const timer = setTimeout(updateSize, 100);
      return () => {
        window.removeEventListener('resize', updateSize);
        clearTimeout(timer);
      };
    }
  }, [step]);

  useEffect(() => {
    if (!open) return;
    setSelectedEmployeeId("");
    setSearchQuery("");
    setDropdownOpen(false);
    setPin(["", "", "", "", "", ""]);
    const initialSlot = (signatureSlot || "left") === "right" || signatureSlot === "2" ? "right" : "left";
    setSlot(initialSlot);
    setStep("pick");
    setRole((fixedRoles && fixedRoles[initialSlot]) ? fixedRoles[initialSlot] as any : "dpjp");
    setSignatureName("");
    setLocation("");
    setPatientToken("");
    setSignatureDate(new Date().toISOString().slice(0, 10));
    setSignedSlots({ left: false, right: false });

    const checkPINRequired = async () => {
      try {
        const response = await signatureApi.checkPINRequired();
        setPinRequired(response.data.signature_pin_required);
      } catch (error) {
        setPinRequired(true);
      }
    };
    checkPINRequired();

    const loadStatus = async () => {
      setLoadingStatus(true);
      try {
        const res = await signatureApi.getDocumentSignature(documentType, documentId);
        const slots = res.data?.signed_slots || {};
        setSlotDetails(res.data?.slot_details || {});
        setSignedSlots({
          left: !!slots.left,
          right: !!slots.right,
        });
      } catch {
        setSignedSlots({ left: false, right: false });
        setSlotDetails({});
      } finally {
        setLoadingStatus(false);
      }
    };
    loadStatus();

    const loadEmployees = async () => {
      setLoadingEmployees(true);
      try {
        const res = await employeesApi.getLookup({ limit: 1000 });
        const allEmployees: Employee[] = res.data.data || [];
        allEmployees.sort((a, b) => {
          const aIsDoc = a.tipe_karyawan === "Dokter" ? 0 : 1;
          const bIsDoc = b.tipe_karyawan === "Dokter" ? 0 : 1;
          if (aIsDoc !== bIsDoc) return aIsDoc - bIsDoc;
          return a.nama_lengkap.localeCompare(b.nama_lengkap);
        });
        if (visitDoctor && !allEmployees.find((e) => e.id === visitDoctor.id)) {
          allEmployees.unshift({
            id: visitDoctor.id,
            nama_lengkap: visitDoctor.nama_lengkap,
            spesialisasi: visitDoctor.spesialisasi,
            no_sip: visitDoctor.no_sip,
            no_str: visitDoctor.no_str,
          } as Employee);
        }
        setEmployees(allEmployees);
      } catch {
        // ignore
      } finally {
        setLoadingEmployees(false);
      }
    };
    loadEmployees();
  }, [open, visitDoctor?.id, signatureSlot, documentType, documentId]);

  useEffect(() => {
    if (visitDoctor && employees.length > 0 && !selectedEmployeeId) {
      const found = employees.find((e) => e.id === visitDoctor.id);
      if (found) {
        setSelectedEmployeeId(found.id.toString());
      }
    }
  }, [visitDoctor?.id, employees, selectedEmployeeId]);

  useEffect(() => {
    if (step === "pin") {
      setTimeout(() => {
        const focusIndex = pin.findIndex(d => !d) === -1 ? 5 : Math.max(0, pin.findIndex(d => !d));
        inputRefs.current[focusIndex]?.focus();
      }, 100);
    }
  }, [step]);

  // Polling for signature completion
  useEffect(() => {
    let intervalId: any;
    if (open) {
      intervalId = setInterval(async () => {
        try {
          const res = await signatureApi.getDocumentSignature(documentType, documentId);
          const slots = res.data?.signed_slots || {};
          const details = res.data?.slot_details || {};

          setSlotDetails(details);

          setSignedSlots((prev) => {
            let changed = false;
            const next = { ...prev };

            if (slots.left && !prev.left) {
              changed = true;
              next.left = true;
            }
            if (slots.right && !prev.right) {
              changed = true;
              next.right = true;
            }

            // Side-effects inside updater are generally discouraged in StrictMode,
            // but for a polling interval that fires once per change, this is safe enough
            // since we guard it with the `!prev.x` check.
            if (changed) {
              setTimeout(() => {
                toast({
                  variant: "success",
                  title: "Berhasil ditandatangani",
                  description: `Tanda tangan berhasil diterima`,
                });
                if (step === "patient_qr" || step === "patient_direct") {
                  setStep("pick");
                }
                onSuccess?.();
              }, 0);
            }

            return changed ? next : prev;
          });

        } catch { }
      }, 3000);
    }
    return () => clearInterval(intervalId);
  }, [open, step, documentType, documentId, onSuccess, toast]);

  useEffect(() => {
    if (step === "form" && signedSlots[slot] && slotDetails[slot]) {
      const detail = slotDetails[slot];
      const metaRoleMatch = detail.notes?.match(/role=([^;\]]+)/);
      const rawRole = metaRoleMatch?.[1]?.trim() || detail.signer_role || "";
      if (rawRole) {
        const roleLower = rawRole.toLowerCase().trim();
        const exactMatch = ROLE_OPTIONS.find(
          (r) => r.value === roleLower || r.label.toLowerCase() === roleLower
        );
        if (exactMatch) setRole(exactMatch.value);
        else if (roleLower.includes("analis")) setRole("analis_laboratorium");
        else if (roleLower.includes("radiograf")) setRole("radiografer");
        else if (roleLower.includes("apoteker")) setRole(roleLower.includes("asisten") ? "asisten_apoteker" : "apoteker");
        else if (roleLower.includes("bidan")) setRole("bidan");
        else if (roleLower.includes("fisioterap")) setRole("fisioterapis");
        else if (roleLower.includes("gizi")) setRole("ahli_gizi");
        else if (roleLower.includes("dpjp") || roleLower.includes("dokter")) setRole("dpjp");
        else if (roleLower.includes("perawat") || roleLower.includes("nurse")) setRole("perawat");
        else if (roleLower.includes("pasien") || roleLower.includes("patient")) setRole("pasien");
      }
      if (detail.signed_at) {
        setSignatureDate(detail.signed_at.substring(0, 10));
      }
      if (detail.notes) {
        const match = detail.notes.match(/label=([^;]+)/);
        if (match) {
          setSignatureName(match[1]);
        }
      }
      if (detail.signer_name && !detail.signer_role?.toLowerCase().includes("pasien")) {
        const emp = employees.find(e => e.nama_lengkap.toLowerCase() === detail.signer_name.toLowerCase());
        if (emp) setSelectedEmployeeId(emp.id.toString());
      }
    }
  }, [step, slot, signedSlots, slotDetails, employees]);

  const filteredEmployees = useMemo(() => {
    if (!searchQuery.trim()) return employees;
    const q = searchQuery.toLowerCase();
    return employees.filter((e) =>
      e.nama_lengkap.toLowerCase().includes(q) ||
      (e.spesialisasi && e.spesialisasi.toLowerCase().includes(q)) ||
      (e.tipe_karyawan && e.tipe_karyawan.toLowerCase().includes(q))
    );
  }, [employees, searchQuery]);

  const selectedEmployee = useMemo(() => {
    return employees.find((e) => e.id.toString() === selectedEmployeeId);
  }, [employees, selectedEmployeeId]);

  const leftSlotLabel = slotLabels?.left || "Slot 1 (Kiri)";
  const rightSlotLabel = slotLabels?.right || "Slot 2 (Kanan)";

  const handleSelectEmployee = useCallback((emp: Employee) => {
    setSelectedEmployeeId(emp.id.toString());
    setSearchQuery("");
    setDropdownOpen(false);
  }, []);

  const handlePinChange = useCallback((index: number, value: string) => {
    const rawValue = value.replace(/\D/g, "");

    if (rawValue.length > 2) {
      const digits = rawValue.slice(0, 6);
      setPin((prev) => {
        const newPin = [...prev];
        for (let i = 0; i < digits.length; i++) {
          newPin[i] = digits[i];
        }
        return newPin;
      });
      const focusIdx = Math.min(digits.length, 5);
      inputRefs.current[focusIdx]?.focus();
      return;
    }

    const digit = rawValue.slice(-1);
    setPin((prev) => {
      const newPin = [...prev];
      newPin[index] = digit;
      return newPin;
    });

    if (digit && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  }, []);

  const handleKeyDown = useCallback((index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !e.currentTarget.value && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
    if (e.key === "Enter" && pin.join("").length === 6) {
      handleSign();
    }
  }, [pin]);

  useEffect(() => {
    setIsFaceValidation(false);
  }, [step]);

  const handleNext = () => {
    const needEmployee = role !== "pasien" && role !== "wali" && role !== "kosong";
    if (needEmployee && !selectedEmployeeId) {
      toast({ variant: "destructive", title: "Pilih penandatangan terlebih dahulu" });
      return;
    }
    if ((role === "pasien" || role === "wali") && signatureName.trim() === "") {
      return;
    }
    if (role === "pasien" || role === "wali") {
      if (step === "form") {
        setIsFaceValidation(false);
        setStep("patient_mode");
        return;
      }

      if (sigPad.current?.isEmpty()) {
        toast({ variant: "destructive", title: "Peringatan", description: "Harap gambar tanda tangan terlebih dahulu." });
        return;
      }
      setIsFaceValidation(true);
    } else if (role === "kosong" || !pinRequired) {
      handleSign();
    } else {
      setStep("pin");
    }
  };

  const handlePatientModeSelect = async (mode: "qr" | "direct") => {
    setLoading(true);
    try {
      const res = await signatureApi.getPatientLink(documentType, documentId, signatureName, slot);
      setPatientToken(res.data.token);
      setStep(mode === "qr" ? "patient_qr" : "patient_direct");
    } catch (err: any) {
      toast({ variant: "destructive", title: "Gagal", description: "Gagal memuat link tanda tangan" });
    } finally {
      setLoading(false);
    }
  };

  const handleDirectSubmit = async () => {
    if (sigPad.current?.isEmpty()) {
      toast({ variant: "destructive", title: "Peringatan", description: "Harap gambar tanda tangan terlebih dahulu." });
      return;
    }

    const photoImage = webcamRef.current?.getScreenshot();
    if (!photoImage) {
      toast({ variant: "destructive", title: "Peringatan", description: "Pastikan kamera menyala untuk validasi wajah." });
      return;
    }

    setLoading(true);
    try {
      const signatureImage = sigPad.current?.getCanvas().toDataURL("image/png");
      await api.post("/signature/submit", {
        token: patientToken,
        signature_image: signatureImage,
        photo_image: photoImage,
      });
      toast({
        variant: "success",
        title: "Berhasil ditandatangani",
        description: `Tanda tangan pasien berhasil disimpan`,
      });
      setSignedSlots((prev) => ({ ...prev, [slot]: true }));
      setStep("pick");
      onSuccess?.();
    } catch (err: any) {
      toast({ variant: "destructive", title: "Gagal", description: err.response?.data?.error || "Gagal menyimpan tanda tangan" });
    } finally {
      setLoading(false);
    }
  };

  const handleSign = async () => {
    const pinValue = pin.join("");

    if (isRevoking) {
      if (pinRequired && pinValue.length !== 6) {
        toast({ variant: "destructive", title: "PIN harus 6 digit" });
        return;
      }
      setLoading(true);
      try {
        await signatureApi.revokeSignature({
          pin: pinValue || "000000",
          document_type: documentType,
          document_id: documentId,
          slot: slot,
          reason: "Dihapus oleh pengguna",
        });
        toast({
          variant: "success",
          title: "Berhasil",
          description: "Tanda tangan berhasil dihapus",
        });
        setSignedSlots((prev) => ({ ...prev, [slot]: false }));
        setPin(["", "", "", "", "", ""]);
        setStep("pick");
        setIsRevoking(false);
        onSuccess?.();
      } catch (err: any) {
        toast({ variant: "destructive", title: "Gagal", description: err?.response?.data?.error || "Gagal menghapus tanda tangan" });
      } finally {
        setLoading(false);
      }
      return;
    }

    const needEmployee = role !== "pasien" && role !== "wali" && role !== "kosong";
    const needPin = role !== "pasien" && role !== "wali" && role !== "kosong" && pinRequired;
    if (needPin && pinValue.length !== 6) {
      toast({ variant: "destructive", title: "PIN harus 6 digit" });
      return;
    }
    if (needEmployee && !selectedEmployeeId) {
      toast({ variant: "destructive", title: "Pilih penandatangan terlebih dahulu" });
      return;
    }

    setLoading(true);
    try {
      await signatureApi.signDocument({
        pin: needPin ? pinValue : "",
        document_type: documentType,
        document_id: documentId,
        visit_id: visitId,
        signer_employee_id: needEmployee ? parseInt(selectedEmployeeId) : undefined,
        required_signatures: requiredSignatures,
        signature_slot: slot,
        signature_role: role,
        signature_location: location,
        signature_date: signatureDate,
        signature_name: (role === "pasien" || role === "wali") ? signatureName : "",
        hide_date_place: !showDatePlace,
      });

      const emp = employees.find((e) => e.id.toString() === selectedEmployeeId);
      toast({
        variant: "success",
        title: "Berhasil ditandatangani",
        description: `Dokumen ditandatangani atas nama ${role === "pasien" ? signatureName : (emp?.nama_lengkap || "")}`,
      });
      setSignedSlots((prev) => ({ ...prev, [slot]: true }));
      try {
        const refreshed = await signatureApi.getDocumentSignature(documentType, documentId);
        if (refreshed.data?.slot_details) {
          setSlotDetails(refreshed.data.slot_details);
        }
        if (refreshed.data?.signed_slots) {
          setSignedSlots({
            left: !!refreshed.data.signed_slots.left,
            right: !!refreshed.data.signed_slots.right,
          });
        }
      } catch {
        // ignore refresh failure
      }
      setPin(["", "", "", "", "", ""]);
      setPatientToken("");
      setIsRevoking(false);
      setStep("form");
      onSuccess?.();
    } catch (err: any) {
      const emp = employees.find((e) => e.id.toString() === selectedEmployeeId);
      const namaPenandatangan = emp?.nama_lengkap ? `Penandatangan (${emp.nama_lengkap})` : "Anda";

      const msg = err?.response?.data?.error || "Gagal menandatangani dokumen";
      const code = err?.response?.data?.code;
      if (code === "PIN_NOT_SET") {
        toast({
          variant: "destructive",
          title: "PIN Belum Diatur",
          description: `${namaPenandatangan} belum mengatur PIN tanda tangan. Silakan atur di Pengaturan.`,
        });
      } else {
        toast({ variant: "destructive", title: "Gagal", description: msg });
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md overflow-visible">
        <DialogHeader>
          <div className="flex items-center gap-2.5">
            <div className="size-8 rounded-[6px] bg-[var(--wa-tint)] text-[var(--wa)] border border-[var(--wa)]/15 flex items-center justify-center shrink-0">
              <ShieldCheck className="size-4" />
            </div>
            <div className="min-w-0">
              <DialogTitle className="truncate">
                {step === "pin" ? (isRevoking ? "Konfirmasi PIN Keamanan (Hapus)" : "Konfirmasi PIN Keamanan") : documentTitle}
              </DialogTitle>
              <DialogDescription>
                {step === "pin"
                  ? "Masukkan PIN 6 digit untuk verifikasi tanda tangan digital"
                  : "Pilih slot dan penandatangan untuk pengesahan dokumen"}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {(step === "pick" || step === "form") && (
          <div className="space-y-3.5">
            <div className="space-y-1.5">
              <Label className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">Pilih Slot TTD</Label>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  className={cn(
                    "h-16 px-3 rounded-[6px] border bg-[var(--canvas)] flex flex-col items-center justify-center gap-1 text-center transition-colors cursor-pointer disabled:opacity-50",
                    slot === "left"
                      ? "border-[var(--ink)] bg-[var(--active)] text-[var(--ink)]"
                      : "border-[var(--line-strong)] text-[var(--ink-2)] hover:bg-[var(--hover)]",
                    signedSlots.left && "border-[var(--wa)] bg-[var(--wa-tint)] text-[var(--wa)]"
                  )}
                  disabled={loading || loadingStatus}
                  onClick={() => {
                    setSlot("left");
                    if (fixedRoles?.left) setRole(fixedRoles.left);
                    setStep("form");
                  }}
                >
                  {signedSlots.left ? (
                    <>
                      <div className="inline-flex items-center gap-1 text-xs font-semibold">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        <span>{leftSlotLabel}</span>
                      </div>
                      {slotDetails.left?.signer_name && (
                        <span className="text-[10.5px] font-mono truncate max-w-[160px] opacity-85">
                          {slotDetails.left.signer_name}
                        </span>
                      )}
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="h-4 w-4 opacity-75" />
                      <span className="text-xs font-semibold">{leftSlotLabel}</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  className={cn(
                    "h-16 px-3 rounded-[6px] border bg-[var(--canvas)] flex flex-col items-center justify-center gap-1 text-center transition-colors cursor-pointer disabled:opacity-50",
                    slot === "right"
                      ? "border-[var(--ink)] bg-[var(--active)] text-[var(--ink)]"
                      : "border-[var(--line-strong)] text-[var(--ink-2)] hover:bg-[var(--hover)]",
                    signedSlots.right && "border-[var(--wa)] bg-[var(--wa-tint)] text-[var(--wa)]"
                  )}
                  disabled={loading || loadingStatus}
                  onClick={() => {
                    setSlot("right");
                    if (fixedRoles?.right) setRole(fixedRoles.right);
                    setStep("form");
                  }}
                >
                  {signedSlots.right ? (
                    <>
                      <div className="inline-flex items-center gap-1 text-xs font-semibold">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        <span>{rightSlotLabel}</span>
                      </div>
                      {slotDetails.right?.signer_name && (
                        <span className="text-[10.5px] font-mono truncate max-w-[160px] opacity-85">
                          {slotDetails.right.signer_name}
                        </span>
                      )}
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="h-4 w-4 opacity-75" />
                      <span className="text-xs font-semibold">{rightSlotLabel}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
            {step === "form" && (
              <>
                <div className="grid grid-cols-2 gap-2">
                  {!fixedRoles?.[slot] && (
                    <div className="space-y-1">
                      <Label className="text-xs">Peran</Label>
                      <Popover modal={true} open={roleDropdownOpen} onOpenChange={setRoleDropdownOpen}>
                        <PopoverTrigger asChild>
                          <Button
                            type="button"
                            variant="outline"
                            role="combobox"
                            aria-expanded={roleDropdownOpen}
                            className="w-full justify-between font-normal h-9 px-3"
                          >
                            <span className="truncate">
                              {ROLE_OPTIONS.find((r) => r.value === role)?.label || "Pilih peran..."}
                            </span>
                            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-[300px] sm:w-[400px] p-0" align="start">
                          <Command>
                            <CommandInput
                              placeholder="Cari peran..."
                              value={roleSearchQuery}
                              onValueChange={setRoleSearchQuery}
                            />
                            <CommandList>
                              <CommandEmpty>Peran tidak ditemukan.</CommandEmpty>
                              <CommandGroup>
                                {ROLE_OPTIONS.map((opt) => (
                                  <CommandItem
                                    key={opt.value}
                                    value={opt.label}
                                    onSelect={() => {
                                      setRole(opt.value);
                                      setRoleDropdownOpen(false);
                                    }}
                                  >
                                    <Check
                                      className={cn(
                                        "mr-2 h-4 w-4 shrink-0",
                                        role === opt.value ? "opacity-100" : "opacity-0"
                                      )}
                                    />
                                    {opt.label}
                                  </CommandItem>
                                ))}
                              </CommandGroup>
                            </CommandList>
                          </Command>
                        </PopoverContent>
                      </Popover>
                    </div>
                  )}
                  <div className={cn("space-y-1", fixedRoles?.[slot] ? "col-span-2" : "")}>
                    <Label className="text-xs">Tanggal</Label>
                    <Input type="date" value={signatureDate} onChange={(e) => setSignatureDate(e.target.value)} className="h-9" />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Lokasi</Label>
                  <Input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Contoh: Bojonegoro" className="h-9" />
                </div>
                {(role === "pasien" || role === "wali") && (
                  <div className="space-y-1">
                    <Label className="text-xs">{role === "wali" ? "Nama Wali" : "Nama Pasien"}</Label>
                    <Input value={signatureName} onChange={(e) => setSignatureName(e.target.value)} placeholder={`Masukkan nama ${role}`} className="h-9" />
                  </div>
                )}
              </>
            )}

            {step === "form" && (propNeedEmployee ?? (role !== "pasien" && role !== "wali" && role !== "kosong")) && (
              <div className="space-y-1">
                <Label className="text-xs">Penandatangan</Label>
                {loadingEmployees ? (
                  <div className="flex items-center gap-2 h-9 px-3 border rounded-md text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Memuat data...
                  </div>
                ) : (
                  <Popover modal={true} open={dropdownOpen} onOpenChange={setDropdownOpen}>
                    <PopoverTrigger asChild>
                      <Button
                        variant="outline"
                        role="combobox"
                        aria-expanded={dropdownOpen}
                        className="w-full justify-between font-normal h-9 px-3"
                      >
                        <span className="truncate">
                          {selectedEmployee
                            ? `${selectedEmployee.nama_lengkap}${selectedEmployee.spesialisasi ? ` - ${selectedEmployee.spesialisasi}` : ""}`
                            : <span className="text-muted-foreground">Pilih penandatangan...</span>}
                        </span>
                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-[300px] sm:w-[400px] p-0" align="start">
                      <Command shouldFilter={false}>
                        <CommandInput
                          placeholder="Ketik nama penandatangan..."
                          value={searchQuery}
                          onValueChange={setSearchQuery}
                        />
                        <CommandList>
                          {filteredEmployees.length === 0 ? (
                            <CommandEmpty>Tidak ditemukan</CommandEmpty>
                          ) : (
                            <CommandGroup>
                              {filteredEmployees.map((emp) => (
                                <CommandItem
                                  key={emp.id}
                                  value={emp.id.toString()}
                                  onSelect={() => {
                                    handleSelectEmployee(emp);
                                    setDropdownOpen(false);
                                  }}
                                >
                                  <Check
                                    className={cn(
                                      "mr-2 h-4 w-4 shrink-0",
                                      selectedEmployeeId === emp.id.toString() ? "opacity-100" : "opacity-0"
                                    )}
                                  />
                                  <div className="flex flex-col">
                                    <span>{emp.nama_lengkap}</span>
                                    <span className="text-xs text-muted-foreground">
                                      {emp.spesialisasi ? emp.spesialisasi : emp.tipe_karyawan}
                                    </span>
                                  </div>
                                </CommandItem>
                              ))}
                            </CommandGroup>
                          )}
                        </CommandList>
                      </Command>
                    </PopoverContent>
                  </Popover>
                )}
              </div>
            )}
            
            {step === "form" && (
              <div className="flex items-center space-x-2 py-2">
                <Checkbox 
                  id="show-date-place" 
                  checked={showDatePlace}
                  onCheckedChange={(checked) => setShowDatePlace(checked as boolean)}
                />
                <Label htmlFor="show-date-place" className="text-xs font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
                  Tampilkan tempat dan tanggal pada cetakan TTD
                </Label>
              </div>
            )}

            {/* Actions for Form Step */}
            {step === "form" && (
              <DialogFooter className="sm:justify-between">
                {signedSlots[slot as keyof typeof signedSlots] ? (
                  <Button variant="destructive" size="sm" onClick={() => { setIsRevoking(true); setStep("pin"); }} type="button" disabled={loading}>
                    <Trash2 className="h-3.5 w-3.5" />
                    Hapus TTD
                  </Button>
                ) : (
                  <div />
                )}
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={() => onOpenChange(false)} disabled={loading}>
                    Batal
                  </Button>
                  <Button
                    variant="brand"
                    size="sm"
                    onClick={handleNext}
                    disabled={
                      loading ||
                      loadingStatus ||
                      (role !== "pasien" && role !== "wali" && role !== "kosong" && !selectedEmployeeId) ||
                      ((role === "pasien" || role === "wali") && signatureName.trim() === "")
                    }
                  >
                    {signedSlots[slot as keyof typeof signedSlots] ? "Ganti TTD" : "Lanjut"}
                  </Button>
                </div>
              </DialogFooter>
            )}
          </div>
        )}

        {/* PIN Step */}
        {step === "pin" && (
          <>
            <div className="space-y-4 py-4">
              <div className="rounded-lg border-2 border-primary/20 bg-primary/5 p-4 text-center">
                <ShieldCheck className="mx-auto h-8 w-8 text-primary mb-2" />
                <p className="text-sm font-medium">
                  {pinRequired ? (
                    isRevoking ? "Masukkan 6 digit PIN untuk membatalkan tanda tangan ini." : "Masukkan 6 digit PIN keamanan Anda untuk menandatangani dokumen ini."
                  ) : (
                    isRevoking ? "Konfirmasi untuk membatalkan tanda tangan ini." : "Konfirmasi untuk menandatangani dokumen ini."
                  )}
                </p>
              </div>
              {pinRequired && (
                <div className="space-y-3">
                  <div className="flex gap-2 justify-center">
                    {pin.map((digit, idx) => (
                      <Input
                        key={idx}
                        ref={(el) => { inputRefs.current[idx] = el; }}
                        type="password"
                        inputMode="numeric"
                        maxLength={6}
                        value={digit}
                        onChange={(e) => handlePinChange(idx, e.target.value)}
                        onKeyDown={(e) => handleKeyDown(idx, e)}
                        className="w-12 h-12 text-center text-xl font-mono p-0"
                        disabled={loading}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => { setStep("form"); setIsRevoking(false); }}>
                Batal
              </Button>
              <Button onClick={handleSign} disabled={loading || (pinRequired && pin.join("").length !== 6)} variant={isRevoking ? "destructive" : "default"}>
                {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : (isRevoking ? "Hapus TTD" : "Tandatangani")}
              </Button>
            </div>
          </>
        )}

        {/* Patient Mode Selection */}
        {step === "patient_mode" && (
          <div className="space-y-4 py-4">
            <Label className="text-sm font-semibold">Metode Tanda Tangan Pasien</Label>
            <div className="grid grid-cols-2 gap-4 mt-2">
              <Button variant="outline" className="h-28 flex flex-col items-center justify-center gap-3 border-2 hover:border-primary/50" onClick={() => handlePatientModeSelect("direct")} disabled={loading}>
                <MonitorSmartphone className="h-8 w-8 text-primary" />
                <span className="font-semibold text-sm">Gunakan Layar Ini</span>
              </Button>
              <Button variant="outline" className="h-28 flex flex-col items-center justify-center gap-3 border-2 hover:border-primary/50" onClick={() => handlePatientModeSelect("qr")} disabled={loading}>
                <QrCode className="h-8 w-8 text-primary" />
                <span className="font-semibold text-sm">Scan QR via HP</span>
              </Button>
            </div>
            <div className="flex gap-2 justify-end pt-4">
              <Button variant="outline" size="sm" onClick={() => setStep("form")} disabled={loading}>Kembali</Button>
            </div>
          </div>
        )}

        {/* Patient QR Mode */}
        {step === "patient_qr" && (
          <div className="space-y-4 py-4 text-center flex flex-col items-center">
            <h3 className="font-semibold">Scan QR Code Berikut</h3>
            <p className="text-sm text-muted-foreground mb-4 max-w-sm">
              Minta pasien untuk men-scan QR code ini dengan kamera HP mereka. Layar ini akan otomatis tertutup jika pasien sudah menekan Simpan di HP.
            </p>
            <div className="p-4 bg-white rounded-xl shadow-sm border border-gray-200">
              <QRCodeSVG value={`${window.location.origin}/patient-sign?token=${patientToken}`} size={220} />
            </div>
            <div className="flex items-center justify-center gap-2 text-sm text-primary mt-4 bg-primary/5 px-4 py-2 rounded-full">
              <Loader2 className="h-4 w-4 animate-spin" />
              Menunggu respon dari HP pasien...
            </div>
            <div className="flex gap-2 justify-end pt-6 w-full">
              <Button variant="outline" size="sm" onClick={() => setStep("patient_mode")} disabled={loading}>Batal</Button>
            </div>
          </div>
        )}

        {/* Patient Direct Mode */}
        {step === "patient_direct" && (
          <div className="space-y-4 py-2">
            
            {/* Signature Step */}
            <div className={`flex flex-col ${isFaceValidation ? 'hidden' : ''}`}>
              <div className="flex items-center gap-2 mb-2">
                <PenTool className="h-5 w-5 text-primary" />
                <Label className="text-sm font-medium">Silakan gambar tanda tangan di bawah:</Label>
              </div>
              <div ref={wrapperRef} className="border border-gray-300 rounded-xl overflow-hidden bg-white w-full h-[350px] shadow-inner relative mb-4">
                {canvasSize.width > 0 && canvasSize.height > 0 && (
                  <SignatureCanvas
                    ref={sigPad}
                    penColor="black"
                    canvasProps={{ 
                      width: canvasSize.width,
                      height: canvasSize.height,
                      className: "cursor-crosshair touch-none absolute inset-0 bg-white block" 
                    }}
                  />
                )}
                <div className="absolute inset-x-0 top-1/2 border-b border-dashed border-gray-200 pointer-events-none opacity-50" />
              </div>
              
              <div className="flex items-center justify-between border-t border-gray-100 bg-gray-50/50 p-4 shrink-0 -mx-4 -mb-4">
                {signedSlots[slot as keyof typeof signedSlots] ? (
                  <Button variant="destructive" onClick={() => { setIsRevoking(true); setStep("pin"); }} type="button">
                    <Trash2 className="mr-2 h-4 w-4" />
                    Hapus TTD
                  </Button>
                ) : (
                  <Button variant="outline" onClick={() => sigPad.current?.clear()} className="bg-white" type="button">
                    <RotateCcw className="mr-2 h-4 w-4" />
                    Ulangi
                  </Button>
                )}
                <Button onClick={handleNext} className="min-w-[120px]">
                  Lanjut Validasi Wajah
                </Button>
              </div>
            </div>

            {/* Face Validation Step */}
            <div className={`flex flex-col ${!isFaceValidation ? 'hidden' : ''}`}>
              <div className="flex flex-col items-center justify-center p-4 bg-blue-50/50 rounded-xl mb-4 border border-blue-100">
                <div className="w-[180px] h-[180px] shrink-0 bg-black rounded-full overflow-hidden border-4 border-primary/20 mb-4 shadow-md">
                  <Webcam
                    ref={webcamRef}
                    audio={false}
                    screenshotFormat="image/jpeg"
                    videoConstraints={{ facingMode: "user" }}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="text-center text-blue-900">
                  <p className="font-bold text-lg mb-1">Validasi Wajah</p>
                  <p className="text-sm">Posisikan wajah pasien di kamera. Wajah akan difoto otomatis saat menekan Simpan.</p>
                </div>
              </div>
              
              <div className="flex items-center justify-between border-t border-gray-100 bg-gray-50/50 p-4 shrink-0 -mx-4 -mb-4">
                <Button variant="outline" onClick={() => setIsFaceValidation(false)} className="bg-white" type="button">
                  Kembali
                </Button>
                <Button onClick={handleDirectSubmit} disabled={loading} className="min-w-[120px]">
                  {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : (signedSlots[slot as keyof typeof signedSlots] ? "Simpan Perubahan" : "Simpan TTD & Wajah")}
                </Button>
              </div>
            </div>

          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
