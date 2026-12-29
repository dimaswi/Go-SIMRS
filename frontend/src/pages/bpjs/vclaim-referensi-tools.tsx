import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { DataTable } from "@/components/ui/data-table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import {
  Check,
  ChevronRight,
  Copy,
  Loader2,
  RefreshCw,
  Search,
} from "lucide-react";
import {
  vclaimApi,
  type VClaimRefDiagnosa,
  type VClaimRefDokter,
  type VClaimRefFaskes,
  type VClaimRefKabupaten,
  type VClaimRefKecamatan,
  type VClaimRefPoli,
  type VClaimRefPropinsi,
  type VClaimRujukanSpesialistik,
} from "@/lib/api/vclaim";
import { cn } from "@/lib/utils";
import { EmptyResult, ToolWorkspace } from "./shared-page-chrome";

function CopyCodeCell({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard API may be unavailable in non-secure contexts
    }
  };

  return (
    <div className="flex items-center gap-1">
      <span className="font-mono text-xs font-medium">{code || "-"}</span>
      {code ? (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-5 w-5 text-muted-foreground hover:text-foreground"
          onClick={handleCopy}
          title={`Salin kode ${code}`}
        >
          {copied ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
        </Button>
      ) : null}
    </div>
  );
}

export function VClaimReferensiToolsPanels({ activeTab }: { activeTab: string }) {
  const { toast } = useToast();
  const [loadingKey, setLoadingKey] = useState<string | null>(null);

  // 1. Referensi Poli
  const [poliKeyword, setPoliKeyword] = useState("umum");
  const [poliData, setPoliData] = useState<VClaimRefPoli[]>([]);
  const [poliSearched, setPoliSearched] = useState(false);

  // 2. Referensi Diagnosa
  const [diagnosaKeyword, setDiagnosaKeyword] = useState("");
  const [diagnosaData, setDiagnosaData] = useState<VClaimRefDiagnosa[]>([]);
  const [diagnosaSearched, setDiagnosaSearched] = useState(false);

  // 3. Referensi Faskes
  const [faskesKeyword, setFaskesKeyword] = useState("");
  const [faskesJenis, setFaskesJenis] = useState("1");
  const [faskesData, setFaskesData] = useState<VClaimRefFaskes[]>([]);
  const [faskesSearched, setFaskesSearched] = useState(false);

  // 4. Referensi Dokter DPJP
  const [dokterJnsPelayanan, setDokterJnsPelayanan] = useState("2");
  const [dokterTglPelayanan, setDokterTglPelayanan] = useState(() => new Date().toISOString().slice(0, 10));
  const [dokterSpesialis, setDokterSpesialis] = useState("");
  const [dokterData, setDokterData] = useState<VClaimRefDokter[]>([]);
  const [dokterSearched, setDokterSearched] = useState(false);

  // 5. Referensi Poli / Spesialistik Faskes Rujukan
  const [spesPpkRujukan, setSpesPpkRujukan] = useState("");
  const [spesTglRujukan, setSpesTglRujukan] = useState(() => new Date().toISOString().slice(0, 10));
  const [spesKeyword, setSpesKeyword] = useState("");
  const [spesData, setSpesData] = useState<VClaimRujukanSpesialistik[]>([]);
  const [spesSearched, setSpesSearched] = useState(false);

  // 6-8. Referensi Wilayah (Propinsi -> Kabupaten -> Kecamatan)
  const [propinsiData, setPropinsiData] = useState<VClaimRefPropinsi[]>([]);
  const [propinsiSearched, setPropinsiSearched] = useState(false);
  const [propinsiFilter, setPropinsiFilter] = useState("");
  const [selectedPropinsi, setSelectedPropinsi] = useState<VClaimRefPropinsi | null>(null);

  const [kdPropinsiInput, setKdPropinsiInput] = useState("");
  const [kabupatenData, setKabupatenData] = useState<VClaimRefKabupaten[]>([]);
  const [kabupatenSearched, setKabupatenSearched] = useState(false);
  const [kabupatenFilter, setKabupatenFilter] = useState("");
  const [selectedKabupaten, setSelectedKabupaten] = useState<VClaimRefKabupaten | null>(null);

  const [kdKabupatenInput, setKdKabupatenInput] = useState("");
  const [kecamatanData, setKecamatanData] = useState<VClaimRefKecamatan[]>([]);
  const [kecamatanSearched, setKecamatanSearched] = useState(false);
  const [kecamatanFilter, setKecamatanFilter] = useState("");

  // 9. Referensi Tambahan LPK, PRB & Sarana
  const [extraRefType, setExtraRefType] = useState("procedure");
  const [extraRefKeyword, setExtraRefKeyword] = useState("");
  const [extraRefData, setExtraRefData] = useState<Array<{ kode: string; nama: string }>>([]);
  const [extraRefSearched, setExtraRefSearched] = useState(false);

  const extraRefConfig: Record<
    string,
    { label: string; needsInput: boolean; placeholder?: string; emptyHint: string }
  > = {
    procedure: {
      label: "Procedure / Tindakan (ICD-9-CM)",
      needsInput: true,
      placeholder: "Contoh: 21.05 atau appendectomy",
      emptyHint: "Masukkan kode atau nama tindakan lalu tekan Muat Referensi.",
    },
    dokter: {
      label: "Dokter LPK (Sesuai ConsID)",
      needsInput: true,
      placeholder: "Contoh: budi",
      emptyHint: "Masukkan nama dokter lalu tekan Muat Referensi.",
    },
    "obat-prb": {
      label: "Obat Generik Program PRB",
      needsInput: true,
      placeholder: "Contoh: insulin atau metformin",
      emptyHint: "Masukkan nama obat generik PRB lalu tekan Muat Referensi.",
    },
    sarana: {
      label: "Sarana Faskes Rujukan",
      needsInput: true,
      placeholder: "Masukkan Kode PPK Rujukan (mis: 1311R001)",
      emptyHint: "Masukkan Kode PPK Rujukan lalu tekan Muat Referensi.",
    },
    "diagnosa-prb": {
      label: "Diagnosa Program PRB",
      needsInput: false,
      emptyHint: "Klik Muat Referensi untuk menampilkan daftar diagnosa PRB.",
    },
    "kelas-rawat": {
      label: "Kelas Rawat (LPK)",
      needsInput: false,
      emptyHint: "Klik Muat Referensi untuk menampilkan daftar kelas rawat.",
    },
    spesialistik: {
      label: "Spesialistik (LPK)",
      needsInput: false,
      emptyHint: "Klik Muat Referensi untuk menampilkan daftar spesialistik.",
    },
    "ruang-rawat": {
      label: "Ruang Rawat (LPK)",
      needsInput: false,
      emptyHint: "Klik Muat Referensi untuk menampilkan daftar ruang rawat.",
    },
    "cara-keluar": {
      label: "Cara Keluar (LPK)",
      needsInput: false,
      emptyHint: "Klik Muat Referensi untuk menampilkan daftar cara keluar.",
    },
    "pasca-pulang": {
      label: "Pasca Pulang (LPK)",
      needsInput: false,
      emptyHint: "Klik Muat Referensi untuk menampilkan daftar kondisi pasca pulang.",
    },
  };

  const handleLoadExtraRef = async (overrideType?: string) => {
    const targetType = overrideType || extraRefType;
    const cfg = extraRefConfig[targetType];
    const kw = extraRefKeyword.trim();
    if (cfg?.needsInput && !kw) {
      toast({ variant: "destructive", title: "Input wajib diisi", description: cfg.placeholder });
      return;
    }

    setLoadingKey("vclaim-ref-tambahan");
    setExtraRefSearched(true);
    try {
      let rows: Array<{ kode?: string; nama?: string; kodeSarana?: string; namaSarana?: string }> = [];
      if (targetType === "procedure") rows = (await vclaimApi.getReferensiProcedure(kw)).data.data || [];
      else if (targetType === "dokter") rows = (await vclaimApi.getReferensiDokter(kw)).data.data || [];
      else if (targetType === "obat-prb") rows = (await vclaimApi.getReferensiObatPRB(kw)).data.data || [];
      else if (targetType === "sarana") rows = (await vclaimApi.getRujukanSarana(kw)).data.data || [];
      else if (targetType === "diagnosa-prb") rows = (await vclaimApi.getReferensiDiagnosaPRB()).data.data || [];
      else if (targetType === "kelas-rawat") rows = (await vclaimApi.getReferensiKelasRawat()).data.data || [];
      else if (targetType === "spesialistik") rows = (await vclaimApi.getReferensiSpesialistik()).data.data || [];
      else if (targetType === "ruang-rawat") rows = (await vclaimApi.getReferensiRuangRawat()).data.data || [];
      else if (targetType === "cara-keluar") rows = (await vclaimApi.getReferensiCaraKeluar()).data.data || [];
      else if (targetType === "pasca-pulang") rows = (await vclaimApi.getReferensiPascaPulang()).data.data || [];

      setExtraRefData(
        rows.map((item) => ({
          kode: item.kode || item.kodeSarana || "-",
          nama: item.nama || item.namaSarana || "-",
        })),
      );
    } catch (error) {
      setExtraRefData([]);
      showError(error, `Gagal memuat referensi ${cfg?.label || targetType}`);
    } finally {
      setLoadingKey(null);
    }
  };

  const showError = (error: any, fallback: string) => {
    toast({
      variant: "destructive",
      title: "Gagal",
      description: error?.response?.data?.error || fallback,
    });
  };

  const handleSearchPoli = async () => {
    const keyword = poliKeyword.trim() || "umum";
    setLoadingKey("vclaim-ref-poli");
    setPoliSearched(true);
    try {
      const res = await vclaimApi.searchPoli(keyword);
      setPoliData(res.data.data || []);
    } catch (error) {
      setPoliData([]);
      showError(error, "Gagal mengambil referensi poli VClaim");
    } finally {
      setLoadingKey(null);
    }
  };

  const handleSearchDiagnosa = async () => {
    const keyword = diagnosaKeyword.trim();
    if (!keyword) {
      toast({ variant: "destructive", title: "Kata kunci diagnosa wajib diisi" });
      return;
    }
    setLoadingKey("vclaim-ref-diagnosa");
    setDiagnosaSearched(true);
    try {
      const res = await vclaimApi.searchDiagnosa(keyword);
      setDiagnosaData(res.data.data || []);
    } catch (error) {
      setDiagnosaData([]);
      showError(error, "Gagal mengambil referensi diagnosa VClaim");
    } finally {
      setLoadingKey(null);
    }
  };

  const handleSearchFaskes = async () => {
    const keyword = faskesKeyword.trim();
    if (!keyword) {
      toast({ variant: "destructive", title: "Kata kunci nama/kode faskes wajib diisi" });
      return;
    }
    setLoadingKey("vclaim-ref-faskes");
    setFaskesSearched(true);
    try {
      const res = await vclaimApi.searchFaskes(keyword, faskesJenis);
      setFaskesData(res.data.data || []);
    } catch (error) {
      setFaskesData([]);
      showError(error, "Gagal mengambil referensi faskes VClaim");
    } finally {
      setLoadingKey(null);
    }
  };

  const handleSearchDokterDPJP = async () => {
    const spesialis = dokterSpesialis.trim();
    if (!spesialis) {
      toast({ variant: "destructive", title: "Kode spesialis / poli wajib diisi" });
      return;
    }
    setLoadingKey("vclaim-ref-dokter");
    setDokterSearched(true);
    try {
      const res = await vclaimApi.searchDokterDPJP(
        dokterJnsPelayanan,
        dokterTglPelayanan,
        spesialis,
      );
      setDokterData(res.data.data || []);
    } catch (error) {
      setDokterData([]);
      showError(error, "Gagal mengambil referensi dokter DPJP VClaim");
    } finally {
      setLoadingKey(null);
    }
  };

  const handleSearchSpesialistik = async () => {
    const ppk = spesPpkRujukan.trim();
    if (!ppk) {
      toast({ variant: "destructive", title: "Kode faskes / PPK rujukan wajib diisi" });
      return;
    }
    if (!spesTglRujukan) {
      toast({ variant: "destructive", title: "Tanggal rujukan wajib diisi" });
      return;
    }
    setLoadingKey("vclaim-ref-spesialistik");
    setSpesSearched(true);
    try {
      const res = await vclaimApi.getRujukanSpesialistik(
        ppk,
        spesTglRujukan,
        spesKeyword.trim() || undefined,
      );
      setSpesData(res.data.data || []);
    } catch (error) {
      setSpesData([]);
      showError(error, "Gagal mengambil daftar poli spesialistik faskes");
    } finally {
      setLoadingKey(null);
    }
  };

  const handleLoadPropinsi = async () => {
    setLoadingKey("vclaim-ref-propinsi");
    setPropinsiSearched(true);
    try {
      const res = await vclaimApi.getPropinsi();
      setPropinsiData(res.data.data || []);
    } catch (error) {
      setPropinsiData([]);
      showError(error, "Gagal mengambil referensi propinsi VClaim");
    } finally {
      setLoadingKey(null);
    }
  };

  const handleLoadKabupaten = async (propinsiKode?: string, propinsiItem?: VClaimRefPropinsi) => {
    const kode = (propinsiKode ?? kdPropinsiInput).trim();
    if (!kode) {
      toast({ variant: "destructive", title: "Kode propinsi wajib diisi" });
      return;
    }
    if (propinsiItem) {
      setSelectedPropinsi(propinsiItem);
    }
    setKdPropinsiInput(kode);
    setSelectedKabupaten(null);
    setKecamatanData([]);
    setKecamatanSearched(false);
    setLoadingKey("vclaim-ref-kabupaten");
    setKabupatenSearched(true);
    try {
      const res = await vclaimApi.getKabupaten(kode);
      setKabupatenData(res.data.data || []);
    } catch (error) {
      setKabupatenData([]);
      showError(error, "Gagal mengambil referensi kabupaten VClaim");
    } finally {
      setLoadingKey(null);
    }
  };

  const handleLoadKecamatan = async (kabupatenKode?: string, kabupatenItem?: VClaimRefKabupaten) => {
    const kode = (kabupatenKode ?? kdKabupatenInput).trim();
    if (!kode) {
      toast({ variant: "destructive", title: "Kode kabupaten wajib diisi" });
      return;
    }
    if (kabupatenItem) {
      setSelectedKabupaten(kabupatenItem);
    }
    setKdKabupatenInput(kode);
    setLoadingKey("vclaim-ref-kecamatan");
    setKecamatanSearched(true);
    try {
      const res = await vclaimApi.getKecamatan(kode);
      setKecamatanData(res.data.data || []);
    } catch (error) {
      setKecamatanData([]);
      showError(error, "Gagal mengambil referensi kecamatan VClaim");
    } finally {
      setLoadingKey(null);
    }
  };

  if (activeTab === "vclaim-ref-poli") {
    return (
      <ToolWorkspace
        form={
          <div className="flex flex-wrap items-end gap-2.5">
            <div className="w-full sm:w-64">
              <Label>Kata Kunci Poli</Label>
              <Input
                value={poliKeyword}
                onChange={(e) => setPoliKeyword(e.target.value)}
                placeholder="Contoh: umum, int, mata"
                onKeyDown={(e) => e.key === "Enter" && handleSearchPoli()}
              />
            </div>
            <Button onClick={handleSearchPoli} size="sm" variant="brand" className="h-8 rounded-[5px] text-xs" disabled={loadingKey === "vclaim-ref-poli"}>
              {loadingKey === "vclaim-ref-poli" ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Search className="mr-1.5 h-3.5 w-3.5" />}
              Cari Poli
            </Button>
          </div>
        }
        resultMeta={poliSearched ? <Badge variant="secondary">{poliData.length} poli</Badge> : null}
        result={
          poliSearched ? (
            poliData.length > 0 ? (
              <DataTable
                columns={[
                  {
                    header: "Kode Poli",
                    accessorKey: "kode",
                    cell: ({ row }) => <CopyCodeCell code={row.original.kode} />,
                  },
                  { header: "Nama Poli", accessorKey: "nama" },
                ]}
                data={poliData}
                showSearch={true}
                showPagination={true}
                pageSize={8}
              />
            ) : (
              <EmptyResult title="Poli tidak ditemukan" message="Tidak ada referensi poli untuk kata kunci tersebut." />
            )
          ) : (
            <EmptyResult title="Belum ada pencarian" message="Masukkan kata kunci lalu tekan Cari Poli." />
          )
        }
      />
    );
  }

  if (activeTab === "vclaim-ref-diagnosa") {
    return (
      <ToolWorkspace
        form={
          <div className="flex flex-wrap items-end gap-2.5">
            <div className="w-full sm:w-72">
              <Label>Kode / Nama Diagnosa (ICD-10)</Label>
              <Input
                value={diagnosaKeyword}
                onChange={(e) => setDiagnosaKeyword(e.target.value)}
                placeholder="Contoh: A00, J06, demam"
                onKeyDown={(e) => e.key === "Enter" && handleSearchDiagnosa()}
              />
            </div>
            <Button onClick={handleSearchDiagnosa} size="sm" variant="brand" className="h-8 rounded-[5px] text-xs" disabled={loadingKey === "vclaim-ref-diagnosa"}>
              {loadingKey === "vclaim-ref-diagnosa" ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Search className="mr-1.5 h-3.5 w-3.5" />}
              Cari Diagnosa
            </Button>
          </div>
        }
        resultMeta={diagnosaSearched ? <Badge variant="secondary">{diagnosaData.length} diagnosa</Badge> : null}
        result={
          diagnosaSearched ? (
            diagnosaData.length > 0 ? (
              <DataTable
                columns={[
                  {
                    header: "Kode ICD-10",
                    accessorKey: "kode",
                    cell: ({ row }) => <CopyCodeCell code={row.original.kode} />,
                  },
                  { header: "Nama Diagnosa", accessorKey: "nama" },
                ]}
                data={diagnosaData}
                showSearch={true}
                showPagination={true}
                pageSize={8}
              />
            ) : (
              <EmptyResult title="Diagnosa tidak ditemukan" message="Tidak ada referensi diagnosa yang cocok dengan kata kunci." />
            )
          ) : (
            <EmptyResult title="Belum ada pencarian" message="Masukkan kode atau nama diagnosa lalu tekan Cari Diagnosa." />
          )
        }
      />
    );
  }

  if (activeTab === "vclaim-ref-faskes") {
    return (
      <ToolWorkspace
        form={
          <div className="flex flex-wrap items-end gap-2.5">
            <div className="w-48">
              <Label>Jenis Faskes</Label>
              <Select value={faskesJenis} onValueChange={setFaskesJenis}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">1 - Faskes 1 (FKTP)</SelectItem>
                  <SelectItem value="2">2 - Faskes Rujukan / RS</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="w-full sm:w-64">
              <Label>Nama / Kode Faskes</Label>
              <Input
                value={faskesKeyword}
                onChange={(e) => setFaskesKeyword(e.target.value)}
                placeholder="Contoh: bojonegoro, kedungadem"
                onKeyDown={(e) => e.key === "Enter" && handleSearchFaskes()}
              />
            </div>
            <Button onClick={handleSearchFaskes} size="sm" variant="brand" className="h-8 rounded-[5px] text-xs" disabled={loadingKey === "vclaim-ref-faskes"}>
              {loadingKey === "vclaim-ref-faskes" ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Search className="mr-1.5 h-3.5 w-3.5" />}
              Cari Faskes
            </Button>
          </div>
        }
        resultMeta={faskesSearched ? <Badge variant="secondary">{faskesData.length} faskes</Badge> : null}
        result={
          faskesSearched ? (
            faskesData.length > 0 ? (
              <DataTable
                columns={[
                  {
                    header: "Kode Faskes (PPK)",
                    accessorKey: "kode",
                    cell: ({ row }) => <CopyCodeCell code={row.original.kode} />,
                  },
                  { header: "Nama Faskes", accessorKey: "nama" },
                ]}
                data={faskesData}
                showSearch={true}
                showPagination={true}
                pageSize={8}
              />
            ) : (
              <EmptyResult title="Faskes tidak ditemukan" message="Tidak ditemukan data faskes untuk parameter tersebut." />
            )
          ) : (
            <EmptyResult title="Belum ada pencarian" message="Pilih jenis faskes dan masukkan kata kunci pencarian." />
          )
        }
      />
    );
  }

  if (activeTab === "vclaim-ref-dokter") {
    return (
      <ToolWorkspace
        form={
          <div className="flex flex-wrap items-end gap-2.5">
            <div className="w-40">
              <Label>Jenis Pelayanan</Label>
              <Select value={dokterJnsPelayanan} onValueChange={setDokterJnsPelayanan}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">1 - Rawat Inap</SelectItem>
                  <SelectItem value="2">2 - Rawat Jalan</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="w-40">
              <Label>Tanggal Pelayanan</Label>
              <Input
                type="date"
                value={dokterTglPelayanan}
                onChange={(e) => setDokterTglPelayanan(e.target.value)}
              />
            </div>
            <div className="w-full sm:w-52">
              <Label>Kode Spesialis / Poli</Label>
              <Input
                value={dokterSpesialis}
                onChange={(e) => setDokterSpesialis(e.target.value)}
                placeholder="Contoh: INT, ANA, OBG"
                onKeyDown={(e) => e.key === "Enter" && handleSearchDokterDPJP()}
              />
            </div>
            <Button onClick={handleSearchDokterDPJP} size="sm" variant="brand" className="h-8 rounded-[5px] text-xs" disabled={loadingKey === "vclaim-ref-dokter"}>
              {loadingKey === "vclaim-ref-dokter" ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Search className="mr-1.5 h-3.5 w-3.5" />}
              Cari Dokter DPJP
            </Button>
          </div>
        }
        resultMeta={dokterSearched ? <Badge variant="secondary">{dokterData.length} dokter</Badge> : null}
        result={
          dokterSearched ? (
            dokterData.length > 0 ? (
              <DataTable
                columns={[
                  {
                    header: "Kode DPJP",
                    accessorKey: "kode",
                    cell: ({ row }) => <CopyCodeCell code={row.original.kode} />,
                  },
                  { header: "Nama Dokter DPJP", accessorKey: "nama" },
                ]}
                data={dokterData}
                showSearch={true}
                showPagination={true}
                pageSize={8}
              />
            ) : (
              <EmptyResult title="Dokter DPJP tidak ditemukan" message="Periksa kembali kode spesialis dan tanggal pelayanan yang dimasukkan." />
            )
          ) : (
            <EmptyResult title="Belum ada pencarian" message="Pilih pelayanan, tanggal, dan kode spesialis lalu tekan Cari Dokter DPJP." />
          )
        }
      />
    );
  }

  if (activeTab === "vclaim-ref-spesialistik") {
    return (
      <ToolWorkspace
        form={
          <div className="flex flex-wrap items-end gap-2.5">
            <div className="w-40">
              <Label>Kode PPK Rujukan</Label>
              <Input
                value={spesPpkRujukan}
                onChange={(e) => setSpesPpkRujukan(e.target.value)}
                placeholder="Contoh: 1311R001"
                onKeyDown={(e) => e.key === "Enter" && handleSearchSpesialistik()}
              />
            </div>
            <div className="w-40">
              <Label>Tanggal Rujukan</Label>
              <Input
                type="date"
                value={spesTglRujukan}
                onChange={(e) => setSpesTglRujukan(e.target.value)}
              />
            </div>
            <div className="w-full sm:w-48">
              <Label>Filter Poli (Opsional)</Label>
              <Input
                value={spesKeyword}
                onChange={(e) => setSpesKeyword(e.target.value)}
                placeholder="Filter kode/nama"
                onKeyDown={(e) => e.key === "Enter" && handleSearchSpesialistik()}
              />
            </div>
            <Button onClick={handleSearchSpesialistik} size="sm" variant="brand" className="h-8 rounded-[5px] text-xs" disabled={loadingKey === "vclaim-ref-spesialistik"}>
              {loadingKey === "vclaim-ref-spesialistik" ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Search className="mr-1.5 h-3.5 w-3.5" />}
              Cek Spesialistik
            </Button>
          </div>
        }
        resultMeta={spesSearched ? <Badge variant="secondary">{spesData.length} spesialistik</Badge> : null}
        result={
          spesSearched ? (
            spesData.length > 0 ? (
              <DataTable
                columns={[
                  {
                    header: "Kode Spesialis",
                    accessorKey: "kode",
                    cell: ({ row }) => <CopyCodeCell code={row.original.kode} />,
                  },
                  { header: "Nama Spesialis", accessorKey: "nama" },
                  {
                    header: "Kapasitas",
                    accessorKey: "kapasitas",
                    cell: ({ row }) => row.original.kapasitas || "-",
                  },
                  {
                    header: "Jml Rujukan",
                    accessorKey: "jumlah_rujukan",
                    cell: ({ row }) => row.original.jumlah_rujukan || "-",
                  },
                  {
                    header: "Persentase",
                    accessorKey: "persentase",
                    cell: ({ row }) => (row.original.persentase ? `${row.original.persentase}%` : "-"),
                  },
                ]}
                data={spesData}
                showSearch={true}
                showPagination={true}
                pageSize={8}
              />
            ) : (
              <EmptyResult title="Spesialistik tidak ditemukan" message="Tidak ada daftar spesialistik untuk PPK rujukan dan tanggal tersebut." />
            )
          ) : (
            <EmptyResult title="Belum ada pencarian" message="Isi kode PPK rujukan dan tanggal rujukan lalu tekan Cek Spesialistik." />
          )
        }
      />
    );
  }

  if (activeTab === "vclaim-ref-wilayah") {
    const filteredPropinsi = propinsiData.filter((item) => {
      const q = propinsiFilter.trim().toLowerCase();
      if (!q) return true;
      return item.kode.toLowerCase().includes(q) || item.nama.toLowerCase().includes(q);
    });
    const filteredKabupaten = kabupatenData.filter((item) => {
      const q = kabupatenFilter.trim().toLowerCase();
      if (!q) return true;
      return item.kode.toLowerCase().includes(q) || item.nama.toLowerCase().includes(q);
    });
    const filteredKecamatan = kecamatanData.filter((item) => {
      const q = kecamatanFilter.trim().toLowerCase();
      if (!q) return true;
      return item.kode.toLowerCase().includes(q) || item.nama.toLowerCase().includes(q);
    });

    return (
      <div className="w-full max-w-full min-w-0 bg-[var(--canvas)] p-5 grid grid-cols-1 lg:grid-cols-3 gap-3.5">
        {/* Kolom 1: Propinsi */}
        <div className="border border-[var(--line)] rounded-[6px] overflow-hidden flex flex-col bg-[var(--canvas)] min-w-0">
          <div className="p-2.5 border-b border-[var(--line)] bg-[var(--subtle)] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Button
                type="button"
                variant="brand"
                size="sm"
                onClick={handleLoadPropinsi}
                className="h-8 rounded-[5px] text-xs flex-1"
                disabled={loadingKey === "vclaim-ref-propinsi"}
              >
                {loadingKey === "vclaim-ref-propinsi" ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                )}
                Muat Propinsi
              </Button>
              {propinsiSearched && (
                <Badge variant="secondary" className="font-mono text-[11px] shrink-0">
                  {propinsiData.length}
                </Badge>
              )}
            </div>
            <Input
              value={propinsiFilter}
              onChange={(e) => setPropinsiFilter(e.target.value)}
              placeholder="Filter propinsi..."
              className="h-7 rounded-[5px] bg-[var(--canvas)] text-xs"
            />
          </div>
          <div className="h-[380px] overflow-y-auto divide-y divide-[var(--line)]">
            {propinsiSearched ? (
              filteredPropinsi.length > 0 ? (
                filteredPropinsi.map((item) => {
                  const isActive = selectedPropinsi?.kode === item.kode;
                  return (
                    <div
                      key={item.kode}
                      onClick={() => handleLoadKabupaten(item.kode, item)}
                      className={cn(
                        "flex items-center justify-between gap-2 px-3 py-1.5 text-xs cursor-pointer transition-colors",
                        isActive
                          ? "bg-[var(--wa-tint)]/55 text-[var(--ink)] font-semibold"
                          : "hover:bg-[var(--subtle)]",
                      )}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <CopyCodeCell code={item.kode} />
                        <span className="truncate">{item.nama}</span>
                      </div>
                      <ChevronRight className={cn("h-3.5 w-3.5 shrink-0", isActive ? "text-[var(--wa)]" : "text-[var(--ink-3)]")} />
                    </div>
                  );
                })
              ) : (
                <div className="p-4 text-center text-xs text-[var(--ink-3)]">Propinsi tidak ditemukan.</div>
              )
            ) : (
              <div className="p-4 text-center text-xs text-[var(--ink-3)]">Klik Muat Propinsi untuk menampilkan daftar.</div>
            )}
          </div>
        </div>

        {/* Kolom 2: Kabupaten / Kota */}
        <div className="border border-[var(--line)] rounded-[6px] overflow-hidden flex flex-col bg-[var(--canvas)] min-w-0">
          <div className="p-2.5 border-b border-[var(--line)] bg-[var(--subtle)] space-y-2">
            <div className="flex items-center gap-1.5">
              <Input
                value={kdPropinsiInput}
                onChange={(e) => setKdPropinsiInput(e.target.value)}
                placeholder="Kd Propinsi (mis: 13)"
                className="h-8 rounded-[5px] bg-[var(--canvas)] font-mono text-xs flex-1"
                onKeyDown={(e) => e.key === "Enter" && handleLoadKabupaten()}
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => handleLoadKabupaten()}
                className="h-8 rounded-[5px] px-2.5 text-xs shrink-0"
                disabled={loadingKey === "vclaim-ref-kabupaten"}
              >
                {loadingKey === "vclaim-ref-kabupaten" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Search className="h-3.5 w-3.5" />
                )}
              </Button>
              {kabupatenSearched && (
                <Badge variant="secondary" className="font-mono text-[11px] shrink-0">
                  {kabupatenData.length}
                </Badge>
              )}
            </div>
            <Input
              value={kabupatenFilter}
              onChange={(e) => setKabupatenFilter(e.target.value)}
              placeholder={selectedPropinsi ? `Filter kab. (${selectedPropinsi.nama})...` : "Filter kabupaten..."}
              className="h-7 rounded-[5px] bg-[var(--canvas)] text-xs"
            />
          </div>
          <div className="h-[380px] overflow-y-auto divide-y divide-[var(--line)]">
            {kabupatenSearched ? (
              filteredKabupaten.length > 0 ? (
                filteredKabupaten.map((item) => {
                  const isActive = selectedKabupaten?.kode === item.kode;
                  return (
                    <div
                      key={item.kode}
                      onClick={() => handleLoadKecamatan(item.kode, item)}
                      className={cn(
                        "flex items-center justify-between gap-2 px-3 py-1.5 text-xs cursor-pointer transition-colors",
                        isActive
                          ? "bg-[var(--wa-tint)]/55 text-[var(--ink)] font-semibold"
                          : "hover:bg-[var(--subtle)]",
                      )}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <CopyCodeCell code={item.kode} />
                        <span className="truncate">{item.nama}</span>
                      </div>
                      <ChevronRight className={cn("h-3.5 w-3.5 shrink-0", isActive ? "text-[var(--wa)]" : "text-[var(--ink-3)]")} />
                    </div>
                  );
                })
              ) : (
                <div className="p-4 text-center text-xs text-[var(--ink-3)]">Kabupaten tidak ditemukan.</div>
              )
            ) : (
              <div className="p-4 text-center text-xs text-[var(--ink-3)]">Pilih propinsi atau masukkan kode propinsi.</div>
            )}
          </div>
        </div>

        {/* Kolom 3: Kecamatan */}
        <div className="border border-[var(--line)] rounded-[6px] overflow-hidden flex flex-col bg-[var(--canvas)] min-w-0">
          <div className="p-2.5 border-b border-[var(--line)] bg-[var(--subtle)] space-y-2">
            <div className="flex items-center gap-1.5">
              <Input
                value={kdKabupatenInput}
                onChange={(e) => setKdKabupatenInput(e.target.value)}
                placeholder="Kd Kabupaten (mis: 0215)"
                className="h-8 rounded-[5px] bg-[var(--canvas)] font-mono text-xs flex-1"
                onKeyDown={(e) => e.key === "Enter" && handleLoadKecamatan()}
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => handleLoadKecamatan()}
                className="h-8 rounded-[5px] px-2.5 text-xs shrink-0"
                disabled={loadingKey === "vclaim-ref-kecamatan"}
              >
                {loadingKey === "vclaim-ref-kecamatan" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Search className="h-3.5 w-3.5" />
                )}
              </Button>
              {kecamatanSearched && (
                <Badge variant="secondary" className="font-mono text-[11px] shrink-0">
                  {kecamatanData.length}
                </Badge>
              )}
            </div>
            <Input
              value={kecamatanFilter}
              onChange={(e) => setKecamatanFilter(e.target.value)}
              placeholder={selectedKabupaten ? `Filter kec. (${selectedKabupaten.nama})...` : "Filter kecamatan..."}
              className="h-7 rounded-[5px] bg-[var(--canvas)] text-xs"
            />
          </div>
          <div className="h-[380px] overflow-y-auto divide-y divide-[var(--line)]">
            {kecamatanSearched ? (
              filteredKecamatan.length > 0 ? (
                filteredKecamatan.map((item) => (
                  <div
                    key={item.kode}
                    className="flex items-center justify-between gap-2 px-3 py-1.5 text-xs hover:bg-[var(--subtle)]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <CopyCodeCell code={item.kode} />
                      <span className="truncate">{item.nama}</span>
                    </div>
                  </div>
                ))
              ) : (
                <div className="p-4 text-center text-xs text-[var(--ink-3)]">Kecamatan tidak ditemukan.</div>
              )
            ) : (
              <div className="p-4 text-center text-xs text-[var(--ink-3)]">Pilih kabupaten atau masukkan kode kabupaten.</div>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (activeTab === "vclaim-ref-tambahan") {
    const cfg = extraRefConfig[extraRefType] || extraRefConfig.procedure;
    return (
      <ToolWorkspace
        form={
          <div className="flex flex-wrap items-end gap-2.5">
            <div className="w-full sm:w-64">
              <Label>Jenis Referensi</Label>
              <Select
                value={extraRefType}
                onValueChange={(value) => {
                  setExtraRefType(value);
                  setExtraRefData([]);
                  setExtraRefSearched(false);
                }}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(extraRefConfig).map(([key, item]) => (
                    <SelectItem key={key} value={key}>{item.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {cfg.needsInput && (
              <div className="w-full sm:w-64">
                <Label>{extraRefType === "sarana" ? "Kode PPK Rujukan" : "Kata Kunci"}</Label>
                <Input
                  value={extraRefKeyword}
                  onChange={(e) => setExtraRefKeyword(e.target.value)}
                  placeholder={cfg.placeholder}
                  onKeyDown={(e) => e.key === "Enter" && handleLoadExtraRef()}
                />
              </div>
            )}
            <Button onClick={() => handleLoadExtraRef()} size="sm" variant="brand" className="h-8 rounded-[5px] text-xs" disabled={loadingKey === "vclaim-ref-tambahan"}>
              {loadingKey === "vclaim-ref-tambahan" ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Search className="mr-1.5 h-3.5 w-3.5" />}
              Muat Referensi
            </Button>
          </div>
        }
        resultMeta={extraRefSearched ? <Badge variant="secondary">{extraRefData.length} data</Badge> : null}
        result={
          extraRefSearched ? (
            extraRefData.length > 0 ? (
              <DataTable
                columns={[
                  {
                    header: "Kode",
                    accessorKey: "kode",
                    cell: ({ row }) => <CopyCodeCell code={row.original.kode} />,
                  },
                  { header: "Nama / Keterangan", accessorKey: "nama" },
                ]}
                data={extraRefData}
                showSearch={true}
                showPagination={true}
                pageSize={10}
              />
            ) : (
              <EmptyResult title="Referensi tidak ditemukan" message={`Tidak ada data untuk ${cfg.label}.`} />
            )
          ) : (
            <EmptyResult title="Belum ada pencarian" message={cfg.emptyHint} />
          )
        }
      />
    );
  }

  return null;
}
