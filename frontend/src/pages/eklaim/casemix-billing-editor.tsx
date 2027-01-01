import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Calculator,
  Download,
  Loader2,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Search,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { eklaimApi } from "@/lib/api/eklaim";
import { printApi } from "@/lib/api";
import { emitMedicalRecordTabSaved } from "@/components/medical-record/tab-indicator";
import { cn } from "@/lib/utils";

const FOOTER_ACTION_EVENT = "medical-record-footer-action";

interface EditableBillingItem {
  _localKey: string;
  item_type: string;
  reference_id?: number;
  reference_type?: string;
  reference_code: string;
  description: string;
  quantity: number;
  unit: string;
  unit_price: number;
  performed_by_id?: number | null;
  performed_by_name: string;
  performed_by_role: string;
  notes: string;
}

const ITEM_TYPE_OPTIONS: { value: string; label: string; badgeClass: string }[] = [
  { value: "registration", label: "Pendaftaran / Admin", badgeClass: "bg-slate-100 text-slate-700" },
  { value: "administration", label: "Administrasi", badgeClass: "bg-slate-100 text-slate-700" },
  { value: "room", label: "Kamar / Akomodasi", badgeClass: "bg-indigo-50 text-indigo-700" },
  { value: "accommodation", label: "Akomodasi Rawat Inap", badgeClass: "bg-indigo-50 text-indigo-700" },
  { value: "rawat_intensif", label: "Rawat Intensif (ICU/NICU)", badgeClass: "bg-violet-50 text-violet-700" },
  { value: "procedure", label: "Tindakan Non-Bedah", badgeClass: "bg-blue-50 text-blue-700" },
  { value: "surgery", label: "Operasi / Prosedur Bedah", badgeClass: "bg-rose-50 text-rose-700" },
  { value: "consultation", label: "Konsultasi / Visite", badgeClass: "bg-cyan-50 text-cyan-700" },
  { value: "keperawatan", label: "Keperawatan", badgeClass: "bg-teal-50 text-teal-700" },
  { value: "tenaga_ahli", label: "Tenaga Ahli", badgeClass: "bg-sky-50 text-sky-700" },
  { value: "laboratory", label: "Laboratorium", badgeClass: "bg-amber-50 text-amber-700" },
  { value: "radiology", label: "Radiologi", badgeClass: "bg-orange-50 text-orange-700" },
  { value: "rehabilitasi", label: "Rehabilitasi", badgeClass: "bg-lime-50 text-lime-700" },
  { value: "pelayanan_darah", label: "Pelayanan Darah", badgeClass: "bg-red-50 text-red-700" },
  { value: "medicine", label: "Obat / Farmasi", badgeClass: "bg-emerald-50 text-emerald-700" },
  { value: "obat_kronis", label: "Obat Kronis", badgeClass: "bg-emerald-50 text-emerald-700" },
  { value: "obat_kemoterapi", label: "Obat Kemoterapi", badgeClass: "bg-emerald-50 text-emerald-700" },
  { value: "alkes", label: "Alkes", badgeClass: "bg-purple-50 text-purple-700" },
  { value: "bmhp", label: "BMHP", badgeClass: "bg-fuchsia-50 text-fuchsia-700" },
  { value: "sewa_alat", label: "Sewa Alat", badgeClass: "bg-stone-100 text-stone-700" },
  { value: "other", label: "Penunjang / Lainnya", badgeClass: "bg-neutral-100 text-neutral-700" },
];

const formatCurrency = (val: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
  }).format(Number.isFinite(val) ? val : 0);

let keySeq = 1;
const nextKey = () => `cb-item-${Date.now()}-${keySeq++}`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapServerItem(raw: any): EditableBillingItem {
  const rawType = String(raw.item_type || "procedure").trim();
  const normalizedType = ITEM_TYPE_OPTIONS.some((o) => o.value === rawType) ? rawType : "other";
  return {
    _localKey: nextKey(),
    item_type: normalizedType,
    reference_id: Number(raw.reference_id || 0),
    reference_type: raw.reference_type || "casemix_manual",
    reference_code: raw.reference_code || "",
    description: raw.description || "",
    quantity: Math.max(1, Number(raw.quantity || 1)),
    unit: raw.unit || "kali",
    unit_price: Math.max(0, Number(raw.unit_price || 0)),
    performed_by_id: raw.performed_by_id ?? null,
    performed_by_name: raw.performed_by_name || "",
    performed_by_role: raw.performed_by_role || "",
    notes: raw.notes || "",
  };
}

export function CasemixBillingEditor({
  eklaimId,
  onSaved,
}: {
  eklaimId: number;
  onSaved?: () => void;
}) {
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState<"original" | "orders" | null>(null);
  const [printing, setPrinting] = useState(false);

  const [rmDuplicateId, setRmDuplicateId] = useState<number>(0);
  const [cbgTariff, setCbgTariff] = useState<number>(0);
  const [items, setItems] = useState<EditableBillingItem[]>([]);
  const [discountAmount, setDiscountAmount] = useState<number>(0);
  const [discountReason, setDiscountReason] = useState<string>("");
  const [adjustAmount, setAdjustAmount] = useState<number>(0);
  const [adjustReason, setAdjustReason] = useState<string>("");
  const [notes, setNotes] = useState<string>("");
  const [dirty, setDirty] = useState(false);

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("all");

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const applyResponse = useCallback((res: any) => {
    setRmDuplicateId(Number(res?.rm_duplicate_id || 0));
    const parsedInacbg = parseFloat(String(res?.inacbg_tariff || "0"));
    setCbgTariff(parsedInacbg > 0 ? parsedInacbg : Number(res?.cbg_tariff || 0));
    const b = res?.billing || {};
    const list = Array.isArray(b.items) ? b.items.map(mapServerItem) : [];
    setItems(list);
    setDiscountAmount(Number(b.discount_amount || 0));
    setDiscountReason(b.discount_reason || "");
    setAdjustAmount(Number(b.adjust_amount || 0));
    setAdjustReason(b.adjust_reason || "");
    setNotes(b.notes || "");
    setDirty(false);
  }, []);

  const loadBilling = useCallback(async () => {
    if (!eklaimId) return;
    setLoading(true);
    try {
      const res = await eklaimApi.getCasemixBilling(eklaimId);
      applyResponse(res);
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Gagal memuat billing casemix",
        description: err?.response?.data?.error || "Terjadi kesalahan saat mengambil data billing.",
      });
    } finally {
      setLoading(false);
    }
  }, [eklaimId, applyResponse, toast]);

  useEffect(() => {
    void loadBilling();
  }, [loadBilling]);

  const totalAmount = useMemo(
    () => items.reduce((sum, it) => sum + Math.max(1, it.quantity) * Math.max(0, it.unit_price), 0),
    [items],
  );
  const finalAmount = useMemo(
    () => totalAmount - (Number(discountAmount) || 0) + (Number(adjustAmount) || 0),
    [totalAmount, discountAmount, adjustAmount],
  );
  const tariffDiff = useMemo(() => (cbgTariff > 0 ? cbgTariff - finalAmount : 0), [cbgTariff, finalAmount]);

  const handleSave = useCallback(async () => {
    const validItems = items.filter((it) => it.description.trim() !== "");
    if (items.some((it) => it.description.trim() === "")) {
      toast({
        variant: "destructive",
        title: "Deskripsi item kosong",
        description: "Isi deskripsi untuk setiap baris billing atau hapus baris yang kosong.",
      });
      return;
    }

    setSaving(true);
    try {
      const res = await eklaimApi.updateCasemixBilling(eklaimId, {
        discount_amount: Number(discountAmount) || 0,
        discount_reason: discountReason,
        adjust_amount: Number(adjustAmount) || 0,
        adjust_reason: adjustReason,
        notes,
        items: validItems.map((it) => ({
          item_type: it.item_type,
          reference_id: it.reference_id || 0,
          reference_type: it.reference_type || "casemix_manual",
          reference_code: it.reference_code,
          description: it.description.trim(),
          quantity: Math.max(1, Number(it.quantity) || 1),
          unit: it.unit || "kali",
          unit_price: Math.max(0, Number(it.unit_price) || 0),
          performed_by_id: it.performed_by_id ?? null,
          performed_by_name: it.performed_by_name,
          performed_by_role: it.performed_by_role,
          notes: it.notes,
        })),
      });
      applyResponse(res);
      emitMedicalRecordTabSaved("billing", true);
      onSaved?.();
      toast({
        variant: "success",
        title: "Billing Casemix tersimpan",
        description: "Rincian tagihan & Tarif RS E-Klaim sudah disinkronkan.",
      });
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Gagal menyimpan billing",
        description: err?.response?.data?.error || "Perubahan billing casemix gagal disimpan.",
      });
    } finally {
      setSaving(false);
    }
  }, [
    eklaimId,
    items,
    discountAmount,
    discountReason,
    adjustAmount,
    adjustReason,
    notes,
    applyResponse,
    onSaved,
    toast,
  ]);

  useEffect(() => {
    const onFooterAction = (event: Event) => {
      const customEvent = event as CustomEvent<{ tabId: string; action: "save" | "final"; handled: boolean }>;
      if (customEvent.detail?.tabId !== "billing") return;
      customEvent.detail.handled = true;
      if (!saving) {
        void handleSave();
      }
    };
    window.addEventListener(FOOTER_ACTION_EVENT, onFooterAction as EventListener);
    return () => window.removeEventListener(FOOTER_ACTION_EVENT, onFooterAction as EventListener);
  }, [handleSave, saving]);

  const handleSync = async (source: "original_billing" | "casemix_orders") => {
    setSyncing(source === "original_billing" ? "original" : "orders");
    try {
      const res = await eklaimApi.syncCasemixBilling(eklaimId, source);
      applyResponse(res);
      emitMedicalRecordTabSaved("billing", true);
      onSaved?.();
      toast({
        variant: "success",
        title: "Sinkronisasi berhasil",
        description: res?.message || "Billing casemix berhasil diperbarui.",
      });
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Gagal sinkronisasi billing",
        description: err?.response?.data?.error || "Tidak dapat menarik data billing.",
      });
    } finally {
      setSyncing(null);
    }
  };

  const handlePrintPdf = async () => {
    if (!rmDuplicateId) return;
    setPrinting(true);
    try {
      const blob = await printApi.blob.rmDuplicateBilling(rmDuplicateId);
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank");
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Gagal cetak billing",
        description: err?.response?.data?.error || "Pastikan billing sudah disimpan terlebih dahulu.",
      });
    } finally {
      setPrinting(false);
    }
  };

  const handleAddRow = () => {
    setItems((prev) => [
      ...prev,
      {
        _localKey: nextKey(),
        item_type: typeFilter !== "all" ? typeFilter : "procedure",
        reference_id: 0,
        reference_type: "casemix_manual",
        reference_code: "",
        description: "",
        quantity: 1,
        unit: "kali",
        unit_price: 0,
        performed_by_id: null,
        performed_by_name: "",
        performed_by_role: "",
        notes: "",
      },
    ]);
    setDirty(true);
  };

  const updateRow = (key: string, patch: Partial<EditableBillingItem>) => {
    setItems((prev) => prev.map((it) => (it._localKey === key ? { ...it, ...patch } : it)));
    setDirty(true);
  };

  const removeRow = (key: string) => {
    setItems((prev) => prev.filter((it) => it._localKey !== key));
    setDirty(true);
  };

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((it) => {
      if (typeFilter !== "all" && it.item_type !== typeFilter) return false;
      if (!q) return true;
      return (
        it.description.toLowerCase().includes(q) ||
        it.reference_code.toLowerCase().includes(q) ||
        it.performed_by_name.toLowerCase().includes(q)
      );
    });
  }, [items, search, typeFilter]);

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-xs text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        Memuat billing casemix...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-border divide-y lg:divide-y-0 divide-x divide-border bg-muted/20">
        <div className="px-3.5 py-2.5">
          <div className="text-[11px] text-muted-foreground">Total Item Tagihan</div>
          <div className="mt-0.5 text-base font-bold tabular-nums">{formatCurrency(totalAmount)}</div>
          <div className="text-[10px] text-muted-foreground">{items.length} item</div>
        </div>
        <div className="px-3.5 py-2.5">
          <div className="text-[11px] text-muted-foreground">Diskon / Penyesuaian</div>
          <div className="mt-0.5 text-base font-bold tabular-nums">
            {formatCurrency((Number(adjustAmount) || 0) - (Number(discountAmount) || 0))}
          </div>
          <div className="text-[10px] text-muted-foreground">
            Diskon {formatCurrency(discountAmount)} • Adj {formatCurrency(adjustAmount)}
          </div>
        </div>
        <div className="px-3.5 py-2.5">
          <div className="text-[11px] text-muted-foreground">Total Akhir (Tarif RS)</div>
          <div className="mt-0.5 text-base font-bold tabular-nums text-primary">
            {formatCurrency(finalAmount)}
          </div>
          <div className="text-[10px] text-muted-foreground">
            {dirty ? "Ada perubahan belum disimpan" : "Tersinkron ke E-Klaim"}
          </div>
        </div>
        <div className="px-3.5 py-2.5">
          <div className="text-[11px] text-muted-foreground">Tarif INA-CBG / Selisih</div>
          <div className="mt-0.5 text-base font-bold tabular-nums">
            {cbgTariff > 0 ? formatCurrency(cbgTariff) : "-"}
          </div>
          {cbgTariff > 0 ? (
            <div
              className={cn(
                "text-[10px] font-medium tabular-nums",
                tariffDiff >= 0 ? "text-emerald-600" : "text-red-600",
              )}
            >
              Selisih: {tariffDiff >= 0 ? "+" : ""}
              {formatCurrency(tariffDiff)}
            </div>
          ) : (
            <div className="text-[10px] text-muted-foreground">Belum digrouping INA-CBG</div>
          )}
        </div>
      </div>

      {/* Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border border-border bg-muted/10 px-3 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <Button type="button" size="sm" className="h-8 text-xs" onClick={handleAddRow}>
            <Plus className="h-3.5 w-3.5 mr-1" />
            Tambah Item
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 text-xs"
            disabled={syncing !== null}
            onClick={() => handleSync("original_billing")}
          >
            {syncing === "original" ? (
              <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5 mr-1" />
            )}
            Tarik dari Billing Asli
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 text-xs"
            disabled={syncing !== null}
            onClick={() => handleSync("casemix_orders")}
          >
            {syncing === "orders" ? (
              <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
            ) : (
              <Calculator className="h-3.5 w-3.5 mr-1" />
            )}
            Hitung dari Order
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 text-xs"
            disabled={printing || !rmDuplicateId || items.length === 0}
            onClick={handlePrintPdf}
          >
            {printing ? (
              <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
            ) : (
              <Printer className="h-3.5 w-3.5 mr-1" />
            )}
            Cetak PDF
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 px-2"
            onClick={() => void loadBilling()}
            title="Muat ulang"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            size="sm"
            variant="brand"
            className="h-8 text-xs"
            disabled={saving}
            onClick={() => void handleSave()}
          >
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5 mr-1" />
            )}
            Simpan &amp; Sinkron Tarif RS
          </Button>
        </div>
      </div>

      {/* Filter Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-64">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari item billing..."
              className="h-8 pl-8 text-xs"
            />
          </div>
          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger className="h-8 w-[190px] text-xs">
              <SelectValue placeholder="Semua Kategori" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua Kategori ({items.length})</SelectItem>
              {ITEM_TYPE_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {dirty ? (
          <Badge variant="outline" className="text-[11px] border-amber-300 bg-amber-50 text-amber-700">
            Belum disimpan
          </Badge>
        ) : null}
      </div>

      {/* Editable Items Table */}
      <div className="border border-border overflow-x-auto">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="border-b border-border bg-muted/50 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              <th className="w-9 border-r border-border/60 px-2 py-2 text-center">#</th>
              <th className="w-[170px] border-r border-border/60 px-2 py-2 text-left">Kategori</th>
              <th className="w-[95px] border-r border-border/60 px-2 py-2 text-left">Kode</th>
              <th className="min-w-[220px] border-r border-border/60 px-2 py-2 text-left">Deskripsi Item</th>
              <th className="w-[74px] border-r border-border/60 px-2 py-2 text-right">Qty</th>
              <th className="w-[90px] border-r border-border/60 px-2 py-2 text-left">Satuan</th>
              <th className="w-[130px] border-r border-border/60 px-2 py-2 text-right">Harga Satuan</th>
              <th className="w-[125px] border-r border-border/60 px-2 py-2 text-right">Subtotal</th>
              <th className="w-[140px] border-r border-border/60 px-2 py-2 text-left">Pelaksana</th>
              <th className="w-10 px-2 py-2 text-center">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {filteredItems.length === 0 ? (
              <tr>
                <td colSpan={10} className="px-4 py-10 text-center text-xs text-muted-foreground">
                  Belum ada item billing. Klik <strong>Tarik dari Billing Asli</strong>,{" "}
                  <strong>Hitung dari Order</strong>, atau <strong>Tambah Item</strong>.
                </td>
              </tr>
            ) : (
              filteredItems.map((it, idx) => {
                const subtotal = Math.max(1, it.quantity) * Math.max(0, it.unit_price);
                return (
                  <tr key={it._localKey} className="hover:bg-muted/20">
                    <td className="border-r border-border/50 px-2 py-1.5 text-center text-muted-foreground tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="border-r border-border/50 px-1.5 py-1.5">
                      <Select
                        value={it.item_type}
                        onValueChange={(v) => updateRow(it._localKey, { item_type: v })}
                      >
                        <SelectTrigger className="h-7 text-[11px] bg-background">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {ITEM_TYPE_OPTIONS.map((opt) => (
                            <SelectItem key={opt.value} value={opt.value} className="text-xs">
                              {opt.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </td>
                    <td className="border-r border-border/50 px-1.5 py-1.5">
                      <Input
                        value={it.reference_code}
                        onChange={(e) => updateRow(it._localKey, { reference_code: e.target.value })}
                        placeholder="Kode"
                        className="h-7 px-2 font-mono text-[11px]"
                      />
                    </td>
                    <td className="border-r border-border/50 px-1.5 py-1.5">
                      <Input
                        value={it.description}
                        onChange={(e) => updateRow(it._localKey, { description: e.target.value })}
                        placeholder="Nama tindakan / obat / kamar..."
                        className="h-7 px-2 text-xs"
                      />
                    </td>
                    <td className="border-r border-border/50 px-1.5 py-1.5">
                      <Input
                        type="number"
                        min={1}
                        value={it.quantity}
                        onChange={(e) =>
                          updateRow(it._localKey, { quantity: Math.max(1, Number(e.target.value) || 1) })
                        }
                        className="h-7 px-2 text-right font-mono text-xs"
                      />
                    </td>
                    <td className="border-r border-border/50 px-1.5 py-1.5">
                      <Input
                        value={it.unit}
                        onChange={(e) => updateRow(it._localKey, { unit: e.target.value })}
                        placeholder="kali"
                        className="h-7 px-2 text-xs"
                      />
                    </td>
                    <td className="border-r border-border/50 px-1.5 py-1.5">
                      <Input
                        type="number"
                        min={0}
                        step={500}
                        value={it.unit_price}
                        onChange={(e) =>
                          updateRow(it._localKey, { unit_price: Math.max(0, Number(e.target.value) || 0) })
                        }
                        className="h-7 px-2 text-right font-mono text-xs"
                      />
                    </td>
                    <td className="border-r border-border/50 px-2 py-1.5 text-right font-mono font-semibold tabular-nums">
                      {formatCurrency(subtotal)}
                    </td>
                    <td className="border-r border-border/50 px-1.5 py-1.5">
                      <Input
                        value={it.performed_by_name}
                        onChange={(e) => updateRow(it._localKey, { performed_by_name: e.target.value })}
                        placeholder="Dokter / Petugas"
                        className="h-7 px-2 text-xs"
                      />
                    </td>
                    <td className="px-1 py-1.5 text-center">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-destructive hover:text-destructive"
                        onClick={() => removeRow(it._localKey)}
                        title="Hapus baris"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
          {filteredItems.length > 0 ? (
            <tfoot>
              <tr className="border-t-2 border-border bg-muted/50 font-semibold">
                <td colSpan={7} className="border-r border-border/60 px-3 py-2 text-right">
                  Total ({filteredItems.length} item tampil):
                </td>
                <td className="border-r border-border/60 px-2 py-2 text-right font-mono tabular-nums">
                  {formatCurrency(
                    filteredItems.reduce((s, it) => s + Math.max(1, it.quantity) * Math.max(0, it.unit_price), 0),
                  )}
                </td>
                <td colSpan={2} />
              </tr>
            </tfoot>
          ) : null}
        </table>
      </div>

      {/* Discount, Adjustment & Notes */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 border border-border p-4 bg-muted/10">
        <div className="space-y-2">
          <Label className="text-xs font-semibold">Diskon (Rp)</Label>
          <Input
            type="number"
            min={0}
            value={discountAmount}
            onChange={(e) => {
              setDiscountAmount(Math.max(0, Number(e.target.value) || 0));
              setDirty(true);
            }}
            className="h-8 font-mono text-xs bg-background"
          />
          <Input
            value={discountReason}
            onChange={(e) => {
              setDiscountReason(e.target.value);
              setDirty(true);
            }}
            placeholder="Alasan diskon (opsional)"
            className="h-8 text-xs bg-background"
          />
        </div>

        <div className="space-y-2">
          <Label className="text-xs font-semibold">Penyesuaian (+ / - Rp)</Label>
          <Input
            type="number"
            value={adjustAmount}
            onChange={(e) => {
              setAdjustAmount(Number(e.target.value) || 0);
              setDirty(true);
            }}
            className="h-8 font-mono text-xs bg-background"
          />
          <Input
            value={adjustReason}
            onChange={(e) => {
              setAdjustReason(e.target.value);
              setDirty(true);
            }}
            placeholder="Alasan penyesuaian (opsional)"
            className="h-8 text-xs bg-background"
          />
        </div>

        <div className="space-y-2">
          <Label className="text-xs font-semibold">Catatan Billing</Label>
          <Textarea
            value={notes}
            onChange={(e) => {
              setNotes(e.target.value);
              setDirty(true);
            }}
            placeholder="Catatan tambahan (opsional)..."
            className="min-h-[68px] text-xs bg-background"
          />
        </div>
      </div>
    </div>
  );
}
