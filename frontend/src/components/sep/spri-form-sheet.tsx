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
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import {
  Loader2,
  Search,
  FileCheck,
  CheckCircle2,
  X,
} from "lucide-react";
import {
  vclaimApi,
  type VClaimPeserta,
  type SEPLocal,
  type VClaimSPRIResponse,
  type VClaimSuratKontrolDetail,
} from "@/lib/api/vclaim";
import { PoliDokterSelector } from "./poli-dokter-selector";
import { SearchModal } from "./search-modal";

interface SPRIFormSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  activeSEP?: SEPLocal | null;
  patient: {
    id: number;
    no_rm: string;
    nama_lengkap: string;
    nik?: string;
    no_bpjs?: string;
    tanggal_lahir?: string;
    jenis_kelamin?: string;
  };
  visitId: number;
  registrationId?: number;
  onSPRICreated?: (spriData: VClaimSPRIResponse) => void;
}

export function SPRIFormSheet({
  open,
  onOpenChange,
  activeSEP,
  patient,
  visitId,
  registrationId,
  onSPRICreated,
}: SPRIFormSheetProps) {
  const { toast } = useToast();
  const today = format(new Date(), "yyyy-MM-dd");
  const canAssignExisting = (registrationId || 0) > 0 || (visitId || 0) > 0;

  const noKartu = activeSEP?.no_kartu || patient.no_bpjs || "";

  const [loadingPeserta, setLoadingPeserta] = useState(false);
  const [loadingSubmit, setLoadingSubmit] = useState(false);

  const [peserta, setPeserta] = useState<VClaimPeserta | null>(null);
  const [pesertaError, setPesertaError] = useState<string | null>(null);

  const [tglRencanaKontrol, setTglRencanaKontrol] = useState(today);
  const [kodePoli, setKodePoli] = useState("");
  const [namaPoli, setNamaPoli] = useState("");
  const [kodeDokter, setKodeDokter] = useState("");
  const [namaDokter, setNamaDokter] = useState("");
  const [kodeDiagnosa, setKodeDiagnosa] = useState("");
  const [namaDiagnosa, setNamaDiagnosa] = useState("");
  const [diagnosaModalOpen, setDiagnosaModalOpen] = useState(false);
  const [searchNoSPRI, setSearchNoSPRI] = useState("");
  const [searchingSPRI, setSearchingSPRI] = useState(false);
  const [assigningSPRI, setAssigningSPRI] = useState(false);
  const [searchSPRIError, setSearchSPRIError] = useState("");
  const [searchedSPRI, setSearchedSPRI] = useState<VClaimSuratKontrolDetail | null>(null);
  const [entryMode, setEntryMode] = useState<"form" | "search">("form");

  const hasFetchedRef = useRef(false);

  useEffect(() => {
    if (open) {
      setPeserta(null);
      setPesertaError(null);
      setTglRencanaKontrol(today);
      setKodePoli("");
      setNamaPoli("");
      setKodeDokter("");
      setNamaDokter("");
      setKodeDiagnosa(activeSEP?.diag_awal || "");
      setNamaDiagnosa(activeSEP?.nama_diagnosa || activeSEP?.diag_awal || "");
      setSearchNoSPRI("");
      setSearchingSPRI(false);
      setAssigningSPRI(false);
      setSearchSPRIError("");
      setSearchedSPRI(null);
      setEntryMode("form");
    } else {
      hasFetchedRef.current = false;
    }
  }, [open]);

  useEffect(() => {
    if (open && noKartu && !hasFetchedRef.current) {
      hasFetchedRef.current = true;
      fetchKepesertaan(noKartu, today);
    }
  }, [open, noKartu]);

  const fetchKepesertaan = async (kartuBpjs: string, tglPelayanan: string) => {
    setLoadingPeserta(true);
    setPesertaError(null);
    try {
      const res = await vclaimApi.getPesertaByNoKartu(kartuBpjs, tglPelayanan);
      const data = res.data.data;
      if (!data) throw new Error("Data peserta tidak ditemukan");

      setPeserta(data);

      toast({
        title: "Peserta Ditemukan",
        description: `${data.nama || 'N/A'} - ${data.statusPeserta?.keterangan || 'N/A'} - Kelas ${data.hakKelas?.keterangan || 'N/A'}`,
      });
    } catch (error: any) {
      setPeserta(null);
      setPesertaError(error.response?.data?.error || error.message || "Gagal mengambil data peserta");
    } finally {
      setLoadingPeserta(false);
    }
  };

  const handleSearchPoli = async (keyword: string) => {
    try {
      const res = await vclaimApi.searchPoliSPRI(keyword, {
        nomor: noKartu || undefined,
        tgl_pelayanan: tglRencanaKontrol || undefined,
      });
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

  const handleSearchDokter = async (keyword: string) => {
    if (!kodePoli || !tglRencanaKontrol) {
      toast({ variant: "destructive", title: "Error", description: "Pilih poli dan tanggal perintah rawat inap terlebih dahulu" });
      return [];
    }
    try {
      const res = await vclaimApi.searchDokterSPRI(kodePoli, tglRencanaKontrol);
      const doctors = res.data.data || [];
      if (keyword) {
        return doctors.filter((d) =>
          d.nama.toLowerCase().includes(keyword.toLowerCase())
        );
      }
      return doctors;
    } catch {
      return [];
    }
  };

  const handleSubmitSPRI = async () => {
    if (!peserta) {
      toast({ variant: "destructive", title: "Error", description: "Data peserta BPJS tidak valid" });
      return;
    }
    if (!tglRencanaKontrol) {
      toast({ variant: "destructive", title: "Error", description: "Pilih tanggal perintah rawat inap" });
      return;
    }
    if (!kodePoli) {
      toast({ variant: "destructive", title: "Error", description: "Pilih poli perintah rawat inap" });
      return;
    }
    if (!kodeDokter) {
      toast({ variant: "destructive", title: "Error", description: "Pilih dokter perintah rawat inap" });
      return;
    }

    setLoadingSubmit(true);
    try {
      const res = await vclaimApi.createSPRI({
        no_kartu: noKartu,
        kode_dokter: kodeDokter,
        nama_dokter: namaDokter,
        poli_kontrol: kodePoli,
        nama_poli: namaPoli,
        tgl_rencana_kontrol: tglRencanaKontrol,
        kode_diagnosa: kodeDiagnosa || undefined,
        nama_diagnosa: namaDiagnosa || undefined,
        visit_id: visitId,
        registration_id: registrationId || activeSEP?.registration_id || 0,
        sep_id: activeSEP?.id || 0,
      });

      const spriData: VClaimSPRIResponse = {
        ...res.data.data,
        kodeDiagnosa: kodeDiagnosa || res.data.data?.kodeDiagnosa,
        namaDiagnosa: namaDiagnosa || res.data.data?.namaDiagnosa,
      };

      toast({
        title: "SPRI Berhasil Dibuat",
        description: `No. SPRI: ${spriData.noSPRI}`,
      });

      if (onSPRICreated) {
        onSPRICreated(spriData);
      }

      onOpenChange(false);
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Gagal Membuat SPRI",
        description: error.response?.data?.error || error.message || "Terjadi kesalahan",
      });
    } finally {
      setLoadingSubmit(false);
    }
  };

  const handleSearchSPRI = async () => {
    const noSPRI = searchNoSPRI.trim();
    if (!noSPRI) {
      setSearchSPRIError("Nomor SPRI wajib diisi");
      setSearchedSPRI(null);
      return;
    }

    setSearchingSPRI(true);
    setSearchSPRIError("");
    setSearchedSPRI(null);
    try {
      const res = await vclaimApi.getSuratKontrolDetail(noSPRI);
      const detail = res.data?.data;
      if (!detail?.noSuratKontrol) {
        setSearchSPRIError("Detail SPRI tidak ditemukan");
        return;
      }

      const jnsKontrol = detail.jnsKontrol || "";
      const namaJnsKontrol = (detail.namaJnsKontrol || "").toLowerCase();
      if (jnsKontrol && jnsKontrol !== "1" && !namaJnsKontrol.includes("spri")) {
        setSearchSPRIError("Nomor yang dicari bukan jenis SPRI");
        return;
      }

      setSearchedSPRI(detail);
    } catch (error: any) {
      setSearchSPRIError(error.response?.data?.error || "Gagal mengambil detail SPRI");
    } finally {
      setSearchingSPRI(false);
    }
  };

  const handleAssignSPRI = async () => {
    if (!searchedSPRI?.noSuratKontrol) return;
    if (!registrationId && !visitId) {
      toast({
        variant: "destructive",
        title: "Gagal assign SPRI",
        description: "Registration/visit tidak tersedia untuk assignment SPRI.",
      });
      return;
    }

    setAssigningSPRI(true);
    try {
      await vclaimApi.importSPRI({
        no_spri: searchedSPRI.noSuratKontrol,
        no_kartu: searchedSPRI.noKartu || noKartu,
        nama: searchedSPRI.nama || patient.nama_lengkap,
        kelamin: searchedSPRI.kelamin || "",
        tgl_lahir: searchedSPRI.tglLahir || patient.tanggal_lahir || "",
        tgl_rencana_kontrol: searchedSPRI.tglRencanaKontrol || "",
        kode_poli: searchedSPRI.poli?.kode || "",
        nama_poli: searchedSPRI.poli?.nama || searchedSPRI.namaPoliTujuan || "",
        kode_dokter: searchedSPRI.dokter?.kode || "",
        nama_dokter: searchedSPRI.dokter?.nama || "",
        nama_diagnosa: searchedSPRI.namaDiagnosa || "",
        patient_id: patient.id,
        registration_id: registrationId || 0,
        visit_id: visitId || 0,
        sep_id: activeSEP?.id || 0,
      });

      toast({
        title: "SPRI berhasil di-assign",
        description: `Nomor SPRI ${searchedSPRI.noSuratKontrol} berhasil ditautkan ke pendaftaran.`,
      });

      onSPRICreated?.({
        noSPRI: searchedSPRI.noSuratKontrol,
        tglRencanaKontrol: searchedSPRI.tglRencanaKontrol || "",
        namaDokter: searchedSPRI.dokter?.nama || "",
        noKartu: searchedSPRI.noKartu || noKartu,
        nama: searchedSPRI.nama || patient.nama_lengkap,
        kelamin: searchedSPRI.kelamin || "",
        tglLahir: searchedSPRI.tglLahir || patient.tanggal_lahir || "",
        namaDiagnosa: searchedSPRI.namaDiagnosa || null,
      });

      onOpenChange(false);
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Gagal assign SPRI",
        description: error.response?.data?.error || "Terjadi kesalahan saat assign SPRI",
      });
    } finally {
      setAssigningSPRI(false);
    }
  };

  const getMinDate = () => {
    return format(new Date(), "yyyy-MM-dd");
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex h-full w-full flex-col gap-0 p-0 sm:w-[640px] sm:max-w-[640px] bg-[var(--subtle)] border-l border-[var(--line)]">
        <div className="flex flex-col border-b border-[var(--line)] bg-[var(--canvas)] px-5 py-3.5 pr-12 shrink-0">
          <SheetHeader className="flex flex-row items-center justify-between gap-3 space-y-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="size-8 rounded-[6px] bg-[var(--wa-tint)] text-[var(--wa)] border border-[var(--wa)]/15 flex items-center justify-center shrink-0">
                <FileCheck className="h-4 w-4" />
              </div>
              <div className="min-w-0 space-y-0.5 text-left">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <h4 className="text-sm font-bold uppercase tracking-tight text-[var(--ink)] leading-tight">Form SPRI Rawat Inap</h4>
                  <Badge variant="outline" className="h-4 rounded-[4px] px-1.5 text-[10px] font-mono">SPRI</Badge>
                  <Badge
                    variant={peserta ? "info" : pesertaError ? "destructive" : "secondary"}
                    className="h-4 rounded-[4px] px-1.5 text-[10px]"
                  >
                    {loadingPeserta ? "Mengecek..." : peserta ? "Peserta Aktif" : pesertaError ? "Peserta Error" : "Belum Verifikasi"}
                  </Badge>
                </div>
                <p className="text-[11px] font-mono text-[var(--ink-3)] truncate">{patient.nama_lengkap} • RM {patient.no_rm}</p>
              </div>
            </div>

            {canAssignExisting && (
              <div className="inline-flex items-center rounded-[6px] border border-[var(--line)] bg-[var(--rail)] p-0.5 shrink-0">
                {(
                  [
                    { value: "form", label: "Form SPRI" },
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
          <div className="divide-y divide-[var(--line)]">
            {entryMode === "form" && activeSEP && (
              <div className="px-5 py-3.5 bg-[var(--canvas)] space-y-2">
                <div className="border-l-2 border-[var(--wa)] pl-2.5 text-[11px] font-bold uppercase tracking-wider text-[var(--ink)]">
                  Info SEP Aktif
                </div>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">No. SEP</div>
                    <div className="mt-0.5 font-mono font-semibold text-[var(--ink)]">{activeSEP.no_sep}</div>
                  </div>
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)]">Poli Asal</div>
                    <div className="mt-0.5 font-medium text-[var(--ink)]">
                      {activeSEP.nama_poli || activeSEP.kode_poli || "-"}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {canAssignExisting && entryMode === "search" && (
              <div className="px-5 py-4 bg-[var(--subtle)] space-y-4">
                <div className="space-y-1">
                  <Label className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">Nomor SPRI</Label>
                  <div className="flex items-center">
                    <Input
                      value={searchNoSPRI}
                      onChange={(e) => {
                        setSearchNoSPRI(e.target.value);
                        if (searchSPRIError) setSearchSPRIError("");
                      }}
                      placeholder="Masukkan nomor SPRI"
                      className="h-8 text-xs font-mono rounded-l-[5px] rounded-r-none border-r-0 bg-[var(--canvas)]"
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleSearchSPRI();
                        }
                      }}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      className="h-8 w-8 shrink-0 rounded-l-none rounded-r-[5px] bg-[var(--canvas)]"
                      onClick={handleSearchSPRI}
                      disabled={searchingSPRI || !searchNoSPRI.trim()}
                      title="Cari SPRI"
                    >
                      {searchingSPRI ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
                    </Button>
                  </div>
                  {searchSPRIError && (
                    <p className="text-xs text-destructive">{searchSPRIError}</p>
                  )}
                </div>

                {searchedSPRI && (
                  <div className="border-t border-border/60 pt-3 space-y-3">
                    <div className="grid grid-cols-1 gap-3 text-xs md:grid-cols-2 lg:grid-cols-4">
                      <div>
                        <div className="text-[10px] uppercase tracking-wider text-muted-foreground">No. SPRI</div>
                        <div className="mt-0.5 font-mono font-medium text-foreground">{searchedSPRI.noSuratKontrol}</div>
                      </div>
                      <div>
                        <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Tanggal Perintah</div>
                        <div className="mt-0.5 font-medium text-foreground">{searchedSPRI.tglRencanaKontrol}</div>
                      </div>
                      <div>
                        <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Poli</div>
                        <div className="mt-0.5 font-medium text-foreground">
                          {searchedSPRI.poli?.nama || searchedSPRI.namaPoliTujuan || "-"}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Dokter</div>
                        <div className="mt-0.5 font-medium text-foreground">{searchedSPRI.dokter?.nama || "-"}</div>
                      </div>
                    </div>
                    <div className="flex justify-end">
                      <Button
                        type="button"
                        size="sm"
                        className="h-8 text-xs"
                        onClick={handleAssignSPRI}
                        disabled={assigningSPRI}
                      >
                        {assigningSPRI ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />}
                        Assign SPRI
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {entryMode === "form" && (
              <>
                {/* Section 1: Jadwal & Diagnosa */}
                <div className="px-5 py-4 bg-[var(--subtle)] space-y-3 [&_label]:text-[11px] [&_label]:font-semibold [&_label]:uppercase [&_label]:tracking-wider [&_label]:text-[var(--ink-2)]">
                  <div className="border-l-2 border-[var(--wa)] pl-2.5 text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                    01 · Jadwal &amp; Diagnosa
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label>
                        Tgl Perintah Inap <span className="text-destructive">*</span>
                      </Label>
                      <Input
                        type="date"
                        value={tglRencanaKontrol}
                        onChange={(e) => {
                          setTglRencanaKontrol(e.target.value);
                          setKodeDokter("");
                          setNamaDokter("");
                        }}
                        min={getMinDate()}
                        className="h-8 w-full rounded-[5px] bg-[var(--canvas)] font-mono text-xs"
                      />
                    </div>

                    <div className="space-y-1">
                      <Label>Diagnosa Awal (ICD-10)</Label>
                      <div className="flex items-center">
                        <div className="relative flex-1">
                          <Input
                            value={
                              kodeDiagnosa
                                ? namaDiagnosa && namaDiagnosa !== kodeDiagnosa
                                  ? `${kodeDiagnosa} - ${namaDiagnosa}`
                                  : kodeDiagnosa
                                : ""
                            }
                            placeholder="Cari diagnosa ICD-10 (opsional)..."
                            readOnly
                            onClick={() => setDiagnosaModalOpen(true)}
                            className={cn(
                              "h-8 pr-8 text-xs bg-[var(--canvas)] cursor-pointer",
                              kodeDiagnosa ? "rounded-l-[5px] rounded-r-none border-r-0" : "rounded-[5px]"
                            )}
                          />
                          <Search className="pointer-events-none absolute right-2.5 top-2 h-3.5 w-3.5 text-[var(--ink-3)]" />
                        </div>
                        {kodeDiagnosa && (
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            className="h-8 w-8 shrink-0 rounded-l-none rounded-r-[5px] bg-[var(--canvas)]"
                            onClick={() => {
                              setKodeDiagnosa("");
                              setNamaDiagnosa("");
                            }}
                            title="Hapus diagnosa"
                          >
                            <X className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Section 2: Poli & Dokter */}
                <div className="px-5 py-4 bg-[var(--canvas)] space-y-3">
                  <div className="border-l-2 border-[var(--wa)] pl-2.5 text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                    02 · Poli &amp; Dokter Rawat Inap
                  </div>

                  <PoliDokterSelector
                    kodePoli={kodePoli}
                    namaPoli={namaPoli}
                    kodeDokter={kodeDokter}
                    namaDokter={namaDokter}
                    tglRencanaKontrol={tglRencanaKontrol}
                    onPoliChange={(kode, nama) => {
                      setKodePoli(kode);
                      setNamaPoli(nama);
                      setKodeDokter("");
                      setNamaDokter("");
                    }}
                    onDokterChange={(kode, nama) => {
                      setKodeDokter(kode);
                      setNamaDokter(nama);
                    }}
                    searchPoliBPJS={handleSearchPoli}
                    searchDokterBPJS={handleSearchDokter}
                    poliModalTitle="Cari Poli"
                    dokterModalTitle="Cari Dokter"
                    poliFieldLabel="Poli Tujuan"
                    dokterFieldLabel="Dokter DPJP"
                    poliInputPlaceholder="Klik untuk cari poli..."
                    dokterInputPlaceholder="Klik untuk cari dokter..."
                    dokterInputPlaceholderDisabled="Pilih poli terlebih dahulu"
                    dokterHint="Pilih poli dan tanggal perintah rawat inap terlebih dahulu untuk mencari dokter"
                    poliBPJSMinSearch={0}
                    dokterBPJSMinSearch={0}
                    compact={true}
                  />

                  {tglRencanaKontrol && kodePoli && kodeDokter && (
                    <div className="rounded-[6px] border border-[var(--wa)]/25 bg-[var(--wa-tint)] px-3.5 py-2.5 text-xs space-y-1.5">
                      <p className="font-semibold flex items-center gap-1.5 text-[var(--wa)]">
                        <FileCheck className="h-3.5 w-3.5" />
                        Ringkasan SPRI
                      </p>
                      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3 text-[11px] text-[var(--ink-2)]">
                        <span>Tanggal: <strong className="font-mono text-[var(--ink)]">{tglRencanaKontrol}</strong></span>
                        <span className="truncate">Poli: <strong className="text-[var(--ink)]">{namaPoli || kodePoli}</strong></span>
                        <span className="truncate">Dokter: <strong className="text-[var(--ink)]">{namaDokter || kodeDokter}</strong></span>
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </ScrollArea>

        <SheetFooter className="border-t border-[var(--line)] bg-[var(--canvas)] px-5 py-3 sm:justify-end gap-2 shrink-0">
          <Button variant="outline" size="sm" className="h-8 rounded-[5px] px-3 text-xs" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button
            variant="brand"
            size="sm"
            className="h-8 rounded-[5px] px-3.5 text-xs"
            onClick={handleSubmitSPRI}
            disabled={loadingSubmit || !peserta || !tglRencanaKontrol || !kodePoli || !kodeDokter || entryMode === "search"}
          >
            {loadingSubmit && <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />}
            Buat SPRI
          </Button>
        </SheetFooter>
      </SheetContent>

      <SearchModal
        open={diagnosaModalOpen}
        onOpenChange={setDiagnosaModalOpen}
        title="Cari Diagnosa Awal (ICD-10)"
        placeholder="Ketik kode atau nama diagnosa..."
        initialKeyword={kodeDiagnosa || ""}
        columns={[
          { key: "kode", label: "Kode", width: "100px" },
          { key: "nama", label: "Nama Diagnosa" },
        ]}
        onSearch={handleSearchDiagnosa}
        onSelect={(item) => {
          setKodeDiagnosa(item.kode || "");
          setNamaDiagnosa(item.nama || item.kode || "");
        }}
      />
    </Sheet>
  );
}
