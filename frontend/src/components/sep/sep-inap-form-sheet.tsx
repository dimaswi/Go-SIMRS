import { useState, useEffect, useRef } from "react";
import { format } from "date-fns";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetFooter,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Combobox } from "@/components/ui/combobox";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import {
  Loader2,
  Search,
  FileCheck,
  Calendar,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
} from "lucide-react";
import {
  vclaimApi,
  type VClaimPeserta,
  type VClaimSEP,
  type SPRILocal,
  type SEPLocal,
} from "@/lib/api/vclaim";
import { SEP_OPTIONS, type SEPOptionItem } from "@/lib/sep-options";
import { formatPatientName } from "@/lib/print-utils";
import { SearchModal } from "./search-modal";
import { SKDPModal, type SKDPData } from "./skdp-modal";

function toComboOptions(options: SEPOptionItem[]) {
  return options.map((opt) => ({ value: opt.kode, label: opt.nama }));
}

export interface SEPInapFormSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  patient: {
    id: number;
    no_rm: string;
    nama_lengkap: string;
    nik?: string;
    no_bpjs?: string;
    tanggal_lahir?: string;
    jenis_kelamin?: string;
    no_telepon?: string;
    kelas_bpjs?: string;
    status_perkawinan?: string;
  };
  registrationId?: number;
  visitId?: number;
  spri?: SPRILocal | null;
  outpatientSEP?: SEPLocal | null;
  onSEPCreated?: (noSEP: string, sepData: any) => void;
}

export function SEPInapFormSheet({
  open,
  onOpenChange,
  patient,
  registrationId,
  visitId,
  spri,
  outpatientSEP,
  onSEPCreated,
}: SEPInapFormSheetProps) {
  const { toast } = useToast();
  const today = format(new Date(), "yyyy-MM-dd");
  const canAssignExisting = (registrationId || 0) > 0 || (visitId || 0) > 0;

  const [entryMode, setEntryMode] = useState<"form" | "search">("form");
  const [loadingPeserta, setLoadingPeserta] = useState(false);
  const [loadingSubmit, setLoadingSubmit] = useState(false);

  const [peserta, setPeserta] = useState<VClaimPeserta | null>(null);
  const [pesertaError, setPesertaError] = useState<string | null>(null);

  // Modals
  const [skdpModalOpen, setSkdpModalOpen] = useState(false);
  const [dokterModalOpen, setDokterModalOpen] = useState(false);
  const [diagnosaModalOpen, setDiagnosaModalOpen] = useState(false);

  // Form fields (khusus Rawat Inap)
  const [noKartu, setNoKartu] = useState(patient.no_bpjs || "");
  const [tglSEP, setTglSEP] = useState(today);
  const [noSuratKontrol, setNoSuratKontrol] = useState("");
  const [noRujukan, setNoRujukan] = useState("");
  const [tglRujukan, setTglRujukan] = useState(today);
  const [tglRujukanTouched, setTglRujukanTouched] = useState(false);
  const [klsRawatHak, setKlsRawatHak] = useState(patient.kelas_bpjs || "3");
  const [klsRawatNaik, setKlsRawatNaik] = useState("");
  const [pembiayaan, setPembiayaan] = useState("");
  const [kodeDPJP, setKodeDPJP] = useState("");
  const [namaDPJP, setNamaDPJP] = useState("");
  const [diagAwal, setDiagAwal] = useState("");
  const [namaDiagnosa, setNamaDiagnosa] = useState("");
  const [lakaLantas, setLakaLantas] = useState("0");
  const [tujuanKunj, setTujuanKunj] = useState("0");
  const [flagProcedure, setFlagProcedure] = useState("");
  const [kdPenunjang, setKdPenunjang] = useState("");
  const [assesmentPel, setAssesmentPel] = useState("");
  const [noTelp, setNoTelp] = useState(patient.no_telepon || "");
  const [catatan, setCatatan] = useState("");

  // Search existing SEP mode
  const [searchNoSEP, setSearchNoSEP] = useState("");
  const [searchingSEP, setSearchingSEP] = useState(false);
  const [assigningSEP, setAssigningSEP] = useState(false);
  const [searchSEPError, setSearchSEPError] = useState("");
  const [searchedSEP, setSearchedSEP] = useState<VClaimSEP | null>(null);

  const hasFetchedRef = useRef(false);

  // Reset & prefill saat drawer dibuka
  useEffect(() => {
    if (open) {
      const now = new Date();
      const nowDate = format(now, "yyyy-MM-dd");
      setEntryMode("form");
      setPeserta(null);
      setPesertaError(null);
      setNoKartu(patient.no_bpjs || "");
      setTglSEP(nowDate);
      setNoRujukan(format(now, "yyyyMMddHHmmss"));
      setTglRujukan(nowDate);
      setTglRujukanTouched(false);
      setKlsRawatHak(patient.kelas_bpjs || "3");
      setKlsRawatNaik("");
      setPembiayaan("");
      setNoTelp(patient.no_telepon || "");
      setLakaLantas("0");
      setTujuanKunj("0");
      setFlagProcedure("");
      setKdPenunjang("");
      setAssesmentPel("");
      setCatatan("");

      // Prefill dari SPRI / SEP Rajal sebelumnya
      setNoSuratKontrol(spri?.is_bpjs ? spri.no_spri : "");
      setKodeDPJP(spri?.kode_dokter || "");
      setNamaDPJP(spri?.nama_dokter || "");
      setDiagAwal(spri?.kode_diagnosa || outpatientSEP?.diag_awal || "");
      setNamaDiagnosa(
        spri?.nama_diagnosa ||
          outpatientSEP?.nama_diagnosa ||
          spri?.kode_diagnosa ||
          outpatientSEP?.diag_awal ||
          ""
      );

      // Reset search mode
      setSearchNoSEP("");
      setSearchingSEP(false);
      setAssigningSEP(false);
      setSearchSEPError("");
      setSearchedSEP(null);
    } else {
      hasFetchedRef.current = false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Fallback load SPRI dari API jika prop spri belum tersedia
  useEffect(() => {
    if (!open || spri?.no_spri) return;
    if (!registrationId && !visitId) return;

    let cancelled = false;
    const loadSPRI = async () => {
      let fetched: SPRILocal | null = null;
      if (registrationId) {
        try {
          const res = await vclaimApi.getSPRIByRegistration(registrationId);
          fetched = res.data?.data || null;
        } catch {
          // ignore
        }
      }
      if (!fetched && visitId) {
        try {
          const res = await vclaimApi.getSPRIByVisit(visitId);
          fetched = res.data?.data || null;
        } catch {
          // ignore
        }
      }
      if (cancelled || !fetched) return;

      if (fetched.is_bpjs && fetched.no_spri) {
        setNoSuratKontrol((prev) => prev || fetched!.no_spri);
      }
      if (fetched.kode_diagnosa) {
        setDiagAwal((prev) => prev || fetched!.kode_diagnosa || "");
        setNamaDiagnosa(
          (prev) => prev || fetched!.nama_diagnosa || fetched!.kode_diagnosa || ""
        );
      }
      if (fetched.kode_dokter) {
        setKodeDPJP((prev) => prev || fetched!.kode_dokter || "");
        setNamaDPJP((prev) => prev || fetched!.nama_dokter || "");
      }
    };

    loadSPRI();
    return () => {
      cancelled = true;
    };
  }, [open, spri, registrationId, visitId]);

  // Auto cek kepesertaan saat drawer terbuka
  useEffect(() => {
    if (open && patient.no_bpjs && !hasFetchedRef.current) {
      hasFetchedRef.current = true;
      fetchKepesertaan(patient.no_bpjs, tglSEP || today);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, patient.no_bpjs]);

  const fetchKepesertaan = async (kartuBpjs: string, tglPelayanan: string) => {
    if (!kartuBpjs) return;
    setLoadingPeserta(true);
    setPesertaError(null);
    try {
      const res = await vclaimApi.getPesertaByNoKartu(kartuBpjs, tglPelayanan);
      const data = res.data.data;
      if (!data) throw new Error("Data peserta tidak ditemukan");

      setPeserta(data);
      if (data.hakKelas?.kode) {
        setKlsRawatHak(String(data.hakKelas.kode));
      }
      if (data.mr?.noTelepon) {
        setNoTelp(data.mr.noTelepon);
      }
      toast({
        title: "Peserta Ditemukan",
        description: `${data.nama} - ${data.statusPeserta?.keterangan || "N/A"} - Kelas ${data.hakKelas?.keterangan || "N/A"}`,
      });
    } catch (error: any) {
      setPeserta(null);
      const msg = error.response?.data?.error || error.message || "Gagal mengambil data peserta";
      setPesertaError(msg);
      toast({
        variant: "destructive",
        title: "Peserta Tidak Ditemukan",
        description: msg,
      });
    } finally {
      setLoadingPeserta(false);
    }
  };

  // Search Dokter DPJP khusus Rawat Inap (jnsPelayanan = "1")
  const handleSearchDokter = async (keyword: string) => {
    if (!keyword.trim()) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Masukkan kode spesialis (contoh: INT, BED, ANA, PD)",
      });
      return [];
    }
    try {
      const res = await vclaimApi.searchDokterDPJP("1", tglSEP || today, keyword.trim());
      return res.data.data || [];
    } catch {
      return [];
    }
  };

  const handleSearchDiagnosa = async (keyword: string) => {
    try {
      const res = await vclaimApi.searchDiagnosa(keyword);
      return res.data.data || [];
    } catch {
      return [];
    }
  };

  const handleFetchSKDP = async (bulan?: string, tahun?: string): Promise<SKDPData[]> => {
    if (!noKartu) {
      toast({ variant: "destructive", title: "Error", description: "No. kartu BPJS kosong" });
      return [];
    }
    try {
      const b = bulan || String(new Date().getMonth() + 1).padStart(2, "0");
      const t = tahun || String(new Date().getFullYear());
      const res = await vclaimApi.getListRencanaKontrol(noKartu, { bulan: b, tahun: t });
      const list = res.data.data || [];
      return list.map((item) => ({
        noSuratKontrol: item.noSuratKontrol || "",
        jnsPelayanan: item.jnsPelayanan || "",
        jnsKontrol: item.jnsKontrol || "",
        namaJnsKontrol: item.namaJnsKontrol || "",
        tglRencanaKontrol: item.tglRencanaKontrol || "",
        tglTerbitKontrol: item.tglTerbitKontrol || "",
        noSepAsalKontrol: item.noSepAsalKontrol || "",
        poliAsal: item.poliAsal || "",
        namaPoliAsal: item.namaPoliAsal || "",
        poliTujuan: item.poliTujuan || "",
        namaPoliTujuan: item.namaPoliTujuan || "",
        kodePoliTujuan: item.poliTujuan || "",
        tglSEP: item.tglSEP || "",
        kodeDokter: item.kodeDokter || "",
        namaDokter: item.namaDokter || "",
        noKartu: item.noKartu || "",
        nama: item.nama || "",
        terbitSEP: item.terbitSEP || "",
      }));
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Gagal",
        description: error.response?.data?.error || "Gagal mengambil daftar SPRI/SKDP",
      });
      return [];
    }
  };

  const handleSubmitSEP = async () => {
    if (!peserta) {
      toast({ variant: "destructive", title: "Error", description: "Cek kepesertaan BPJS terlebih dahulu" });
      return;
    }
    if (!tglSEP) {
      toast({ variant: "destructive", title: "Error", description: "Tanggal SEP wajib diisi" });
      return;
    }
    if (!tglRujukan) {
      toast({ variant: "destructive", title: "Error", description: "Tanggal Rujukan wajib diisi" });
      return;
    }
    if (!noSuratKontrol) {
      toast({ variant: "destructive", title: "Error", description: "Nomor SPRI wajib diisi untuk SEP Rawat Inap" });
      return;
    }
    if (!diagAwal) {
      toast({ variant: "destructive", title: "Error", description: "Pilih diagnosa awal (ICD-10)" });
      return;
    }

    setLoadingSubmit(true);
    try {
      const sepRequest = {
        no_kartu: peserta.noKartu,
        no_mr: patient.no_rm,
        no_telp: noTelp,
        registration_id: registrationId || 0,
        visit_id: visitId || 0,
        patient_id: patient.id,
        tgl_sep: tglSEP,
        jns_pelayanan: "1", // Selalu Rawat Inap
        kls_rawat_hak: klsRawatHak,
        kls_rawat_naik: klsRawatNaik || "",
        pembiayaan: klsRawatNaik ? pembiayaan || "" : "",
        penanggung_jawab: "",
        asal_rujukan: "2", // Faskes 2 / Internal RS
        no_rujukan: noRujukan || format(new Date(), "yyyyMMddHHmmss"),
        tgl_rujukan: tglRujukan,
        ppk_rujukan: "",
        kode_poli: "", // Kosong untuk Rawat Inap
        nama_poli: "",
        poli_eks: "0",
        kode_dpjp: kodeDPJP,
        nama_dpjp: namaDPJP,
        diag_awal: diagAwal,
        nama_diagnosa: namaDiagnosa,
        laka_lantas: lakaLantas,
        no_lp: "",
        tgl_kejadian: "",
        ket_kejadian: "",
        suplesi: "0",
        no_sep_suplesi: "",
        kd_propinsi: "",
        kd_kabupaten: "",
        kd_kecamatan: "",
        cob: "0",
        katarak: "0",
        tujuan_kunj: tujuanKunj || "0",
        flag_procedure: flagProcedure || "",
        kd_penunjang: kdPenunjang || "",
        assesment_pel: assesmentPel || "",
        no_surat_kontrol: noSuratKontrol,
        catatan: catatan,
      };

      const res = await vclaimApi.createSEP(sepRequest as any);
      const sepResult = res.data.data as any;
      const noSep = sepResult?.no_sep || sepResult?.noSep;

      toast({
        title: "SEP Rawat Inap Berhasil Dibuat",
        description: `No. SEP: ${noSep}`,
      });

      onSEPCreated?.(noSep, sepResult);
      onOpenChange(false);
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Gagal Membuat SEP Rawat Inap",
        description: error.response?.data?.error || error.message || "Terjadi kesalahan saat membuat SEP",
      });
    } finally {
      setLoadingSubmit(false);
    }
  };

  const handleSearchSEPForAssign = async () => {
    const cleanNoSEP = searchNoSEP.trim();
    if (!cleanNoSEP) {
      setSearchSEPError("Masukkan nomor SEP terlebih dahulu");
      return;
    }
    setSearchingSEP(true);
    setSearchSEPError("");
    setSearchedSEP(null);
    try {
      const res = await vclaimApi.getSEP(cleanNoSEP);
      const data = res.data.data;
      if (!data?.noSep) {
        setSearchSEPError("Data SEP tidak ditemukan di VClaim");
        return;
      }
      setSearchedSEP(data);
    } catch (error: any) {
      setSearchSEPError(error.response?.data?.error || "Gagal mencari SEP di VClaim");
    } finally {
      setSearchingSEP(false);
    }
  };

  const handleAssignSearchedSEP = async () => {
    if (!searchedSEP?.noSep) return;
    setAssigningSEP(true);
    try {
      const importRes = await vclaimApi.importSEP({
        no_sep: searchedSEP.noSep,
        no_kartu: searchedSEP.peserta?.noKartu || noKartu,
        nama_pasien: searchedSEP.peserta?.nama || patient.nama_lengkap,
        nik: searchedSEP.peserta?.nik || patient.nik || "",
        tgl_lahir: searchedSEP.peserta?.tglLahir || patient.tanggal_lahir || "",
        jenis_kelamin: searchedSEP.peserta?.jnsKelamin || patient.jenis_kelamin || "",
        tgl_sep: searchedSEP.tglSep || tglSEP,
        jns_pelayanan: searchedSEP.jnsPelayanan || "1",
        kls_rawat_hak: searchedSEP.peserta?.klsRawat?.klsRawatHak || klsRawatHak,
        no_mr: searchedSEP.peserta?.noMr || patient.no_rm || "",
        kode_poli: "",
        nama_poli: searchedSEP.poli || "",
        diag_awal: diagAwal || "",
        nama_diagnosa: searchedSEP.diagnosa || "",
        catatan: searchedSEP.catatan || "",
        patient_id: patient.id,
        registration_id: registrationId || 0,
        visit_id: visitId || 0,
      });

      toast({
        title: "SEP Berhasil Ditambahkan",
        description: `No. SEP: ${searchedSEP.noSep}`,
      });
      onSEPCreated?.(searchedSEP.noSep, {
        ...(importRes.data?.data || {}),
        noSep: searchedSEP.noSep,
        tglSep: searchedSEP.tglSep,
        diagnosa: { nama: searchedSEP.diagnosa || "-" },
      });
      onOpenChange(false);
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Gagal Assign SEP",
        description: error.response?.data?.error || "Terjadi kesalahan saat assign SEP",
      });
    } finally {
      setAssigningSEP(false);
    }
  };

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent className="flex h-full w-full flex-col gap-0 p-0 sm:w-[760px] sm:max-w-[760px] bg-[var(--subtle)] border-l border-[var(--line)]">
          <div className="flex flex-col border-b border-[var(--line)] bg-[var(--canvas)] px-5 py-3.5 pr-12 shrink-0">
            <SheetHeader className="flex flex-row items-center justify-between gap-3 space-y-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="size-8 rounded-[6px] bg-[var(--wa-tint)] text-[var(--wa)] border border-[var(--wa)]/15 flex items-center justify-center shrink-0">
                  <FileCheck className="h-4 w-4" />
                </div>
                <div className="min-w-0 space-y-0.5 text-left">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h4 className="text-sm font-bold uppercase tracking-tight text-[var(--ink)] leading-tight">Form SEP Rawat Inap</h4>
                    <Badge variant="outline" className="h-4 rounded-[4px] px-1.5 text-[10px] font-mono border-blue-200 bg-blue-50 text-blue-700">
                      Ranap (SPRI)
                    </Badge>
                    <Badge
                      variant={peserta ? "info" : pesertaError ? "destructive" : "secondary"}
                      className="h-4 rounded-[4px] px-1.5 text-[10px]"
                    >
                      {loadingPeserta
                        ? "Mengecek..."
                        : peserta
                        ? "Peserta Aktif"
                        : pesertaError
                        ? "Peserta Error"
                        : "Belum Verifikasi"}
                    </Badge>
                  </div>
                  <p className="text-[11px] font-mono text-[var(--ink-3)] truncate">
                    {formatPatientName(
                      patient.nama_lengkap,
                      patient.jenis_kelamin,
                      patient.status_perkawinan,
                      patient.tanggal_lahir
                    )}{" "}
                    &bull; RM {patient.no_rm} &bull; BPJS {noKartu || "-"}
                  </p>
                </div>
              </div>

              {canAssignExisting && (
                <div className="inline-flex items-center rounded-[6px] border border-[var(--line)] bg-[var(--rail)] p-0.5 shrink-0">
                  {(
                    [
                      { value: "form", label: "Form SEP" },
                      { value: "search", label: "Cari Data" },
                    ] as const
                  ).map((opt) => {
                    const active = entryMode === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setEntryMode(opt.value)}
                        className={cn(
                          "h-7 rounded-[4px] px-2.5 text-xs transition-colors",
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
              )}
            </SheetHeader>
          </div>

          <ScrollArea className="flex-1">
            {canAssignExisting && entryMode === "search" ? (
              <div className="px-6 py-4 space-y-4">
                <div className="flex gap-2">
                  <Input
                    value={searchNoSEP}
                    onChange={(e) => {
                      setSearchNoSEP(e.target.value);
                      if (searchSEPError) setSearchSEPError("");
                    }}
                    placeholder="Masukkan nomor SEP yang sudah terbit"
                    className="h-9"
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleSearchSEPForAssign();
                      }
                    }}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    className="h-9 w-9 px-0"
                    onClick={handleSearchSEPForAssign}
                    disabled={searchingSEP || !searchNoSEP.trim()}
                  >
                    {searchingSEP ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                  </Button>
                </div>

                {searchSEPError && (
                  <div className="flex items-center gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{searchSEPError}</span>
                  </div>
                )}

                {searchedSEP && (
                  <div className="rounded-lg border p-4 space-y-3 text-xs">
                    <div className="flex items-center justify-between border-b pb-2">
                      <div>
                        <span className="text-muted-foreground">No. SEP</span>
                        <p className="font-mono text-sm font-semibold">{searchedSEP.noSep}</p>
                      </div>
                      <Badge variant="outline">
                        {searchedSEP.jnsPelayanan === "1" ? "Rawat Inap" : "Rawat Jalan"}
                      </Badge>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <span className="text-muted-foreground">Tanggal SEP</span>
                        <p className="font-medium">{searchedSEP.tglSep || "-"}</p>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Peserta</span>
                        <p className="font-medium">{searchedSEP.peserta?.nama || "-"}</p>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Diagnosa</span>
                        <p className="font-medium">{searchedSEP.diagnosa || "-"}</p>
                      </div>
                      <div>
                        <span className="text-muted-foreground">Kelas Rawat</span>
                        <p className="font-medium">{searchedSEP.peserta?.klsRawat?.klsRawatHak || "-"}</p>
                      </div>
                    </div>
                    <div className="flex justify-end pt-2">
                      <Button type="button" onClick={handleAssignSearchedSEP} disabled={assigningSEP}>
                        {assigningSEP ? (
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        ) : (
                          <CheckCircle2 className="mr-2 h-4 w-4" />
                        )}
                        Gunakan SEP Ini
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {/* === 1. KEPESERTAAN & SPRI === */}
                <div className="px-6 py-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Kepesertaan &amp; SPRI Rawat Inap
                    </span>
                    {noKartu && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 text-xs px-2"
                        onClick={() => fetchKepesertaan(noKartu, tglSEP || today)}
                        disabled={loadingPeserta}
                      >
                        <RefreshCw className={cn("mr-1.5 h-3.5 w-3.5", loadingPeserta && "animate-spin")} />
                        Cek Kepesertaan
                      </Button>
                    )}
                  </div>

                  {pesertaError && (
                    <div className="flex items-center gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <span>{pesertaError}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 [&_label]:text-[11px] [&_label]:font-semibold [&_label]:uppercase [&_label]:tracking-wider [&_label]:text-[var(--ink-2)]">
                    <div className="space-y-1">
                      <Label>Tanggal SEP *</Label>
                      <Input
                        type="date"
                        value={tglSEP}
                        onChange={(e) => {
                          const newDate = e.target.value;
                          setTglSEP(newDate);
                          if (!tglRujukanTouched && newDate) {
                            setTglRujukan(newDate);
                          }
                        }}
                        className="h-8 rounded-[5px] text-xs bg-[var(--canvas)]"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Nomor SPRI *</Label>
                      <div className="relative">
                        <Input
                          value={noSuratKontrol}
                          onChange={(e) => setNoSuratKontrol(e.target.value)}
                          placeholder="Nomor SPRI BPJS"
                          className="h-8 pr-8 rounded-[5px] text-xs font-mono bg-[var(--canvas)]"
                        />
                        <button
                          type="button"
                          onClick={() => noKartu && setSkdpModalOpen(true)}
                          className="absolute right-2.5 top-2 text-[var(--ink-3)] hover:text-[var(--ink)]"
                          title="Cari SPRI dari BPJS"
                        >
                          <Calendar className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="space-y-1">
                      <Label>Tanggal Rujukan Internal *</Label>
                      <Input
                        type="date"
                        value={tglRujukan}
                        onChange={(e) => {
                          setTglRujukanTouched(true);
                          setTglRujukan(e.target.value);
                        }}
                        className="h-8 rounded-[5px] text-xs bg-[var(--canvas)]"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>No. Rujukan Internal</Label>
                      <Input
                        value={noRujukan}
                        onChange={(e) => setNoRujukan(e.target.value)}
                        placeholder="Auto-generated"
                        className="h-8 rounded-[5px] text-xs font-mono bg-[var(--canvas)]"
                      />
                    </div>
                  </div>

                  <div className={cn("grid grid-cols-1 gap-3 [&_label]:text-[11px] [&_label]:font-semibold [&_label]:uppercase [&_label]:tracking-wider [&_label]:text-[var(--ink-2)]", klsRawatNaik ? "sm:grid-cols-2" : "sm:grid-cols-3")}>
                    <div className="space-y-1">
                      <Label>Kelas Rawat Hak *</Label>
                      <Combobox
                        options={toComboOptions(SEP_OPTIONS.kelasRawat)}
                        value={klsRawatHak}
                        onValueChange={setKlsRawatHak}
                        placeholder="Pilih"
                        className="h-8 rounded-[5px] text-xs bg-[var(--canvas)]"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Naik Kelas</Label>
                      <Combobox
                        options={toComboOptions(SEP_OPTIONS.kelasRawatNaik)}
                        value={klsRawatNaik}
                        onValueChange={(val) => {
                          setKlsRawatNaik(val);
                          if (!val) setPembiayaan("");
                        }}
                        placeholder="Tidak naik"
                        className="h-8 rounded-[5px] text-xs bg-[var(--canvas)]"
                      />
                    </div>
                    {klsRawatNaik && (
                      <div className="space-y-1">
                        <Label>Pembiayaan Naik Kelas</Label>
                        <Combobox
                          options={toComboOptions(SEP_OPTIONS.pembiayaanNaikKelas)}
                          value={pembiayaan}
                          onValueChange={setPembiayaan}
                          placeholder="Pilih"
                          className="h-8 rounded-[5px] text-xs bg-[var(--canvas)]"
                        />
                      </div>
                    )}
                    <div className="space-y-1">
                      <Label>No. Telepon</Label>
                      <Input
                        value={noTelp}
                        onChange={(e) => setNoTelp(e.target.value)}
                        placeholder="08xxxxxxxxxx"
                        className="h-8 rounded-[5px] text-xs font-mono bg-[var(--canvas)]"
                      />
                    </div>
                  </div>
                </div>

                {/* === 2. DOKTER DPJP & DIAGNOSA === */}
                <div className="px-5 py-4 bg-[var(--canvas)] space-y-3 [&_label]:text-[11px] [&_label]:font-semibold [&_label]:uppercase [&_label]:tracking-wider [&_label]:text-[var(--ink-2)]">
                  <div className="border-l-2 border-[var(--wa)] pl-2.5 text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                    Dokter DPJP &amp; Diagnosa
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label>Dokter DPJP</Label>
                      <div className="relative">
                        <Input
                          value={namaDPJP ? `${kodeDPJP} - ${namaDPJP}` : kodeDPJP || ""}
                          placeholder="Klik untuk cari dokter DPJP (misal: INT)"
                          readOnly
                          className="h-8 pr-8 rounded-[5px] text-xs cursor-pointer bg-[var(--canvas)]"
                          onClick={() => setDokterModalOpen(true)}
                        />
                        <Search className="pointer-events-none absolute right-2.5 top-2 h-3.5 w-3.5 text-[var(--ink-3)]" />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <Label>Diagnosa Awal (ICD-10) *</Label>
                      <div className="relative">
                        <Input
                          value={
                            diagAwal
                              ? namaDiagnosa && namaDiagnosa !== diagAwal
                                ? `${diagAwal} - ${namaDiagnosa}`
                                : diagAwal
                              : ""
                          }
                          placeholder="Pilih diagnosa awal"
                          readOnly
                          className="h-8 pr-8 rounded-[5px] text-xs cursor-pointer bg-[var(--canvas)]"
                          onClick={() => setDiagnosaModalOpen(true)}
                        />
                        <Search className="pointer-events-none absolute right-2.5 top-2 h-3.5 w-3.5 text-[var(--ink-3)]" />
                      </div>
                    </div>
                  </div>
                </div>

                {/* === 3. PENJAMINAN & CATATAN === */}
                <div className="px-5 py-4 bg-[var(--subtle)] space-y-3 [&_label]:text-[11px] [&_label]:font-semibold [&_label]:uppercase [&_label]:tracking-wider [&_label]:text-[var(--ink-2)]">
                  <div className="border-l-2 border-[var(--wa)] pl-2.5 text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                    Penjaminan &amp; Catatan
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="space-y-1">
                      <Label>Tujuan Kunjungan</Label>
                      <Combobox
                        options={toComboOptions(SEP_OPTIONS.tujuanKunjungan)}
                        value={tujuanKunj}
                        onValueChange={setTujuanKunj}
                        placeholder="Pilih"
                        className="h-8 rounded-[5px] text-xs bg-[var(--canvas)]"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Flag Procedure</Label>
                      <Combobox
                        options={toComboOptions(SEP_OPTIONS.flagProcedure)}
                        value={flagProcedure}
                        onValueChange={setFlagProcedure}
                        placeholder="Pilih"
                        className="h-8 rounded-[5px] text-xs bg-[var(--canvas)]"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Penunjang</Label>
                      <Combobox
                        options={toComboOptions(SEP_OPTIONS.kdPenunjang)}
                        value={kdPenunjang}
                        onValueChange={setKdPenunjang}
                        placeholder="Pilih"
                        className="h-8 rounded-[5px] text-xs bg-[var(--canvas)]"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Assessment Pelayanan</Label>
                      <Combobox
                        options={toComboOptions(SEP_OPTIONS.assesmentPelayanan)}
                        value={assesmentPel}
                        onValueChange={setAssesmentPel}
                        placeholder="Pilih"
                        className="h-8 rounded-[5px] text-xs bg-[var(--canvas)]"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Kecelakaan Lalu Lintas</Label>
                      <Combobox
                        options={toComboOptions(SEP_OPTIONS.lakaLantas)}
                        value={lakaLantas}
                        onValueChange={setLakaLantas}
                        placeholder="Pilih"
                        className="h-8 rounded-[5px] text-xs bg-[var(--canvas)]"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Catatan</Label>
                      <Input
                        value={catatan}
                        onChange={(e) => setCatatan(e.target.value)}
                        placeholder="Catatan SEP (opsional)"
                        className="h-8 rounded-[5px] text-xs bg-[var(--canvas)]"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}
          </ScrollArea>

          {entryMode === "form" && (
            <SheetFooter className="border-t border-[var(--line)] bg-[var(--canvas)] px-5 py-3 shrink-0">
              <div className="flex w-full justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 rounded-[5px] px-3 text-xs"
                  onClick={() => onOpenChange(false)}
                  disabled={loadingSubmit}
                >
                  Batal
                </Button>
                <Button
                  type="button"
                  variant="brand"
                  size="sm"
                  className="h-8 rounded-[5px] px-3.5 text-xs"
                  onClick={handleSubmitSEP}
                  disabled={loadingSubmit || !peserta}
                >
                  {loadingSubmit ? (
                    <>
                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                      Membuat SEP...
                    </>
                  ) : (
                    <>
                      <FileCheck className="mr-1.5 h-3.5 w-3.5" />
                      Buat SEP Rawat Inap
                    </>
                  )}
                </Button>
              </div>
            </SheetFooter>
          )}
        </SheetContent>
      </Sheet>

      {/* Modal Cari SPRI / Surat Kontrol */}
      <SKDPModal
        open={skdpModalOpen}
        onOpenChange={setSkdpModalOpen}
        noKartu={noKartu}
        onFetch={handleFetchSKDP}
        onSelect={(skdp) => {
          setNoSuratKontrol(skdp.noSuratKontrol);
          if (skdp.kodeDokter) {
            setKodeDPJP(skdp.kodeDokter);
            setNamaDPJP(skdp.namaDokter || "");
          }
          setSkdpModalOpen(false);
        }}
      />

      {/* Modal Cari Dokter DPJP Rawat Inap */}
      <SearchModal
        open={dokterModalOpen}
        onOpenChange={setDokterModalOpen}
        title="Cari Dokter DPJP (Rawat Inap)"
        placeholder="Masukkan kode spesialis (contoh: INT, BED, ANA)..."
        initialKeyword={outpatientSEP?.kode_poli || ""}
        columns={[
          { key: "kode", label: "Kode", width: "100px" },
          { key: "nama", label: "Nama Dokter" },
        ]}
        onSearch={handleSearchDokter}
        onSelect={(item) => {
          setKodeDPJP(item.kode);
          setNamaDPJP(item.nama);
          setDokterModalOpen(false);
        }}
      />

      {/* Modal Cari Diagnosa */}
      <SearchModal
        open={diagnosaModalOpen}
        onOpenChange={setDiagnosaModalOpen}
        title="Cari Diagnosa (ICD-10)"
        placeholder="Masukkan kode atau nama diagnosa..."
        initialKeyword={diagAwal || ""}
        columns={[
          { key: "kode", label: "Kode", width: "100px" },
          { key: "nama", label: "Nama Diagnosa" },
        ]}
        onSearch={handleSearchDiagnosa}
        onSelect={(item) => {
          setDiagAwal(item.kode);
          setNamaDiagnosa(item.nama);
          setDiagnosaModalOpen(false);
        }}
      />
    </>
  );
}
