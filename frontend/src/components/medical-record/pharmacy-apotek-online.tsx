import React, { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Loader2,
  Package,
  CheckCircle2,
  Send,
  Search,
  FilePlus,
  History,
  Trash2,
  XCircle,
  CloudUpload,
} from "lucide-react";
import { medicineOrdersApi, visitsApi } from "@/lib/api";
import { bpjsApi } from "@/lib/api/bpjs";
import type { MedicineOrder } from "@/lib/api";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { cn } from "@/lib/utils";

interface PharmacyApotekOnlineProps {
  visitId: number;
  readOnly?: boolean;
}

function asRecord(value: unknown): Record<string, any> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, any>;
}

function pickString(record: Record<string, any> | null, keys: string[]): string {
  if (!record) return "";
  for (const key of keys) {
    const value = record[key];
    if (value !== undefined && value !== null && String(value).trim() !== "") {
      return String(value).trim();
    }
  }
  return "";
}

function buildLabel(code: string, name: string): string {
  if (code && name) return `${code} - ${name}`;
  return code || name || "";
}

function extractCodeFromLabel(label: string): string {
  const value = (label || "").trim();
  if (!value) return "";
  const [firstPart] = value.split(" - ");
  return (firstPart || value).trim();
}

function formatApotekDateTime(input: Date): string {
  const year = input.getFullYear();
  const month = String(input.getMonth() + 1).padStart(2, "0");
  const day = String(input.getDate()).padStart(2, "0");
  const hour = String(input.getHours()).padStart(2, "0");
  const minute = String(input.getMinutes()).padStart(2, "0");
  const second = String(input.getSeconds()).padStart(2, "0");
  return `${year}-${month}-${day} ${hour}:${minute}:${second}`;
}

function extractApotekErrorMessage(error: any): string {
  return String(error?.response?.data?.error || error?.message || "").trim();
}

function formatNoResep5Digit(input: string): string {
  const digitsOnly = (input || "").replace(/\D/g, "");
  if (digitsOnly.length >= 5) return digitsOnly.slice(-5);
  if (digitsOnly.length > 0) return digitsOnly.padStart(5, "0");
  return "00000";
}

function normalizeJenisObatForSimpanResep(input: string): "1" | "2" | "3" {
  if (input === "1" || input === "2" || input === "3") return input;
  return "2";
}

function collectApotekSepCandidates(payload: unknown): Record<string, any>[] {
  const candidates: Record<string, any>[] = [];
  const root = asRecord(payload);
  if (!root) return candidates;

  candidates.push(root);

  const nestedKeys = ["response", "sep", "kunjungan", "data", "detail"];
  for (const key of nestedKeys) {
    const nested = asRecord(root[key]);
    if (nested) candidates.push(nested);
  }

  const arrayKeys = ["list", "data", "items", "result"];
  for (const key of arrayKeys) {
    const arr = root[key];
    if (Array.isArray(arr) && arr.length > 0) {
      const first = asRecord(arr[0]);
      if (first) candidates.push(first);
    }
  }

  return candidates;
}

export function PharmacyApotekOnline({
  visitId,
  readOnly = false,
}: PharmacyApotekOnlineProps) {
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [generatingSJP, setGeneratingSJP] = useState(false);
  const [deletingResep, setDeletingResep] = useState(false);
  const [orders, setOrders] = useState<MedicineOrder[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<MedicineOrder | null>(null);


  // BPJS Apotek State
  const [sepNo, setSepNo] = useState("");
  const [sjpNo, setSjpNo] = useState("");
  const [jenisObat, setJenisObat] = useState("2"); // 0: Non-DPHO/Umum, 1: PRB, 2: Kronis, 3: Kemoterapi
  const [iterasi, setIterasi] = useState("0"); // 0: Non-Iterasi, 1: Iterasi
  const [noResep, setNoResep] = useState("");
  const [tglResep] = useState(new Date().toISOString().slice(0, 10));
  const [tglPelayanan] = useState(new Date().toISOString().slice(0, 10));
  const [kdDokter, setKdDokter] = useState("");
  const [poliInfo, setPoliInfo] = useState("");
  const [noKartu, setNoKartu] = useState("");

  const [dispenseItems, setDispenseItems] = useState<any[]>([]);

  // Riwayat Pelayanan Modal State
  const [riwayatOpen, setRiwayatOpen] = useState(false);
  const [riwayatLoading, setRiwayatLoading] = useState(false);
  const [riwayatData, setRiwayatData] = useState<any[]>([]);
  const [riwayatTglAwal, setRiwayatTglAwal] = useState(() => {
    const d = new Date();
    d.setMonth(d.getMonth() - 1);
    return d.toISOString().slice(0, 10);
  });
  const [riwayatTglAkhir, setRiwayatTglAkhir] = useState(() => new Date().toISOString().slice(0, 10));
  const [deletingRiwayat, setDeletingRiwayat] = useState<string | null>(null);

  // Kirim Modal State
  const [kirimModalOpen, setKirimModalOpen] = useState(false);
  const [kirimItem, setKirimItem] = useState<any>(null);
  const [kirimForm, setKirimForm] = useState<any>({});
  const [sendingObat, setSendingObat] = useState(false);

  // Status Modal State
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [statusItem, setStatusItem] = useState<any>(null);

  useEffect(() => {
    loadOrders();
  }, [visitId]);

  useEffect(() => {
    if (selectedOrder) {
      initializeItems(selectedOrder);
    }
  }, [selectedOrder]);

  const loadOrders = async () => {
    setLoading(true);
    try {
      // Get visit data to extract SEP if available
      const visitRes = await visitsApi.getById(visitId);
      const visitData = visitRes.data;
      if (visitData.registration?.sep_number) {
        setSepNo(visitData.registration.sep_number);
      }
      const bpjsNum = visitData.registration?.bpjs_number || visitData.registration?.patient?.no_bpjs;
      if (bpjsNum) {
        setNoKartu(bpjsNum);
      }

      const sep = visitData.sep || visitData.SEP || visitData.registration?.sep || visitData.registration?.SEP;
      const sepObj = asRecord(sep);

      const sepKodeDokter = pickString(sepObj, ["kode_dpjp", "kodedokter", "kode_dokter"]);
      const sepNamaDokter = pickString(sepObj, ["nama_dpjp", "namadokter", "nama_dokter"]);
      const sepKodePoli = pickString(sepObj, ["kode_poli", "kodepoli", "kdpoli"]);
      const sepNamaPoli = pickString(sepObj, ["nama_poli", "namapoli", "nmpoli", "poli"]);
      const sepNoKartu = pickString(sepObj, ["no_kartu", "nokartu", "noKartu"]);

      if (sepNoKartu && !bpjsNum) {
        setNoKartu(sepNoKartu);
      }

      const dokterLabel = buildLabel(sepKodeDokter, sepNamaDokter);
      if (dokterLabel) {
        setKdDokter(dokterLabel);
      }

      const poliLabel = buildLabel(sepKodePoli, sepNamaPoli);
      if (poliLabel) {
        setPoliInfo(poliLabel);
      } else {
        const roomLabel = buildLabel(
          visitData.room?.code ? String(visitData.room.code) : "",
          visitData.room?.name ? String(visitData.room.name) : ""
        );
        if (roomLabel) {
          setPoliInfo(roomLabel);
        }
      }

      // Load orders
      const res = await medicineOrdersApi.getAll({ pharmacy_visit_id: visitId });
      const data = res.data || [];
      setOrders(data);

      const eligibleOrder = data.find((o: MedicineOrder) =>
        ["reviewed", "preparing", "partial", "ready", "delivered"].includes(o.status)
      ) || data[0];

      if (eligibleOrder) {
        setSelectedOrder(eligibleOrder);
        setNoResep(eligibleOrder.order_number || `RX${Date.now()}`);
      }
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Gagal memuat data order",
      });
    } finally {
      setLoading(false);
    }
  };

  const initializeItems = (order: MedicineOrder) => {
    setNoResep(order.order_number || `RX${Date.now()}`);
    const items = (order.items || [])
      .filter((item) => item.status !== "cancelled")
      .map((item) => ({
        ...item,
        selected: true,
        bpjs_status: "pending", // pending, sent, failed
      }));
    setDispenseItems(items);
  };


  useEffect(() => {
    const numIterasi = parseInt(iterasi);
    if (isNaN(numIterasi)) return;

    const totalPortions = numIterasi + 1;

    setDispenseItems((prev) =>
      prev.map((item) => {
        // We do not auto split anymore, start with empty values for user to fill
        const portions = [];

        for (let i = 0; i < totalPortions; i++) {
          portions.push({
            id: i + 1,
            date: i === 0 ? tglPelayanan : "",
            qty: "",
          });
        }

        return { ...item, portions };
      })
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [iterasi]); // Excluded tglPelayanan to prevent wiping user edits when changing date

  const handleUpdatePortionDate = (itemId: number, portionId: number, date: string) => {
    setDispenseItems((prev) =>
      prev.map((item) => {
        if (item.id !== itemId) return item;
        const portions = item.portions?.map((p: any) =>
          p.id === portionId ? { ...p, date } : p
        );
        return { ...item, portions };
      })
    );
  };

  const handleUpdatePortionQty = (itemId: number, portionId: number, qtyStr: string) => {
    setDispenseItems((prev) =>
      prev.map((item) => {
        if (item.id !== itemId) return item;
        const portions = item.portions?.map((p: any) =>
          p.id === portionId ? { ...p, qty: qtyStr } : p
        );
        return { ...item, portions };
      })
    );
  };

  // Check SEP/kunjungan ke API BPJS Apotek agar detail poli/dokter sinkron
  const handleCheckSEP = async () => {
    if (!sepNo) {
      toast({ variant: "destructive", title: "Error", description: "Nomor SEP kosong" });
      return;
    }
    setSubmitting(true);
    try {
      const res = await bpjsApi.apotekCariKunjunganBySEP(sepNo.trim());
      const payload = res.data?.data;
      const candidates = collectApotekSepCandidates(payload);

      let foundNoKartu = "";
      let foundKodePoli = "";
      let foundNamaPoli = "";
      let foundKodeDokter = "";
      let foundNamaDokter = "";

      for (const candidate of candidates) {
        if (!foundNoKartu) {
          foundNoKartu = pickString(candidate, ["no_kartu", "nokartu", "noKartu", "nomorkartu"]);
        }
        if (!foundKodePoli) {
          foundKodePoli = pickString(candidate, ["kode_poli", "kodepoli", "kdpoli"]);
        }
        if (!foundNamaPoli) {
          foundNamaPoli = pickString(candidate, ["nama_poli", "namapoli", "nmpoli", "poli"]);
        }
        if (!foundKodeDokter) {
          foundKodeDokter = pickString(candidate, ["kode_dpjp", "kode_dokter", "kodedokter", "kddokter"]);
        }
        if (!foundNamaDokter) {
          foundNamaDokter = pickString(candidate, ["nama_dpjp", "nama_dokter", "namadokter", "nmdokter"]);
        }
      }

      if (foundNoKartu) {
        setNoKartu(foundNoKartu);
      }

      const poliLabel = buildLabel(foundKodePoli, foundNamaPoli);
      if (poliLabel) {
        setPoliInfo(poliLabel);
      }

      const dokterLabel = buildLabel(foundKodeDokter, foundNamaDokter);
      if (dokterLabel) {
        setKdDokter(dokterLabel);
      }

      if (!poliLabel) {
        toast({
          title: "Validasi SEP",
          description: "SEP valid, tetapi data poli belum tersedia dari response BPJS.",
        });
      } else {
        toast({ title: "Validasi SEP", description: "SEP valid dan data poli berhasil dimuat." });
      }
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Validasi SEP gagal",
        description: error.response?.data?.error || "Gagal memvalidasi SEP ke BPJS Apotek.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleGenerateSJP = async () => {
    if (!sepNo) {
      toast({ variant: "destructive", title: "Error", description: "Nomor SEP wajib diisi untuk membuat SJP" });
      return;
    }
    if (!poliInfo) {
      toast({ variant: "destructive", title: "Error", description: "Poli / Unit belum tersedia. Silakan cek SEP terlebih dahulu." });
      return;
    }

    setGeneratingSJP(true);
    try {
      const now = new Date();
      let poliCode = extractCodeFromLabel(poliInfo);
      if (!poliInfo.includes(" - ") && /\s/.test(poliInfo.trim())) {
        try {
          const poliRes = await bpjsApi.apotekGetReferensiPoli(poliInfo.trim());
          const poliData = asRecord(poliRes.data?.data);
          const rawList = (poliData?.poli || poliData?.list || []) as unknown;
          const poliList = Array.isArray(rawList) ? rawList.map((it) => asRecord(it)).filter(Boolean) as Record<string, any>[] : [];
          const exactByName = poliList.find((it) => String(it.nama || "").trim().toLowerCase() === poliInfo.trim().toLowerCase());
          const firstMatch = exactByName || poliList[0];
          const fetchedCode = pickString(firstMatch || null, ["kode", "code", "kdpoli"]);
          if (fetchedCode) {
            poliCode = fetchedCode;
          }
        } catch {
          // fallback: keep original value if referensi poli tidak tersedia
        }
      }
      const dokterCode = extractCodeFromLabel(kdDokter);
      const normalizedNoResep = formatNoResep5Digit((noResep || "").trim());
      const normalizedJenisObat = normalizeJenisObatForSimpanResep(jenisObat);

      const basePayload = {
        TGLSJP: formatApotekDateTime(now),
        REFASALSJP: sepNo.trim(),
        POLIRSP: poliCode,
        NORESEP: normalizedNoResep,
        IDUSERSJP: "SIMRS",
        TGLRSP: `${tglResep} 00:00:00`,
        TGLPELRSP: `${tglPelayanan} 00:00:00`,
        KdDokter: dokterCode || "0",
        iterasi,
      };

      const res = await bpjsApi.apotekSimpanResep({
        ...basePayload,
        KDJNSOBAT: normalizedJenisObat,
      });
      const responseData = asRecord(res.data?.data);
      const wrapperData = asRecord(res.data);
      const responseMessage = String((wrapperData?.message ?? responseData?.message ?? "").toString());
      const generatedSjpNo =
        pickString(responseData, ["noApotik", "noapotik", "nosjp", "noSJP"]) ||
        pickString(wrapperData, ["noApotik", "noapotik", "nosjp", "noSJP"]) ||
        (responseMessage.match(/NOSJP[:\s]+([A-Z0-9]+)/i)?.[1] ?? "");

      if (!generatedSjpNo) {
        throw new Error("SJP tidak ditemukan pada response BPJS");
      }

      setNoResep(normalizedNoResep);
      setSjpNo(generatedSjpNo);
      if (normalizedJenisObat !== jenisObat) {
        setJenisObat(normalizedJenisObat);
      }
      toast({
        title: "Simpan Resep",
        description: `SJP berhasil digenerate: ${generatedSjpNo}`,
      });
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Gagal generate SJP",
        description: extractApotekErrorMessage(error) || "Terjadi kesalahan API BPJS",
      });
    } finally {
      setGeneratingSJP(false);
    }
  };

  const [confirmHapusResepOpen, setConfirmHapusResepOpen] = useState(false);

  const handleHapusResep = () => {
    if (!sjpNo) return;
    setConfirmHapusResepOpen(true);
  };

  const executeHapusResep = async () => {
    if (!sjpNo) return;

    setDeletingResep(true);
    try {
      await bpjsApi.apotekHapusResep({
        nosjp: sjpNo.trim(),
        refasalsjp: sepNo.trim(),
        noresep: formatNoResep5Digit(noResep.trim()),
      });

      setConfirmHapusResepOpen(false);
      setSjpNo("");
      setDispenseItems((prev) =>
        prev.map((item) => ({
          ...item,
          bpjs_status: "pending",
          bpjs_msg: "",
        }))
      );
      toast({ title: "Hapus Resep", description: "Resep BPJS berhasil dihapus." });
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Gagal hapus resep",
        description: error.response?.data?.error || "Terjadi kesalahan API BPJS",
      });
    } finally {
      setDeletingResep(false);
    }
  };

  const openKirimModal = (item: any) => {
    setKirimItem(item);
    const medicineDPHOCode = item.medicine?.dpho_kode_obat || item.medicine?.bpjs_kode_obat || "";

    const isRacikan = item.item_type === "racikan" || item.is_racikan;
    const quantity = parseFloat(item.quantity) || 1;
    let signa1 = 1, signa2 = 1;
    if (item.dosage) {
      const parts = String(item.dosage).split(/x|X|\*/);
      if (parts.length >= 2) {
        signa1 = parseInt(parts[0].trim()) || 1;
        signa2 = parseInt(parts[1].trim()) || 1;
      }
    }

    setKirimForm({
      NOSJP: sjpNo,
      NORESEP: formatNoResep5Digit(noResep),
      KDOBT: medicineDPHOCode,
      NMOBAT: item.medicine?.name || item.name || "",
      SIGNA1OBT: signa1,
      SIGNA2OBT: signa2,
      JMLOBT: quantity,
      JHO: parseInt(item.duration) || 1,
      CatKhsObt: item.instructions || item.notes || "",
      JNSROBT: isRacikan ? "R.01" : "",
      PERMINTAAN: isRacikan ? 1 : "",
      SISA_STOK: 100
    });
    setKirimModalOpen(true);
  };

  const handleKirimSubmit = async () => {
    if (!kirimItem) return;
    setSendingObat(true);
    const isRacikan = kirimItem.item_type === "racikan" || kirimItem.is_racikan;

    try {
      const payload = { ...kirimForm };
      const sisaStok = parseInt(payload.SISA_STOK) || 0;
      delete payload.SISA_STOK;

      // Clean empty fields
      if (!isRacikan) {
        delete payload.JNSROBT;
        delete payload.PERMINTAAN;
      }

      if (isRacikan) {
        await bpjsApi.apotekInsertObatRacikan(payload);
      } else {
        await bpjsApi.apotekInsertObatNonRacikan(payload);
      }

      // Update stok
      await bpjsApi.apotekUpdateStokObat({
        KDOBAT: kirimForm.KDOBT,
        STOK: sisaStok
      });

      setDispenseItems(prev => prev.map(p =>
        p.id === kirimItem.id ? {
          ...p,
          bpjs_status: "sent",
          bpjs_msg: `Berhasil dikirim. Stok BPJS dikurangi sejumlah ${kirimForm.JMLOBT}, Sisa: ${sisaStok}`
        } : p
      ));
      toast({ title: "Berhasil", description: "Obat berhasil dikirim dan stok diupdate" });
      setKirimModalOpen(false);
    } catch (error: any) {
      const msg = error.response?.data?.error || "Terjadi kesalahan API BPJS";
      setDispenseItems(prev => prev.map(p =>
        p.id === kirimItem.id ? { ...p, bpjs_status: "failed", bpjs_msg: msg } : p
      ));
      toast({ variant: "destructive", title: "Gagal Mengirim Obat", description: msg });
      setKirimModalOpen(false);
    } finally {
      setSendingObat(false);
    }
  };

  const openStatusModal = (item: any) => {
    setStatusItem(item);
    setStatusModalOpen(true);
  };

  const handleLoadRiwayat = async () => {
    if (!noKartu) {
      toast({ variant: "destructive", title: "Error", description: "Nomor kartu BPJS tidak ditemukan" });
      return;
    }
    setRiwayatLoading(true);
    setRiwayatData([]);
    try {
      const res = await bpjsApi.apotekGetRiwayatPelayananObat(riwayatTglAwal, riwayatTglAkhir, noKartu);
      const data = res.data?.data as any;
      if (Array.isArray(data)) {
        setRiwayatData(data);
      } else if (data?.list && Array.isArray(data.list)) {
        setRiwayatData(data.list);
      } else if (data) {
        setRiwayatData([data]);
      } else {
        toast({ title: "Info", description: "Data riwayat kosong" });
      }
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Gagal memuat riwayat",
        description: error.response?.data?.error || "Terjadi kesalahan",
      });
    } finally {
      setRiwayatLoading(false);
    }
  };

  const handleDeleteRiwayat = async (nosjp: string, noresep: string, obat: any) => {
    setDeletingRiwayat(nosjp + noresep + obat.kodeobat);
    try {
      await bpjsApi.apotekHapusPelayananObat({
        nosjp,
        noresep,
        kodeobat: obat.kodeobat,
      });
      toast({ title: "Berhasil", description: `Riwayat pelayanan obat ${obat.namaobat} berhasil dihapus` });
      handleLoadRiwayat();
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Gagal menghapus",
        description: error.response?.data?.error || "Terjadi kesalahan",
      });
    } finally {
      setDeletingRiwayat(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12 gap-2">
        <Loader2 className="h-4 w-4 animate-spin text-[var(--ink-3)]" />
        <span className="text-xs text-[var(--ink-3)]">Memuat data Apotek Online...</span>
      </div>
    );
  }

  if (orders.length === 0) {
    return (
      <div className="rounded-[6px] border border-[var(--line)] bg-[var(--subtle)] px-4 py-12 text-center text-[var(--ink-3)]">
        <Package className="h-7 w-7 mx-auto mb-2.5 opacity-40" />
        <p className="text-xs font-medium text-[var(--ink-2)]">Belum ada order obat untuk kunjungan ini</p>
      </div>
    );
  }

  const sentCount = dispenseItems.filter((item) => item.bpjs_status === "sent").length;
  const allSent = dispenseItems.length > 0 && sentCount === dispenseItems.length;

  return (
    <div className="space-y-6 min-w-0">
      {/* Form Simpan Resep (Generate SJP) */}
      <section className="space-y-3 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex size-7 items-center justify-center rounded-[6px] bg-[var(--wa-tint)] text-[var(--wa)] shrink-0">
              <CloudUpload className="h-3.5 w-3.5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                Pembuatan SJP Resep Apotek Online
              </h3>
              <p className="text-[11px] text-[var(--ink-3)]">
                Validasi SEP, atur jenis resep &amp; iterasi, lalu buat SJP sebelum mengirim item obat ke BPJS.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {sjpNo && (
              <Badge className="rounded-[5px] border border-[var(--wa)]/30 bg-[var(--wa-tint)] text-[var(--wa-ink)] font-mono text-[11px] px-2.5 py-0.5 hover:bg-[var(--wa-tint)]">
                SJP: {sjpNo}
              </Badge>
            )}
            <Button
              onClick={() => setRiwayatOpen(true)}
              variant="outline"
              size="sm"
              className="h-8 rounded-[5px] px-3 text-xs font-medium gap-1.5"
            >
              <History className="h-3.5 w-3.5" />
              Riwayat Obat
            </Button>
            {!sjpNo ? (
              <Button
                onClick={handleGenerateSJP}
                disabled={generatingSJP || !sepNo || readOnly}
                variant="brand"
                size="sm"
                className="h-8 rounded-[5px] px-3.5 text-xs font-semibold gap-1.5"
              >
                {generatingSJP ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FilePlus className="h-3.5 w-3.5" />}
                Generate SJP
              </Button>
            ) : (
              <Button
                onClick={handleHapusResep}
                disabled={deletingResep || readOnly}
                variant="destructive"
                size="sm"
                className="h-8 rounded-[5px] px-3.5 text-xs font-semibold gap-1.5"
              >
                {deletingResep ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                Hapus Resep
              </Button>
            )}
          </div>
        </div>

        <div className="rounded-[6px] border border-[var(--line)] bg-[var(--subtle)] p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          <div className="space-y-1.5">
            <Label className="text-[11px] font-medium text-[var(--ink-2)]">Nomor SEP</Label>
            <div className="flex items-stretch">
              <Input
                value={sepNo}
                onChange={(e) => setSepNo(e.target.value)}
                placeholder="Masukkan No SEP"
                className="h-8 flex-1 rounded-l-[5px] rounded-r-none bg-[var(--canvas)] text-xs font-mono"
                readOnly
              />
              <Button
                type="button"
                size="icon"
                variant="outline"
                title="Cek SEP ke BPJS Apotek"
                className="h-8 w-8 rounded-l-none rounded-r-[5px] border-l-0 bg-[var(--canvas)] shrink-0"
                onClick={handleCheckSEP}
                disabled={submitting || !sepNo || readOnly || !!sjpNo}
              >
                {submitting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
              </Button>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-[11px] font-medium text-[var(--ink-2)]">Nomor Resep</Label>
            <Input
              value={noResep}
              readOnly
              className="h-8 rounded-[5px] text-xs font-mono bg-[var(--rail)] text-[var(--ink-2)]"
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-[11px] font-medium text-[var(--ink-2)]">Poli / Unit</Label>
            <Input
              value={poliInfo}
              readOnly
              className="h-8 rounded-[5px] text-xs bg-[var(--rail)] text-[var(--ink-2)]"
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-[11px] font-medium text-[var(--ink-2)]">Dokter BPJS</Label>
            <Input
              value={kdDokter}
              readOnly
              className="h-8 rounded-[5px] text-xs bg-[var(--rail)] text-[var(--ink-2)]"
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-[11px] font-medium text-[var(--ink-2)]">Tanggal Resep &amp; Pelayanan</Label>
            <div className="grid grid-cols-2 gap-2">
              <Input
                type="date"
                value={tglResep}
                readOnly
                className="h-8 rounded-[5px] text-xs font-mono bg-[var(--rail)] text-[var(--ink-2)]"
              />
              <Input
                type="date"
                value={tglPelayanan}
                readOnly
                className="h-8 rounded-[5px] text-xs font-mono bg-[var(--rail)] text-[var(--ink-2)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1.5">
              <Label className="text-[11px] font-medium text-[var(--ink-2)]">Jenis Resep</Label>
              <Select value={jenisObat} onValueChange={setJenisObat} disabled={readOnly || !!sjpNo}>
                <SelectTrigger className="h-8 rounded-[5px] bg-[var(--canvas)] text-xs">
                  <SelectValue placeholder="Pilih Jenis" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="1" className="text-xs">PRB</SelectItem>
                  <SelectItem value="2" className="text-xs">Kronis Belum PRB</SelectItem>
                  <SelectItem value="3" className="text-xs">Kemoterapi</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-[11px] font-medium text-[var(--ink-2)]">Iterasi</Label>
              <Select value={iterasi} onValueChange={setIterasi} disabled={readOnly || !!sjpNo}>
                <SelectTrigger className="h-8 rounded-[5px] bg-[var(--canvas)] text-xs">
                  <SelectValue placeholder="Status Iterasi" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="0" className="text-xs">Non-Iterasi</SelectItem>
                  <SelectItem value="1" className="text-xs">Iterasi 1x (Total 2x)</SelectItem>
                  <SelectItem value="2" className="text-xs">Iterasi 2x (Total 3x)</SelectItem>
                  <SelectItem value="3" className="text-xs">Iterasi 3x (Total 4x)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>
      </section>

      {/* Daftar Obat dan Status Pengiriman */}
      {selectedOrder && (
        <section className="space-y-3 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                  Daftar Obat &amp; Pengiriman BPJS
                </h3>
                <span className="rounded-[4px] border border-[var(--line)] bg-[var(--subtle)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--ink-2)]">
                  {sentCount}/{dispenseItems.length}
                </span>
              </div>
              <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">
                Pastikan obat telah di-mapping ke kode DPHO dan SJP sudah dibuat sebelum dikirim.
              </p>
            </div>

            {allSent && (
              <div className="inline-flex items-center gap-1.5 rounded-[5px] border border-[var(--wa)]/30 bg-[var(--wa-tint)] px-2.5 py-1 text-[11px] font-medium text-[var(--wa-ink)]">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                Semua obat terkirim ke BPJS
              </div>
            )}
          </div>

          <div className="overflow-x-auto rounded-[6px] border border-[var(--line)] bg-[var(--canvas)]">
            <table className="w-full table-fixed border-collapse text-xs">
              <colgroup>
                <col className="w-[30%]" />
                <col className="w-[15%]" />
                <col className="w-[27%]" />
                <col className="w-[12%]" />
                <col className="w-[16%]" />
              </colgroup>
              <thead>
                <tr className="border-b border-[var(--line)] bg-[var(--subtle)] text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
                  <th className="py-2 px-3 text-left">Obat (SIMRS)</th>
                  <th className="py-2 px-3 text-left">Aturan</th>
                  <th className="py-2 px-3 text-left">Mapping DPHO</th>
                  <th className="py-2 px-3 text-right">Jumlah</th>
                  <th className="py-2 px-3 text-right">Aksi / Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {dispenseItems.map((item) => {
                  const isSent = item.bpjs_status === "sent";
                  const isFailed = item.bpjs_status === "failed";
                  const medicineDPHOCode = item.medicine?.dpho_kode_obat || item.medicine?.bpjs_kode_obat || "";
                  const isMapped = !!medicineDPHOCode;
                  const signaText = [item.dosage, item.frequency].filter(Boolean).join(" ").trim() || "-";

                  return (
                    <React.Fragment key={item.id}>
                      <tr
                        className={cn(
                          "transition-colors",
                          isSent
                            ? "bg-[var(--wa-tint)]/40"
                            : isFailed
                              ? "bg-rose-50/40 dark:bg-rose-950/20"
                              : "hover:bg-[var(--subtle)]/60",
                        )}
                      >
                        <td className="py-2.5 px-3 align-middle">
                          <div className="truncate font-medium text-[var(--ink)]" title={item.medicine?.name || "-"}>
                            {item.medicine?.name || "-"}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 align-middle">
                          <div className="truncate text-[var(--ink-2)]" title={signaText}>
                            {signaText}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 align-middle">
                          {isMapped ? (
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="rounded-[4px] border border-[var(--line)] bg-[var(--subtle)] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[var(--ink)] shrink-0">
                                {medicineDPHOCode}
                              </span>
                              <span className="truncate text-[11px] text-[var(--ink-3)]" title={item.medicine?.dpho_nama_obat || item.medicine?.name || "-"}>
                                {item.medicine?.dpho_nama_obat || item.medicine?.name || "-"}
                              </span>
                            </div>
                          ) : (
                            <Badge variant="destructive" className="rounded-[4px] text-[10px]">
                              Belum Di-mapping
                            </Badge>
                          )}
                        </td>
                        <td className="py-2.5 px-3 align-middle text-right font-mono tabular-nums text-[var(--ink)] whitespace-nowrap">
                          {item.quantity} {item.unit}
                        </td>
                        <td className="py-2.5 px-3 align-middle text-right">
                          {isSent ? (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => openStatusModal(item)}
                              className="h-7 rounded-[5px] px-2.5 text-[11px] gap-1 text-[var(--wa-ink)] border-[var(--wa)]/30 bg-[var(--wa-tint)] hover:bg-[var(--wa-tint)]/80"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Terkirim
                            </Button>
                          ) : isFailed ? (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => openStatusModal(item)}
                              className="h-7 rounded-[5px] px-2.5 text-[11px] gap-1 text-rose-700 border-rose-300 bg-rose-50 hover:bg-rose-100"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Gagal
                            </Button>
                          ) : (
                            <Button
                              variant="brand"
                              size="sm"
                              onClick={() => openKirimModal(item)}
                              disabled={!sjpNo || !isMapped || readOnly}
                              title={!sjpNo ? "Generate SJP terlebih dahulu" : !isMapped ? "Obat belum di-mapping DPHO" : "Kirim obat ke BPJS"}
                              className="h-7 rounded-[5px] px-2.5 text-[11px] gap-1"
                            >
                              <Send className="h-3 w-3" />
                              Kirim
                            </Button>
                          )}
                        </td>
                      </tr>
                      {item.portions && item.portions.length > 1 && (
                        <tr className="bg-[var(--subtle)]/70">
                          <td colSpan={5} className="p-0">
                            <table className="w-full text-xs border-collapse">
                              <thead>
                                <tr className="border-b border-[var(--line)] bg-[var(--rail)]/70 text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
                                  <th className="py-1.5 px-4 text-left w-[25%]">Iterasi</th>
                                  <th className="py-1.5 px-3 text-left w-[35%]">Tanggal</th>
                                  <th className="py-1.5 px-3 text-left w-[40%]">Jumlah</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[var(--line)]">
                                {item.portions.map((p: any, idx: number) => (
                                  <tr key={p.id}>
                                    <td className="py-1.5 px-4 font-medium text-[var(--ink-2)]">
                                      Pengambilan {p.id}
                                    </td>
                                    <td className="py-1.5 px-3">
                                      <Input
                                        type="date"
                                        value={p.date}
                                        onChange={(e) => handleUpdatePortionDate(item.id, p.id, e.target.value)}
                                        className="h-7 w-36 rounded-[5px] bg-[var(--canvas)] text-xs font-mono"
                                        disabled={readOnly || !!sjpNo}
                                      />
                                    </td>
                                    <td className="py-1.5 px-3">
                                      <div className="flex items-center gap-2">
                                        <Input
                                          type="number"
                                          value={p.qty}
                                          onChange={(e) => handleUpdatePortionQty(item.id, p.id, e.target.value)}
                                          className="h-7 w-16 rounded-[5px] bg-[var(--canvas)] text-xs font-mono text-center"
                                          disabled={readOnly || !!sjpNo}
                                        />
                                        <span className="text-[var(--ink-3)]">{item.unit}</span>
                                        {idx === 0 && (
                                          <Badge variant="outline" className="ml-auto rounded-[4px] border-[var(--line)] bg-[var(--canvas)] text-[10px]">
                                            Hari Ini
                                          </Badge>
                                        )}
                                      </div>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
                {dispenseItems.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-xs text-[var(--ink-3)]">
                      Tidak ada item obat pada order ini.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Riwayat Sheet Drawer */}
      <Sheet open={riwayatOpen} onOpenChange={setRiwayatOpen}>
        <SheetContent
          side="right"
          className="w-full sm:max-w-[780px] p-0 gap-0 flex flex-col bg-[var(--canvas)] border-l border-[var(--line)]"
        >
          <SheetHeader className="px-5 py-4 border-b border-[var(--line)] bg-[var(--canvas)] shrink-0">
            <div className="flex items-center gap-3 pr-8">
              <div className="flex size-8 items-center justify-center rounded-[6px] bg-[var(--wa-tint)] text-[var(--wa)] shrink-0">
                <History className="h-4 w-4" />
              </div>
              <div className="text-left min-w-0">
                <SheetTitle className="text-sm font-semibold text-[var(--ink)]">
                  Riwayat Pelayanan Obat BPJS
                </SheetTitle>
                <SheetDescription className="text-xs font-mono text-[var(--ink-3)] mt-0.5">
                  No. Kartu: {noKartu || "-"}
                </SheetDescription>
              </div>
            </div>
          </SheetHeader>

          <div className="flex flex-wrap items-center gap-2 border-b border-[var(--line)] bg-[var(--subtle)] px-5 py-3 shrink-0">
            <Input
              type="date"
              value={riwayatTglAwal}
              onChange={(e) => setRiwayatTglAwal(e.target.value)}
              className="h-8 w-36 rounded-[5px] bg-[var(--canvas)] text-xs font-mono"
            />
            <span className="text-[var(--ink-3)] text-xs">s/d</span>
            <Input
              type="date"
              value={riwayatTglAkhir}
              onChange={(e) => setRiwayatTglAkhir(e.target.value)}
              className="h-8 w-36 rounded-[5px] bg-[var(--canvas)] text-xs font-mono"
            />
            <Button
              size="sm"
              variant="brand"
              onClick={handleLoadRiwayat}
              disabled={riwayatLoading}
              className="h-8 rounded-[5px] px-3 text-xs font-semibold gap-1.5"
            >
              {riwayatLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
              Cari Riwayat
            </Button>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-5">
            <div className="overflow-x-auto rounded-[6px] border border-[var(--line)] bg-[var(--canvas)]">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--line)] bg-[var(--subtle)] text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">
                    <th className="py-2 px-3 text-left">No. SJP</th>
                    <th className="py-2 px-3 text-left">No. Resep</th>
                    <th className="py-2 px-3 text-left">Tanggal</th>
                    <th className="py-2 px-3 text-left">Obat</th>
                    <th className="py-2 px-3 text-right">Jml</th>
                    <th className="py-2 px-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)]">
                  {riwayatLoading ? (
                    <tr>
                      <td colSpan={6} className="text-center py-8 text-[var(--ink-3)]">
                        <Loader2 className="h-4 w-4 animate-spin mx-auto mb-1.5" />
                        Memuat riwayat...
                      </td>
                    </tr>
                  ) : riwayatData.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-center py-8 text-[var(--ink-3)]">
                        Tidak ada riwayat pelayanan obat pada periode tersebut.
                      </td>
                    </tr>
                  ) : (
                    riwayatData.map((item: any, i: number) => {
                      const rowKey = `${item.nosjp}-${item.noresep}-${item.kodeobat}-${i}`;
                      const isDeleting = deletingRiwayat === item.nosjp + item.noresep + item.kodeobat;
                      return (
                        <tr key={rowKey} className="hover:bg-[var(--subtle)]/60">
                          <td className="py-2 px-3 font-mono text-[var(--ink)] whitespace-nowrap">{item.nosjp}</td>
                          <td className="py-2 px-3 font-mono text-[var(--ink-2)] whitespace-nowrap">{item.noresep}</td>
                          <td className="py-2 px-3 font-mono text-[var(--ink-2)] whitespace-nowrap">{item.tglpelayanan}</td>
                          <td className="py-2 px-3 text-[var(--ink)]">
                            <span className="font-medium">{item.namaobat}</span>
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-[var(--ink)]">{item.jumlah}</td>
                          <td className="py-2 px-3 text-right">
                            <Button
                              variant="destructive"
                              size="sm"
                              className="h-7 rounded-[5px] px-2.5 text-[11px] gap-1"
                              disabled={isDeleting}
                              onClick={() => handleDeleteRiwayat(item.nosjp, item.noresep, item)}
                            >
                              {isDeleting ? <Loader2 className="h-3 w-3 animate-spin" /> : <Trash2 className="h-3 w-3" />}
                              Hapus
                            </Button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex items-center justify-end border-t border-[var(--line)] bg-[var(--canvas)] px-5 py-3.5 shrink-0">
            <Button variant="outline" onClick={() => setRiwayatOpen(false)} className="h-8 rounded-[5px] px-4 text-xs font-medium">
              Tutup
            </Button>
          </div>
        </SheetContent>
      </Sheet>

      {/* Kirim Obat Sheet Drawer */}
      <Sheet open={kirimModalOpen} onOpenChange={setKirimModalOpen}>
        <SheetContent
          side="right"
          className="w-full sm:max-w-[520px] p-0 gap-0 flex flex-col bg-[var(--canvas)] border-l border-[var(--line)]"
        >
          <SheetHeader className="px-5 py-4 border-b border-[var(--line)] bg-[var(--canvas)] shrink-0">
            <div className="flex items-center gap-3 pr-8">
              <div className="flex size-8 items-center justify-center rounded-[6px] bg-[var(--wa-tint)] text-[var(--wa)] shrink-0">
                <Send className="h-4 w-4" />
              </div>
              <div className="text-left min-w-0">
                <SheetTitle className="text-sm font-semibold text-[var(--ink)]">
                  Kirim Obat ke BPJS
                </SheetTitle>
                <SheetDescription className="text-xs text-[var(--ink-3)] mt-0.5 truncate">
                  {kirimForm.NMOBAT || "Kirim detail obat & perbarui stok DPHO"}
                </SheetDescription>
              </div>
            </div>
          </SheetHeader>

          <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[var(--line)] text-xs">
            {/* Identitas Resep & Obat */}
            <section className="bg-[var(--subtle)] p-5 space-y-3.5">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                  Identitas Resep &amp; DPHO
                </h4>
                <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">
                  Referensi SJP, nomor resep, dan kode DPHO obat yang akan dikirim.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-[11px] font-medium text-[var(--ink-2)]">Nomor SJP</Label>
                  <Input value={kirimForm.NOSJP || ""} disabled className="h-8 rounded-[5px] text-xs font-mono bg-[var(--rail)] text-[var(--ink-2)]" />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[11px] font-medium text-[var(--ink-2)]">Nomor Resep</Label>
                  <Input value={kirimForm.NORESEP || ""} disabled className="h-8 rounded-[5px] text-xs font-mono bg-[var(--rail)] text-[var(--ink-2)]" />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-1 space-y-1.5">
                  <Label className="text-[11px] font-medium text-[var(--ink-2)]">Kode DPHO</Label>
                  <Input value={kirimForm.KDOBT || ""} disabled className="h-8 rounded-[5px] text-xs font-mono bg-[var(--rail)] text-[var(--ink-2)]" />
                </div>
                <div className="col-span-2 space-y-1.5">
                  <Label className="text-[11px] font-medium text-[var(--ink-2)]">Nama Obat</Label>
                  <Input value={kirimForm.NMOBAT || ""} disabled className="h-8 rounded-[5px] text-xs bg-[var(--rail)] text-[var(--ink-2)]" />
                </div>
              </div>
            </section>

            {/* Signa & Kuantitas */}
            <section className="bg-[var(--canvas)] p-5 space-y-3.5">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                  Aturan Pakai &amp; Jumlah
                </h4>
                <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">
                  Sesuaikan signa, jumlah obat, lama hari pemakaian, serta catatan khusus.
                </p>
              </div>

              <div className="grid grid-cols-4 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-[11px] font-medium text-[var(--ink-2)]">Signa 1</Label>
                  <Input type="number" value={kirimForm.SIGNA1OBT ?? ""} onChange={e => setKirimForm({ ...kirimForm, SIGNA1OBT: e.target.value })} className="h-8 rounded-[5px] text-xs font-mono" />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[11px] font-medium text-[var(--ink-2)]">Signa 2</Label>
                  <Input type="number" value={kirimForm.SIGNA2OBT ?? ""} onChange={e => setKirimForm({ ...kirimForm, SIGNA2OBT: e.target.value })} className="h-8 rounded-[5px] text-xs font-mono" />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[11px] font-medium text-[var(--ink-2)]">Jumlah</Label>
                  <Input type="number" value={kirimForm.JMLOBT ?? ""} onChange={e => setKirimForm({ ...kirimForm, JMLOBT: e.target.value })} className="h-8 rounded-[5px] text-xs font-mono" />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[11px] font-medium text-[var(--ink-2)]">Hari</Label>
                  <Input type="number" value={kirimForm.JHO ?? ""} onChange={e => setKirimForm({ ...kirimForm, JHO: e.target.value })} className="h-8 rounded-[5px] text-xs font-mono" />
                </div>
              </div>

              {(kirimItem?.item_type === "racikan" || kirimItem?.is_racikan) && (
                <div className="grid grid-cols-2 gap-3 rounded-[6px] border border-[var(--line)] bg-[var(--subtle)] p-3">
                  <div className="space-y-1.5">
                    <Label className="text-[11px] font-medium text-[var(--ink-2)]">Jenis Racikan</Label>
                    <Input value={kirimForm.JNSROBT || ""} onChange={e => setKirimForm({ ...kirimForm, JNSROBT: e.target.value })} className="h-8 rounded-[5px] bg-[var(--canvas)] text-xs font-mono" />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-[11px] font-medium text-[var(--ink-2)]">Permintaan</Label>
                    <Input type="number" value={kirimForm.PERMINTAAN ?? ""} onChange={e => setKirimForm({ ...kirimForm, PERMINTAAN: e.target.value })} className="h-8 rounded-[5px] bg-[var(--canvas)] text-xs font-mono" />
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <Label className="text-[11px] font-medium text-[var(--ink-2)]">Catatan Khusus</Label>
                <Input value={kirimForm.CatKhsObt || ""} onChange={e => setKirimForm({ ...kirimForm, CatKhsObt: e.target.value })} className="h-8 rounded-[5px] text-xs" placeholder="Misal: Diminum sesudah makan" />
              </div>
            </section>

            {/* Update Stok BPJS */}
            <section className="bg-[var(--subtle)] p-5 space-y-3">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                  Update Stok DPHO BPJS
                </h4>
                <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">
                  Setelah pengiriman obat berhasil, sisa stok di BPJS Apotek akan diperbarui ke angka ini.
                </p>
              </div>
              <div className="space-y-1.5 max-w-[200px]">
                <Label className="text-[11px] font-medium text-[var(--ink-2)]">Sisa Stok Saat Ini</Label>
                <Input
                  type="number"
                  value={kirimForm.SISA_STOK ?? ""}
                  onChange={e => setKirimForm({ ...kirimForm, SISA_STOK: e.target.value })}
                  className="h-8 rounded-[5px] text-xs font-mono bg-[var(--canvas)]"
                  placeholder="Jumlah sisa stok"
                />
              </div>
            </section>
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-[var(--line)] bg-[var(--canvas)] px-5 py-3.5 shrink-0">
            <Button type="button" variant="outline" size="sm" className="h-8 rounded-[5px] px-4 text-xs font-medium" onClick={() => setKirimModalOpen(false)}>
              Batal
            </Button>
            <Button
              type="button"
              variant="brand"
              size="sm"
              className="h-8 rounded-[5px] px-4 text-xs font-semibold gap-1.5"
              disabled={sendingObat}
              onClick={handleKirimSubmit}
            >
              {sendingObat ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
              Simpan &amp; Update Stok
            </Button>
          </div>
        </SheetContent>
      </Sheet>

      {/* Status Modal */}
      <Dialog open={statusModalOpen} onOpenChange={setStatusModalOpen}>
        <DialogContent className="max-w-sm rounded-[8px] p-0 gap-0 border-[var(--line)] bg-[var(--canvas)] overflow-hidden flex flex-col">
          <DialogHeader className="px-5 py-4 border-b border-[var(--line)] bg-[var(--canvas)] shrink-0">
            <div className="flex items-center gap-3 pr-6">
              <div
                className={cn(
                  "flex size-8 items-center justify-center rounded-[6px] shrink-0",
                  statusItem?.bpjs_status === "sent"
                    ? "bg-[var(--wa-tint)] text-[var(--wa)]"
                    : "bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-400",
                )}
              >
                {statusItem?.bpjs_status === "sent" ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : (
                  <XCircle className="h-4 w-4" />
                )}
              </div>
              <div className="min-w-0 text-left">
                <DialogTitle className="text-sm font-semibold text-[var(--ink)]">
                  {statusItem?.bpjs_status === "sent" ? "Informasi Pengiriman" : "Kesalahan Pengiriman"}
                </DialogTitle>
                <DialogDescription className="text-xs text-[var(--ink-3)] truncate">
                  {statusItem?.medicine?.name || "Status pengiriman BPJS Apotek"}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>
          <div className="p-5 text-xs leading-relaxed text-[var(--ink-2)]">
            {statusItem?.bpjs_msg || "Tidak ada detail yang tersedia."}
          </div>
          <DialogFooter className="px-5 py-3 border-t border-[var(--line)] bg-[var(--subtle)]">
            <Button type="button" variant="outline" size="sm" className="h-8 rounded-[5px] px-4 text-xs font-medium" onClick={() => setStatusModalOpen(false)}>
              Tutup
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmHapusResepOpen}
        onOpenChange={setConfirmHapusResepOpen}
        onConfirm={executeHapusResep}
        title="Hapus Resep BPJS?"
        description={
          <>
            Hapus resep BPJS untuk SJP <strong className="font-mono">{sjpNo}</strong>?
          </>
        }
        confirmText="Hapus Resep"
        cancelText="Batal"
        variant="destructive"
        loading={deletingResep}
      />
    </div>
  );
}
