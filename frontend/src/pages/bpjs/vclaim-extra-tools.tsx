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
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import {
  CheckCircle2,
  Fingerprint,
  Loader2,
  Search,
  Send,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import {
  vclaimApi,
  type VClaimFingerPrint,
  type VClaimListRencanaKontrolItem,
  type VClaimPeserta,
} from "@/lib/api/vclaim";
import { cn } from "@/lib/utils";
import { EmptyResult, FriendlyResult, ResultCards, ToolWorkspace } from "./shared-page-chrome";

function SubModeBar({
  modes,
  active,
  onChange,
}: {
  modes: Array<{ key: string; label: string }>;
  active: string;
  onChange: (key: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--line)] bg-[var(--canvas)] px-5 py-2.5">
      {modes.map((mode) => (
        <button
          key={mode.key}
          type="button"
          onClick={() => onChange(mode.key)}
          className={cn(
            "rounded-[5px] border px-2.5 py-1 text-xs transition-colors",
            active === mode.key
              ? "border-[var(--wa)]/35 bg-[var(--wa-tint)] font-semibold text-[var(--wa)]"
              : "border-[var(--line)] bg-[var(--canvas)] font-medium text-[var(--ink-2)] hover:bg-[var(--subtle)] hover:text-[var(--ink)]",
          )}
        >
          {mode.label}
        </button>
      ))}
    </div>
  );
}

const todayStr = () => new Date().toISOString().slice(0, 10);
const daysAgoStr = (days: number) => new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);

export function VClaimExtraToolsPanels({ activeTab }: { activeTab: string }) {
  const { toast } = useToast();
  const [loadingKey, setLoadingKey] = useState<string | null>(null);

  const showError = (error: any, fallback: string) => {
    toast({
      variant: "destructive",
      title: "Gagal",
      description: error?.response?.data?.error || fallback,
    });
  };

  // ==================== 1. CEK PESERTA ====================
  const [pesertaMode, setPesertaMode] = useState<"nokartu" | "nik">("nokartu");
  const [pesertaNomor, setPesertaNomor] = useState("");
  const [pesertaTglSep, setPesertaTglSep] = useState(todayStr);
  const [pesertaData, setPesertaData] = useState<VClaimPeserta | null>(null);

  const handleCheckPeserta = async () => {
    const nomor = pesertaNomor.trim();
    if (!nomor) {
      toast({ variant: "destructive", title: pesertaMode === "nik" ? "NIK wajib diisi" : "Nomor kartu BPJS wajib diisi" });
      return;
    }
    setLoadingKey("peserta");
    try {
      const res =
        pesertaMode === "nik"
          ? await vclaimApi.getPesertaByNIK(nomor, pesertaTglSep || todayStr())
          : await vclaimApi.getPesertaByNoKartu(nomor, pesertaTglSep || todayStr());
      setPesertaData(res.data.data || null);
    } catch (error) {
      setPesertaData(null);
      showError(error, "Gagal mengambil data peserta BPJS");
    } finally {
      setLoadingKey(null);
    }
  };

  // ==================== 2. DATA RUJUKAN ====================
  const [rujukanMode, setRujukanMode] = useState("nomor");
  const [rujukanAsal, setRujukanAsal] = useState("1");
  const [rujukanNomor, setRujukanNomor] = useState("");
  const [rujukanTglMulai, setRujukanTglMulai] = useState(() => daysAgoStr(30));
  const [rujukanTglAkhir, setRujukanTglAkhir] = useState(todayStr);
  const [rujukanBulan, setRujukanBulan] = useState(() => String(new Date().getMonth() + 1));
  const [rujukanTahun, setRujukanTahun] = useState(() => String(new Date().getFullYear()));
  const [rujukanResult, setRujukanResult] = useState<unknown>(null);

  const handleRunRujukan = async () => {
    setLoadingKey("rujukan");
    setRujukanResult(null);
    try {
      if (rujukanMode === "nomor") {
        if (!rujukanNomor.trim()) throw { response: { data: { error: "Nomor rujukan wajib diisi" } } };
        const res = await vclaimApi.getRujukanByNomor(rujukanNomor.trim(), rujukanAsal);
        setRujukanResult(res.data.data?.rujukan || res.data.data);
      } else if (rujukanMode === "peserta") {
        if (!rujukanNomor.trim()) throw { response: { data: { error: "Nomor kartu wajib diisi" } } };
        if (rujukanAsal === "all") {
          const [fktpRes, rsRes] = await Promise.allSettled([
            vclaimApi.getRujukanByPeserta(rujukanNomor.trim(), "1"),
            vclaimApi.getRujukanByPeserta(rujukanNomor.trim(), "2"),
          ]);
          const fktp = fktpRes.status === "fulfilled" ? fktpRes.value.data.data || [] : [];
          const rs = rsRes.status === "fulfilled" ? rsRes.value.data.data || [] : [];
          const merged = [
            ...fktp.map((r) => ({ sumber: "FKTP", ...r })),
            ...rs.map((r) => ({ sumber: "RS", ...r })),
          ];
          setRujukanResult(merged);
        } else {
          const res = await vclaimApi.getRujukanByPeserta(rujukanNomor.trim(), rujukanAsal);
          setRujukanResult(res.data.data || []);
        }
      } else if (rujukanMode === "jumlah-sep") {
        if (!rujukanNomor.trim()) throw { response: { data: { error: "Nomor rujukan wajib diisi" } } };
        const res = await vclaimApi.getRujukanJumlahSEP(rujukanNomor.trim(), rujukanAsal);
        setRujukanResult(res.data.data);
      } else if (rujukanMode === "keluar") {
        const res = await vclaimApi.getListRujukanKeluar(rujukanTglMulai, rujukanTglAkhir);
        setRujukanResult(res.data.data || []);
      } else if (rujukanMode === "keluar-detail") {
        if (!rujukanNomor.trim()) throw { response: { data: { error: "Nomor rujukan keluar wajib diisi" } } };
        const res = await vclaimApi.getRujukanKeluarByNomor(rujukanNomor.trim());
        setRujukanResult(res.data.data);
      } else if (rujukanMode === "khusus") {
        const res = await vclaimApi.getListRujukanKhusus(rujukanBulan, rujukanTahun);
        setRujukanResult(res.data.data || []);
      } else if (rujukanMode === "last-sep") {
        if (!rujukanNomor.trim()) throw { response: { data: { error: "Nomor rujukan wajib diisi" } } };
        const res = await vclaimApi.getRujukanLastSEP(rujukanNomor.trim());
        setRujukanResult(res.data.data);
      }
    } catch (error) {
      showError(error, "Gagal mengambil data rujukan");
    } finally {
      setLoadingKey(null);
    }
  };

  // ==================== 3. RENCANA KONTROL / SPRI TOOLS ====================
  const [rkMode, setRkMode] = useState("list-tgl");
  const [rkTglAwal, setRkTglAwal] = useState(() => daysAgoStr(7));
  const [rkTglAkhir, setRkTglAkhir] = useState(todayStr);
  const [rkFilter, setRkFilter] = useState("2");
  const [rkJnsKontrol, setRkJnsKontrol] = useState("2");
  const [rkNomor, setRkNomor] = useState("");
  const [rkTglKontrol, setRkTglKontrol] = useState(todayStr);
  const [rkListData, setRkListData] = useState<VClaimListRencanaKontrolItem[] | null>(null);
  const [rkGenericResult, setRkGenericResult] = useState<unknown>(null);

  const handleRunRencanaKontrol = async () => {
    setLoadingKey("rk");
    setRkListData(null);
    setRkGenericResult(null);
    try {
      if (rkMode === "list-tgl") {
        const res = await vclaimApi.getListRencanaKontrolByTanggal(rkTglAwal, rkTglAkhir, rkFilter);
        setRkListData(res.data.data || []);
      } else if (rkMode === "detail") {
        if (!rkNomor.trim()) throw { response: { data: { error: "Nomor Surat Kontrol / SPRI wajib diisi" } } };
        const res = await vclaimApi.getSuratKontrolDetail(rkNomor.trim());
        setRkGenericResult(res.data.data);
      } else if (rkMode === "sep") {
        if (!rkNomor.trim()) throw { response: { data: { error: "Nomor SEP wajib diisi" } } };
        const res = await vclaimApi.getRencanaKontrolBySEP(rkNomor.trim());
        setRkGenericResult(res.data.data);
      } else if (rkMode === "spesialistik") {
        if (!rkNomor.trim()) throw { response: { data: { error: "Nomor Kartu / SEP wajib diisi" } } };
        const res = await vclaimApi.getListSpesialistikRencanaKontrol(rkJnsKontrol, rkNomor.trim(), rkTglKontrol);
        setRkGenericResult(res.data.data || []);
      } else if (rkMode === "jadwal") {
        if (!rkNomor.trim()) throw { response: { data: { error: "Kode poli wajib diisi" } } };
        const res = await vclaimApi.getJadwalPraktekDokterRencanaKontrol(rkJnsKontrol, rkNomor.trim(), rkTglKontrol);
        setRkGenericResult(res.data.data || []);
      }
    } catch (error) {
      showError(error, "Gagal mengambil data rencana kontrol");
    } finally {
      setLoadingKey(null);
    }
  };

  // ==================== 4. FINGERPRINT VCLAIM ====================
  const [fpMode, setFpMode] = useState("peserta");
  const [fpNoKartu, setFpNoKartu] = useState("");
  const [fpTgl, setFpTgl] = useState(todayStr);
  const [fpStatusResult, setFpStatusResult] = useState<VClaimFingerPrint | null>(null);
  const [fpListResult, setFpListResult] = useState<Array<{ noKartu: string; noSEP: string }> | null>(null);
  const [fpQuestions, setFpQuestions] = useState<Array<{ kode: string; nama: string }> | null>(null);
  const [fpAnswerJenPel, setFpAnswerJenPel] = useState("2");
  const [fpAnswerPpkPelSep, setFpAnswerPpkPelSep] = useState("");
  const [fpAnswerTglLahir, setFpAnswerTglLahir] = useState("");
  const [fpAnswerPpkPst, setFpAnswerPpkPst] = useState("");
  const [fpAnswerResult, setFpAnswerResult] = useState<unknown>(null);

  const handleRunFingerPrint = async () => {
    setLoadingKey("fp");
    try {
      if (fpMode === "peserta") {
        if (!fpNoKartu.trim()) throw { response: { data: { error: "Nomor kartu wajib diisi" } } };
        const res = await vclaimApi.getFingerPrint(fpNoKartu.trim(), fpTgl);
        setFpStatusResult(res.data.data);
      } else if (fpMode === "list") {
        const res = await vclaimApi.getListFingerPrint(fpTgl);
        setFpListResult(res.data.data || []);
      } else if (fpMode === "random") {
        if (!fpNoKartu.trim()) throw { response: { data: { error: "Nomor kartu wajib diisi" } } };
        const res = await vclaimApi.getFingerPrintRandomQuestion(fpNoKartu.trim(), fpTgl);
        setFpQuestions(res.data.data || []);
        setFpAnswerResult(null);
      }
    } catch (error) {
      showError(error, "Gagal menjalankan tools fingerprint VClaim");
    } finally {
      setLoadingKey(null);
    }
  };

  const handleSubmitRandomAnswer = async () => {
    if (!fpNoKartu.trim() || !fpTgl || !fpAnswerTglLahir || !fpAnswerPpkPst.trim()) {
      toast({ variant: "destructive", title: "Lengkapi data jawaban", description: "No. Kartu, Tgl SEP, Tgl Lahir, dan Kode PPK Terdaftar wajib diisi." });
      return;
    }
    setLoadingKey("fp-answer");
    try {
      const res = await vclaimApi.postFingerPrintRandomAnswer({
        noKartu: fpNoKartu.trim(),
        tglSep: fpTgl,
        jenPel: fpAnswerJenPel,
        ppkPelSep: fpAnswerPpkPelSep.trim() || undefined,
        tglLahir: fpAnswerTglLahir,
        ppkPst: fpAnswerPpkPst.trim(),
      });
      setFpAnswerResult(res.data.data);
      toast({ title: "Jawaban Random Question terkirim" });
    } catch (error) {
      showError(error, "Gagal mengirim random answer fingerprint");
    } finally {
      setLoadingKey(null);
    }
  };

  // ==================== 5. SEP TOOLS & JASA RAHARJA ====================
  const [sepToolMode, setSepToolMode] = useState("cbg");
  const [sepToolNomor, setSepToolNomor] = useState("");
  const [sepToolTgl, setSepToolTgl] = useState(todayStr);
  const [sepToolBulan, setSepToolBulan] = useState(() => String(new Date().getMonth() + 1));
  const [sepToolTahun, setSepToolTahun] = useState(() => String(new Date().getFullYear()));
  const [sepToolFilter, setSepToolFilter] = useState("");
  const [sepToolResult, setSepToolResult] = useState<unknown>(null);
  const [sepInternalList, setSepInternalList] = useState<Array<Record<string, any>> | null>(null);
  const [sepInternalDeleteRow, setSepInternalDeleteRow] = useState<Record<string, any> | null>(null);
  // Update Tgl Pulang 2.0
  const [updStatusPulang, setUpdStatusPulang] = useState("1");
  const [updTglPulang, setUpdTglPulang] = useState(todayStr);
  const [updNoSuratMeninggal, setUpdNoSuratMeninggal] = useState("");
  const [updTglMeninggal, setUpdTglMeninggal] = useState("");
  const [updNoLPManual, setUpdNoLPManual] = useState("");

  const handleRunSepTool = async () => {
    setLoadingKey("sep-tool");
    setSepToolResult(null);
    setSepInternalList(null);
    try {
      if (sepToolMode === "cbg") {
        if (!sepToolNomor.trim()) throw { response: { data: { error: "Nomor SEP wajib diisi" } } };
        const res = await vclaimApi.getSEPCBG(sepToolNomor.trim());
        setSepToolResult(res.data.data);
      } else if (sepToolMode === "internal") {
        if (!sepToolNomor.trim()) throw { response: { data: { error: "Nomor SEP wajib diisi" } } };
        const res = await vclaimApi.getSEPInternal(sepToolNomor.trim());
        setSepInternalList(res.data.data || []);
      } else if (sepToolMode === "updtglplg") {
        if (!sepToolNomor.trim()) throw { response: { data: { error: "Nomor SEP wajib diisi" } } };
        const res = await vclaimApi.updateTglPulangSEP2({
          noSep: sepToolNomor.trim(),
          statusPulang: updStatusPulang,
          tglPulang: updTglPulang,
          noSuratMeninggal: updStatusPulang === "4" ? updNoSuratMeninggal.trim() : "",
          tglMeninggal: updStatusPulang === "4" ? updTglMeninggal : "",
          noLPManual: updNoLPManual.trim(),
        });
        toast({ title: "Berhasil update tanggal pulang SEP", description: String(res.data.data || sepToolNomor) });
        setSepToolResult({ noSep: sepToolNomor.trim(), statusPulang: updStatusPulang, tglPulang: updTglPulang, response: res.data.data });
      } else if (sepToolMode === "list-updtglplg") {
        const res = await vclaimApi.getListUpdateTglPulangSEP(sepToolBulan, sepToolTahun, sepToolFilter.trim());
        setSepToolResult(res.data.data || []);
      } else if (sepToolMode === "suplesi") {
        if (!sepToolNomor.trim()) throw { response: { data: { error: "Nomor kartu wajib diisi" } } };
        const res = await vclaimApi.getSuplesiJasaRaharja(sepToolNomor.trim(), sepToolTgl);
        setSepToolResult(res.data.data || []);
      } else if (sepToolMode === "kll") {
        if (!sepToolNomor.trim()) throw { response: { data: { error: "Nomor kartu wajib diisi" } } };
        const res = await vclaimApi.getKLLInduk(sepToolNomor.trim());
        setSepToolResult(res.data.data || []);
      }
    } catch (error) {
      showError(error, "Gagal menjalankan SEP tool VClaim");
    } finally {
      setLoadingKey(null);
    }
  };

  const handleConfirmDeleteSEPInternal = async () => {
    if (!sepInternalDeleteRow) return;
    setLoadingKey("delete-sep-internal");
    try {
      await vclaimApi.deleteSEPInternal({
        noSep: String(sepInternalDeleteRow.nosep || ""),
        noSurat: String(sepInternalDeleteRow.nosurat || ""),
        tglRujukanInternal: String(sepInternalDeleteRow.tglrujukinternal || ""),
        kdPoliTuj: String(sepInternalDeleteRow.kdpolituj || sepInternalDeleteRow.tujuanrujuk || ""),
      });
      toast({ title: "SEP Internal berhasil dihapus" });
      setSepInternalDeleteRow(null);
      if (sepToolNomor.trim()) {
        const res = await vclaimApi.getSEPInternal(sepToolNomor.trim());
        setSepInternalList(res.data.data || []);
      }
    } catch (error) {
      showError(error, "Gagal menghapus SEP Internal");
    } finally {
      setLoadingKey(null);
    }
  };

  // ==================== 6. MONITORING VCLAIM ====================
  const [monMode, setMonMode] = useState("kunjungan");
  const [monTgl, setMonTgl] = useState(todayStr);
  const [monTglAkhir, setMonTglAkhir] = useState(todayStr);
  const [monJnsPelayanan, setMonJnsPelayanan] = useState("2");
  const [monStatusKlaim, setMonStatusKlaim] = useState("1");
  const [monNoKartu, setMonNoKartu] = useState("");
  const [monResult, setMonResult] = useState<Array<Record<string, any>> | null>(null);

  const handleRunMonitoring = async () => {
    setLoadingKey("monitoring");
    setMonResult(null);
    try {
      if (monMode === "kunjungan") {
        const res = await vclaimApi.monitoringKunjungan(monTgl, monJnsPelayanan);
        setMonResult(res.data.data || []);
      } else if (monMode === "klaim") {
        const res = await vclaimApi.monitoringKlaim(monTgl, monJnsPelayanan, monStatusKlaim);
        setMonResult(res.data.data || []);
      } else if (monMode === "histori") {
        if (!monNoKartu.trim()) throw { response: { data: { error: "Nomor kartu peserta wajib diisi" } } };
        const res = await vclaimApi.monitoringHistoriPelayanan(monNoKartu.trim(), monTgl, monTglAkhir);
        setMonResult(res.data.data || []);
      } else if (monMode === "jasaraharja") {
        const res = await vclaimApi.monitoringJasaRaharja(monJnsPelayanan, monTgl, monTglAkhir);
        setMonResult(res.data.data || []);
      }
    } catch (error) {
      showError(error, "Gagal mengambil data monitoring VClaim");
    } finally {
      setLoadingKey(null);
    }
  };

  // ==================== 7. PRB & LPK ====================
  const [prbMode, setPrbMode] = useState("prb-srb");
  const [prbNoSrb, setPrbNoSrb] = useState("");
  const [prbNoSep, setPrbNoSep] = useState("");
  const [prbTglMulai, setPrbTglMulai] = useState(() => daysAgoStr(30));
  const [prbTglAkhir, setPrbTglAkhir] = useState(todayStr);
  const [prbBulan, setPrbBulan] = useState(() => String(new Date().getMonth() + 1));
  const [prbTahun, setPrbTahun] = useState(() => String(new Date().getFullYear()));
  const [lpkJnsPelayanan, setLpkJnsPelayanan] = useState("2");
  const [prbLpkResult, setPrbLpkResult] = useState<unknown>(null);

  const handleRunPrbLpk = async () => {
    setLoadingKey("prb-lpk");
    setPrbLpkResult(null);
    try {
      if (prbMode === "prb-srb") {
        if (!prbNoSrb.trim() || !prbNoSep.trim()) {
          throw { response: { data: { error: "Nomor SRB dan Nomor SEP wajib diisi" } } };
        }
        const res = await vclaimApi.getPRBByNoSRB(prbNoSrb.trim(), prbNoSep.trim());
        setPrbLpkResult(res.data.data);
      } else if (prbMode === "prb-tgl") {
        const res = await vclaimApi.getPRBByTanggal(prbTglMulai, prbTglAkhir);
        setPrbLpkResult(res.data.data || []);
      } else if (prbMode === "prb-potensi") {
        const res = await vclaimApi.getRekapPotensiPRB(prbTahun, prbBulan);
        setPrbLpkResult(res.data.data || []);
      } else if (prbMode === "lpk") {
        const res = await vclaimApi.getLPK(prbTglMulai, lpkJnsPelayanan);
        setPrbLpkResult(res.data.data || []);
      }
    } catch (error) {
      showError(error, "Gagal mengambil data PRB / LPK");
    } finally {
      setLoadingKey(null);
    }
  };

  if (activeTab === "vclaim-peserta") {
    return (
      <div className="flex flex-col">
        <SubModeBar
          modes={[
            { key: "nokartu", label: "Via No. Kartu BPJS" },
            { key: "nik", label: "Via NIK Kependudukan" },
          ]}
          active={pesertaMode}
          onChange={(k) => {
            setPesertaMode(k as "nokartu" | "nik");
            setPesertaData(null);
          }}
        />
        <ToolWorkspace
          form={
            <div className="flex flex-wrap items-end gap-2.5">
              <div className="w-full sm:w-64">
                <Label>{pesertaMode === "nik" ? "NIK (16 Digit)" : "No. Kartu BPJS (13 Digit)"}</Label>
                <Input
                  value={pesertaNomor}
                  onChange={(e) => setPesertaNomor(e.target.value)}
                  placeholder={pesertaMode === "nik" ? "Masukkan NIK pasien" : "Masukkan nomor kartu BPJS"}
                  onKeyDown={(e) => e.key === "Enter" && handleCheckPeserta()}
                />
              </div>
              <div className="w-40">
                <Label>Tanggal Pelayanan / SEP</Label>
                <Input type="date" value={pesertaTglSep} onChange={(e) => setPesertaTglSep(e.target.value)} />
              </div>
              <Button onClick={handleCheckPeserta} size="sm" variant="brand" className="h-8 rounded-[5px] text-xs" disabled={loadingKey === "peserta"}>
                {loadingKey === "peserta" ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Search className="mr-1.5 h-3.5 w-3.5" />}
                Cek Peserta
              </Button>
            </div>
          }
          resultMeta={
            pesertaData?.statusPeserta?.keterangan ? (
              <Badge variant={pesertaData.statusPeserta.kode === "0" ? "default" : "destructive"}>
                {pesertaData.statusPeserta.keterangan}
              </Badge>
            ) : null
          }
          result={
            pesertaData ? (
              <ResultCards
                entries={[
                  ["Nama Lengkap", pesertaData.nama],
                  ["No. Kartu BPJS", pesertaData.noKartu],
                  ["NIK", pesertaData.nik],
                  ["No. Rekam Medis", pesertaData.mr?.noMR],
                  ["No. Telepon", pesertaData.mr?.noTelepon],
                  ["Tanggal Lahir", pesertaData.tglLahir],
                  ["Jenis Kelamin", pesertaData.sex === "L" ? "Laki-laki" : pesertaData.sex === "P" ? "Perempuan" : pesertaData.sex],
                  ["Umur", pesertaData.umur?.umurSekarang],
                  ["Status Kepesertaan", pesertaData.statusPeserta?.keterangan],
                  ["Jenis Peserta", pesertaData.jenisPeserta?.keterangan],
                  ["Hak Kelas", pesertaData.hakKelas?.keterangan],
                  ["Faskes Tingkat 1", pesertaData.provUmum?.nmProvider ? `${pesertaData.provUmum.nmProvider} (${pesertaData.provUmum.kdProvider})` : "-"],
                  ["Prolanis / PRB", pesertaData.informasi?.prolanisPRB],
                  ["Dinsos", pesertaData.informasi?.dinsos],
                  ["Asuransi COB", pesertaData.cob?.nmAsuransi],
                ]}
              />
            ) : (
              <EmptyResult title="Belum ada data peserta" message="Masukkan nomor kartu BPJS atau NIK lalu tekan Cek Peserta." />
            )
          }
        />
      </div>
    );
  }

  if (activeTab === "vclaim-rujukan") {
    return (
      <div className="flex flex-col">
        <SubModeBar
          modes={[
            { key: "nomor", label: "Cari No. Rujukan" },
            { key: "peserta", label: "Rujukan Peserta (FKTP/RS)" },
            { key: "jumlah-sep", label: "Jumlah SEP Rujukan" },
            { key: "keluar", label: "List Rujukan Keluar RS" },
            { key: "keluar-detail", label: "Detail Rujukan Keluar" },
            { key: "khusus", label: "List Rujukan Khusus" },
            { key: "last-sep", label: "Last SEP by Rujukan" },
          ]}
          active={rujukanMode}
          onChange={(k) => {
            setRujukanMode(k);
            setRujukanResult(null);
            if (k === "peserta") setRujukanAsal("all");
            else if (rujukanAsal === "all") setRujukanAsal("1");
          }}
        />
        <ToolWorkspace
          form={
            <div className="flex flex-wrap items-end gap-2.5">
              {(rujukanMode === "nomor" || rujukanMode === "peserta" || rujukanMode === "jumlah-sep") && (
                <div className="w-40">
                  <Label>Asal Faskes</Label>
                  <Select value={rujukanAsal} onValueChange={setRujukanAsal}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {rujukanMode === "peserta" && <SelectItem value="all">Semua (FKTP + RS)</SelectItem>}
                      <SelectItem value="1">1 - FKTP / PCare</SelectItem>
                      <SelectItem value="2">2 - Faskes Rujukan / RS</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}
              {(rujukanMode === "nomor" || rujukanMode === "peserta" || rujukanMode === "jumlah-sep" || rujukanMode === "keluar-detail" || rujukanMode === "last-sep") && (
                <div className="w-full sm:w-64">
                  <Label>{rujukanMode === "peserta" ? "No. Kartu BPJS" : "Nomor Rujukan"}</Label>
                  <Input
                    value={rujukanNomor}
                    onChange={(e) => setRujukanNomor(e.target.value)}
                    placeholder={rujukanMode === "peserta" ? "Masukkan No. Kartu BPJS" : "Masukkan Nomor Rujukan"}
                    onKeyDown={(e) => e.key === "Enter" && handleRunRujukan()}
                  />
                </div>
              )}
              {rujukanMode === "keluar" && (
                <>
                  <div className="w-40">
                    <Label>Tanggal Mulai</Label>
                    <Input type="date" value={rujukanTglMulai} onChange={(e) => setRujukanTglMulai(e.target.value)} />
                  </div>
                  <div className="w-40">
                    <Label>Tanggal Akhir</Label>
                    <Input type="date" value={rujukanTglAkhir} onChange={(e) => setRujukanTglAkhir(e.target.value)} />
                  </div>
                </>
              )}
              {rujukanMode === "khusus" && (
                <>
                  <div className="w-32">
                    <Label>Bulan</Label>
                    <Select value={rujukanBulan} onValueChange={setRujukanBulan}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {Array.from({ length: 12 }).map((_, i) => (
                          <SelectItem key={i + 1} value={String(i + 1)}>Bulan {i + 1}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="w-24">
                    <Label>Tahun</Label>
                    <Input value={rujukanTahun} onChange={(e) => setRujukanTahun(e.target.value)} />
                  </div>
                </>
              )}
              <Button onClick={handleRunRujukan} size="sm" variant="brand" className="h-8 rounded-[5px] text-xs" disabled={loadingKey === "rujukan"}>
                {loadingKey === "rujukan" ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Search className="mr-1.5 h-3.5 w-3.5" />}
                Cari Rujukan
              </Button>
            </div>
          }
          result={<FriendlyResult data={rujukanResult} />}
        />
      </div>
    );
  }

  if (activeTab === "vclaim-rencana-kontrol") {
    return (
      <div className="flex flex-col">
        <SubModeBar
          modes={[
            { key: "list-tgl", label: "List per Tanggal" },
            { key: "detail", label: "Detail No. Surat Kontrol" },
            { key: "sep", label: "Cari SEP Rencana Kontrol" },
            { key: "spesialistik", label: "Spesialistik / Poli SK" },
            { key: "jadwal", label: "Jadwal Praktek Dokter SK" },
          ]}
          active={rkMode}
          onChange={(k) => {
            setRkMode(k);
            setRkListData(null);
            setRkGenericResult(null);
          }}
        />
        <ToolWorkspace
          form={
            <div className="flex flex-wrap items-end gap-2.5">
              {rkMode === "list-tgl" && (
                <>
                  <div className="w-40">
                    <Label>Tanggal Awal</Label>
                    <Input type="date" value={rkTglAwal} onChange={(e) => setRkTglAwal(e.target.value)} />
                  </div>
                  <div className="w-40">
                    <Label>Tanggal Akhir</Label>
                    <Input type="date" value={rkTglAkhir} onChange={(e) => setRkTglAkhir(e.target.value)} />
                  </div>
                  <div className="w-48">
                    <Label>Filter Tanggal</Label>
                    <Select value={rkFilter} onValueChange={setRkFilter}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="1">1 - Tanggal Entri</SelectItem>
                        <SelectItem value="2">2 - Tanggal Rencana Kontrol</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </>
              )}
              {(rkMode === "spesialistik" || rkMode === "jadwal") && (
                <>
                  <div className="w-44">
                    <Label>Jenis Kontrol</Label>
                    <Select value={rkJnsKontrol} onValueChange={setRkJnsKontrol}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="1">1 - SPRI</SelectItem>
                        <SelectItem value="2">2 - Rencana Kontrol</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="w-40">
                    <Label>Tgl Rencana Kontrol</Label>
                    <Input type="date" value={rkTglKontrol} onChange={(e) => setRkTglKontrol(e.target.value)} />
                  </div>
                </>
              )}
              {rkMode !== "list-tgl" && (
                <div className="w-full sm:w-64">
                  <Label>
                    {rkMode === "detail"
                      ? "Nomor Surat Kontrol / SPRI"
                      : rkMode === "sep"
                      ? "Nomor SEP"
                      : rkMode === "jadwal"
                      ? "Kode Poli BPJS"
                      : rkJnsKontrol === "1"
                      ? "Nomor Kartu BPJS"
                      : "Nomor SEP"}
                  </Label>
                  <Input
                    value={rkNomor}
                    onChange={(e) => setRkNomor(e.target.value)}
                    placeholder={rkMode === "jadwal" ? "Contoh: INT, ANA, OBG" : "Masukkan nomor..."}
                    onKeyDown={(e) => e.key === "Enter" && handleRunRencanaKontrol()}
                  />
                </div>
              )}
              <Button onClick={handleRunRencanaKontrol} size="sm" variant="brand" className="h-8 rounded-[5px] text-xs" disabled={loadingKey === "rk"}>
                {loadingKey === "rk" ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Search className="mr-1.5 h-3.5 w-3.5" />}
                Tampilkan Data
              </Button>
            </div>
          }
          resultMeta={rkListData ? <Badge variant="secondary">{rkListData.length} item</Badge> : null}
          result={
            rkListData ? (
              rkListData.length > 0 ? (
                <DataTable
                  columns={[
                    { header: "No. Surat Kontrol", accessorKey: "noSuratKontrol", cell: ({ row }) => <span className="font-mono text-xs">{row.original.noSuratKontrol}</span> },
                    { header: "Jenis", accessorKey: "namaJnsKontrol" },
                    { header: "Peserta", accessorKey: "nama" },
                    { header: "No. Kartu", accessorKey: "noKartu", cell: ({ row }) => <span className="font-mono text-xs">{row.original.noKartu}</span> },
                    { header: "Poli Tujuan", accessorKey: "namaPoliTujuan" },
                    { header: "Dokter", accessorKey: "namaDokter" },
                    { header: "Tgl Rencana", accessorKey: "tglRencanaKontrol" },
                    { header: "Terbit SEP", accessorKey: "terbitSEP", cell: ({ row }) => row.original.terbitSEP || "-" },
                  ]}
                  data={rkListData}
                  showSearch={true}
                  showPagination={true}
                  pageSize={8}
                />
              ) : (
                <EmptyResult title="Data tidak ditemukan" message="Tidak ada rencana kontrol pada rentang tanggal tersebut." />
              )
            ) : (
              <FriendlyResult data={rkGenericResult} />
            )
          }
        />
      </div>
    );
  }

  if (activeTab === "vclaim-fingerprint") {
    return (
      <div className="flex flex-col">
        <SubModeBar
          modes={[
            { key: "peserta", label: "Get Finger Print Peserta" },
            { key: "list", label: "Get List Finger Print" },
            { key: "random", label: "Random Question & Answer" },
          ]}
          active={fpMode}
          onChange={setFpMode}
        />
        <ToolWorkspace
          form={
            <div className="flex flex-wrap items-end gap-2.5">
              {fpMode !== "list" && (
                <div className="w-full sm:w-56">
                  <Label>Nomor Kartu BPJS</Label>
                  <Input
                    value={fpNoKartu}
                    onChange={(e) => setFpNoKartu(e.target.value)}
                    placeholder="0001234567890"
                    onKeyDown={(e) => e.key === "Enter" && handleRunFingerPrint()}
                  />
                </div>
              )}
              <div className="w-40">
                <Label>{fpMode === "random" ? "Tanggal SEP" : "Tanggal Pelayanan"}</Label>
                <Input type="date" value={fpTgl} onChange={(e) => setFpTgl(e.target.value)} />
              </div>
              <Button onClick={handleRunFingerPrint} size="sm" variant="brand" className="h-8 rounded-[5px] text-xs" disabled={loadingKey === "fp"}>
                {loadingKey === "fp" ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Fingerprint className="mr-1.5 h-3.5 w-3.5" />}
                {fpMode === "peserta" ? "Cek Finger Print" : fpMode === "list" ? "Muat List Harian" : "Ambil Random Question"}
              </Button>
            </div>
          }
          result={
            fpMode === "peserta" ? (
              fpStatusResult ? (
                <div className="space-y-3">
                  <div
                    className={cn(
                      "flex items-start gap-3 rounded-md border p-3 text-xs",
                      fpStatusResult.kode === "1"
                        ? "border-emerald-200 bg-emerald-50/70 text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200"
                        : "border-amber-200 bg-amber-50/70 text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200",
                    )}
                  >
                    {fpStatusResult.kode === "1" ? <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" /> : <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />}
                    <div>
                      <p className="font-semibold">
                        {fpStatusResult.kode === "1" ? "Sudah Validasi Biometrik (Kode 1)" : `Belum Validasi Biometrik (Kode ${fpStatusResult.kode || "0"})`}
                      </p>
                      <p className="mt-0.5">{fpStatusResult.status || "-"}</p>
                    </div>
                  </div>
                </div>
              ) : (
                <EmptyResult title="Belum ada pengecekan" message="Masukkan nomor kartu dan tanggal pelayanan lalu tekan Cek Finger Print." />
              )
            ) : fpMode === "list" ? (
              <FriendlyResult data={fpListResult} />
            ) : (
              <div className="space-y-4">
                {fpQuestions ? (
                  <>
                    <div className="space-y-2">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Pilihan Faskes Terdaftar (Klik untuk memilih PPK Peserta)
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {fpQuestions.map((f) => (
                          <button
                            key={f.kode}
                            type="button"
                            onClick={() => setFpAnswerPpkPst(f.kode)}
                            className={cn(
                              "text-left rounded-[5px] border px-3 py-2 text-xs transition-colors",
                              fpAnswerPpkPst === f.kode
                                ? "border-[var(--wa)] bg-[var(--wa-tint)]/55 font-semibold text-[var(--ink)]"
                                : "border-[var(--line)] bg-[var(--canvas)] hover:bg-[var(--subtle)]",
                            )}
                          >
                            <div className="font-mono text-[11px] text-[var(--ink-3)]">{f.kode}</div>
                            <div className="mt-0.5">{f.nama}</div>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="rounded-[6px] border border-[var(--line)] bg-[var(--subtle)] p-3.5 space-y-2.5 [&_label]:mb-1 [&_label]:block [&_label]:text-[11px] [&_label]:font-semibold [&_label]:uppercase [&_label]:tracking-wider [&_label]:text-[var(--ink-3)] [&_input]:h-8 [&_input]:rounded-[5px] [&_input]:bg-[var(--canvas)] [&_input]:text-xs [&_button[role=combobox]]:h-8 [&_button[role=combobox]]:rounded-[5px] [&_button[role=combobox]]:bg-[var(--canvas)] [&_button[role=combobox]]:text-xs">
                      <p className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">Kirim Random Answer Finger Print</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 items-end">
                        <div>
                          <Label>Jenis Pelayanan</Label>
                          <Select value={fpAnswerJenPel} onValueChange={setFpAnswerJenPel}>
                            <SelectTrigger><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="2">2 - Rawat Jalan</SelectItem>
                              <SelectItem value="1">1 - Rawat Inap</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div>
                          <Label>Tanggal Lahir Peserta</Label>
                          <Input type="date" value={fpAnswerTglLahir} onChange={(e) => setFpAnswerTglLahir(e.target.value)} />
                        </div>
                        <div>
                          <Label>PPK Terdaftar (Jawaban)</Label>
                          <Input value={fpAnswerPpkPst} onChange={(e) => setFpAnswerPpkPst(e.target.value)} placeholder="Kode Faskes terdaftar" />
                        </div>
                        <div>
                          <Label>PPK Pelayanan (Opsional)</Label>
                          <Input value={fpAnswerPpkPelSep} onChange={(e) => setFpAnswerPpkPelSep(e.target.value)} placeholder="Default PPK RS" />
                        </div>
                        <Button onClick={handleSubmitRandomAnswer} size="sm" variant="brand" className="h-8 rounded-[5px] text-xs" disabled={loadingKey === "fp-answer"}>
                          {loadingKey === "fp-answer" ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Send className="mr-1.5 h-3.5 w-3.5" />}
                          Kirim Jawaban
                        </Button>
                      </div>
                    </div>
                    {fpAnswerResult ? <FriendlyResult data={fpAnswerResult} /> : null}
                  </>
                ) : (
                  <EmptyResult title="Belum ada pertanyaan acak" message="Masukkan nomor kartu dan tanggal SEP lalu tekan Ambil Random Question." />
                )}
              </div>
            )
          }
        />
      </div>
    );
  }

  if (activeTab === "vclaim-sep-tools") {
    return (
      <div className="flex flex-col">
        <SubModeBar
          modes={[
            { key: "cbg", label: "Integrasi SEP & CBG" },
            { key: "internal", label: "SEP Internal" },
            { key: "updtglplg", label: "Update Tgl Pulang 2.0" },
            { key: "list-updtglplg", label: "List Update Tgl Pulang" },
            { key: "suplesi", label: "Suplesi Jasa Raharja" },
            { key: "kll", label: "Data KLL Induk" },
          ]}
          active={sepToolMode}
          onChange={(k) => {
            setSepToolMode(k);
            setSepToolResult(null);
            setSepInternalList(null);
          }}
        />
        <ToolWorkspace
          form={
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-end gap-2.5">
                {sepToolMode !== "list-updtglplg" && (
                  <div className="w-full sm:w-64">
                    <Label>{sepToolMode === "suplesi" || sepToolMode === "kll" ? "Nomor Kartu BPJS" : "Nomor SEP"}</Label>
                    <Input
                      value={sepToolNomor}
                      onChange={(e) => setSepToolNomor(e.target.value)}
                      placeholder={sepToolMode === "suplesi" || sepToolMode === "kll" ? "Masukkan No. Kartu BPJS" : "Masukkan No. SEP"}
                      onKeyDown={(e) => e.key === "Enter" && handleRunSepTool()}
                    />
                  </div>
                )}
                {sepToolMode === "suplesi" && (
                  <div className="w-40">
                    <Label>Tanggal Pelayanan</Label>
                    <Input type="date" value={sepToolTgl} onChange={(e) => setSepToolTgl(e.target.value)} />
                  </div>
                )}
                {sepToolMode === "list-updtglplg" && (
                  <>
                    <div className="w-32">
                      <Label>Bulan</Label>
                      <Select value={sepToolBulan} onValueChange={setSepToolBulan}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {Array.from({ length: 12 }).map((_, i) => (
                            <SelectItem key={i + 1} value={String(i + 1)}>Bulan {i + 1}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="w-24">
                      <Label>Tahun</Label>
                      <Input value={sepToolTahun} onChange={(e) => setSepToolTahun(e.target.value)} />
                    </div>
                    <div className="w-48">
                      <Label>Filter (Opsional)</Label>
                      <Input value={sepToolFilter} onChange={(e) => setSepToolFilter(e.target.value)} placeholder="Kata kunci / kosongkan" />
                    </div>
                  </>
                )}
                {sepToolMode === "updtglplg" && (
                  <>
                    <div className="w-52">
                      <Label>Status Pulang</Label>
                      <Select value={updStatusPulang} onValueChange={setUpdStatusPulang}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="1">1 - Atas Persetujuan Dokter</SelectItem>
                          <SelectItem value="3">3 - Atas Permintaan Sendiri</SelectItem>
                          <SelectItem value="4">4 - Meninggal</SelectItem>
                          <SelectItem value="5">5 - Lain-lain</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="w-40">
                      <Label>Tanggal Pulang</Label>
                      <Input type="date" value={updTglPulang} onChange={(e) => setUpdTglPulang(e.target.value)} />
                    </div>
                    <div className="w-44">
                      <Label>No. LP Manual (Jika KLL)</Label>
                      <Input value={updNoLPManual} onChange={(e) => setUpdNoLPManual(e.target.value)} placeholder="Opsional" />
                    </div>
                  </>
                )}
                <Button onClick={handleRunSepTool} size="sm" variant="brand" className="h-8 rounded-[5px] text-xs" disabled={loadingKey === "sep-tool"}>
                  {loadingKey === "sep-tool" ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Search className="mr-1.5 h-3.5 w-3.5" />}
                  {sepToolMode === "updtglplg" ? "Update Tgl Pulang" : "Jalankan"}
                </Button>
              </div>
              {sepToolMode === "updtglplg" && updStatusPulang === "4" && (
                <div className="flex flex-wrap items-end gap-2.5 pt-1">
                  <div className="w-56">
                    <Label>No. Surat Meninggal</Label>
                    <Input value={updNoSuratMeninggal} onChange={(e) => setUpdNoSuratMeninggal(e.target.value)} placeholder="Wajib jika meninggal" />
                  </div>
                  <div className="w-40">
                    <Label>Tanggal Meninggal</Label>
                    <Input type="date" value={updTglMeninggal} onChange={(e) => setUpdTglMeninggal(e.target.value)} />
                  </div>
                </div>
              )}
            </div>
          }
          result={
            sepToolMode === "internal" && sepInternalList ? (
              sepInternalList.length > 0 ? (
                <DataTable
                  columns={[
                    { header: "No. Surat", accessorKey: "nosurat", cell: ({ row }) => <span className="font-mono text-xs">{row.original.nosurat || "-"}</span> },
                    { header: "Tgl Rujuk Internal", accessorKey: "tglrujukinternal" },
                    { header: "Poli Asal", accessorKey: "nmpoliasal" },
                    { header: "Poli Tujuan", accessorKey: "nmtujuanrujuk", cell: ({ row }) => `${row.original.nmtujuanrujuk || "-"} (${row.original.kdpolituj || row.original.tujuanrujuk || "-"})` },
                    { header: "Dokter", accessorKey: "nmdokter" },
                    { header: "Diagnosa", accessorKey: "nmdiag" },
                    {
                      header: "Aksi",
                      id: "actions",
                      cell: ({ row }) => (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-xs text-destructive hover:text-destructive"
                          onClick={() => setSepInternalDeleteRow(row.original)}
                        >
                          <Trash2 className="h-3.5 w-3.5 mr-1" />
                          Hapus
                        </Button>
                      ),
                    },
                  ]}
                  data={sepInternalList}
                  showSearch={true}
                  showPagination={true}
                  pageSize={8}
                />
              ) : (
                <EmptyResult title="Tidak ada SEP Internal" message="Tidak ditemukan rujukan SEP internal untuk nomor SEP tersebut." />
              )
            ) : (
              <FriendlyResult data={sepToolResult} />
            )
          }
        />

        <AlertDialog open={!!sepInternalDeleteRow} onOpenChange={(open) => !open && setSepInternalDeleteRow(null)}>
          <AlertDialogContent className="max-w-sm">
            <AlertDialogHeader>
              <AlertDialogTitle className="text-sm">Hapus SEP Internal?</AlertDialogTitle>
              <AlertDialogDescription className="text-xs">
                SEP Internal nomor surat <span className="font-mono font-semibold">{sepInternalDeleteRow?.nosurat}</span> ke poli{" "}
                <span className="font-semibold">{sepInternalDeleteRow?.nmtujuanrujuk}</span> akan dihapus dari BPJS VClaim.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className="h-8 text-xs">Batal</AlertDialogCancel>
              <AlertDialogAction
                className="h-8 text-xs bg-destructive text-destructive-foreground hover:bg-destructive/90"
                disabled={loadingKey === "delete-sep-internal"}
                onClick={handleConfirmDeleteSEPInternal}
              >
                {loadingKey === "delete-sep-internal" ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" /> : null}
                Hapus
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    );
  }

  if (activeTab === "vclaim-monitoring") {
    return (
      <div className="flex flex-col">
        <SubModeBar
          modes={[
            { key: "kunjungan", label: "Data Kunjungan" },
            { key: "klaim", label: "Data Klaim" },
            { key: "histori", label: "Histori Pelayanan Peserta" },
            { key: "jasaraharja", label: "Klaim Jasa Raharja" },
          ]}
          active={monMode}
          onChange={(k) => {
            setMonMode(k);
            setMonResult(null);
          }}
        />
        <ToolWorkspace
          form={
            <div className="flex flex-wrap items-end gap-2.5">
              {monMode === "histori" && (
                <div className="w-full sm:w-56">
                  <Label>Nomor Kartu BPJS</Label>
                  <Input
                    value={monNoKartu}
                    onChange={(e) => setMonNoKartu(e.target.value)}
                    placeholder="0001234567890"
                    onKeyDown={(e) => e.key === "Enter" && handleRunMonitoring()}
                  />
                </div>
              )}
              <div className="w-40">
                <Label>
                  {monMode === "kunjungan" ? "Tanggal SEP" : monMode === "klaim" ? "Tanggal Pulang" : "Tanggal Mulai"}
                </Label>
                <Input type="date" value={monTgl} onChange={(e) => setMonTgl(e.target.value)} />
              </div>
              {(monMode === "histori" || monMode === "jasaraharja") && (
                <div className="w-40">
                  <Label>Tanggal Akhir</Label>
                  <Input type="date" value={monTglAkhir} onChange={(e) => setMonTglAkhir(e.target.value)} />
                </div>
              )}
              {monMode !== "histori" && (
                <div className="w-40">
                  <Label>Jenis Pelayanan</Label>
                  <Select value={monJnsPelayanan} onValueChange={setMonJnsPelayanan}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="1">1 - Rawat Inap</SelectItem>
                      <SelectItem value="2">2 - Rawat Jalan</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}
              {monMode === "klaim" && (
                <div className="w-48">
                  <Label>Status Klaim</Label>
                  <Select value={monStatusKlaim} onValueChange={setMonStatusKlaim}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="1">1 - Proses Verifikasi</SelectItem>
                      <SelectItem value="2">2 - Pending Verifikasi</SelectItem>
                      <SelectItem value="3">3 - Klaim</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}
              <Button onClick={handleRunMonitoring} size="sm" variant="brand" className="h-8 rounded-[5px] text-xs" disabled={loadingKey === "monitoring"}>
                {loadingKey === "monitoring" ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Search className="mr-1.5 h-3.5 w-3.5" />}
                Tampilkan Monitoring
              </Button>
            </div>
          }
          resultMeta={monResult ? <Badge variant="secondary">{monResult.length} data</Badge> : null}
          result={<FriendlyResult data={monResult} />}
        />
      </div>
    );
  }

  if (activeTab === "vclaim-prb-lpk") {
    return (
      <div className="flex flex-col">
        <SubModeBar
          modes={[
            { key: "prb-srb", label: "Cari PRB (No. SRB)" },
            { key: "prb-tgl", label: "PRB per Tanggal SRB" },
            { key: "prb-potensi", label: "Rekap Potensi PRB" },
            { key: "lpk", label: "Data LPK (Klaim)" },
          ]}
          active={prbMode}
          onChange={(k) => {
            setPrbMode(k);
            setPrbLpkResult(null);
          }}
        />
        <ToolWorkspace
          form={
            <div className="flex flex-wrap items-end gap-2.5">
              {prbMode === "prb-srb" && (
                <>
                  <div className="w-44">
                    <Label>Nomor SRB</Label>
                    <Input value={prbNoSrb} onChange={(e) => setPrbNoSrb(e.target.value)} placeholder="Contoh: 9419118" />
                  </div>
                  <div className="w-56">
                    <Label>Nomor SEP</Label>
                    <Input value={prbNoSep} onChange={(e) => setPrbNoSep(e.target.value)} placeholder="Masukkan No. SEP" onKeyDown={(e) => e.key === "Enter" && handleRunPrbLpk()} />
                  </div>
                </>
              )}
              {(prbMode === "prb-tgl" || prbMode === "lpk") && (
                <div className="w-40">
                  <Label>{prbMode === "lpk" ? "Tanggal Masuk" : "Tanggal Mulai"}</Label>
                  <Input type="date" value={prbTglMulai} onChange={(e) => setPrbTglMulai(e.target.value)} />
                </div>
              )}
              {prbMode === "prb-tgl" && (
                <div className="w-40">
                  <Label>Tanggal Akhir</Label>
                  <Input type="date" value={prbTglAkhir} onChange={(e) => setPrbTglAkhir(e.target.value)} />
                </div>
              )}
              {prbMode === "lpk" && (
                <div className="w-40">
                  <Label>Jenis Pelayanan</Label>
                  <Select value={lpkJnsPelayanan} onValueChange={setLpkJnsPelayanan}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="1">1 - Rawat Inap</SelectItem>
                      <SelectItem value="2">2 - Rawat Jalan</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}
              {prbMode === "prb-potensi" && (
                <>
                  <div className="w-32">
                    <Label>Bulan</Label>
                    <Select value={prbBulan} onValueChange={setPrbBulan}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {Array.from({ length: 12 }).map((_, i) => (
                          <SelectItem key={i + 1} value={String(i + 1)}>Bulan {i + 1}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="w-24">
                    <Label>Tahun</Label>
                    <Input value={prbTahun} onChange={(e) => setPrbTahun(e.target.value)} />
                  </div>
                </>
              )}
              <Button onClick={handleRunPrbLpk} size="sm" variant="brand" className="h-8 rounded-[5px] text-xs" disabled={loadingKey === "prb-lpk"}>
                {loadingKey === "prb-lpk" ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Search className="mr-1.5 h-3.5 w-3.5" />}
                Cari Data
              </Button>
            </div>
          }
          result={<FriendlyResult data={prbLpkResult} />}
        />
      </div>
    );
  }

  return null;
}
