import { useState } from "react";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { TimeInput } from "@/components/ui/time-input";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Plus, X, Pencil } from "lucide-react";
import type { BersalinRecord } from "@/lib/api";
import { PartografVisual } from "./partograf-visual";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";

interface PartografProps {
  formData: Partial<BersalinRecord>;
  onChange: (field: keyof BersalinRecord, value: any) => void;
  isReadOnly: boolean;
}

const initialRow = {
  waktu: "",
  djj: "",
  air_ketuban: "",
  penyusupan: "",
  pembukaan: "",
  turunnya_kepala: "",
  kontraksi_jumlah: "",
  kontraksi_durasi: "",
  oksitosin: "",
  obat_cairan: "",
  nadi: "",
  tekanan_darah: "",
  suhu: "",
  urin_protein: "",
  urin_aseton: "",
  urin_volume: ""
};

export function PartografBersalin({ formData, onChange, isReadOnly }: PartografProps) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isVisualModalOpen, setIsVisualModalOpen] = useState(false);
  const [modalData, setModalData] = useState(initialRow);

  const partografData = Array.isArray(formData.partograf_data) ? formData.partograf_data : [];

  const [editIndex, setEditIndex] = useState<number | null>(null);

  const handleOpenModal = (index?: number) => {
    if (index !== undefined) {
      setEditIndex(index);
      setModalData(partografData[index]);
    } else {
      setEditIndex(null);
      setModalData(initialRow);
    }
    setIsModalOpen(true);
  };

  const handleSaveData = () => {
    if (editIndex !== null) {
      const newList = [...partografData];
      newList[editIndex] = modalData;
      onChange("partograf_data", newList);
      setEditIndex(null);
    } else {
      onChange("partograf_data", [...partografData, modalData]);
    }
    setIsModalOpen(false);
  };

  const removeRow = (index: number) => {
    const newList = [...partografData];
    newList.splice(index, 1);
    onChange("partograf_data", newList);
  };

  return (
    <section className="px-4 sm:px-5 py-4 space-y-5">
      <div className="flex items-center justify-between gap-2">
        <div className="border-l-2 border-[var(--wa)] pl-2.5 text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
          Data Partograf & Tindakan Persalinan
        </div>
        {partografData.length > 0 && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 rounded-none text-xs"
            onClick={() => setIsVisualModalOpen(true)}
          >
            Lihat Diagram
          </Button>
        )}
      </div>

      <div className="space-y-6">
          {/* 1. INFORMASI UMUM & TAMBAHAN */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 md:gap-6">
            <div className="space-y-1">
              <Label className="text-xs">Ketuban pecah sejak</Label>
              <TimeInput
                value={formData.ketuban_pecah_jam || ""}
                onChange={(e) => onChange("ketuban_pecah_jam", e.target.value)}
                disabled={isReadOnly}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Mules sejak jam</Label>
              <TimeInput
                value={formData.mules_sejak_jam || ""}
                onChange={(e) => onChange("mules_sejak_jam", e.target.value)}
                disabled={isReadOnly}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">BAB (x)</Label>
              <Input
                type="number"
                min="0"
                value={formData.catatan_kala_1?.bab || ""}
                onChange={(e) => onChange("catatan_kala_1", { ...formData.catatan_kala_1, bab: e.target.value ? Number(e.target.value) : undefined })}
                disabled={isReadOnly}
                placeholder="Mis. 1"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">BAK (x)</Label>
              <Input
                type="number"
                min="0"
                value={formData.catatan_kala_1?.bak || ""}
                onChange={(e) => onChange("catatan_kala_1", { ...formData.catatan_kala_1, bak: e.target.value ? Number(e.target.value) : undefined })}
                disabled={isReadOnly}
                placeholder="Mis. 2"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-border/40">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              
              <div className="space-y-3">
                <h4 className="text-[11px] font-semibold uppercase text-muted-foreground">Makan Terakhir</h4>
                <div className="grid grid-cols-4 gap-3">
                  <div className="col-span-1 space-y-1">
                    <Label className="text-xs">Pukul</Label>
                    <TimeInput
                      value={formData.catatan_kala_1?.makan_terakhir_jam || ""}
                      onChange={(e) => onChange("catatan_kala_1", { ...formData.catatan_kala_1, makan_terakhir_jam: e.target.value })}
                      disabled={isReadOnly}
                    />
                  </div>
                  <div className="col-span-2 space-y-1">
                    <Label className="text-xs">Jenis</Label>
                    <Input
                      value={formData.catatan_kala_1?.makan_terakhir_jenis || ""}
                      onChange={(e) => onChange("catatan_kala_1", { ...formData.catatan_kala_1, makan_terakhir_jenis: e.target.value })}
                      disabled={isReadOnly}
                      placeholder="Nasi & sayur"
                    />
                  </div>
                  <div className="col-span-1 space-y-1">
                    <Label className="text-xs">Porsi</Label>
                    <Input
                      value={formData.catatan_kala_1?.makan_terakhir_porsi || ""}
                      onChange={(e) => onChange("catatan_kala_1", { ...formData.catatan_kala_1, makan_terakhir_porsi: e.target.value })}
                      disabled={isReadOnly}
                      placeholder="1 porsi"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <h4 className="text-[11px] font-semibold uppercase text-muted-foreground">Minum Terakhir</h4>
                <div className="grid grid-cols-4 gap-3">
                  <div className="col-span-1 space-y-1">
                    <Label className="text-xs">Pukul</Label>
                    <TimeInput
                      value={formData.catatan_kala_1?.minum_terakhir_jam || ""}
                      onChange={(e) => onChange("catatan_kala_1", { ...formData.catatan_kala_1, minum_terakhir_jam: e.target.value })}
                      disabled={isReadOnly}
                    />
                  </div>
                  <div className="col-span-2 space-y-1">
                    <Label className="text-xs">Jenis</Label>
                    <Input
                      value={formData.catatan_kala_1?.minum_terakhir_jenis || ""}
                      onChange={(e) => onChange("catatan_kala_1", { ...formData.catatan_kala_1, minum_terakhir_jenis: e.target.value })}
                      disabled={isReadOnly}
                      placeholder="Teh manis"
                    />
                  </div>
                  <div className="col-span-1 space-y-1">
                    <Label className="text-xs">Porsi</Label>
                    <Input
                      value={formData.catatan_kala_1?.minum_terakhir_porsi || ""}
                      onChange={(e) => onChange("catatan_kala_1", { ...formData.catatan_kala_1, minum_terakhir_porsi: e.target.value })}
                      disabled={isReadOnly}
                      placeholder="1 gelas"
                    />
                  </div>
                </div>
              </div>

            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-border/40">
            <div className="space-y-2">
              <Label className="text-xs">Catatan Persalinan (Diplot ke Grafik Pembukaan)</Label>
              <Textarea
                value={formData.catatan_kala_1?.catatan_persalinan || ""}
                onChange={(e) => onChange("catatan_kala_1", { ...formData.catatan_kala_1, catatan_persalinan: e.target.value })}
                disabled={isReadOnly}
                rows={3}
                placeholder="Mis. Tanggal 22 Maret 2022 Pukul 17.40 WIB&#10;Bayi lahir spontan..."
                className="resize-none font-mono text-xs"
              />
            </div>
            <div className="space-y-2">
              <Label className="text-xs">Laporan Tindakan Persalinan</Label>
              <Textarea
                value={formData.laporan_tindakan?.keterangan || ""}
                onChange={(e) => onChange("laporan_tindakan", { ...formData.laporan_tindakan, keterangan: e.target.value })}
                disabled={isReadOnly}
                rows={3}
                placeholder="Tgl: ..... Jam: ..... s/d .....&#10;Tindakan: ...."
                className="resize-none font-mono text-xs"
              />
            </div>
          </div>

          {/* 3. DATA PARTOGRAF TABLE */}
          <div className="pt-2 border-t border-border/40 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-[11px] font-semibold uppercase text-muted-foreground tracking-[0.1em]">
                Tabel Observasi per Jam/30 Menit
              </h4>
              {!isReadOnly && (
                <Button type="button" onClick={() => handleOpenModal()} variant="secondary" size="sm" className="h-7 text-xs gap-1.5 px-3">
                  <Plus className="h-3.5 w-3.5" /> Tambah Data
                </Button>
              )}
            </div>

            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full text-[11px] min-w-[700px]">
                <thead className="bg-muted/50 border-b">
                  <tr>
                    <th className="p-2 border-r align-bottom font-medium" rowSpan={2}>Waktu<br />(Jam)</th>
                    <th className="p-2 border-r align-bottom font-medium" rowSpan={2}>DJJ<br />(x/mnt)</th>
                    <th className="p-2 border-r align-bottom font-medium" rowSpan={2}>Air<br />Ketuban</th>
                    <th className="p-2 border-r align-bottom font-medium" rowSpan={2}>Penyu-<br />supan</th>
                    <th className="p-2 border-r text-center font-medium" colSpan={2}>Kemajuan Persalinan</th>
                    <th className="p-2 border-r text-center font-medium" colSpan={2}>Kontraksi / 10mnt</th>
                    <th className="p-2 border-r align-bottom font-medium" rowSpan={2}>Oksitosin<br />U/L tts/mnt</th>
                    <th className="p-2 border-r align-bottom font-medium" rowSpan={2}>Obat &<br />Cairan IV</th>
                    <th className="p-2 border-r text-center font-medium" colSpan={3}>Tanda Vital Ibu</th>
                    <th className="p-2 text-center font-medium" colSpan={3}>Urin</th>
                    {!isReadOnly && <th className="p-2 align-bottom font-medium" rowSpan={2}></th>}
                  </tr>
                  <tr className="border-b">
                    <th className="p-1 border-r font-medium text-muted-foreground text-[10px]">Pembukaan (cm)</th>
                    <th className="p-1 border-r font-medium text-muted-foreground text-[10px]">Trn. Kepala</th>
                    <th className="p-1 border-r font-medium text-muted-foreground text-[10px]">Jumlah</th>
                    <th className="p-1 border-r font-medium text-muted-foreground text-[10px]">Durasi (dtk)</th>
                    <th className="p-1 border-r font-medium text-muted-foreground text-[10px]">Nadi</th>
                    <th className="p-1 border-r font-medium text-muted-foreground text-[10px]">TD</th>
                    <th className="p-1 border-r font-medium text-muted-foreground text-[10px]">Suhu</th>
                    <th className="p-1 border-r font-medium text-muted-foreground text-[10px]">Protein</th>
                    <th className="p-1 border-r font-medium text-muted-foreground text-[10px]">Aseton</th>
                    <th className="p-1 font-medium text-muted-foreground text-[10px]">Vol</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {partografData.length === 0 ? (
                    <tr>
                      <td colSpan={17} className="p-6 text-center text-muted-foreground bg-card">Belum ada data partograf</td>
                    </tr>
                  ) : (
                    partografData.map((item: any, i: number) => (
                      <tr key={i} className="bg-card hover:bg-muted/30 transition-colors">
                        <td className="p-1 border-r text-center">{item.waktu || "-"}</td>
                        <td className="p-1 border-r text-center">{item.djj || "-"}</td>
                        <td className="p-1 border-r text-center">{item.air_ketuban || "-"}</td>
                        <td className="p-1 border-r text-center">{item.penyusupan || "-"}</td>
                        <td className="p-1 border-r text-center">{item.pembukaan || "-"}</td>
                        <td className="p-1 border-r text-center">{item.turunnya_kepala || "-"}</td>
                        <td className="p-1 border-r text-center">{item.kontraksi_jumlah || "-"}</td>
                        <td className="p-1 border-r text-center">{item.kontraksi_durasi || "-"}</td>
                        <td className="p-1 border-r text-center">{item.oksitosin || "-"}</td>
                        <td className="p-1 border-r text-center">{item.obat_cairan || "-"}</td>
                        <td className="p-1 border-r text-center">{item.nadi || "-"}</td>
                        <td className="p-1 border-r text-center">{item.tekanan_darah || "-"}</td>
                        <td className="p-1 border-r text-center">{item.suhu || "-"}</td>
                        <td className="p-1 border-r text-center">{item.urin_protein || "-"}</td>
                        <td className="p-1 border-r text-center">{item.urin_aseton || "-"}</td>
                        <td className="p-1 text-center">{item.urin_volume || "-"}</td>
                        {!isReadOnly && (
                          <td className="p-1 border-l">
                            <div className="flex items-center justify-center gap-1">
                              <Button type="button" variant="ghost" size="icon" className="h-6 w-6 text-muted-foreground hover:text-primary" onClick={() => handleOpenModal(i)}>
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                              <Button type="button" variant="ghost" size="icon" className="h-6 w-6 text-destructive hover:text-destructive hover:bg-destructive/10" onClick={() => removeRow(i)}>
                                <X className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
              <div className="p-2 bg-muted/10 border-t flex items-center justify-between">
                <p className="text-[10px] text-muted-foreground italic flex items-center gap-1.5">
                  <span className="flex h-3 w-3 items-center justify-center rounded-full bg-primary/20 text-primary text-[8px] font-bold">i</span>
                  Isi data setiap 30 menit atau 1 jam sesuai kebutuhan observasi partograf.
                </p>
              </div>
            </div>
          </div>
      </div>

      <Sheet open={isModalOpen} onOpenChange={(open) => { setIsModalOpen(open); if (!open) setEditIndex(null); }}>
        <SheetContent side="right" className="w-full sm:max-w-xl p-0 flex flex-col gap-0">
          <SheetHeader className="px-5 py-4 border-b border-[var(--line)] bg-[var(--canvas)] space-y-0.5 text-left">
            <SheetTitle className="text-sm font-bold text-[var(--ink)]">
              {editIndex !== null ? "Edit Data Partograf" : "Tambah Data Partograf"}
            </SheetTitle>
            <SheetDescription className="text-[11px] font-mono text-[var(--ink-3)]">
              Input hasil pemantauan partograf per 30 menit atau 1 jam.
            </SheetDescription>
          </SheetHeader>

          <div className="flex-1 overflow-y-auto divide-y divide-[var(--line)] bg-[var(--subtle)] [&_label]:text-[11px] [&_label]:font-semibold [&_label]:uppercase [&_label]:tracking-wider [&_label]:text-[var(--ink-2)] [&_input]:h-8 [&_input]:rounded-[5px] [&_input]:text-xs [&_input]:bg-[var(--canvas)]">
            {/* Kondisi Janin */}
            <div className="px-5 py-4 space-y-3">
              <div className="border-l-2 border-[var(--wa)] pl-2.5 text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                Waktu & Kondisi Janin
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Waktu (Jam)</Label>
                  <TimeInput value={modalData.waktu} onChange={(e) => setModalData({ ...modalData, waktu: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">DJJ (x/mnt)</Label>
                  <Input value={modalData.djj} onChange={(e) => setModalData({ ...modalData, djj: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Air Ketuban</Label>
                  <Input value={modalData.air_ketuban} onChange={(e) => setModalData({ ...modalData, air_ketuban: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Penyusupan</Label>
                  <Input value={modalData.penyusupan} onChange={(e) => setModalData({ ...modalData, penyusupan: e.target.value })} />
                </div>
              </div>
            </div>

            {/* Kemajuan & Kontraksi */}
            <div className="px-5 py-4 space-y-3">
              <div className="border-l-2 border-[var(--wa)] pl-2.5 text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                Kemajuan Persalinan & Kontraksi
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Pembukaan (cm)</Label>
                  <Input value={modalData.pembukaan} onChange={(e) => setModalData({ ...modalData, pembukaan: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Turunnya Kepala</Label>
                  <Input value={modalData.turunnya_kepala} onChange={(e) => setModalData({ ...modalData, turunnya_kepala: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Jumlah Kontraksi / 10mnt</Label>
                  <Input value={modalData.kontraksi_jumlah} onChange={(e) => setModalData({ ...modalData, kontraksi_jumlah: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Durasi Kontraksi (dtk)</Label>
                  <Input value={modalData.kontraksi_durasi} onChange={(e) => setModalData({ ...modalData, kontraksi_durasi: e.target.value })} />
                </div>
              </div>
            </div>

            {/* Obat & Cairan */}
            <div className="px-5 py-4 space-y-3">
              <div className="border-l-2 border-[var(--wa)] pl-2.5 text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                Oksitosin & Obat / Cairan IV
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Oksitosin U/L tts/mnt</Label>
                  <Input value={modalData.oksitosin} onChange={(e) => setModalData({ ...modalData, oksitosin: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Obat & Cairan IV</Label>
                  <Input value={modalData.obat_cairan} onChange={(e) => setModalData({ ...modalData, obat_cairan: e.target.value })} />
                </div>
              </div>
            </div>

            {/* Tanda Vital & Urin */}
            <div className="px-5 py-4 space-y-3">
              <div className="border-l-2 border-[var(--wa)] pl-2.5 text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                Tanda Vital Ibu & Urin
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs">Tekanan Darah</Label>
                  <Input value={modalData.tekanan_darah} onChange={(e) => setModalData({ ...modalData, tekanan_darah: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Suhu</Label>
                  <Input value={modalData.suhu} onChange={(e) => setModalData({ ...modalData, suhu: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Nadi</Label>
                  <Input value={modalData.nadi} onChange={(e) => setModalData({ ...modalData, nadi: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Volume Urin</Label>
                  <Input value={modalData.urin_volume} onChange={(e) => setModalData({ ...modalData, urin_volume: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Protein Urin</Label>
                  <Input value={modalData.urin_protein} onChange={(e) => setModalData({ ...modalData, urin_protein: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Aseton Urin</Label>
                  <Input value={modalData.urin_aseton} onChange={(e) => setModalData({ ...modalData, urin_aseton: e.target.value })} />
                </div>
              </div>
            </div>
          </div>

          <div className="px-5 py-3 border-t border-[var(--line)] flex items-center justify-end gap-2 bg-[var(--canvas)]">
            <Button type="button" variant="outline" size="sm" className="h-8 rounded-[5px] px-3 text-xs" onClick={() => setIsModalOpen(false)}>
              Batal
            </Button>
            <Button type="button" variant="brand" size="sm" className="h-8 rounded-[5px] px-4 text-xs font-medium" onClick={handleSaveData}>
              Simpan Data
            </Button>
          </div>
        </SheetContent>
      </Sheet>

      <Sheet open={isVisualModalOpen} onOpenChange={setIsVisualModalOpen}>
        <SheetContent side="right" className="w-full sm:max-w-4xl p-0 flex flex-col gap-0">
          <SheetHeader className="px-5 py-4 border-b border-[var(--line)] bg-[var(--canvas)] space-y-0.5 text-left">
            <SheetTitle className="text-sm font-bold text-[var(--ink)]">Diagram Partograf</SheetTitle>
            <SheetDescription className="text-[11px] font-mono text-[var(--ink-3)]">
              Grafik kemajuan persalinan berdasarkan data pemantauan partograf.
            </SheetDescription>
          </SheetHeader>
          <div className="flex-1 overflow-auto p-4 bg-[var(--subtle)]">
            <PartografVisual data={partografData} />
          </div>
        </SheetContent>
      </Sheet>
    </section>
  );
}
