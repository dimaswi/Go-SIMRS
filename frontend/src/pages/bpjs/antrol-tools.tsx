import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import {
  Loader2,
  Search,
  Send,
  Plus,
  Trash2,
  Clock,
  X,
} from "lucide-react";
import {
  bpjsApi,
  type BPJSAddAntreanDirectRequest,
  type BPJSUpdateJadwalItem,
} from "@/lib/api/bpjs";
import { FriendlyResult, ToolWorkspace } from "./shared-page-chrome";

const HARI_OPTIONS = [
  { value: "1", label: "1 - Senin" },
  { value: "2", label: "2 - Selasa" },
  { value: "3", label: "3 - Rabu" },
  { value: "4", label: "4 - Kamis" },
  { value: "5", label: "5 - Jumat" },
  { value: "6", label: "6 - Sabtu" },
  { value: "7", label: "7 - Minggu" },
  { value: "8", label: "8 - Hari Libur Nasional" },
];

const TASK_ID_OPTIONS = [
  { value: "1", label: "Task 1 - Mulai waktu tunggu admisi" },
  { value: "2", label: "Task 2 - Akhir waktu tunggu admisi / mulai layan" },
  { value: "3", label: "Task 3 - Akhir waktu layan admisi / mulai tunggu poli" },
  { value: "4", label: "Task 4 - Akhir waktu tunggu poli / mulai layan poli" },
  { value: "5", label: "Task 5 - Akhir waktu layan poli / mulai tunggu farmasi" },
  { value: "6", label: "Task 6 - Akhir waktu tunggu farmasi / buat obat" },
  { value: "7", label: "Task 7 - Akhir waktu obat selesai dibuat" },
  { value: "99", label: "Task 99 - Tidak hadir / Batal" },
];

export function AntrolToolsPanels({ activeTab }: { activeTab: string }) {
  const { toast } = useToast();
  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const [results, setResults] = useState<Record<string, unknown>>({});

  // Antrean Belum Dilayani & Per Kode Booking
  const [lookupKodeBooking, setLookupKodeBooking] = useState("");

  // Referensi Jadwal Dokter
  const [jadwalKodePoli, setJadwalKodePoli] = useState("");
  const [jadwalTanggal, setJadwalTanggal] = useState(() => new Date().toISOString().slice(0, 10));

  // Update Jadwal Dokter
  const [updKodePoli, setUpdKodePoli] = useState("");
  const [updKodeSubspesialis, setUpdKodeSubspesialis] = useState("");
  const [updKodeDokter, setUpdKodeDokter] = useState("");
  const [updJadwalItems, setUpdJadwalItems] = useState<BPJSUpdateJadwalItem[]>([
    { hari: "1", buka: "08:00", tutup: "12:00" },
  ]);

  // Tambah Antrean
  const [addForm, setAddForm] = useState<BPJSAddAntreanDirectRequest>(() => ({
    kodebooking: "",
    jenispasien: "JKN",
    nomorkartu: "",
    nik: "",
    nohp: "",
    kodepoli: "",
    namapoli: "",
    pasienbaru: 0,
    norm: "",
    tanggalperiksa: new Date().toISOString().slice(0, 10),
    kodedokter: 0,
    namadokter: "",
    jampraktek: "08:00-12:00",
    jeniskunjungan: 1,
    nomorreferensi: "",
    nomorantrean: "",
    angkaantrean: 1,
    estimasidilayani: Date.now(),
    sisakuotajkn: 10,
    kuotajkn: 20,
    sisakuotanonjkn: 10,
    kuotanonjkn: 20,
    keterangan: "Peserta harap 30 menit lebih awal guna pencatatan administrasi.",
  }));

  // Tambah Antrean Farmasi
  const [farmasiKodeBooking, setFarmasiKodeBooking] = useState("");
  const [farmasiJenisResep, setFarmasiJenisResep] = useState("non racikan");
  const [farmasiNomorAntrean, setFarmasiNomorAntrean] = useState("1");
  const [farmasiKeterangan, setFarmasiKeterangan] = useState("");

  // Update Waktu / Task ID
  const [taskKodeBooking, setTaskKodeBooking] = useState("");
  const [taskId, setTaskId] = useState("3");
  const [taskWaktuMs, setTaskWaktuMs] = useState(() => String(Date.now()));
  const [taskJenisResep, setTaskJenisResep] = useState("");

  // List Task by Kode Booking
  const [listTaskKodeBooking, setListTaskKodeBooking] = useState("");

  // Batal Antrean standalone
  const [batalKodeBooking, setBatalKodeBooking] = useState("");
  const [batalKeterangan, setBatalKeterangan] = useState("");

  // Dashboard Per Tanggal
  const [dashTgl, setDashTgl] = useState(() => new Date().toISOString().slice(0, 10));
  const [dashTglWaktu, setDashTglWaktu] = useState<"rs" | "server">("rs");

  // Dashboard Per Bulan
  const [dashBulan, setDashBulan] = useState(() => String(new Date().getMonth() + 1).padStart(2, "0"));
  const [dashTahun, setDashTahun] = useState(() => String(new Date().getFullYear()));
  const [dashBulanWaktu, setDashBulanWaktu] = useState<"rs" | "server">("rs");

  const runAntrolAction = async (
    key: string,
    fn: () => Promise<{ data: any }>,
    successMsg?: string,
  ) => {
    setLoadingKey(key);
    try {
      const res = await fn();
      const payload = res.data?.data ?? res.data;
      setResults((prev) => ({ ...prev, [key]: payload }));
      if (successMsg || res.data?.message) {
        toast({ title: "Berhasil", description: successMsg || res.data.message });
      }
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Gagal",
        description: error.response?.data?.error || "Request ke BPJS Antrol gagal",
      });
    } finally {
      setLoadingKey(null);
    }
  };

  const countBadge = (key: string) => {
    const val = results[key];
    return Array.isArray(val) ? <Badge variant="secondary">{val.length} data</Badge> : null;
  };

  const updateAddField = <K extends keyof BPJSAddAntreanDirectRequest>(
    field: K,
    value: BPJSAddAntreanDirectRequest[K],
  ) => {
    setAddForm((prev) => ({ ...prev, [field]: value }));
  };

  if (activeTab === "antrol-ref-poli") {
    return (
      <ToolWorkspace
        form={
          <Button
            variant="brand"
            size="sm"
            onClick={() => runAntrolAction("antrol-ref-poli", () => bpjsApi.getReferensiPoli(), "Data referensi poli berhasil dimuat")}
            className="h-8 text-xs"
            disabled={loadingKey === "antrol-ref-poli"}
          >
            {loadingKey === "antrol-ref-poli" ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Search className="mr-1.5 h-3.5 w-3.5" />}
            Ambil Referensi Poli
          </Button>
        }
        resultMeta={countBadge("antrol-ref-poli")}
        result={<FriendlyResult data={results["antrol-ref-poli"]} />}
      />
    );
  }

  if (activeTab === "antrol-ref-dokter") {
    return (
      <ToolWorkspace
        form={
          <Button
            variant="brand"
            size="sm"
            onClick={() => runAntrolAction("antrol-ref-dokter", () => bpjsApi.getReferensiDokter(), "Data referensi dokter berhasil dimuat")}
            className="h-8 text-xs"
            disabled={loadingKey === "antrol-ref-dokter"}
          >
            {loadingKey === "antrol-ref-dokter" ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Search className="mr-1.5 h-3.5 w-3.5" />}
            Ambil Referensi Dokter
          </Button>
        }
        resultMeta={countBadge("antrol-ref-dokter")}
        result={<FriendlyResult data={results["antrol-ref-dokter"]} />}
      />
    );
  }

  if (activeTab === "antrol-jadwal-dokter") {
    return (
      <ToolWorkspace
        form={
          <div className="flex flex-wrap items-end gap-2.5">
            <div className="w-40">
              <Label>Kode Poli BPJS</Label>
              <Input value={jadwalKodePoli} onChange={(e) => setJadwalKodePoli(e.target.value)} placeholder="Contoh: ANA" />
            </div>
            <div className="w-40">
              <Label>Tanggal</Label>
              <Input type="date" value={jadwalTanggal} onChange={(e) => setJadwalTanggal(e.target.value)} />
            </div>
            <Button
              variant="brand"
              size="sm"
              onClick={() => {
                if (!jadwalKodePoli.trim()) {
                  toast({ variant: "destructive", title: "Kode poli wajib diisi" });
                  return;
                }
                runAntrolAction("antrol-jadwal-dokter", () => bpjsApi.getJadwalDokter(jadwalKodePoli.trim(), jadwalTanggal));
              }}
              className="h-8 text-xs"
              disabled={loadingKey === "antrol-jadwal-dokter"}
            >
              {loadingKey === "antrol-jadwal-dokter" ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Search className="mr-1.5 h-3.5 w-3.5" />}
              Cek Jadwal Dokter
            </Button>
          </div>
        }
        resultMeta={countBadge("antrol-jadwal-dokter")}
        result={<FriendlyResult data={results["antrol-jadwal-dokter"]} />}
      />
    );
  }

  if (activeTab === "antrol-update-jadwal") {
    return (
      <ToolWorkspace
        form={
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 items-end">
              <div>
                <Label>Kode Poli</Label>
                <Input value={updKodePoli} onChange={(e) => setUpdKodePoli(e.target.value)} placeholder="Contoh: ANA" />
              </div>
              <div>
                <Label>Kode Subspesialis</Label>
                <Input value={updKodeSubspesialis} onChange={(e) => setUpdKodeSubspesialis(e.target.value)} placeholder="Contoh: ANA" />
              </div>
              <div>
                <Label>Kode Dokter</Label>
                <Input type="number" value={updKodeDokter} onChange={(e) => setUpdKodeDokter(e.target.value)} placeholder="Contoh: 33690" />
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 text-xs"
                  onClick={() => setUpdJadwalItems((prev) => [...prev, { hari: "1", buka: "08:00", tutup: "12:00" }])}
                >
                  <Plus className="mr-1 h-3 w-3" />
                  Jadwal
                </Button>
                <Button
                  variant="brand"
                  size="sm"
                  onClick={() => {
                    const kodeDok = parseInt(updKodeDokter, 10);
                    if (!updKodePoli.trim() || !updKodeSubspesialis.trim() || isNaN(kodeDok) || kodeDok <= 0) {
                      toast({ variant: "destructive", title: "Kode poli, subspesialis, dan kode dokter wajib diisi" });
                      return;
                    }
                    runAntrolAction(
                      "antrol-update-jadwal",
                      () =>
                        bpjsApi.updateJadwalDokter({
                          kodepoli: updKodePoli.trim(),
                          kodesubspesialis: updKodeSubspesialis.trim(),
                          kodedokter: kodeDok,
                          jadwal: updJadwalItems,
                        }),
                      "Jadwal dokter berhasil diupdate ke BPJS",
                    );
                  }}
                  className="h-8 text-xs flex-1"
                  disabled={loadingKey === "antrol-update-jadwal"}
                >
                  {loadingKey === "antrol-update-jadwal" ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Send className="mr-1.5 h-3.5 w-3.5" />}
                  Update
                </Button>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
              {updJadwalItems.map((item, idx) => (
                <div key={idx} className="flex items-center gap-1.5 rounded-[5px] border border-[var(--line)] bg-[var(--canvas)] p-1.5">
                  <Select
                    value={item.hari}
                    onValueChange={(v) => setUpdJadwalItems((prev) => prev.map((it, i) => (i === idx ? { ...it, hari: v } : it)))}
                  >
                    <SelectTrigger className="h-7 text-xs w-28"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {HARI_OPTIONS.map((h) => (
                        <SelectItem key={h.value} value={h.value}>{h.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Input
                    value={item.buka}
                    onChange={(e) => setUpdJadwalItems((prev) => prev.map((it, i) => (i === idx ? { ...it, buka: e.target.value } : it)))}
                    placeholder="08:00"
                    className="h-7 text-xs w-16"
                  />
                  <Input
                    value={item.tutup}
                    onChange={(e) => setUpdJadwalItems((prev) => prev.map((it, i) => (i === idx ? { ...it, tutup: e.target.value } : it)))}
                    placeholder="12:00"
                    className="h-7 text-xs w-16"
                  />
                  {updJadwalItems.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-destructive shrink-0"
                      onClick={() => setUpdJadwalItems((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </div>
        }
        result={<FriendlyResult data={results["antrol-update-jadwal"]} />}
      />
    );
  }

  if (activeTab === "antrol-add") {
    return (
      <ToolWorkspace
        form={
          <div className="space-y-2">
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2 items-end">
              <div>
                <Label>Kode Booking *</Label>
                <Input value={addForm.kodebooking} onChange={(e) => updateAddField("kodebooking", e.target.value)} placeholder="16032021A001" />
              </div>
              <div>
                <Label>Jenis Pasien</Label>
                <Select value={addForm.jenispasien} onValueChange={(v) => updateAddField("jenispasien", v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="JKN">JKN</SelectItem>
                    <SelectItem value="NON JKN">NON JKN</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Pasien Baru</Label>
                <Select value={String(addForm.pasienbaru)} onValueChange={(v) => updateAddField("pasienbaru", Number(v))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="0">0 - Lama</SelectItem>
                    <SelectItem value="1">1 - Baru</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>No. Kartu BPJS</Label>
                <Input value={addForm.nomorkartu} onChange={(e) => updateAddField("nomorkartu", e.target.value)} placeholder="Opsional NON JKN" />
              </div>
              <div>
                <Label>NIK</Label>
                <Input value={addForm.nik} onChange={(e) => updateAddField("nik", e.target.value)} />
              </div>
              <div>
                <Label>No. HP</Label>
                <Input value={addForm.nohp} onChange={(e) => updateAddField("nohp", e.target.value)} />
              </div>
              <div>
                <Label>No. RM</Label>
                <Input value={addForm.norm} onChange={(e) => updateAddField("norm", e.target.value)} />
              </div>
              <div>
                <Label>Tgl Periksa *</Label>
                <Input type="date" value={addForm.tanggalperiksa} onChange={(e) => updateAddField("tanggalperiksa", e.target.value)} />
              </div>
              <div>
                <Label>Kode Poli *</Label>
                <Input value={addForm.kodepoli} onChange={(e) => updateAddField("kodepoli", e.target.value)} placeholder="ANA" />
              </div>
              <div>
                <Label>Nama Poli</Label>
                <Input value={addForm.namapoli} onChange={(e) => updateAddField("namapoli", e.target.value)} placeholder="Anak" />
              </div>
              <div>
                <Label>Kode Dokter</Label>
                <Input type="number" value={addForm.kodedokter || ""} onChange={(e) => updateAddField("kodedokter", Number(e.target.value) || 0)} />
              </div>
              <div>
                <Label>Nama Dokter</Label>
                <Input value={addForm.namadokter} onChange={(e) => updateAddField("namadokter", e.target.value)} />
              </div>
              <div>
                <Label>Jam Praktek</Label>
                <Input value={addForm.jampraktek} onChange={(e) => updateAddField("jampraktek", e.target.value)} placeholder="08:00-12:00" />
              </div>
              <div>
                <Label>Jenis Kunjungan</Label>
                <Select value={String(addForm.jeniskunjungan)} onValueChange={(v) => updateAddField("jeniskunjungan", Number(v))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">1 - Rujukan FKTP</SelectItem>
                    <SelectItem value="2">2 - Rujukan Internal</SelectItem>
                    <SelectItem value="3">3 - Kontrol</SelectItem>
                    <SelectItem value="4">4 - Rujukan Antar RS</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>No. Referensi</Label>
                <Input value={addForm.nomorreferensi} onChange={(e) => updateAddField("nomorreferensi", e.target.value)} placeholder="Rujukan / SK" />
              </div>
              <div>
                <Label>No. Antrean</Label>
                <Input value={addForm.nomorantrean} onChange={(e) => updateAddField("nomorantrean", e.target.value)} placeholder="A-1" />
              </div>
              <div>
                <Label>Angka Antrean</Label>
                <Input type="number" value={addForm.angkaantrean} onChange={(e) => updateAddField("angkaantrean", Number(e.target.value) || 0)} />
              </div>
              <div>
                <div className="flex items-center justify-between">
                  <Label>Estimasi (ms)</Label>
                  <button type="button" className="text-[10px] underline text-muted-foreground" onClick={() => updateAddField("estimasidilayani", Date.now())}>
                    Sekarang
                  </button>
                </div>
                <Input type="number" value={addForm.estimasidilayani} onChange={(e) => updateAddField("estimasidilayani", Number(e.target.value) || 0)} />
              </div>
              <div>
                <Label>Sisa Kuota JKN</Label>
                <Input type="number" value={addForm.sisakuotajkn} onChange={(e) => updateAddField("sisakuotajkn", Number(e.target.value) || 0)} />
              </div>
              <div>
                <Label>Kuota JKN</Label>
                <Input type="number" value={addForm.kuotajkn} onChange={(e) => updateAddField("kuotajkn", Number(e.target.value) || 0)} />
              </div>
              <div>
                <Label>Sisa Non JKN</Label>
                <Input type="number" value={addForm.sisakuotanonjkn} onChange={(e) => updateAddField("sisakuotanonjkn", Number(e.target.value) || 0)} />
              </div>
              <div>
                <Label>Kuota Non JKN</Label>
                <Input type="number" value={addForm.kuotanonjkn} onChange={(e) => updateAddField("kuotanonjkn", Number(e.target.value) || 0)} />
              </div>
              <div className="col-span-2">
                <Label>Keterangan</Label>
                <Input value={addForm.keterangan} onChange={(e) => updateAddField("keterangan", e.target.value)} />
              </div>
            </div>
            <div className="flex justify-end">
              <Button
                variant="brand"
                size="sm"
                onClick={() => {
                  if (!addForm.kodebooking.trim() || !addForm.kodepoli.trim() || !addForm.tanggalperiksa) {
                    toast({ variant: "destructive", title: "kodebooking, kodepoli, dan tanggalperiksa wajib diisi" });
                    return;
                  }
                  runAntrolAction("antrol-add", () => bpjsApi.addAntreanManual(addForm));
                }}
                className="h-8 text-xs"
                disabled={loadingKey === "antrol-add"}
              >
                {loadingKey === "antrol-add" ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Send className="mr-1.5 h-3.5 w-3.5" />}
                Kirim Antrean
              </Button>
            </div>
          </div>
        }
        result={<FriendlyResult data={results["antrol-add"]} />}
      />
    );
  }

  if (activeTab === "antrol-farmasi-add") {
    return (
      <ToolWorkspace
        form={
          <div className="flex flex-wrap items-end gap-2.5">
            <div className="w-40">
              <Label>Kode Booking *</Label>
              <Input value={farmasiKodeBooking} onChange={(e) => setFarmasiKodeBooking(e.target.value)} placeholder="16032021A001" />
            </div>
            <div className="w-36">
              <Label>Jenis Resep</Label>
              <Select value={farmasiJenisResep} onValueChange={setFarmasiJenisResep}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="non racikan">non racikan</SelectItem>
                  <SelectItem value="racikan">racikan</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="w-28">
              <Label>No. Antrean</Label>
              <Input type="number" value={farmasiNomorAntrean} onChange={(e) => setFarmasiNomorAntrean(e.target.value)} />
            </div>
            <div className="flex-1 min-w-[180px]">
              <Label>Keterangan</Label>
              <Input value={farmasiKeterangan} onChange={(e) => setFarmasiKeterangan(e.target.value)} placeholder="Opsional" />
            </div>
            <Button
              variant="brand"
              size="sm"
              onClick={() => {
                if (!farmasiKodeBooking.trim()) {
                  toast({ variant: "destructive", title: "Kode booking wajib diisi" });
                  return;
                }
                runAntrolAction("antrol-farmasi-add", () =>
                  bpjsApi.addAntreanFarmasi({
                    kodebooking: farmasiKodeBooking.trim(),
                    jenisresep: farmasiJenisResep,
                    nomorantrean: parseInt(farmasiNomorAntrean, 10) || 0,
                    keterangan: farmasiKeterangan.trim(),
                  }),
                );
              }}
              className="h-8 text-xs"
              disabled={loadingKey === "antrol-farmasi-add"}
            >
              {loadingKey === "antrol-farmasi-add" ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Send className="mr-1.5 h-3.5 w-3.5" />}
              Kirim Antrean Farmasi
            </Button>
          </div>
        }
        result={<FriendlyResult data={results["antrol-farmasi-add"]} />}
      />
    );
  }

  if (activeTab === "antrol-update-waktu") {
    return (
      <ToolWorkspace
        form={
          <div className="flex flex-wrap items-end gap-2.5">
            <div className="w-40">
              <Label>Kode Booking *</Label>
              <Input value={taskKodeBooking} onChange={(e) => setTaskKodeBooking(e.target.value)} placeholder="16032021A001" />
            </div>
            <div className="w-56">
              <Label>Task ID</Label>
              <Select value={taskId} onValueChange={setTaskId}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {TASK_ID_OPTIONS.map((t) => (
                    <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="w-44">
              <div className="flex items-center justify-between">
                <Label>Waktu (ms) *</Label>
                <button type="button" className="text-[10px] underline text-muted-foreground" onClick={() => setTaskWaktuMs(String(Date.now()))}>
                  Sekarang
                </button>
              </div>
              <Input type="number" value={taskWaktuMs} onChange={(e) => setTaskWaktuMs(e.target.value)} />
            </div>
            <div className="w-44">
              <Label>Jenis Resep (Farmasi)</Label>
              <Select value={taskJenisResep || "__omit__"} onValueChange={(v) => setTaskJenisResep(v === "__omit__" ? "" : v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__omit__">(Tidak dikirim)</SelectItem>
                  <SelectItem value="Tidak ada">Tidak ada</SelectItem>
                  <SelectItem value="Racikan">Racikan</SelectItem>
                  <SelectItem value="Non racikan">Non racikan</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button
              variant="brand"
              size="sm"
              onClick={() => {
                const parsedTime = Number(taskWaktuMs);
                if (!taskKodeBooking.trim() || !parsedTime) {
                  toast({ variant: "destructive", title: "Kode booking dan waktu (ms) wajib diisi" });
                  return;
                }
                runAntrolAction("antrol-update-waktu", () =>
                  bpjsApi.updateWaktuAntrean({
                    kodebooking: taskKodeBooking.trim(),
                    taskid: Number(taskId),
                    waktu: parsedTime,
                    ...(taskJenisResep ? { jenisresep: taskJenisResep } : {}),
                  }),
                );
              }}
              className="h-8 text-xs"
              disabled={loadingKey === "antrol-update-waktu"}
            >
              {loadingKey === "antrol-update-waktu" ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Clock className="mr-1.5 h-3.5 w-3.5" />}
              Update Waktu Task
            </Button>
          </div>
        }
        result={<FriendlyResult data={results["antrol-update-waktu"]} />}
      />
    );
  }

  if (activeTab === "antrol-get-list-task") {
    return (
      <ToolWorkspace
        form={
          <div className="flex flex-wrap items-end gap-2.5">
            <div className="w-56">
              <Label>Kode Booking *</Label>
              <Input value={listTaskKodeBooking} onChange={(e) => setListTaskKodeBooking(e.target.value)} placeholder="Y03-20#1617068533" />
            </div>
            <Button
              variant="brand"
              size="sm"
              onClick={() => {
                if (!listTaskKodeBooking.trim()) {
                  toast({ variant: "destructive", title: "Kode booking wajib diisi" });
                  return;
                }
                runAntrolAction("antrol-get-list-task", () => bpjsApi.getListTask(listTaskKodeBooking.trim()));
              }}
              className="h-8 text-xs"
              disabled={loadingKey === "antrol-get-list-task"}
            >
              {loadingKey === "antrol-get-list-task" ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Search className="mr-1.5 h-3.5 w-3.5" />}
              Cek List Task
            </Button>
          </div>
        }
        resultMeta={countBadge("antrol-get-list-task")}
        result={<FriendlyResult data={results["antrol-get-list-task"]} />}
      />
    );
  }

  if (activeTab === "antrol-batal") {
    return (
      <ToolWorkspace
        form={
          <div className="flex flex-wrap items-end gap-2.5">
            <div className="w-44">
              <Label>Kode Booking *</Label>
              <Input value={batalKodeBooking} onChange={(e) => setBatalKodeBooking(e.target.value)} placeholder="16032021A001" />
            </div>
            <div className="flex-1 min-w-[220px]">
              <Label>Keterangan Pembatalan *</Label>
              <Input value={batalKeterangan} onChange={(e) => setBatalKeterangan(e.target.value)} placeholder="Alasan pembatalan antrean" />
            </div>
            <Button
              size="sm"
              variant="destructive"
              onClick={() => {
                if (!batalKodeBooking.trim() || !batalKeterangan.trim()) {
                  toast({ variant: "destructive", title: "Kode booking dan keterangan wajib diisi" });
                  return;
                }
                runAntrolAction("antrol-batal", () => bpjsApi.batalAntrean(batalKodeBooking.trim(), batalKeterangan.trim()));
              }}
              className="h-8 text-xs"
              disabled={loadingKey === "antrol-batal"}
            >
              {loadingKey === "antrol-batal" ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <X className="mr-1.5 h-3.5 w-3.5" />}
              Batalkan Antrean
            </Button>
          </div>
        }
        result={<FriendlyResult data={results["antrol-batal"]} />}
      />
    );
  }

  if (activeTab === "antrol-dashboard-tanggal") {
    return (
      <ToolWorkspace
        form={
          <div className="flex flex-wrap items-end gap-2.5">
            <div className="w-40">
              <Label>Tanggal</Label>
              <Input type="date" value={dashTgl} onChange={(e) => setDashTgl(e.target.value)} />
            </div>
            <div className="w-44">
              <Label>Sumber Waktu</Label>
              <Select value={dashTglWaktu} onValueChange={(v) => setDashTglWaktu(v as "rs" | "server")}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="rs">rs (Waktu RS)</SelectItem>
                  <SelectItem value="server">server (Waktu BPJS)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button
              variant="brand"
              size="sm"
              onClick={() => runAntrolAction("antrol-dashboard-tanggal", () => bpjsApi.getDashboardTanggal(dashTgl, dashTglWaktu))}
              className="h-8 text-xs"
              disabled={loadingKey === "antrol-dashboard-tanggal"}
            >
              {loadingKey === "antrol-dashboard-tanggal" ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Search className="mr-1.5 h-3.5 w-3.5" />}
              Ambil Dashboard
            </Button>
          </div>
        }
        resultMeta={countBadge("antrol-dashboard-tanggal")}
        result={<FriendlyResult data={results["antrol-dashboard-tanggal"]} />}
      />
    );
  }

  if (activeTab === "antrol-dashboard-bulan") {
    return (
      <ToolWorkspace
        form={
          <div className="flex flex-wrap items-end gap-2.5">
            <div className="w-24">
              <Label>Bulan</Label>
              <Select value={dashBulan} onValueChange={setDashBulan}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Array.from({ length: 12 }).map((_, i) => {
                    const val = String(i + 1).padStart(2, "0");
                    return <SelectItem key={val} value={val}>{val}</SelectItem>;
                  })}
                </SelectContent>
              </Select>
            </div>
            <div className="w-24">
              <Label>Tahun</Label>
              <Input type="number" value={dashTahun} onChange={(e) => setDashTahun(e.target.value)} />
            </div>
            <div className="w-44">
              <Label>Sumber Waktu</Label>
              <Select value={dashBulanWaktu} onValueChange={(v) => setDashBulanWaktu(v as "rs" | "server")}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="rs">rs (Waktu RS)</SelectItem>
                  <SelectItem value="server">server (Waktu BPJS)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button
              variant="brand"
              size="sm"
              onClick={() => runAntrolAction("antrol-dashboard-bulan", () => bpjsApi.getDashboardBulan(dashBulan, dashTahun, dashBulanWaktu))}
              className="h-8 text-xs"
              disabled={loadingKey === "antrol-dashboard-bulan"}
            >
              {loadingKey === "antrol-dashboard-bulan" ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Search className="mr-1.5 h-3.5 w-3.5" />}
              Ambil Dashboard
            </Button>
          </div>
        }
        resultMeta={countBadge("antrol-dashboard-bulan")}
        result={<FriendlyResult data={results["antrol-dashboard-bulan"]} />}
      />
    );
  }

  if (activeTab === "antrol-kodebooking") {
    return (
      <ToolWorkspace
        form={
          <div className="flex flex-wrap items-end gap-2.5">
            <div className="w-56">
              <Label>Kode Booking *</Label>
              <Input value={lookupKodeBooking} onChange={(e) => setLookupKodeBooking(e.target.value)} placeholder="ABC0000001" />
            </div>
            <Button
              variant="brand"
              size="sm"
              onClick={() => {
                if (!lookupKodeBooking.trim()) {
                  toast({ variant: "destructive", title: "Kode booking wajib diisi" });
                  return;
                }
                runAntrolAction("antrol-kodebooking", () => bpjsApi.getPendaftaranByKodeBooking(lookupKodeBooking.trim()));
              }}
              className="h-8 text-xs"
              disabled={loadingKey === "antrol-kodebooking"}
            >
              {loadingKey === "antrol-kodebooking" ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Search className="mr-1.5 h-3.5 w-3.5" />}
              Cari Kode Booking
            </Button>
          </div>
        }
        resultMeta={countBadge("antrol-kodebooking")}
        result={<FriendlyResult data={results["antrol-kodebooking"]} />}
      />
    );
  }

  if (activeTab === "antrol-belum-dilayani") {
    return (
      <ToolWorkspace
        form={
          <Button
            variant="brand"
            size="sm"
            onClick={() => runAntrolAction("antrol-belum-dilayani", () => bpjsApi.getPendaftaranAktif(), "Antrean aktif berhasil dimuat")}
            className="h-8 text-xs"
            disabled={loadingKey === "antrol-belum-dilayani"}
          >
            {loadingKey === "antrol-belum-dilayani" ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Search className="mr-1.5 h-3.5 w-3.5" />}
            Ambil Antrean Belum Dilayani
          </Button>
        }
        resultMeta={countBadge("antrol-belum-dilayani")}
        result={<FriendlyResult data={results["antrol-belum-dilayani"]} />}
      />
    );
  }

  return null;
}
