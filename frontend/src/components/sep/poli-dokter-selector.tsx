import { useState, useEffect, useCallback, useMemo } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Combobox, type ComboboxOption } from "@/components/ui/combobox";
import { useToast } from "@/hooks/use-toast";
import {
  Loader2,
  Search,
  Building2,
  Stethoscope,
  Database,
} from "lucide-react";

import { bpjsApi, type BPJSPoliMapping, type BPJSDoctorMapping } from "@/lib/api/bpjs";
import { SearchModal } from "./search-modal";

export type DataSourceTab = "bpjs" | "mapping";

interface PoliDokterSelectorProps {
  // Current values
  kodePoli: string;
  namaPoli: string;
  kodeDokter: string;
  namaDokter: string;
  tglRencanaKontrol: string;
  // Callbacks
  onPoliChange: (kode: string, nama: string) => void;
  onDokterChange: (kode: string, nama: string) => void;
  // BPJS API search handlers (passed from parent)
  searchPoliBPJS: (keyword: string) => Promise<any[]>;
  searchDokterBPJS: (keyword: string) => Promise<any[]>;
  // Customization
  disabled?: boolean;
  poliBPJSMinSearch?: number;
  dokterBPJSMinSearch?: number;
  poliModalTitle?: string;
  dokterModalTitle?: string;
  poliFieldLabel?: string;
  dokterFieldLabel?: string;
  poliInputPlaceholder?: string;
  dokterInputPlaceholder?: string;
  dokterInputPlaceholderDisabled?: string;
  dokterHint?: string;
  /** Compact mode for inline sections (bpjs-control-section) */
  compact?: boolean;
}

export function PoliDokterSelector({
  kodePoli,
  namaPoli,
  kodeDokter,
  namaDokter,
  tglRencanaKontrol,
  onPoliChange,
  onDokterChange,
  searchPoliBPJS,
  searchDokterBPJS,
  disabled = false,
  poliBPJSMinSearch = 2,
  dokterBPJSMinSearch = 1,
  poliModalTitle = "Cari Poli Kontrol BPJS",
  dokterModalTitle = "Cari Dokter Kontrol BPJS",
  poliFieldLabel = "Poli Kontrol",
  dokterFieldLabel = "Dokter Kontrol",
  poliInputPlaceholder = "Pilih poli kontrol",
  dokterInputPlaceholder = "Pilih dokter kontrol",
  dokterInputPlaceholderDisabled = "Pilih poli & tanggal dulu",
  dokterHint = "Pilih poli dan tanggal kontrol terlebih dahulu untuk mencari dokter",
  compact = false,
}: PoliDokterSelectorProps) {
  const { toast } = useToast();

  // Switch state: false = BPJS API, true = Mapping Lokal
  const [useMapping, setUseMapping] = useState(false);
  const dataSource: DataSourceTab = useMapping ? "mapping" : "bpjs";

  // BPJS API modal states
  const [poliModalOpen, setPoliModalOpen] = useState(false);
  const [dokterModalOpen, setDokterModalOpen] = useState(false);

  // Local mapping state
  const [loadingMappings, setLoadingMappings] = useState(false);
  const [poliMappings, setPoliMappings] = useState<BPJSPoliMapping[]>([]);
  const [selectedPoliMappingId, setSelectedPoliMappingId] = useState<string>("");
  const [filteredDoctors, setFilteredDoctors] = useState<BPJSDoctorMapping[]>([]);

  // Fetch local mappings when switching to mapping
  const fetchMappings = useCallback(async () => {
    setLoadingMappings(true);
    try {
      const res = await bpjsApi.getPoliMappings({ is_active: true });
      setPoliMappings(res.data.data || []);
    } catch {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Gagal mengambil data mapping poli",
      });
    } finally {
      setLoadingMappings(false);
    }
  }, [toast]);

  useEffect(() => {
    if (useMapping && poliMappings.length === 0) {
      fetchMappings();
    }
  }, [useMapping, fetchMappings, poliMappings.length]);

  // Update filtered doctors when poli mapping changes
  useEffect(() => {
    if (selectedPoliMappingId && poliMappings.length > 0) {
      const pm = poliMappings.find((p) => p.id.toString() === selectedPoliMappingId);
      if (pm?.doctor_mappings) {
        setFilteredDoctors(pm.doctor_mappings.filter((d) => d.is_active));
      } else {
        setFilteredDoctors([]);
      }
    } else {
      setFilteredDoctors([]);
    }
  }, [selectedPoliMappingId, poliMappings]);

  // Handle switch toggle: reset selections
  const handleSwitchChange = (checked: boolean) => {
    setUseMapping(checked);
    onPoliChange("", "");
    onDokterChange("", "");
    setSelectedPoliMappingId("");
    setFilteredDoctors([]);
  };

  // Handle local poli selection (from combobox)
  const handleLocalPoliSelect = (poliMappingId: string) => {
    setSelectedPoliMappingId(poliMappingId);
    const pm = poliMappings.find((p) => p.id.toString() === poliMappingId);
    if (pm) {
      onPoliChange(pm.kode_poli_bpjs, pm.nama_poli_bpjs);
      onDokterChange("", "");
    } else {
      onPoliChange("", "");
      onDokterChange("", "");
    }
  };

  // Handle local dokter selection (from combobox)
  const handleLocalDokterSelect = (doctorMappingId: string) => {
    const dm = filteredDoctors.find((d) => d.id.toString() === doctorMappingId);
    if (dm) {
      onDokterChange(dm.kode_dokter_bpjs, dm.nama_dokter_bpjs);
    } else {
      onDokterChange("", "");
    }
  };

  // Combobox options for poli mappings
  const poliOptions: ComboboxOption[] = useMemo(
    () =>
      poliMappings.map((pm) => ({
        value: pm.id.toString(),
        label: `${pm.nama_poli_bpjs} (${pm.room_name})`,
      })),
    [poliMappings]
  );

  // Combobox options for doctor mappings
  const dokterOptions: ComboboxOption[] = useMemo(
    () =>
      filteredDoctors.map((dm) => ({
        value: dm.id.toString(),
        label: `${dm.nama_dokter_bpjs}${dm.employee_name ? ` (${dm.employee_name})` : ""}`,
      })),
    [filteredDoctors]
  );

  // Switch row component
  const SwitchRow = ({ size = "default" }: { size?: "compact" | "default" }) => (
    <div
      className={cn(
        "flex items-center justify-between gap-3 rounded-[5px] border border-[var(--line)] bg-[var(--rail)] px-3",
        size === "compact" ? "py-1.5 mb-3" : "py-2 mb-3.5"
      )}
    >
      <div className="flex items-center gap-2 min-w-0">
        <Database className="h-3.5 w-3.5 shrink-0 text-[var(--wa)]" />
        <Label
          htmlFor="use-mapping-switch"
          className="cursor-pointer select-none text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)]"
        >
          Gunakan Mapping Lokal
        </Label>
      </div>
      <Switch
        id="use-mapping-switch"
        checked={useMapping}
        onCheckedChange={handleSwitchChange}
        disabled={disabled}
      />
    </div>
  );

  // BPJS API fields (compact)
  const BpjsFieldsCompact = () => (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <div className="space-y-1">
        <Label className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)] flex items-center gap-1.5">
          <Building2 className="h-3 w-3 text-[var(--ink-3)]" />
          {poliFieldLabel} <span className="text-destructive">*</span>
        </Label>
        <div className="relative">
          <Input
            value={namaPoli || kodePoli}
            placeholder={poliInputPlaceholder || "Klik untuk cari poli..."}
            readOnly
            onClick={() => !disabled && setPoliModalOpen(true)}
            className="h-8 pr-8 rounded-[5px] text-xs cursor-pointer bg-[var(--canvas)] border-[var(--line)]"
          />
          <Search className="pointer-events-none absolute right-2.5 top-2 h-3.5 w-3.5 text-[var(--ink-3)]" />
        </div>
      </div>
      <div className="space-y-1">
        <Label className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)] flex items-center gap-1.5">
          <Stethoscope className="h-3 w-3 text-[var(--ink-3)]" />
          {dokterFieldLabel} <span className="text-destructive">*</span>
        </Label>
        <div className="relative">
          <Input
            value={namaDokter || kodeDokter}
            placeholder={kodePoli ? dokterInputPlaceholder || "Klik untuk cari dokter..." : dokterInputPlaceholderDisabled || "Pilih poli terlebih dahulu"}
            readOnly
            onClick={() => !disabled && kodePoli && setDokterModalOpen(true)}
            className={cn(
              "h-8 pr-8 rounded-[5px] text-xs border-[var(--line)]",
              kodePoli && !disabled ? "cursor-pointer bg-[var(--canvas)]" : "bg-[var(--rail)] text-[var(--ink-3)]"
            )}
          />
          <Search className="pointer-events-none absolute right-2.5 top-2 h-3.5 w-3.5 text-[var(--ink-3)]" />
        </div>
      </div>
    </div>
  );

  // Mapping fields (compact) — uses Combobox
  const MappingFieldsCompact = () => {
    if (loadingMappings) {
      return (
        <div className="flex items-center gap-2 py-3 justify-center text-xs text-[var(--ink-3)]">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Memuat data mapping...
        </div>
      );
    }
    if (poliMappings.length === 0) {
      return (
        <div className="rounded-[5px] border border-dashed border-[var(--line-strong)] bg-[var(--subtle)] py-3 px-3 text-center text-xs text-[var(--ink-3)]">
          Belum ada mapping poli. Silakan atur di menu BPJS &gt; Mapping.
        </div>
      );
    }
    return (
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)] flex items-center gap-1.5">
            <Building2 className="h-3 w-3 text-[var(--ink-3)]" />
            {poliFieldLabel} <span className="text-destructive">*</span>
          </Label>
          <Combobox
            options={poliOptions}
            value={selectedPoliMappingId}
            onValueChange={handleLocalPoliSelect}
            placeholder="Cari poli mapping..."
            searchPlaceholder="Ketik nama poli..."
            emptyText="Poli tidak ditemukan"
            disabled={disabled}
            loading={loadingMappings}
            className="h-8 rounded-[5px] text-xs bg-[var(--canvas)]"
          />
        </div>
        <div className="space-y-1">
          <Label className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)] flex items-center gap-1.5">
            <Stethoscope className="h-3 w-3 text-[var(--ink-3)]" />
            {dokterFieldLabel} <span className="text-destructive">*</span>
          </Label>
          <Combobox
            options={dokterOptions}
            value={filteredDoctors.find((d) => d.kode_dokter_bpjs === kodeDokter)?.id.toString() || ""}
            onValueChange={handleLocalDokterSelect}
            placeholder={selectedPoliMappingId ? "Cari dokter..." : "Pilih poli terlebih dahulu"}
            searchPlaceholder="Ketik nama dokter..."
            emptyText="Dokter tidak ditemukan"
            disabled={disabled || !selectedPoliMappingId}
            className="h-8 rounded-[5px] text-xs bg-[var(--canvas)]"
          />
        </div>
      </div>
    );
  };

  if (compact) {
    return (
      <>
        <div className="w-full">
          <SwitchRow size="compact" />
          {dataSource === "bpjs" ? <BpjsFieldsCompact /> : <MappingFieldsCompact />}
        </div>

        <SearchModal
          open={poliModalOpen}
          onOpenChange={setPoliModalOpen}
          title={poliModalTitle}
          placeholder="Ketik nama poli..."
          columns={[
            { key: "kode", label: "Kode", width: "100px" },
            { key: "nama", label: "Nama Poli" },
          ]}
          onSearch={searchPoliBPJS}
          onSelect={(item) => {
            onPoliChange(item.kode, item.nama);
            onDokterChange("", "");
          }}
          minSearchLength={poliBPJSMinSearch}
        />
        <SearchModal
          open={dokterModalOpen}
          onOpenChange={setDokterModalOpen}
          title={dokterModalTitle}
          placeholder="Ketik nama dokter..."
          columns={[
            { key: "kode", label: "Kode", width: "100px" },
            { key: "nama", label: "Nama Dokter" },
          ]}
          onSearch={searchDokterBPJS}
          onSelect={(item) => {
            onDokterChange(item.kode, item.nama);
          }}
          minSearchLength={dokterBPJSMinSearch}
        />
      </>
    );
  }

  // Full layout for Sheet forms (surat-kontrol, spri)
  return (
    <>
      <div className="w-full space-y-3">
        <SwitchRow />

        {dataSource === "bpjs" ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Poli Kontrol — BPJS API */}
            <div className="space-y-2">
              <Label className="text-sm font-medium flex items-center gap-2">
                <Building2 className="h-4 w-4 text-muted-foreground" />
                {poliFieldLabel} <span className="text-destructive">*</span>
              </Label>
              <div className="relative">
                <Input
                  value={namaPoli ? `${kodePoli} - ${namaPoli}` : ""}
                  placeholder={poliInputPlaceholder}
                  readOnly
                  className="h-9 pr-9 bg-muted/20 cursor-pointer"
                  onClick={() => !disabled && setPoliModalOpen(true)}
                />
                <Search className="pointer-events-none absolute right-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              </div>
            </div>

            {/* Dokter Kontrol — BPJS API */}
            <div className="space-y-2">
              <Label className="text-sm font-medium flex items-center gap-2">
                <Stethoscope className="h-4 w-4 text-muted-foreground" />
                {dokterFieldLabel} <span className="text-destructive">*</span>
              </Label>
              <div className="relative">
                <Input
                  value={namaDokter ? `${kodeDokter} - ${namaDokter}` : ""}
                  placeholder={kodePoli && tglRencanaKontrol ? dokterInputPlaceholder : dokterInputPlaceholderDisabled}
                  readOnly
                  className="h-9 pr-9 bg-muted/20 cursor-pointer"
                  onClick={() => !disabled && kodePoli && tglRencanaKontrol && setDokterModalOpen(true)}
                />
                <Search className="pointer-events-none absolute right-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              </div>
              {(!kodePoli || !tglRencanaKontrol) && (
                <p className="text-xs text-amber-600">
                  {dokterHint}
                </p>
              )}
            </div>
          </div>
        ) : (
          <>
            {loadingMappings ? (
              <div className="flex items-center gap-2 py-8 justify-center text-sm text-muted-foreground">
                <Loader2 className="h-5 w-5 animate-spin" />
                Memuat data mapping...
              </div>
            ) : poliMappings.length === 0 ? (
              <div className="py-6 text-center space-y-2">
                <Database className="h-8 w-8 mx-auto text-muted-foreground/50" />
                <p className="text-sm text-muted-foreground">
                  Belum ada mapping poli. Silakan atur di menu <strong>BPJS &gt; Mapping</strong>.
                </p>
                <Button variant="outline" size="sm" onClick={fetchMappings}>
                  <Loader2 className="h-3.5 w-3.5 mr-1" />
                  Muat Ulang
                </Button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Poli dari Mapping — Searchable Combobox */}
                <div className="space-y-2">
                  <Label className="text-sm font-medium flex items-center gap-2">
                    <Building2 className="h-4 w-4 text-muted-foreground" />
                    {poliFieldLabel} <span className="text-destructive">*</span>
                  </Label>
                  <Combobox
                    options={poliOptions}
                    value={selectedPoliMappingId}
                    onValueChange={handleLocalPoliSelect}
                    placeholder="Cari poli mapping..."
                    searchPlaceholder="Ketik nama poli..."
                    emptyText="Poli tidak ditemukan"
                    disabled={disabled}
                    loading={loadingMappings}
                    className="h-9"
                  />
                  {kodePoli && (
                    <p className="text-xs text-muted-foreground">
                      Kode BPJS: <strong>{kodePoli}</strong> — {namaPoli}
                    </p>
                  )}
                </div>

                {/* Dokter dari Mapping — Searchable Combobox */}
                <div className="space-y-2">
                  <Label className="text-sm font-medium flex items-center gap-2">
                    <Stethoscope className="h-4 w-4 text-muted-foreground" />
                    {dokterFieldLabel} <span className="text-destructive">*</span>
                  </Label>

                  <Combobox
                    options={dokterOptions}
                    value={filteredDoctors.find((d) => d.kode_dokter_bpjs === kodeDokter)?.id.toString() || ""}
                    onValueChange={handleLocalDokterSelect}
                    placeholder={selectedPoliMappingId ? "Cari dokter mapping..." : "Pilih poli terlebih dahulu"}
                    searchPlaceholder="Ketik nama dokter..."
                    emptyText="Dokter tidak ditemukan"
                    disabled={disabled || !selectedPoliMappingId}
                    className="h-9"
                  />
                  {!selectedPoliMappingId && (
                    <p className="text-xs text-amber-600">
                      Pilih poli terlebih dahulu untuk melihat daftar dokter
                    </p>
                  )}
                  {kodeDokter && (
                    <p className="text-xs text-muted-foreground">
                      Kode BPJS: <strong>{kodeDokter}</strong> — {namaDokter}
                    </p>
                  )}
                </div>

                <div className="md:col-span-2">
                  <p className="bg-muted p-3 text-xs text-muted-foreground rounded-md">
                    Data diambil dari mapping lokal yang sudah dikonfigurasi di menu BPJS &gt; Mapping.
                    Pastikan mapping sudah ter-update.
                  </p>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Search Modals for BPJS API mode */}
      <SearchModal
        open={poliModalOpen}
        onOpenChange={setPoliModalOpen}
        title={poliModalTitle}
        placeholder="Ketik nama poli..."
        columns={[
          { key: "kode", label: "Kode", width: "120px" },
          { key: "nama", label: "Nama Poli" },
        ]}
        onSearch={searchPoliBPJS}
        onSelect={(item) => {
          onPoliChange(item.kode, item.nama);
          onDokterChange("", "");
        }}
        minSearchLength={poliBPJSMinSearch}
      />
      <SearchModal
        open={dokterModalOpen}
        onOpenChange={setDokterModalOpen}
        title={dokterModalTitle}
        placeholder="Ketik nama dokter..."
        columns={[
          { key: "kode", label: "Kode", width: "120px" },
          { key: "nama", label: "Nama Dokter" },
        ]}
        onSearch={searchDokterBPJS}
        onSelect={(item) => {
          onDokterChange(item.kode, item.nama);
        }}
        minSearchLength={dokterBPJSMinSearch}
      />
    </>
  );
}
