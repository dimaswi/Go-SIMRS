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
} from "lucide-react";
import { medicineOrdersApi, visitsApi } from "@/lib/api";
import { bpjsApi } from "@/lib/api/bpjs";
import type { MedicineOrder } from "@/lib/api";
import { ConfirmDialog } from "@/components/confirm-dialog";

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
        <Loader2 className="h-4 w-4 animate-spin" />
        <span className="text-xs text-muted-foreground">Memuat data...</span>
      </div>
    );
  }

  if (orders.length === 0) {
    return (
      <div className="border border-dashed border-neutral-300 dark:border-neutral-700 bg-background px-4 py-12 text-center text-muted-foreground">
        <Package className="h-9 w-9 mx-auto mb-3 opacity-40" />
        <p className="text-xs">Tidak ada order obat untuk visit ini</p>
      </div>
    );
  }

  const allSent = dispenseItems.length > 0 && dispenseItems.every((item) => item.bpjs_status === "sent");

  return (
    <div className="space-y-6 min-w-0">
      {/* Form Simpan Resep (Generate SJP) */}
      <section className="space-y-3 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
            Formulir Pembuatan SJP Resep Apotek Online
          </div>
          {sjpNo && (
            <Badge className="rounded-none bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 border-0 font-mono text-[11px] px-2.5 py-0.5">
              SJP: {sjpNo}
            </Badge>
          )}
        </div>

        <div className="border border-neutral-200 dark:border-neutral-800 bg-background divide-y divide-neutral-200 dark:divide-neutral-800">
          <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Nomor SEP</Label>
              <div className="flex items-stretch">
                <Input
                  value={sepNo}
                  onChange={(e) => setSepNo(e.target.value)}
                  placeholder="Masukkan No SEP"
                  className="h-9 rounded-none flex-1 text-xs font-mono"
                  readOnly
                />
                <Button
                  size="sm"
                  variant="outline"
                  className="h-9 rounded-none border-l-0 px-3 text-xs shrink-0"
                  onClick={handleCheckSEP}
                  disabled={submitting || !sepNo || readOnly || !!sjpNo}
                >
                  Cek SEP
                </Button>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Nomor Resep</Label>
              <Input
                value={noResep}
                readOnly
                className="h-9 rounded-none text-xs font-mono bg-muted"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Poli / Unit</Label>
              <Input
                value={poliInfo}
                readOnly
                className="h-9 rounded-none text-xs bg-muted"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Dokter BPJS</Label>
              <Input
                value={kdDokter}
                readOnly
                className="h-9 rounded-none text-xs bg-muted"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Tanggal Resep & Pelayanan</Label>
              <div className="grid grid-cols-2 gap-2">
                <Input
                  type="date"
                  value={tglResep}
                  readOnly
                  className="h-9 rounded-none text-xs font-mono bg-muted"
                />
                <Input
                  type="date"
                  value={tglPelayanan}
                  readOnly
                  className="h-9 rounded-none text-xs font-mono bg-muted"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">Jenis Resep</Label>
                <Select value={jenisObat} onValueChange={setJenisObat} disabled={readOnly || !!sjpNo}>
                  <SelectTrigger className="h-9 rounded-none text-xs">
                    <SelectValue placeholder="Pilih Jenis" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">PRB</SelectItem>
                    <SelectItem value="2">Kronis Belum PRB</SelectItem>
                    <SelectItem value="3">Kemoterapi</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-medium">Iterasi</Label>
                <Select value={iterasi} onValueChange={setIterasi} disabled={readOnly || !!sjpNo}>
                  <SelectTrigger className="h-9 rounded-none text-xs">
                    <SelectValue placeholder="Status Iterasi" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="0">Non-Iterasi</SelectItem>
                    <SelectItem value="1">Iterasi 1x (Total 2x)</SelectItem>
                    <SelectItem value="2">Iterasi 2x (Total 3x)</SelectItem>
                    <SelectItem value="3">Iterasi 3x (Total 4x)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>

          <div className="px-4 sm:px-5 py-3 bg-neutral-50/60 dark:bg-neutral-900/40 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {!sjpNo ? (
                <Button
                  onClick={handleGenerateSJP}
                  disabled={generatingSJP || !sepNo || readOnly}
                  className="bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 hover:bg-neutral-800 dark:hover:bg-neutral-200 rounded-none h-8 px-4 text-xs font-semibold gap-1.5"
                >
                  {generatingSJP ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FilePlus className="h-3.5 w-3.5" />}
                  Generate SJP
                </Button>
              ) : (
                <Button
                  onClick={handleHapusResep}
                  disabled={deletingResep || readOnly}
                  variant="destructive"
                  className="rounded-none h-8 px-4 text-xs font-semibold gap-1.5"
                >
                  {deletingResep ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                  Hapus Resep
                </Button>
              )}

              <Button
                onClick={() => setRiwayatOpen(true)}
                variant="outline"
                className="rounded-none h-8 px-4 text-xs font-medium gap-1.5"
              >
                <History className="h-3.5 w-3.5" />
                Riwayat Obat
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Daftar Obat dan Status Pengiriman */}
      {selectedOrder && (
        <section className="space-y-3 min-w-0">
          <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
            Daftar Obat dan Status Pengiriman
          </div>

          {allSent && (
            <div className="border border-emerald-300 dark:border-emerald-800 border-l-4 border-l-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/30 px-4 py-2.5 flex items-center gap-2 text-emerald-700 dark:text-emerald-300 text-xs font-medium">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>Semua obat telah dikirim ke BPJS</span>
            </div>
          )}

          <div className="border border-neutral-200 dark:border-neutral-800 bg-background overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-neutral-50 dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800 text-[10px] font-semibold uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
                  <th className="py-2 px-3 text-left w-[35%]">Obat (SIMRS)</th>
                  <th className="py-2 px-3 text-left w-[30%]">Mapping DPHO</th>
                  <th className="py-2 px-3 text-center w-[15%]">Jumlah</th>
                  <th className="py-2 px-3 text-center w-[20%]">Aksi / Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {dispenseItems.map((item) => {
                  const isSent = item.bpjs_status === "sent";
                  const isFailed = item.bpjs_status === "failed";
                  const medicineDPHOCode = item.medicine?.dpho_kode_obat || item.medicine?.bpjs_kode_obat || "";
                  const isMapped = !!medicineDPHOCode;

                  return (
                    <React.Fragment key={item.id}>
                      <tr className={isSent ? "bg-emerald-50/40 dark:bg-emerald-950/20" : isFailed ? "bg-rose-50/40 dark:bg-rose-950/20" : "hover:bg-neutral-50/70 dark:hover:bg-neutral-900/30"}>
                        <td className="py-2.5 px-3 align-top">
                          <p className="font-semibold break-words text-foreground">{item.medicine?.name || "-"}</p>
                          <p className="text-[11px] text-muted-foreground mt-0.5">{item.dosage || "-"} {item.frequency || "-"}</p>
                        </td>
                        <td className="py-2.5 px-3 align-top">
                          {isMapped ? (
                            <div className="space-y-1">
                              <Badge variant="outline" className="rounded-none font-mono text-[10px]">{medicineDPHOCode}</Badge>
                              <p className="text-[11px] text-muted-foreground">
                                {item.medicine?.dpho_nama_obat || item.medicine?.name || "-"}
                              </p>
                            </div>
                          ) : (
                            <Badge variant="destructive" className="rounded-none text-[10px]">Belum Di-mapping</Badge>
                          )}
                        </td>
                        <td className="py-2.5 px-3 align-top text-center font-mono font-medium">
                          {item.quantity} {item.unit}
                        </td>
                        <td className="py-2.5 px-3 align-top text-center">
                          {isSent ? (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => openStatusModal(item)}
                              className="h-7 rounded-none px-2.5 text-[11px] gap-1 text-emerald-700 border-emerald-300 bg-emerald-50 hover:bg-emerald-100"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Terkirim
                            </Button>
                          ) : isFailed ? (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => openStatusModal(item)}
                              className="h-7 rounded-none px-2.5 text-[11px] gap-1 text-rose-700 border-rose-300 bg-rose-50 hover:bg-rose-100"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Gagal
                            </Button>
                          ) : (
                            <div className="space-y-1">
                              <Button
                                size="sm"
                                onClick={() => openKirimModal(item)}
                                disabled={!sjpNo || !isMapped || readOnly}
                                className="h-7 rounded-none text-[11px] w-full bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 hover:bg-neutral-800 dark:hover:bg-neutral-200 gap-1"
                              >
                                <Send className="h-3 w-3" /> Kirim
                              </Button>
                              {!sjpNo && (
                                <p className="text-[10px] text-muted-foreground">Generate SJP dulu</p>
                              )}
                              {sjpNo && !isMapped && (
                                <p className="text-[10px] text-destructive">Obat belum di-mapping DPHO</p>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                      {item.portions && item.portions.length > 1 && (
                        <tr className="bg-neutral-50/40 dark:bg-neutral-900/20">
                          <td colSpan={4} className="p-0">
                            <table className="w-full text-xs border-collapse">
                              <thead>
                                <tr className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-100/60 dark:bg-neutral-900/60 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                                  <th className="py-1.5 px-4 text-left w-[20%]">Iterasi</th>
                                  <th className="py-1.5 px-3 text-left w-[40%]">Tanggal</th>
                                  <th className="py-1.5 px-3 text-left w-[40%]">Jumlah</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                                {item.portions.map((p: any, idx: number) => (
                                  <tr key={p.id}>
                                    <td className="py-1.5 px-4 font-medium text-muted-foreground">
                                      Pengambilan {p.id}
                                    </td>
                                    <td className="py-1.5 px-3">
                                      <Input
                                        type="date"
                                        value={p.date}
                                        onChange={(e) => handleUpdatePortionDate(item.id, p.id, e.target.value)}
                                        className="h-7 w-36 text-xs font-mono rounded-none"
                                        disabled={readOnly || !!sjpNo}
                                      />
                                    </td>
                                    <td className="py-1.5 px-3">
                                      <div className="flex items-center gap-2">
                                        <Input
                                          type="number"
                                          value={p.qty}
                                          onChange={(e) => handleUpdatePortionQty(item.id, p.id, e.target.value)}
                                          className="h-7 w-16 text-xs font-mono text-center rounded-none"
                                          disabled={readOnly || !!sjpNo}
                                        />
                                        <span className="text-muted-foreground">{item.unit}</span>
                                        {idx === 0 && (
                                          <Badge variant="outline" className="ml-auto text-[10px] rounded-none">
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
                    <td colSpan={4} className="py-6 text-center text-xs text-muted-foreground">
                      Tidak ada item obat
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Riwayat Modal */}
      <Dialog open={riwayatOpen} onOpenChange={setRiwayatOpen}>
        <DialogContent className="max-w-4xl max-h-[85vh] rounded-none p-0 gap-0 border-neutral-200 dark:border-neutral-800 overflow-hidden flex flex-col">
          <DialogHeader className="px-4 sm:px-5 py-3.5 border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 shrink-0">
            <div className="flex items-center gap-2.5 pr-6">
              <div className="size-8 bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 flex items-center justify-center shrink-0">
                <History className="h-4 w-4" />
              </div>
              <div className="text-left min-w-0">
                <DialogTitle className="text-sm font-bold uppercase tracking-tight">
                  Riwayat Pelayanan Obat BPJS
                </DialogTitle>
                <DialogDescription className="text-xs font-mono text-muted-foreground mt-0.5">
                  No. Kartu: {noKartu || "-"}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Input
                type="date"
                value={riwayatTglAwal}
                onChange={(e) => setRiwayatTglAwal(e.target.value)}
                className="w-40 text-xs font-mono h-8 rounded-none"
              />
              <span className="text-muted-foreground text-xs">s/d</span>
              <Input
                type="date"
                value={riwayatTglAkhir}
                onChange={(e) => setRiwayatTglAkhir(e.target.value)}
                className="w-40 text-xs font-mono h-8 rounded-none"
              />
              <Button
                size="sm"
                onClick={handleLoadRiwayat}
                disabled={riwayatLoading}
                className="h-8 rounded-none text-xs px-3 bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 hover:bg-neutral-800 dark:hover:bg-neutral-200 gap-1.5"
              >
                {riwayatLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
                Cari Riwayat
              </Button>
            </div>

            <div className="border border-neutral-200 dark:border-neutral-800 bg-background overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-neutral-50 dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800 text-[10px] font-semibold uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
                    <th className="py-2 px-3 text-left">No. SJP</th>
                    <th className="py-2 px-3 text-left">No. Resep</th>
                    <th className="py-2 px-3 text-left">Tgl Pelayanan</th>
                    <th className="py-2 px-3 text-left">Obat</th>
                    <th className="py-2 px-3 text-center">Jml</th>
                    <th className="py-2 px-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                  {riwayatLoading ? (
                    <tr>
                      <td colSpan={6} className="text-center py-8 text-muted-foreground">
                        <Loader2 className="h-5 w-5 animate-spin mx-auto mb-2" />
                        Memuat riwayat...
                      </td>
                    </tr>
                  ) : riwayatData.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-center py-8 text-muted-foreground">
                        Tidak ada riwayat pelayanan obat pada periode tersebut.
                      </td>
                    </tr>
                  ) : (
                    riwayatData.map((item: any, i: number) => {
                      const rowKey = `${item.nosjp}-${item.noresep}-${item.kodeobat}-${i}`;
                      const isDeleting = deletingRiwayat === item.nosjp + item.noresep + item.kodeobat;
                      return (
                        <tr key={rowKey} className="hover:bg-neutral-50/70 dark:hover:bg-neutral-900/30">
                          <td className="py-2 px-3 font-mono">{item.nosjp}</td>
                          <td className="py-2 px-3 font-mono">{item.noresep}</td>
                          <td className="py-2 px-3 font-mono">{item.tglpelayanan}</td>
                          <td className="py-2 px-3">
                            <span className="font-medium block">{item.namaobat}</span>
                            <span className="text-[10px] font-mono text-muted-foreground block">{item.kodeobat}</span>
                          </td>
                          <td className="py-2 px-3 text-center font-mono">{item.jumlah}</td>
                          <td className="py-2 px-3 text-right">
                            <Button
                              variant="destructive"
                              size="sm"
                              className="h-7 rounded-none px-2.5 text-[11px] gap-1"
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

          <DialogFooter className="px-4 sm:px-5 py-3 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/40 shrink-0">
            <Button variant="outline" onClick={() => setRiwayatOpen(false)} className="rounded-none h-8 px-4 text-xs">
              Tutup
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Kirim Obat Form Modal */}
      <Dialog open={kirimModalOpen} onOpenChange={setKirimModalOpen}>
        <DialogContent className="max-w-md rounded-none p-0 gap-0 border-neutral-200 dark:border-neutral-800 overflow-hidden flex flex-col">
          <DialogHeader className="px-4 sm:px-5 py-3.5 border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 shrink-0">
            <div className="flex items-center gap-2.5 pr-6">
              <div className="size-8 bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 flex items-center justify-center shrink-0">
                <Send className="h-4 w-4" />
              </div>
              <div className="text-left min-w-0">
                <DialogTitle className="text-sm font-bold uppercase tracking-tight">
                  Kirim Obat ke BPJS
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground mt-0.5 truncate">
                  {kirimForm.NMOBAT || "Kirim detail obat & perbarui stok DPHO"}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="p-4 sm:p-5 space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-medium">Nomor SJP</Label>
                <Input value={kirimForm.NOSJP || ""} disabled className="h-9 rounded-none text-xs font-mono bg-muted" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-medium">Nomor Resep</Label>
                <Input value={kirimForm.NORESEP || ""} disabled className="h-9 rounded-none text-xs font-mono bg-muted" />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-1 space-y-1">
                <Label className="text-xs font-medium">Kode Obat</Label>
                <Input value={kirimForm.KDOBT || ""} disabled className="h-9 rounded-none text-xs font-mono bg-muted" />
              </div>
              <div className="col-span-2 space-y-1">
                <Label className="text-xs font-medium">Nama Obat</Label>
                <Input value={kirimForm.NMOBAT || ""} disabled className="h-9 rounded-none text-xs bg-muted" />
              </div>
            </div>

            <div className="grid grid-cols-4 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-medium">Signa 1</Label>
                <Input type="number" value={kirimForm.SIGNA1OBT ?? ""} onChange={e => setKirimForm({ ...kirimForm, SIGNA1OBT: e.target.value })} className="h-9 rounded-none text-xs font-mono" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-medium">Signa 2</Label>
                <Input type="number" value={kirimForm.SIGNA2OBT ?? ""} onChange={e => setKirimForm({ ...kirimForm, SIGNA2OBT: e.target.value })} className="h-9 rounded-none text-xs font-mono" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-medium">Jumlah</Label>
                <Input type="number" value={kirimForm.JMLOBT ?? ""} onChange={e => setKirimForm({ ...kirimForm, JMLOBT: e.target.value })} className="h-9 rounded-none text-xs font-mono" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-medium">Hari</Label>
                <Input type="number" value={kirimForm.JHO ?? ""} onChange={e => setKirimForm({ ...kirimForm, JHO: e.target.value })} className="h-9 rounded-none text-xs font-mono" />
              </div>
            </div>

            {(kirimItem?.item_type === "racikan" || kirimItem?.is_racikan) && (
              <div className="grid grid-cols-2 gap-3 p-3 bg-blue-50/50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-800">
                <div className="space-y-1">
                  <Label className="text-xs font-medium">Jenis Racikan</Label>
                  <Input value={kirimForm.JNSROBT || ""} onChange={e => setKirimForm({ ...kirimForm, JNSROBT: e.target.value })} className="h-9 rounded-none text-xs" />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-medium">Permintaan</Label>
                  <Input type="number" value={kirimForm.PERMINTAAN ?? ""} onChange={e => setKirimForm({ ...kirimForm, PERMINTAAN: e.target.value })} className="h-9 rounded-none text-xs font-mono" />
                </div>
              </div>
            )}

            <div className="space-y-1">
              <Label className="text-xs font-medium">Catatan Khusus</Label>
              <Input value={kirimForm.CatKhsObt || ""} onChange={e => setKirimForm({ ...kirimForm, CatKhsObt: e.target.value })} className="h-9 rounded-none text-xs" placeholder="Misal: Diminum sesudah makan" />
            </div>

            <div className="p-3 bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 border-l-4 border-l-amber-600 space-y-1.5">
              <Label className="text-xs font-semibold text-amber-800 dark:text-amber-400">Update Stok BPJS</Label>
              <p className="text-[11px] text-amber-700/80 dark:text-amber-500">Setelah kirim obat, stok di DPHO akan diperbarui. Masukkan SISA STOK obat saat ini.</p>
              <Input type="number" value={kirimForm.SISA_STOK ?? ""} onChange={e => setKirimForm({ ...kirimForm, SISA_STOK: e.target.value })} className="h-9 rounded-none text-xs font-mono bg-background" placeholder="Jumlah Sisa Stok" />
            </div>
          </div>

          <DialogFooter className="px-4 sm:px-5 py-3 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/40 sm:justify-end gap-2">
            <Button type="button" variant="outline" size="sm" className="h-8 rounded-none px-4 text-xs" onClick={() => setKirimModalOpen(false)}>Batal</Button>
            <Button
              type="button"
              size="sm"
              className="h-8 rounded-none px-4 text-xs font-semibold bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 hover:bg-neutral-800 dark:hover:bg-neutral-200 gap-1.5"
              disabled={sendingObat}
              onClick={handleKirimSubmit}
            >
              {sendingObat ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
              Simpan & Update Stok
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Status Modal */}
      <Dialog open={statusModalOpen} onOpenChange={setStatusModalOpen}>
        <DialogContent className="max-w-sm rounded-none p-0 gap-0 border-neutral-200 dark:border-neutral-800 overflow-hidden flex flex-col">
          <DialogHeader className="px-4 sm:px-5 py-3.5 border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 shrink-0">
            <div className="flex items-center gap-2.5 pr-6">
              <div className={`size-8 flex items-center justify-center shrink-0 text-white ${statusItem?.bpjs_status === "sent" ? "bg-emerald-600" : "bg-rose-600"}`}>
                {statusItem?.bpjs_status === "sent" ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : (
                  <XCircle className="h-4 w-4" />
                )}
              </div>
              <DialogTitle className="text-sm font-bold uppercase tracking-tight">
                {statusItem?.bpjs_status === "sent" ? "Informasi Pengiriman" : "Kesalahan Pengiriman"}
              </DialogTitle>
            </div>
          </DialogHeader>
          <div className="p-4 sm:p-5 text-xs leading-relaxed text-muted-foreground">
            {statusItem?.bpjs_msg || "Tidak ada detail yang tersedia."}
          </div>
          <DialogFooter className="px-4 sm:px-5 py-3 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/40">
            <Button type="button" size="sm" className="h-8 rounded-none px-4 text-xs" onClick={() => setStatusModalOpen(false)}>Tutup</Button>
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
