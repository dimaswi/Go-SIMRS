import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import type { BersalinRecord } from "@/lib/api";

interface BayiBaruLahirProps {
  formData: Partial<BersalinRecord>;
  onChange: (field: keyof BersalinRecord, value: any) => void;
  isReadOnly: boolean;
}

export function BayiBaruLahirBersalin({ formData, onChange, isReadOnly }: BayiBaruLahirProps) {
  const bayi = (formData.bayi_baru_lahir || {}) as Record<string, any>;

  const updateBayi = (key: string, value: any) => {
    onChange("bayi_baru_lahir", { ...bayi, [key]: value });
  };

  const toggleCondition = (condition: string) => {
    if (isReadOnly) return;
    const current: string[] = bayi.kondisi_lahir || [];
    const exists = current.includes(condition);
    updateBayi(
      "kondisi_lahir",
      exists ? current.filter((x) => x !== condition) : [...current, condition]
    );
  };

  const toggleArrayItem = (field: string, item: string) => {
    if (isReadOnly) return;
    const current: string[] = bayi[field] || [];
    const exists = current.includes(item);
    updateBayi(field, exists ? current.filter((x) => x !== item) : [...current, item]);
  };

  const kondisiLahir: string[] = bayi.kondisi_lahir || [];

  return (
    <section className="px-4 sm:px-5 py-4 space-y-4">
      <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
        Catatan Klinis Bayi Baru Lahir
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-8">
        {/* Left Column: Antropometri, Penilaian & ASI */}
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Berat Badan</Label>
              <div className="relative">
                <Input
                  type="number"
                  value={bayi.berat ?? ""}
                  onChange={(e) => updateBayi("berat", e.target.value)}
                  disabled={isReadOnly}
                  placeholder="3200"
                  className="pr-8 font-mono"
                />
                <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-muted-foreground pointer-events-none">
                  gr
                </span>
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Panjang Badan</Label>
              <div className="relative">
                <Input
                  type="number"
                  value={bayi.panjang ?? ""}
                  onChange={(e) => updateBayi("panjang", e.target.value)}
                  disabled={isReadOnly}
                  placeholder="49"
                  className="pr-9 font-mono"
                />
                <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-muted-foreground pointer-events-none">
                  cm
                </span>
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Jenis Kelamin</Label>
              <Select
                value={bayi.jenis_kelamin || "L"}
                onValueChange={(v) => updateBayi("jenis_kelamin", v)}
                disabled={isReadOnly}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Pilih" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="L">Laki-laki</SelectItem>
                  <SelectItem value="P">Perempuan</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Penilaian Bayi Baru Lahir</Label>
              <Select
                value={bayi.penilaian || "Baik"}
                onValueChange={(v) => updateBayi("penilaian", v)}
                disabled={isReadOnly}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Pilih" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Baik">Baik</SelectItem>
                  <SelectItem value="Ada Penyulit">Ada Penyulit</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {bayi.penilaian === "Ada Penyulit" && (
              <div className="space-y-1">
                <Label className="text-xs">Keterangan Penyulit</Label>
                <Input
                  value={bayi.penyulit_ket || ""}
                  onChange={(e) => updateBayi("penyulit_ket", e.target.value)}
                  disabled={isReadOnly}
                  placeholder="Sebutkan penyulit..."
                />
              </div>
            )}
          </div>

          {/* Pemberian ASI */}
          <div className="border border-neutral-200 dark:border-neutral-800 divide-y divide-neutral-200 dark:divide-neutral-800">
            <div className="p-3 space-y-2.5">
              <label className="flex items-center gap-2.5 cursor-pointer select-none">
                <Checkbox
                  checked={!!bayi.pemberian_asi}
                  onCheckedChange={(c) => updateBayi("pemberian_asi", !!c)}
                  disabled={isReadOnly}
                />
                <span className="text-xs font-semibold text-foreground">Pemberian ASI (IMD)</span>
              </label>
              {bayi.pemberian_asi && (
                <div className="pl-6 flex items-center gap-2">
                  <span className="text-xs text-muted-foreground whitespace-nowrap">Waktu:</span>
                  <div className="relative flex-1">
                    <Input
                      type="number"
                      className="pr-24"
                      value={bayi.waktu_asi ?? ""}
                      onChange={(e) => updateBayi("waktu_asi", e.target.value)}
                      disabled={isReadOnly}
                    />
                    <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-muted-foreground pointer-events-none">
                      jam stlh lahir
                    </span>
                  </div>
                </div>
              )}
            </div>

            <div className="p-3 space-y-2.5">
              <label className="flex items-center gap-2.5 cursor-pointer select-none">
                <Checkbox
                  checked={!!bayi.tidak_asi}
                  onCheckedChange={(c) => updateBayi("tidak_asi", !!c)}
                  disabled={isReadOnly}
                />
                <span className="text-xs font-semibold text-foreground">Tidak diberikan ASI</span>
              </label>
              {bayi.tidak_asi && (
                <div className="pl-6">
                  <Input
                    value={bayi.tidak_asi_alasan || ""}
                    onChange={(e) => updateBayi("tidak_asi_alasan", e.target.value)}
                    disabled={isReadOnly}
                    placeholder="Alasan tidak diberikan ASI..."
                  />
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Kondisi Lahir & Tindakan */}
        <div className="space-y-3">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-neutral-500">
            Kondisi Lahir & Tindakan
          </p>

          <div className="border border-neutral-200 dark:border-neutral-800 divide-y divide-neutral-200 dark:divide-neutral-800">
            {/* Normal */}
            <div className="p-3 space-y-2.5">
              <label className="flex items-center gap-2.5 cursor-pointer select-none">
                <Checkbox
                  checked={kondisiLahir.includes("Normal")}
                  onCheckedChange={() => toggleCondition("Normal")}
                  disabled={isReadOnly}
                />
                <span className="text-xs font-semibold text-foreground">Normal</span>
              </label>
              {kondisiLahir.includes("Normal") && (
                <div className="pl-6 grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {[
                    "Mengeringkan",
                    "Menghangatkan",
                    "Rangsang taktil",
                    "Bungkus bayi dan tempatkan di sisi Ibu",
                  ].map((item) => (
                    <label
                      key={item}
                      className="flex items-start gap-2 text-xs text-muted-foreground cursor-pointer select-none"
                    >
                      <Checkbox
                        className="mt-0.5"
                        checked={(bayi.tindakan_normal || []).includes(item)}
                        onCheckedChange={() => toggleArrayItem("tindakan_normal", item)}
                        disabled={isReadOnly}
                      />
                      <span>{item}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>

            {/* Asfiksia */}
            <div className="p-3 space-y-2.5">
              <label className="flex items-center gap-2.5 cursor-pointer select-none">
                <Checkbox
                  checked={kondisiLahir.includes("Asfiksia")}
                  onCheckedChange={() => toggleCondition("Asfiksia")}
                  disabled={isReadOnly}
                />
                <span className="text-xs font-semibold text-red-600 dark:text-red-400">
                  Asfiksia / Pucat / Biru / Lemas
                </span>
              </label>
              {kondisiLahir.includes("Asfiksia") && (
                <div className="pl-6 space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {[
                      "Mengeringkan",
                      "Rangsang taktil",
                      "Bebaskan jalan nafas",
                      "Bungkus bayi dan tempatkan di sisi Ibu",
                      "Menghangatkan",
                      "Lain-lain",
                    ].map((item) => (
                      <label
                        key={item}
                        className="flex items-start gap-2 text-xs text-muted-foreground cursor-pointer select-none"
                      >
                        <Checkbox
                          className="mt-0.5"
                          checked={(bayi.tindakan_asfiksia || []).includes(item)}
                          onCheckedChange={() => toggleArrayItem("tindakan_asfiksia", item)}
                          disabled={isReadOnly}
                        />
                        <span>{item}</span>
                      </label>
                    ))}
                  </div>
                  {(bayi.tindakan_asfiksia || []).includes("Lain-lain") && (
                    <Input
                      value={bayi.asfiksia_lain || ""}
                      onChange={(e) => updateBayi("asfiksia_lain", e.target.value)}
                      disabled={isReadOnly}
                      placeholder="Jelaskan tindakan lain..."
                    />
                  )}
                </div>
              )}
            </div>

            {/* Cacat Bawaan */}
            <div className="p-3 space-y-2">
              <label className="flex items-center gap-2.5 cursor-pointer select-none">
                <Checkbox
                  checked={kondisiLahir.includes("Cacat")}
                  onCheckedChange={() => toggleCondition("Cacat")}
                  disabled={isReadOnly}
                />
                <span className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                  Cacat Bawaan
                </span>
              </label>
              {kondisiLahir.includes("Cacat") && (
                <div className="pl-6">
                  <Input
                    value={bayi.cacat_ket || ""}
                    onChange={(e) => updateBayi("cacat_ket", e.target.value)}
                    disabled={isReadOnly}
                    placeholder="Sebutkan cacat bawaan..."
                  />
                </div>
              )}
            </div>

            {/* Hipotermi */}
            <div className="p-3 space-y-2">
              <label className="flex items-center gap-2.5 cursor-pointer select-none">
                <Checkbox
                  checked={kondisiLahir.includes("Hipotermi")}
                  onCheckedChange={() => toggleCondition("Hipotermi")}
                  disabled={isReadOnly}
                />
                <span className="text-xs font-semibold text-blue-700 dark:text-blue-400">
                  Hipotermi
                </span>
              </label>
              {kondisiLahir.includes("Hipotermi") && (
                <div className="pl-6 space-y-1.5">
                  {["a", "b", "c"].map((item) => (
                    <div key={item} className="flex items-center gap-2">
                      <span className="font-mono text-[11px] text-muted-foreground w-4">
                        {item}.
                      </span>
                      <Input
                        value={bayi[`hipotermi_tindakan_${item}`] || ""}
                        onChange={(e) => updateBayi(`hipotermi_tindakan_${item}`, e.target.value)}
                        disabled={isReadOnly}
                        placeholder="Tindakan hipotermi..."
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Lain-lain */}
            <div className="p-3 space-y-2">
              <label className="flex items-center gap-2.5 cursor-pointer select-none">
                <Checkbox
                  checked={kondisiLahir.includes("Lain-lain")}
                  onCheckedChange={() => toggleCondition("Lain-lain")}
                  disabled={isReadOnly}
                />
                <span className="text-xs font-semibold text-foreground">Lain-lain</span>
              </label>
              {kondisiLahir.includes("Lain-lain") && (
                <div className="pl-6 grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <Input
                    value={bayi.lain_masalah || ""}
                    onChange={(e) => updateBayi("lain_masalah", e.target.value)}
                    disabled={isReadOnly}
                    placeholder="Masalah lain..."
                  />
                  <Input
                    value={bayi.lain_penatalaksanaan || ""}
                    onChange={(e) => updateBayi("lain_penatalaksanaan", e.target.value)}
                    disabled={isReadOnly}
                    placeholder="Penatalaksanaan..."
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
