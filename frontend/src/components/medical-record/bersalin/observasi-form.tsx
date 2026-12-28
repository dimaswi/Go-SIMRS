import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Plus, X, Pencil } from "lucide-react";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { TimeInput } from "@/components/ui/time-input";
import type { BersalinRecord } from "@/lib/api";

interface ObservasiProps {
  formData: Partial<BersalinRecord>;
  onChange: (field: keyof BersalinRecord, value: any) => void;
  isReadOnly: boolean;
}

export function ObservasiBersalin({ formData, onChange, isReadOnly }: ObservasiProps) {
  const observasi = Array.isArray(formData.lembar_observasi) ? formData.lembar_observasi : [];

  const [isModalOpen, setIsModalOpen] = useState(false);
  const initialRow = { tanggal: "", jam: "", cairan: "", his: "", djj: "", keterangan: "" };
  const [modalData, setModalData] = useState(initialRow);
  const [editIndex, setEditIndex] = useState<number | null>(null);

  const handleOpenModal = (index?: number) => {
    if (index !== undefined) {
      setEditIndex(index);
      const row = observasi[index];
      const [tanggal = "", jam = ""] = row.tanggal_jam ? row.tanggal_jam.split("T") : ["", ""];
      setModalData({
        tanggal,
        jam,
        cairan: row.cairan || "",
        his: row.his || "",
        djj: row.djj || "",
        keterangan: row.keterangan || ""
      });
    } else {
      setEditIndex(null);
      setModalData(initialRow);
    }
    setIsModalOpen(true);
  };

  const handleSaveData = () => {
    // combine tanggal and jam for the final object
    const tanggal_jam = (modalData.tanggal && modalData.jam) ? `${modalData.tanggal}T${modalData.jam}` : "";
    const newRow = {
      tanggal_jam,
      cairan: modalData.cairan,
      his: modalData.his,
      djj: modalData.djj,
      keterangan: modalData.keterangan
    };

    if (editIndex !== null) {
      const newList = [...observasi];
      newList[editIndex] = newRow;
      onChange("lembar_observasi", newList);
      setEditIndex(null);
    } else {
      onChange("lembar_observasi", [...observasi, newRow]);
    }
    setIsModalOpen(false);
  };

  const removeRow = (index: number) => {
    const newList = [...observasi];
    newList.splice(index, 1);
    onChange("lembar_observasi", newList);
  };

  // Helper to format display
  const formatDateTime = (val: string) => {
    if (!val) return "-";
    return val.replace("T", " ");
  };

  return (
    <section className="px-4 sm:px-5 py-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="border-l-2 border-[var(--wa)] pl-2.5 text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
          Lembar Observasi Bersalin
        </div>
        {!isReadOnly && (
          <Button type="button" onClick={() => handleOpenModal()} variant="outline" size="sm" className="h-7 rounded-none px-2.5 text-xs font-semibold gap-1">
            <Plus className="h-3.5 w-3.5" /> Tambah Observasi
          </Button>
        )}
      </div>

      <div className="overflow-x-auto border border-neutral-200 dark:border-neutral-800">
          <table className="w-full text-sm min-w-[700px]">
            <thead className="bg-muted/50 border-b">
              <tr>
                <th className="p-3 text-left font-medium w-40">Tanggal / Jam</th>
                <th className="p-3 text-left font-medium">Cairan / Obat yang diberikan</th>
                <th className="p-3 text-center font-medium w-32">His</th>
                <th className="p-3 text-center font-medium w-32">DJJ</th>
                <th className="p-3 text-left font-medium">Keterangan</th>
                {!isReadOnly && <th className="p-3 w-12"></th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {observasi.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-muted-foreground text-sm">
                    Belum ada data observasi. Silakan tambah data baru.
                  </td>
                </tr>
              ) : (
                observasi.map((item: any, i: number) => (
                  <tr key={i} className="bg-card hover:bg-muted/30 transition-colors">
                    <td className="p-2 border-r border-border">{formatDateTime(item.tanggal_jam)}</td>
                    <td className="p-2 border-r border-border">{item.cairan || "-"}</td>
                    <td className="p-2 border-r border-border text-center">{item.his || "-"}</td>
                    <td className="p-2 border-r border-border text-center">{item.djj || "-"}</td>
                    <td className="p-2">{item.keterangan || "-"}</td>
                    {!isReadOnly && (
                      <td className="p-1.5 border-l border-border">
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
      </div>

      <Sheet open={isModalOpen} onOpenChange={(open) => { setIsModalOpen(open); if (!open) setEditIndex(null); }}>
        <SheetContent side="right" className="w-full sm:max-w-lg p-0 flex flex-col gap-0">
          <SheetHeader className="px-5 py-4 border-b border-[var(--line)] bg-[var(--canvas)] space-y-0.5 text-left">
            <SheetTitle className="text-sm font-bold text-[var(--ink)]">
              {editIndex !== null ? "Edit Data Observasi" : "Tambah Data Observasi"}
            </SheetTitle>
            <SheetDescription className="text-[11px] font-mono text-[var(--ink-3)]">
              Catat perkembangan His, DJJ, dan pemberian cairan/obat observasi.
            </SheetDescription>
          </SheetHeader>

          <div className="flex-1 overflow-y-auto px-5 py-4 bg-[var(--subtle)] space-y-3.5 [&_label]:text-[11px] [&_label]:font-semibold [&_label]:uppercase [&_label]:tracking-wider [&_label]:text-[var(--ink-2)] [&_input]:h-8 [&_input]:rounded-[5px] [&_input]:text-xs [&_input]:bg-[var(--canvas)]">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Tanggal</Label>
                <Input type="date" value={modalData.tanggal} onChange={(e) => setModalData({ ...modalData, tanggal: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Jam</Label>
                <TimeInput value={modalData.jam} onChange={(e) => setModalData({ ...modalData, jam: e.target.value })} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Kontraksi Rahim (His)</Label>
                <Input value={modalData.his} onChange={(e) => setModalData({ ...modalData, his: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Denyut Jantung Janin (DJJ)</Label>
                <div className="relative">
                  <Input value={modalData.djj} onChange={(e) => setModalData({ ...modalData, djj: e.target.value })} className="pr-14" />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground pointer-events-none">x/mnt</span>
                </div>
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Cairan / Obat yang diberikan</Label>
              <Input value={modalData.cairan} onChange={(e) => setModalData({ ...modalData, cairan: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Keterangan</Label>
              <Input value={modalData.keterangan} onChange={(e) => setModalData({ ...modalData, keterangan: e.target.value })} />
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
    </section>
  );
}
