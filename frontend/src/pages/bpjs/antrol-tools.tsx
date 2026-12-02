import { useState } from "react";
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
        eyebrow="Antrol"
        title="Referensi Poli"
        description="Ambil seluruh data poli dan subspesialis dari BPJS Antrian Online (GET /ref/poli)."
        formTitle="Aksi"
        formDescription="Klik tombol untuk mengambil daftar poli terbaru dari BPJS."
        form={
          <Button
            onClick={() => runAntrolAction("antrol-ref-poli", () => bpjsApi.getReferensiPoli(), "Data referensi poli berhasil dimuat")}
            className="w-full"
            disabled={loadingKey === "antrol-ref-poli"}
          >
            {loadingKey === "antrol-ref-poli" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Search className="mr-2 h-4 w-4" />}
            Ambil Referensi Poli
          </Button>
        }
        resultTitle="Daftar Referensi Poli"
        resultDescription="Seluruh kode poli & subspesialis BPJS."
        resultMeta={countBadge("antrol-ref-poli")}
        result={<FriendlyResult data={results["antrol-ref-poli"]} />}
      />
    );
  }

  if (activeTab === "antrol-ref-dokter") {
    return (
      <ToolWorkspace
        eyebrow="Antrol"
        title="Referensi Dokter"
        description="Ambil seluruh data dokter yang terdaftar di BPJS Antrian Online (GET /ref/dokter)."
        formTitle="Aksi"
        formDescription="Klik tombol untuk mengambil daftar dokter dari BPJS."
        form={
          <Button
            onClick={() => runAntrolAction("antrol-ref-dokter", () => bpjsApi.getReferensiDokter(), "Data referensi dokter berhasil dimuat")}
            className="w-full"
            disabled={loadingKey === "antrol-ref-dokter"}
          >
            {loadingKey === "antrol-ref-dokter" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Search className="mr-2 h-4 w-4" />}
            Ambil Referensi Dokter
          </Button>
        }
        resultTitle="Daftar Referensi Dokter"
        resultDescription="Kode dokter dan nama dokter dari BPJS."
        resultMeta={countBadge("antrol-ref-dokter")}
        result={<FriendlyResult data={results["antrol-ref-dokter"]} />}
      />
    );
  }

  if (activeTab === "antrol-jadwal-dokter") {
    return (
      <ToolWorkspace
        eyebrow="Antrol"
        title="Referensi Jadwal Dokter"
        description="Ambil jadwal dokter per poli dan tanggal (GET /jadwaldokter/kodepoli/{kodepoli}/tanggal/{tanggal})."
        formTitle="Parameter"
        formDescription="Masukkan kode poli BPJS dan tanggal layanan."
        form={
          <div className="space-y-3">
            <div>
              <Label>Kode Poli BPJS</Label>
              <Input value={jadwalKodePoli} onChange={(e) => setJadwalKodePoli(e.target.value)} placeholder="Contoh: ANA" />
            </div>
            <div>
              <Label>Tanggal</Label>
              <Input type="date" value={jadwalTanggal} onChange={(e) => setJadwalTanggal(e.target.value)} />
            </div>
            <Button
              onClick={() => {
                if (!jadwalKodePoli.trim()) {
                  toast({ variant: "destructive", title: "Kode poli wajib diisi" });
                  return;
                }
                runAntrolAction("antrol-jadwal-dokter", () => bpjsApi.getJadwalDokter(jadwalKodePoli.trim(), jadwalTanggal));
              }}
              className="w-full"
              disabled={loadingKey === "antrol-jadwal-dokter"}
            >
              {loadingKey === "antrol-jadwal-dokter" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Search className="mr-2 h-4 w-4" />}
              Cek Jadwal Dokter
            </Button>
          </div>
        }
        resultTitle="Jadwal Dokter"
        resultDescription="Daftar jadwal praktik dokter dari BPJS."
        resultMeta={countBadge("antrol-jadwal-dokter")}
        result={<FriendlyResult data={results["antrol-jadwal-dokter"]} />}
      />
    );
  }

  if (activeTab === "antrol-update-jadwal") {
    return (
      <ToolWorkspace
        eyebrow="Antrol"
        title="Update Jadwal Dokter"
        description="Kirim perubahan jadwal praktik dokter ke BPJS (POST /jadwaldokter/updatejadwaldokter)."
        formTitle="Payload Jadwal"
        formDescription="Isi kode poli, subspesialis, kode dokter, dan daftar jam praktik."
        form={
          <div className="space-y-3">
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
            <div className="space-y-2 border-t pt-2">
              <div className="flex items-center justify-between">
                <Label>Jadwal ({updJadwalItems.length})</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() => setUpdJadwalItems((prev) => [...prev, { hari: "1", buka: "08:00", tutup: "12:00" }])}
                >
                  <Plus className="mr-1 h-3 w-3" />
                  Tambah
                </Button>
              </div>
              {updJadwalItems.map((item, idx) => (
                <div key={idx} className="space-y-2 rounded-md border p-2">
                  <div className="flex items-center justify-between gap-2">
                    <Select
                      value={item.hari}
                      onValueChange={(v) => setUpdJadwalItems((prev) => prev.map((it, i) => (i === idx ? { ...it, hari: v } : it)))}
                    >
                      <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {HARI_OPTIONS.map((h) => (
                          <SelectItem key={h.value} value={h.value}>{h.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {updJadwalItems.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive"
                        onClick={() => setUpdJadwalItems((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <Label className="text-[11px]">Buka</Label>
                      <Input
                        value={item.buka}
                        onChange={(e) => setUpdJadwalItems((prev) => prev.map((it, i) => (i === idx ? { ...it, buka: e.target.value } : it)))}
                        placeholder="08:00"
                        className="h-8 text-xs"
                      />
                    </div>
                    <div>
                      <Label className="text-[11px]">Tutup</Label>
                      <Input
                        value={item.tutup}
                        onChange={(e) => setUpdJadwalItems((prev) => prev.map((it, i) => (i === idx ? { ...it, tutup: e.target.value } : it)))}
                        placeholder="12:00"
                        className="h-8 text-xs"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <Button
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
              className="w-full"
              disabled={loadingKey === "antrol-update-jadwal"}
            >
              {loadingKey === "antrol-update-jadwal" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
              Update Jadwal Dokter
            </Button>
          </div>
        }
        resultTitle="Hasil Update Jadwal"
        resultDescription="Status respons dari server BPJS Antrol."
        result={<FriendlyResult data={results["antrol-update-jadwal"]} />}
      />
    );
  }

  if (activeTab === "antrol-add") {
    return (
      <ToolWorkspace
        eyebrow="Antrol"
        title="Tambah Antrean"
        description="Kirim registrasi antrean manual langsung ke BPJS (POST /antrean/add)."
        formTitle="Payload Antrean"
        formDescription="Lengkapi seluruh parameter antrean sesuai spesifikasi BPJS."
        form={
          <div className="space-y-2.5 max-h-[65vh] overflow-y-auto pr-1">
            <div>
              <Label>Kode Booking *</Label>
              <Input value={addForm.kodebooking} onChange={(e) => updateAddField("kodebooking", e.target.value)} placeholder="16032021A001" />
            </div>
            <div className="grid grid-cols-2 gap-2">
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
                    <SelectItem value="0">0 - Tidak (Lama)</SelectItem>
                    <SelectItem value="1">1 - Ya (Baru)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <Label>No. Kartu BPJS</Label>
              <Input value={addForm.nomorkartu} onChange={(e) => updateAddField("nomorkartu", e.target.value)} placeholder="Kosongkan jika NON JKN" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label>NIK</Label>
                <Input value={addForm.nik} onChange={(e) => updateAddField("nik", e.target.value)} />
              </div>
              <div>
                <Label>No. HP</Label>
                <Input value={addForm.nohp} onChange={(e) => updateAddField("nohp", e.target.value)} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label>No. RM</Label>
                <Input value={addForm.norm} onChange={(e) => updateAddField("norm", e.target.value)} />
              </div>
              <div>
                <Label>Tgl Periksa *</Label>
                <Input type="date" value={addForm.tanggalperiksa} onChange={(e) => updateAddField("tanggalperiksa", e.target.value)} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label>Kode Poli *</Label>
                <Input value={addForm.kodepoli} onChange={(e) => updateAddField("kodepoli", e.target.value)} placeholder="ANA" />
              </div>
              <div>
                <Label>Nama Poli</Label>
                <Input value={addForm.namapoli} onChange={(e) => updateAddField("namapoli", e.target.value)} placeholder="Anak" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label>Kode Dokter</Label>
                <Input type="number" value={addForm.kodedokter || ""} onChange={(e) => updateAddField("kodedokter", Number(e.target.value) || 0)} />
              </div>
              <div>
                <Label>Nama Dokter</Label>
                <Input value={addForm.namadokter} onChange={(e) => updateAddField("namadokter", e.target.value)} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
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
            </div>
            <div>
              <Label>No. Referensi (Rujukan / SK)</Label>
              <Input value={addForm.nomorreferensi} onChange={(e) => updateAddField("nomorreferensi", e.target.value)} placeholder="Kosongkan jika NON JKN" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label>Nomor Antrean</Label>
                <Input value={addForm.nomorantrean} onChange={(e) => updateAddField("nomorantrean", e.target.value)} placeholder="A-1" />
              </div>
              <div>
                <Label>Angka Antrean</Label>
                <Input type="number" value={addForm.angkaantrean} onChange={(e) => updateAddField("angkaantrean", Number(e.target.value) || 0)} />
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between">
                <Label>Estimasi Dilayani (ms)</Label>
                <Button type="button" variant="link" className="h-auto p-0 text-[11px]" onClick={() => updateAddField("estimasidilayani", Date.now())}>
                  Waktu Sekarang
                </Button>
              </div>
              <Input type="number" value={addForm.estimasidilayani} onChange={(e) => updateAddField("estimasidilayani", Number(e.target.value) || 0)} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label>Sisa Kuota JKN</Label>
                <Input type="number" value={addForm.sisakuotajkn} onChange={(e) => updateAddField("sisakuotajkn", Number(e.target.value) || 0)} />
              </div>
              <div>
                <Label>Kuota JKN</Label>
                <Input type="number" value={addForm.kuotajkn} onChange={(e) => updateAddField("kuotajkn", Number(e.target.value) || 0)} />
              </div>
              <div>
                <Label>Sisa Kuota Non JKN</Label>
                <Input type="number" value={addForm.sisakuotanonjkn} onChange={(e) => updateAddField("sisakuotanonjkn", Number(e.target.value) || 0)} />
              </div>
              <div>
                <Label>Kuota Non JKN</Label>
                <Input type="number" value={addForm.kuotanonjkn} onChange={(e) => updateAddField("kuotanonjkn", Number(e.target.value) || 0)} />
              </div>
            </div>
            <div>
              <Label>Keterangan</Label>
              <Textarea rows={2} value={addForm.keterangan} onChange={(e) => updateAddField("keterangan", e.target.value)} />
            </div>
            <Button
              onClick={() => {
                if (!addForm.kodebooking.trim() || !addForm.kodepoli.trim() || !addForm.tanggalperiksa) {
                  toast({ variant: "destructive", title: "kodebooking, kodepoli, dan tanggalperiksa wajib diisi" });
                  return;
                }
                runAntrolAction("antrol-add", () => bpjsApi.addAntreanManual(addForm));
              }}
              className="w-full"
              disabled={loadingKey === "antrol-add"}
            >
              {loadingKey === "antrol-add" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
              Kirim Antrean
            </Button>
          </div>
        }
        resultTitle="Hasil Tambah Antrean"
        resultDescription="Respons dari endpoint POST /antrean/add."
        result={<FriendlyResult data={results["antrol-add"]} />}
      />
    );
  }

  if (activeTab === "antrol-farmasi-add") {
    return (
      <ToolWorkspace
        eyebrow="Antrol"
        title="Tambah Antrean Farmasi"
        description="Kirim antrean farmasi ke BPJS berdasarkan kode booking (POST /antrean/farmasi/add)."
        formTitle="Parameter"
        formDescription="Masukkan kode booking, jenis resep, dan nomor antrean farmasi."
        form={
          <div className="space-y-3">
            <div>
              <Label>Kode Booking *</Label>
              <Input value={farmasiKodeBooking} onChange={(e) => setFarmasiKodeBooking(e.target.value)} placeholder="16032021A001" />
            </div>
            <div>
              <Label>Jenis Resep</Label>
              <Select value={farmasiJenisResep} onValueChange={setFarmasiJenisResep}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="non racikan">non racikan</SelectItem>
                  <SelectItem value="racikan">racikan</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Nomor Antrean</Label>
              <Input type="number" value={farmasiNomorAntrean} onChange={(e) => setFarmasiNomorAntrean(e.target.value)} />
            </div>
            <div>
              <Label>Keterangan</Label>
              <Textarea rows={2} value={farmasiKeterangan} onChange={(e) => setFarmasiKeterangan(e.target.value)} placeholder="Opsional" />
            </div>
            <Button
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
              className="w-full"
              disabled={loadingKey === "antrol-farmasi-add"}
            >
              {loadingKey === "antrol-farmasi-add" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
              Kirim Antrean Farmasi
            </Button>
          </div>
        }
        resultTitle="Hasil Tambah Antrean Farmasi"
        resultDescription="Respons dari endpoint POST /antrean/farmasi/add."
        result={<FriendlyResult data={results["antrol-farmasi-add"]} />}
      />
    );
  }

  if (activeTab === "antrol-update-waktu") {
    return (
      <ToolWorkspace
        eyebrow="Antrol"
        title="Update Waktu Antrean / Task ID"
        description="Kirim pembaruan Task ID antrean ke BPJS (POST /antrean/updatewaktu)."
        formTitle="Parameter"
        formDescription="Task ID pasien baru: 1-2-3-4-5-(6-7). Pasien lama: 3-4-5-(6-7)."
        form={
          <div className="space-y-3">
            <div>
              <Label>Kode Booking *</Label>
              <Input value={taskKodeBooking} onChange={(e) => setTaskKodeBooking(e.target.value)} placeholder="16032021A001" />
            </div>
            <div>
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
            <div>
              <div className="flex items-center justify-between">
                <Label>Waktu (Epoch Milliseconds) *</Label>
                <Button type="button" variant="link" className="h-auto p-0 text-[11px]" onClick={() => setTaskWaktuMs(String(Date.now()))}>
                  Sekarang
                </Button>
              </div>
              <Input type="number" value={taskWaktuMs} onChange={(e) => setTaskWaktuMs(e.target.value)} />
              <p className="mt-1 text-[11px] text-muted-foreground">
                {Number(taskWaktuMs) > 0 ? new Date(Number(taskWaktuMs)).toLocaleString("id-ID") : "-"}
              </p>
            </div>
            <div>
              <Label>Jenis Resep (Khusus Antrean Farmasi)</Label>
              <Select value={taskJenisResep || "__omit__"} onValueChange={(v) => setTaskJenisResep(v === "__omit__" ? "" : v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__omit__">(Jangan kirim kolom jenisresep)</SelectItem>
                  <SelectItem value="Tidak ada">Tidak ada</SelectItem>
                  <SelectItem value="Racikan">Racikan</SelectItem>
                  <SelectItem value="Non racikan">Non racikan</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button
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
              className="w-full"
              disabled={loadingKey === "antrol-update-waktu"}
            >
              {loadingKey === "antrol-update-waktu" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Clock className="mr-2 h-4 w-4" />}
              Update Waktu Task
            </Button>
          </div>
        }
        resultTitle="Hasil Update Waktu"
        resultDescription="Respons dari endpoint POST /antrean/updatewaktu."
        result={<FriendlyResult data={results["antrol-update-waktu"]} />}
      />
    );
  }

  if (activeTab === "antrol-get-list-task") {
    return (
      <ToolWorkspace
        eyebrow="Antrol"
        title="Ambil List Waktu / Task ID"
        description="Cek riwayat waktu task berdasarkan kode booking (POST /antrean/getlisttask)."
        formTitle="Parameter"
        formDescription="Masukkan kode booking antrean."
        form={
          <div className="space-y-3">
            <div>
              <Label>Kode Booking *</Label>
              <Input value={listTaskKodeBooking} onChange={(e) => setListTaskKodeBooking(e.target.value)} placeholder="Y03-20#1617068533" />
            </div>
            <Button
              onClick={() => {
                if (!listTaskKodeBooking.trim()) {
                  toast({ variant: "destructive", title: "Kode booking wajib diisi" });
                  return;
                }
                runAntrolAction("antrol-get-list-task", () => bpjsApi.getListTask(listTaskKodeBooking.trim()));
              }}
              className="w-full"
              disabled={loadingKey === "antrol-get-list-task"}
            >
              {loadingKey === "antrol-get-list-task" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Search className="mr-2 h-4 w-4" />}
              Cek List Task
            </Button>
          </div>
        }
        resultTitle="Daftar Task ID"
        resultDescription="Riwayat waktu RS dan waktu server BPJS untuk kode booking."
        resultMeta={countBadge("antrol-get-list-task")}
        result={<FriendlyResult data={results["antrol-get-list-task"]} />}
      />
    );
  }

  if (activeTab === "antrol-batal") {
    return (
      <ToolWorkspace
        eyebrow="Antrol"
        title="Batal Antrean"
        description="Batalkan antrean pasien di BPJS berdasarkan kode booking (POST /antrean/batal)."
        formTitle="Parameter"
        formDescription="Masukkan kode booking dan alasan pembatalan."
        form={
          <div className="space-y-3">
            <div>
              <Label>Kode Booking *</Label>
              <Input value={batalKodeBooking} onChange={(e) => setBatalKodeBooking(e.target.value)} placeholder="16032021A001" />
            </div>
            <div>
              <Label>Keterangan Pembatalan *</Label>
              <Textarea rows={3} value={batalKeterangan} onChange={(e) => setBatalKeterangan(e.target.value)} placeholder="Terjadi perubahan jadwal dokter, silahkan daftar kembali" />
            </div>
            <Button
              variant="destructive"
              onClick={() => {
                if (!batalKodeBooking.trim() || !batalKeterangan.trim()) {
                  toast({ variant: "destructive", title: "Kode booking dan keterangan wajib diisi" });
                  return;
                }
                runAntrolAction("antrol-batal", () => bpjsApi.batalAntrean(batalKodeBooking.trim(), batalKeterangan.trim()));
              }}
              className="w-full"
              disabled={loadingKey === "antrol-batal"}
            >
              {loadingKey === "antrol-batal" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <X className="mr-2 h-4 w-4" />}
              Batalkan Antrean
            </Button>
          </div>
        }
        resultTitle="Hasil Pembatalan"
        resultDescription="Respons dari endpoint POST /antrean/batal."
        result={<FriendlyResult data={results["antrol-batal"]} />}
      />
    );
  }

  if (activeTab === "antrol-dashboard-tanggal") {
    return (
      <ToolWorkspace
        eyebrow="Antrol"
        title="Dashboard Per Tanggal"
        description="Ambil metrik waktu tunggu layanan per poli berdasarkan tanggal (GET /dashboard/waktutunggu/tanggal/{tanggal}/waktu/{rs|server})."
        formTitle="Parameter"
        formDescription="Pilih tanggal dan sumber waktu (rs atau server)."
        form={
          <div className="space-y-3">
            <div>
              <Label>Tanggal</Label>
              <Input type="date" value={dashTgl} onChange={(e) => setDashTgl(e.target.value)} />
            </div>
            <div>
              <Label>Sumber Waktu</Label>
              <Select value={dashTglWaktu} onValueChange={(v) => setDashTglWaktu(v as "rs" | "server")}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="rs">rs (Waktu dikirim RS)</SelectItem>
                  <SelectItem value="server">server (Waktu server BPJS)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button
              onClick={() => runAntrolAction("antrol-dashboard-tanggal", () => bpjsApi.getDashboardTanggal(dashTgl, dashTglWaktu))}
              className="w-full"
              disabled={loadingKey === "antrol-dashboard-tanggal"}
            >
              {loadingKey === "antrol-dashboard-tanggal" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Search className="mr-2 h-4 w-4" />}
              Ambil Dashboard Tanggal
            </Button>
          </div>
        }
        resultTitle="Dashboard Waktu Tunggu Harian"
        resultDescription="Rekap waktu task 1-6 dan rata-ratanya dalam detik per poli."
        resultMeta={countBadge("antrol-dashboard-tanggal")}
        result={<FriendlyResult data={results["antrol-dashboard-tanggal"]} />}
      />
    );
  }

  if (activeTab === "antrol-dashboard-bulan") {
    return (
      <ToolWorkspace
        eyebrow="Antrol"
        title="Dashboard Per Bulan"
        description="Ambil metrik waktu tunggu layanan bulanan (GET /dashboard/waktutunggu/bulan/{bulan}/tahun/{tahun}/waktu/{rs|server})."
        formTitle="Parameter"
        formDescription="Pilih bulan (01-12), tahun, dan sumber waktu."
        form={
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <div>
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
              <div>
                <Label>Tahun</Label>
                <Input type="number" value={dashTahun} onChange={(e) => setDashTahun(e.target.value)} />
              </div>
            </div>
            <div>
              <Label>Sumber Waktu</Label>
              <Select value={dashBulanWaktu} onValueChange={(v) => setDashBulanWaktu(v as "rs" | "server")}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="rs">rs (Waktu dikirim RS)</SelectItem>
                  <SelectItem value="server">server (Waktu server BPJS)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button
              onClick={() => runAntrolAction("antrol-dashboard-bulan", () => bpjsApi.getDashboardBulan(dashBulan, dashTahun, dashBulanWaktu))}
              className="w-full"
              disabled={loadingKey === "antrol-dashboard-bulan"}
            >
              {loadingKey === "antrol-dashboard-bulan" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Search className="mr-2 h-4 w-4" />}
              Ambil Dashboard Bulanan
            </Button>
          </div>
        }
        resultTitle="Dashboard Waktu Tunggu Bulanan"
        resultDescription="Rekap waktu task 1-6 per poli dalam satu bulan."
        resultMeta={countBadge("antrol-dashboard-bulan")}
        result={<FriendlyResult data={results["antrol-dashboard-bulan"]} />}
      />
    );
  }

  if (activeTab === "antrol-kodebooking") {
    return (
      <ToolWorkspace
        eyebrow="Antrol"
        title="Antrean Per Kode Booking"
        description="Cari pendaftaran antrean spesifik berdasarkan kode booking (GET /antrean/pendaftaran/kodebooking/{kodebooking})."
        formTitle="Parameter"
        formDescription="Masukkan kode booking antrean."
        form={
          <div className="space-y-3">
            <div>
              <Label>Kode Booking *</Label>
              <Input value={lookupKodeBooking} onChange={(e) => setLookupKodeBooking(e.target.value)} placeholder="ABC0000001" />
            </div>
            <Button
              onClick={() => {
                if (!lookupKodeBooking.trim()) {
                  toast({ variant: "destructive", title: "Kode booking wajib diisi" });
                  return;
                }
                runAntrolAction("antrol-kodebooking", () => bpjsApi.getPendaftaranByKodeBooking(lookupKodeBooking.trim()));
              }}
              className="w-full"
              disabled={loadingKey === "antrol-kodebooking"}
            >
              {loadingKey === "antrol-kodebooking" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Search className="mr-2 h-4 w-4" />}
              Cari Kode Booking
            </Button>
          </div>
        }
        resultTitle="Detail Pendaftaran Antrean"
        resultDescription="Data pendaftaran antrean dari BPJS Antrol."
        resultMeta={countBadge("antrol-kodebooking")}
        result={<FriendlyResult data={results["antrol-kodebooking"]} />}
      />
    );
  }

  if (activeTab === "antrol-belum-dilayani") {
    return (
      <ToolWorkspace
        eyebrow="Antrol"
        title="Antrean Belum Dilayani"
        description="Ambil daftar antrean aktif yang belum selesai dilayani dari BPJS (GET /antrean/pendaftaran/aktif)."
        formTitle="Aksi"
        formDescription="Klik tombol di bawah untuk mengambil daftar antrean aktif."
        form={
          <Button
            onClick={() => runAntrolAction("antrol-belum-dilayani", () => bpjsApi.getPendaftaranAktif(), "Antrean aktif berhasil dimuat")}
            className="w-full"
            disabled={loadingKey === "antrol-belum-dilayani"}
          >
            {loadingKey === "antrol-belum-dilayani" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Search className="mr-2 h-4 w-4" />}
            Ambil Antrean Belum Dilayani
          </Button>
        }
        resultTitle="Daftar Antrean Aktif"
        resultDescription="Antrean yang statusnya masih aktif / belum selesai dilayani."
        resultMeta={countBadge("antrol-belum-dilayani")}
        result={<FriendlyResult data={results["antrol-belum-dilayani"]} />}
      />
    );
  }

  return null;
}
