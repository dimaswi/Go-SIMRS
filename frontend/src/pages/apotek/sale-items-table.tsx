import { Fragment, useMemo, useState } from 'react';
import { FlaskConical, Loader2, Trash2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Combobox, type ComboboxOption } from '@/components/ui/combobox';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  RACIKAN_TYPE_OPTIONS,
  RACIKAN_UNIT_OPTIONS,
  normalizeRacikanUnit,
} from '@/lib/medicine-order-racikan';
import type { PharmacySaleItem, PharmacySalePayload } from '@/lib/api/pharmacy-sales';

export interface RoomMedicineOption {
  medicine_id: number;
  medicine_name: string;
  medicine_code: string;
  unit: string;
  available_stock: number;
  unit_price: number;
}

export interface NonRacikanEntry {
  kind: 'non_racikan';
  key: string;
  medicine_id: number;
  medicine_name: string;
  medicine_code: string;
  unit: string;
  available_stock: number;
  quantity: number;
  quantity_input: string;
  unit_price: number;
  signa: string;
  signa2: string;
  notes: string;
}

export interface RacikanComponentEntry {
  medicine_id: number;
  medicine_name: string;
  medicine_code: string;
  unit: string;
  available_stock: number;
  dosage: string;
  quantity: number;
  quantity_input: string;
  unit_price: number;
}

export interface RacikanEntry {
  kind: 'racikan';
  key: string;
  racikan_group: string;
  racikan_name: string;
  racikan_type: string;
  racikan_qty: number;
  racikan_qty_input: string;
  racikan_unit: string;
  signa: string;
  signa2: string;
  notes: string;
  components: RacikanComponentEntry[];
}

export type SaleCartEntry = NonRacikanEntry | RacikanEntry;

const formatCurrency = (val: number) =>
  new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(val || 0);

export function mapSaleItemsToEntries(items: PharmacySaleItem[]): SaleCartEntry[] {
  const entries: SaleCartEntry[] = [];
  const racikanMap = new Map<string, RacikanEntry>();

  for (const si of items) {
    if (si.item_type === 'racikan' && si.racikan_group) {
      let group = racikanMap.get(si.racikan_group);
      if (!group) {
        group = {
          kind: 'racikan',
          key: `rac-${si.racikan_group}`,
          racikan_group: si.racikan_group,
          racikan_name: si.racikan_name || '',
          racikan_type: si.racikan_type || RACIKAN_TYPE_OPTIONS[0],
          racikan_qty: si.racikan_qty || 1,
          racikan_qty_input: String(si.racikan_qty || 1),
          racikan_unit: normalizeRacikanUnit(si.racikan_unit),
          signa: si.signa || '',
          signa2: si.signa2 || '',
          notes: si.notes || '',
          components: [],
        };
        racikanMap.set(si.racikan_group, group);
        entries.push(group);
      }
      group.components.push({
        medicine_id: si.medicine_id,
        medicine_name: si.medicine_name,
        medicine_code: si.medicine_code || '',
        unit: si.unit || '',
        available_stock: si.quantity,
        dosage: si.dosage || '',
        quantity: si.quantity,
        quantity_input: String(si.quantity),
        unit_price: si.unit_price,
      });
    } else {
      entries.push({
        kind: 'non_racikan',
        key: `nr-${si.id}-${si.medicine_id}`,
        medicine_id: si.medicine_id,
        medicine_name: si.medicine_name,
        medicine_code: si.medicine_code || '',
        unit: si.unit || '',
        available_stock: si.quantity,
        quantity: si.quantity,
        quantity_input: String(si.quantity),
        unit_price: si.unit_price,
        signa: si.signa || '',
        signa2: si.signa2 || '',
        notes: si.notes || '',
      });
    }
  }

  return entries;
}

export function flattenEntriesToPayload(entries: SaleCartEntry[]): PharmacySalePayload['items'] {
  const result: PharmacySalePayload['items'] = [];
  for (const entry of entries) {
    if (entry.kind === 'non_racikan') {
      result.push({
        medicine_id: entry.medicine_id,
        item_type: 'non_racikan',
        quantity: entry.quantity,
        unit_price: entry.unit_price,
        signa: entry.signa.trim() || undefined,
        signa2: entry.signa2.trim() || undefined,
        notes: entry.notes.trim() || undefined,
      });
    } else {
      for (const comp of entry.components) {
        result.push({
          medicine_id: comp.medicine_id,
          item_type: 'racikan',
          racikan_group: entry.racikan_group,
          racikan_name: entry.racikan_name.trim() || 'Racikan',
          racikan_type: entry.racikan_type || RACIKAN_TYPE_OPTIONS[0],
          racikan_qty: Math.max(1, entry.racikan_qty || 1),
          racikan_unit: normalizeRacikanUnit(entry.racikan_unit),
          dosage: comp.dosage.trim() || undefined,
          quantity: comp.quantity,
          unit_price: comp.unit_price,
          signa: entry.signa.trim() || undefined,
          signa2: entry.signa2.trim() || undefined,
          notes: entry.notes.trim() || undefined,
        });
      }
    }
  }
  return result;
}

export function calculateEntriesTotal(entries: SaleCartEntry[]): number {
  return entries.reduce((sum, entry) => {
    if (entry.kind === 'non_racikan') {
      return sum + entry.quantity * entry.unit_price;
    }
    return sum + entry.components.reduce((cSum, c) => cSum + c.quantity * c.unit_price, 0);
  }, 0);
}

export function validateSaleEntries(entries: SaleCartEntry[]): string | null {
  if (entries.length === 0) {
    return 'Tambahkan minimal satu obat atau racikan.';
  }
  for (const entry of entries) {
    if (entry.kind === 'non_racikan') {
      if (entry.quantity < 1 || entry.quantity > entry.available_stock) {
        return `Jumlah ${entry.medicine_name} harus antara 1 sampai ${entry.available_stock}.`;
      }
    } else {
      if (!entry.racikan_name.trim()) {
        return 'Nama racikan wajib diisi.';
      }
      if (entry.components.length === 0) {
        return `Racikan "${entry.racikan_name}" harus memiliki minimal satu bahan obat.`;
      }
      for (const comp of entry.components) {
        if (comp.quantity < 1 || comp.quantity > comp.available_stock) {
          return `Jumlah bahan ${comp.medicine_name} pada racikan "${entry.racikan_name}" harus antara 1 sampai ${comp.available_stock}.`;
        }
      }
    }
  }
  return null;
}

interface SaleItemsTableProps {
  entries: SaleCartEntry[];
  onChange: React.Dispatch<React.SetStateAction<SaleCartEntry[]>>;
  medicineOptions: RoomMedicineOption[];
  disabled?: boolean;
  loadingMedicines?: boolean;
  onDuplicateWarning?: (message: string) => void;
}

export function SaleItemsTable({
  entries,
  onChange,
  medicineOptions,
  disabled = false,
  loadingMedicines = false,
  onDuplicateWarning,
}: SaleItemsTableProps) {
  const [newMedicineValue, setNewMedicineValue] = useState('');

  const medicineMap = useMemo(() => {
    const map = new Map<number, RoomMedicineOption>();
    for (const opt of medicineOptions) {
      map.set(opt.medicine_id, opt);
    }
    return map;
  }, [medicineOptions]);

  const comboboxOptions: ComboboxOption[] = useMemo(
    () =>
      medicineOptions.map((opt) => ({
        value: String(opt.medicine_id),
        label: opt.medicine_name,
        badge: `Stok ${opt.available_stock}`,
      })),
    [medicineOptions]
  );

  const totalAmount = useMemo(() => calculateEntriesTotal(entries), [entries]);

  const handleAddNonRacikan = (val: string) => {
    const medId = Number(val);
    const opt = medicineMap.get(medId);
    setNewMedicineValue('');
    if (!opt) return;

    const existingIdx = entries.findIndex(
      (e) => e.kind === 'non_racikan' && e.medicine_id === opt.medicine_id
    );
    if (existingIdx >= 0) {
      onChange((prev) =>
        prev.map((e, idx) => {
          if (idx !== existingIdx || e.kind !== 'non_racikan') return e;
          const nextQty = Math.min(opt.available_stock, e.quantity + 1);
          return {
            ...e,
            available_stock: opt.available_stock,
            quantity: nextQty,
            quantity_input: String(nextQty),
          };
        })
      );
      return;
    }

    onChange((prev) => [
      ...prev,
      {
        kind: 'non_racikan',
        key: `nr-${Date.now()}-${opt.medicine_id}`,
        medicine_id: opt.medicine_id,
        medicine_name: opt.medicine_name,
        medicine_code: opt.medicine_code,
        unit: opt.unit,
        available_stock: opt.available_stock,
        quantity: 1,
        quantity_input: '1',
        unit_price: opt.unit_price,
        signa: '',
        signa2: '',
        notes: '',
      },
    ]);
  };

  const handleAddRacikanGroup = () => {
    const groupId = `R-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    onChange((prev) => [
      ...prev,
      {
        kind: 'racikan',
        key: `rac-${groupId}`,
        racikan_group: groupId,
        racikan_name: '',
        racikan_type: RACIKAN_TYPE_OPTIONS[0],
        racikan_qty: 10,
        racikan_qty_input: '10',
        racikan_unit: 'Non-DTD',
        signa: '',
        signa2: '',
        notes: '',
        components: [],
      },
    ]);
  };

  const handleAddRacikanComponent = (entryIdx: number, val: string) => {
    const medId = Number(val);
    const opt = medicineMap.get(medId);
    if (!opt) return;

    onChange((prev) =>
      prev.map((entry, idx) => {
        if (idx !== entryIdx || entry.kind !== 'racikan') return entry;
        if (entry.components.some((c) => c.medicine_id === opt.medicine_id)) {
          onDuplicateWarning?.(`${opt.medicine_name} sudah ada di bahan racikan ini.`);
          return entry;
        }
        return {
          ...entry,
          components: [
            ...entry.components,
            {
              medicine_id: opt.medicine_id,
              medicine_name: opt.medicine_name,
              medicine_code: opt.medicine_code,
              unit: opt.unit,
              available_stock: opt.available_stock,
              dosage: '',
              quantity: 1,
              quantity_input: '1',
              unit_price: opt.unit_price,
            },
          ],
        };
      })
    );
  };

  return (
    <div className="border-t pt-4 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 border-l-2 border-foreground pl-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">Daftar Obat</h3>
          <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold bg-foreground text-background">
            {entries.length} Entri
          </span>
          <span className="px-1.5 py-0.5 text-[10px] font-mono border text-foreground">
            {formatCurrency(totalAmount)}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {loadingMedicines && (
            <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Memuat stok...
            </span>
          )}
          <Button
            type="button"
            size="sm"
            onClick={handleAddRacikanGroup}
            disabled={disabled || loadingMedicines}
            className="h-8 rounded-none text-xs gap-1.5"
          >
            <FlaskConical className="h-3.5 w-3.5" />
            + Racikan
          </Button>
        </div>
      </div>

      <div className="border overflow-x-auto">
        <table className="w-full text-xs min-w-[1080px]">
          <thead className="bg-muted/40 border-b text-[11px] uppercase tracking-wider text-muted-foreground">
            <tr>
              <th className="py-2 px-3 text-left font-semibold w-[420px] min-w-[380px]">Obat</th>
              <th className="py-2 px-2 text-left font-semibold w-[80px]">Jumlah</th>
              <th className="py-2 px-2 text-left font-semibold min-w-[140px]">Signa 1</th>
              <th className="py-2 px-2 text-left font-semibold min-w-[145px]">Signa 2</th>
              <th className="py-2 px-2 text-left font-semibold min-w-[140px]">Catatan</th>
              <th className="py-2 px-3 text-right font-semibold w-[118px]">Harga</th>
              <th className="py-2 px-2 text-center font-semibold w-[48px]">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {entries.map((entry, entryIdx) => {
              if (entry.kind === 'non_racikan') {
                return (
                  <tr key={entry.key} className="align-middle hover:bg-muted/20">
                    <td className="py-2 px-3 w-[420px] min-w-[380px]">
                      <Combobox
                        options={comboboxOptions}
                        value={String(entry.medicine_id)}
                        onValueChange={(val) => {
                          const medId = Number(val);
                          const opt = medicineMap.get(medId);
                          if (!opt) return;
                          const dup = entries.some(
                            (e, i) => i !== entryIdx && e.kind === 'non_racikan' && e.medicine_id === medId
                          );
                          if (dup) {
                            onDuplicateWarning?.(`${opt.medicine_name} sudah ada di daftar obat.`);
                            return;
                          }
                          onChange((prev) =>
                            prev.map((e, i) => {
                              if (i !== entryIdx || e.kind !== 'non_racikan') return e;
                              const qty = Math.max(1, Math.min(opt.available_stock, e.quantity || 1));
                              return {
                                ...e,
                                medicine_id: opt.medicine_id,
                                medicine_name: opt.medicine_name,
                                medicine_code: opt.medicine_code,
                                unit: opt.unit,
                                available_stock: opt.available_stock,
                                quantity: qty,
                                quantity_input: String(qty),
                                unit_price: opt.unit_price,
                              };
                            })
                          );
                        }}
                        placeholder="Pilih obat..."
                        searchPlaceholder="Cari nama obat..."
                        emptyText="Obat tidak ditemukan."
                        className="h-8 text-xs rounded-none w-full"
                      />
                    </td>
                    <td className="py-2 px-2 w-[88px]">
                      <Input
                        type="number"
                        min={1}
                        max={entry.available_stock}
                        value={entry.quantity_input}
                        onChange={(e) => {
                          const raw = e.target.value;
                          if (raw === '') {
                            onChange((prev) =>
                              prev.map((it, i) =>
                                i === entryIdx && it.kind === 'non_racikan'
                                  ? { ...it, quantity_input: '', quantity: 0 }
                                  : it
                              )
                            );
                            return;
                          }
                          const parsed = parseInt(raw, 10);
                          if (Number.isNaN(parsed)) return;
                          onChange((prev) =>
                            prev.map((it, i) => {
                              if (i !== entryIdx || it.kind !== 'non_racikan') return it;
                              const capped = Math.min(it.available_stock, Math.max(0, parsed));
                              return { ...it, quantity: capped, quantity_input: String(capped) };
                            })
                          );
                        }}
                        onBlur={() =>
                          onChange((prev) =>
                            prev.map((it, i) => {
                              if (i !== entryIdx || it.kind !== 'non_racikan') return it;
                              const safe = Math.max(1, Math.min(it.available_stock, it.quantity || 1));
                              return { ...it, quantity: safe, quantity_input: String(safe) };
                            })
                          )
                        }
                        className="h-8 text-xs font-mono rounded-none"
                        title={`Maksimal stok tersedia: ${entry.available_stock}`}
                      />
                    </td>
                    <td className="py-2 px-2">
                      <Input
                        value={entry.signa}
                        onChange={(e) =>
                          onChange((prev) =>
                            prev.map((it, i) =>
                              i === entryIdx && it.kind === 'non_racikan' ? { ...it, signa: e.target.value } : it
                            )
                          )
                        }
                        placeholder="3x1 setelah makan"
                        className="h-8 text-xs rounded-none"
                      />
                    </td>
                    <td className="py-2 px-2">
                      <Input
                        value={entry.signa2}
                        onChange={(e) =>
                          onChange((prev) =>
                            prev.map((it, i) =>
                              i === entryIdx && it.kind === 'non_racikan' ? { ...it, signa2: e.target.value } : it
                            )
                          )
                        }
                        placeholder="Signa 2 (opsional)"
                        className="h-8 text-xs rounded-none"
                      />
                    </td>
                    <td className="py-2 px-2">
                      <Input
                        value={entry.notes}
                        onChange={(e) =>
                          onChange((prev) =>
                            prev.map((it, i) =>
                              i === entryIdx && it.kind === 'non_racikan' ? { ...it, notes: e.target.value } : it
                            )
                          )
                        }
                        placeholder="Catatan..."
                        className="h-8 text-xs rounded-none"
                      />
                    </td>
                    <td className="py-2 px-3 text-right font-mono">
                      <div className="text-[10px] text-muted-foreground">@ {formatCurrency(entry.unit_price)}</div>
                      <div className="font-semibold text-foreground">{formatCurrency(entry.quantity * entry.unit_price)}</div>
                    </td>
                    <td className="py-2 px-2 text-center">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-destructive hover:text-destructive rounded-none"
                        onClick={() => onChange((prev) => prev.filter((_, i) => i !== entryIdx))}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </td>
                  </tr>
                );
              }

              const racikanTotal = entry.components.reduce((sum, c) => sum + c.quantity * c.unit_price, 0);

              return (
                <Fragment key={entry.key}>
                  {/* Racikan Parent Row */}
                  <tr className="bg-neutral-50/80 dark:bg-neutral-900/50 align-top">
                    <td className="py-2 px-3 w-[420px] min-w-[380px]">
                      <div className="space-y-1.5">
                        <Input
                          value={entry.racikan_name}
                          onChange={(e) =>
                            onChange((prev) =>
                              prev.map((it, i) =>
                                i === entryIdx && it.kind === 'racikan'
                                  ? { ...it, racikan_name: e.target.value }
                                  : it
                              )
                            )
                          }
                          placeholder="Nama racikan..."
                          className="h-7 text-xs rounded-none bg-background"
                        />
                        <Select
                          value={entry.racikan_type}
                          onValueChange={(value) =>
                            onChange((prev) =>
                              prev.map((it, i) =>
                                i === entryIdx && it.kind === 'racikan' ? { ...it, racikan_type: value } : it
                              )
                            )
                          }
                        >
                          <SelectTrigger className="h-7 text-[11px] rounded-none bg-background">
                            <SelectValue placeholder="Jenis racikan" />
                          </SelectTrigger>
                          <SelectContent className="rounded-none">
                            {RACIKAN_TYPE_OPTIONS.map((opt) => (
                              <SelectItem key={`ap-rt-${opt}`} value={opt} className="text-xs">
                                {opt}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </td>
                    <td className="py-2 px-2 w-[88px]">
                      <div className="space-y-1.5">
                        <Input
                          type="number"
                          min={1}
                          value={entry.racikan_qty_input}
                          onChange={(e) => {
                            const raw = e.target.value;
                            if (raw === '') {
                              onChange((prev) =>
                                prev.map((it, i) =>
                                  i === entryIdx && it.kind === 'racikan'
                                    ? { ...it, racikan_qty_input: '', racikan_qty: 0 }
                                    : it
                                )
                              );
                              return;
                            }
                            const parsed = parseInt(raw, 10);
                            if (Number.isNaN(parsed)) return;
                            onChange((prev) =>
                              prev.map((it, i) =>
                                i === entryIdx && it.kind === 'racikan'
                                  ? { ...it, racikan_qty: Math.max(0, parsed), racikan_qty_input: String(Math.max(0, parsed)) }
                                  : it
                              )
                            );
                          }}
                          onBlur={() =>
                            onChange((prev) =>
                              prev.map((it, i) => {
                                if (i !== entryIdx || it.kind !== 'racikan') return it;
                                const safe = Math.max(1, it.racikan_qty || 1);
                                return { ...it, racikan_qty: safe, racikan_qty_input: String(safe) };
                              })
                            )
                          }
                          className="h-7 text-xs font-mono rounded-none bg-background"
                        />
                        <Select
                          value={normalizeRacikanUnit(entry.racikan_unit)}
                          onValueChange={(value) =>
                            onChange((prev) =>
                              prev.map((it, i) =>
                                i === entryIdx && it.kind === 'racikan' ? { ...it, racikan_unit: value } : it
                              )
                            )
                          }
                        >
                          <SelectTrigger className="h-7 text-[11px] rounded-none bg-background">
                            <SelectValue placeholder="DTD / Non-DTD" />
                          </SelectTrigger>
                          <SelectContent className="rounded-none">
                            {RACIKAN_UNIT_OPTIONS.map((opt) => (
                              <SelectItem key={`ap-ru-${opt}`} value={opt} className="text-xs">
                                {opt}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </td>
                    <td className="py-2 px-2">
                      <Input
                        value={entry.signa}
                        onChange={(e) =>
                          onChange((prev) =>
                            prev.map((it, i) =>
                              i === entryIdx && it.kind === 'racikan' ? { ...it, signa: e.target.value } : it
                            )
                          )
                        }
                        placeholder="3x1 setelah makan"
                        className="h-8 text-xs rounded-none bg-background"
                      />
                    </td>
                    <td className="py-2 px-2">
                      <Input
                        value={entry.signa2}
                        onChange={(e) =>
                          onChange((prev) =>
                            prev.map((it, i) =>
                              i === entryIdx && it.kind === 'racikan' ? { ...it, signa2: e.target.value } : it
                            )
                          )
                        }
                        placeholder="Signa 2 (opsional)"
                        className="h-8 text-xs rounded-none bg-background"
                      />
                    </td>
                    <td className="py-2 px-2">
                      <Input
                        value={entry.notes}
                        onChange={(e) =>
                          onChange((prev) =>
                            prev.map((it, i) =>
                              i === entryIdx && it.kind === 'racikan' ? { ...it, notes: e.target.value } : it
                            )
                          )
                        }
                        placeholder="Catatan racikan..."
                        className="h-8 text-xs rounded-none bg-background"
                      />
                    </td>
                    <td className="py-2 px-3 text-right font-mono font-semibold text-foreground">
                      {formatCurrency(racikanTotal)}
                    </td>
                    <td className="py-2 px-2 text-center">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-destructive hover:text-destructive rounded-none"
                        title="Hapus racikan"
                        onClick={() => onChange((prev) => prev.filter((_, i) => i !== entryIdx))}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </td>
                  </tr>

                  {/* Racikan Component Rows: Nama Obat -> Dosis -> Jumlah */}
                  {entry.components.map((comp, compIdx) => {
                    const compOptions = medicineOptions
                      .filter(
                        (opt) =>
                          opt.medicine_id === comp.medicine_id ||
                          !entry.components.some((other, oi) => oi !== compIdx && other.medicine_id === opt.medicine_id)
                      )
                      .map((opt) => ({
                        value: String(opt.medicine_id),
                        label: opt.medicine_name,
                        badge: `Stok ${opt.available_stock}`,
                      }));

                    return (
                      <tr key={`${entry.key}-c-${comp.medicine_id}-${compIdx}`} className="bg-background align-middle">
                        <td className="py-1.5 px-3 pl-6 w-[420px] min-w-[380px]">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-muted-foreground text-[11px] shrink-0">└</span>
                            <div className="min-w-0 flex-1">
                              <Combobox
                                options={compOptions}
                                value={String(comp.medicine_id)}
                                onValueChange={(val) => {
                                  const nextOpt = medicineMap.get(Number(val));
                                  if (!nextOpt) return;
                                  onChange((prev) =>
                                    prev.map((it, i) => {
                                      if (i !== entryIdx || it.kind !== 'racikan') return it;
                                      return {
                                        ...it,
                                        components: it.components.map((c, ci) => {
                                          if (ci !== compIdx) return c;
                                          const qty = Math.max(1, Math.min(nextOpt.available_stock, c.quantity || 1));
                                          return {
                                            ...c,
                                            medicine_id: nextOpt.medicine_id,
                                            medicine_name: nextOpt.medicine_name,
                                            medicine_code: nextOpt.medicine_code,
                                            unit: nextOpt.unit,
                                            available_stock: nextOpt.available_stock,
                                            quantity: qty,
                                            quantity_input: String(qty),
                                            unit_price: nextOpt.unit_price,
                                          };
                                        }),
                                      };
                                    })
                                  );
                                }}
                                placeholder="Pilih bahan..."
                                searchPlaceholder="Cari bahan obat..."
                                emptyText="Obat tidak ditemukan."
                                className="h-7 text-xs rounded-none w-full"
                              />
                            </div>
                          </div>
                        </td>
                        <td className="py-1.5 px-2 w-[88px]">
                          <Input
                            value={comp.dosage}
                            onChange={(e) =>
                              onChange((prev) =>
                                prev.map((it, i) =>
                                  i === entryIdx && it.kind === 'racikan'
                                    ? {
                                        ...it,
                                        components: it.components.map((c, ci) =>
                                          ci === compIdx ? { ...c, dosage: e.target.value } : c
                                        ),
                                      }
                                    : it
                                )
                              )
                            }
                            placeholder="Dosis..."
                            className="h-7 text-xs rounded-none"
                          />
                        </td>
                        <td colSpan={3} className="py-1.5 px-2">
                          <Input
                            type="number"
                            min={1}
                            max={comp.available_stock}
                            value={comp.quantity_input}
                            onChange={(e) => {
                              const raw = e.target.value;
                              if (raw === '') {
                                onChange((prev) =>
                                  prev.map((it, i) =>
                                    i === entryIdx && it.kind === 'racikan'
                                      ? {
                                          ...it,
                                          components: it.components.map((c, ci) =>
                                            ci === compIdx ? { ...c, quantity_input: '', quantity: 0 } : c
                                          ),
                                        }
                                      : it
                                  )
                                );
                                return;
                              }
                              const parsed = parseInt(raw, 10);
                              if (Number.isNaN(parsed)) return;
                              onChange((prev) =>
                                prev.map((it, i) =>
                                  i === entryIdx && it.kind === 'racikan'
                                    ? {
                                        ...it,
                                        components: it.components.map((c, ci) => {
                                          if (ci !== compIdx) return c;
                                          const capped = Math.min(c.available_stock, Math.max(0, parsed));
                                          return { ...c, quantity: capped, quantity_input: String(capped) };
                                        }),
                                      }
                                    : it
                                )
                              );
                            }}
                            onBlur={() =>
                              onChange((prev) =>
                                prev.map((it, i) =>
                                  i === entryIdx && it.kind === 'racikan'
                                    ? {
                                        ...it,
                                        components: it.components.map((c, ci) => {
                                          if (ci !== compIdx) return c;
                                          const safe = Math.max(1, Math.min(c.available_stock, c.quantity || 1));
                                          return { ...c, quantity: safe, quantity_input: String(safe) };
                                        }),
                                      }
                                    : it
                                )
                              )
                            }
                            placeholder="Jumlah"
                            className="h-7 w-[88px] text-xs font-mono rounded-none"
                            title={`Jumlah bahan dipotong dari stok (maks ${comp.available_stock})`}
                          />
                        </td>
                        <td className="py-1.5 px-3 text-right font-mono text-[11px] text-foreground">
                          {formatCurrency(comp.quantity * comp.unit_price)}
                        </td>
                        <td className="py-1.5 px-2 text-center">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6 text-destructive hover:text-destructive rounded-none"
                            title="Hapus bahan"
                            onClick={() =>
                              onChange((prev) =>
                                prev.map((it, i) =>
                                  i === entryIdx && it.kind === 'racikan'
                                    ? { ...it, components: it.components.filter((_, ci) => ci !== compIdx) }
                                    : it
                                )
                              )
                            }
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </td>
                      </tr>
                    );
                  })}

                  {/* Inline Add Racikan Component Row */}
                  <tr className="bg-neutral-50/30 dark:bg-neutral-900/10">
                    <td className="py-1.5 px-3 pl-6 w-[420px] min-w-[380px]">
                      <div className="flex items-center gap-1.5">
                        <span className="text-muted-foreground text-[11px] shrink-0">+</span>
                        <div className="min-w-0 flex-1">
                          <Combobox
                            options={medicineOptions
                              .filter((opt) => !entry.components.some((c) => c.medicine_id === opt.medicine_id))
                              .map((opt) => ({
                                value: String(opt.medicine_id),
                                label: opt.medicine_name,
                                badge: `Stok ${opt.available_stock}`,
                              }))}
                            value=""
                            onValueChange={(val) => handleAddRacikanComponent(entryIdx, val)}
                            placeholder="+ Tambah bahan..."
                            searchPlaceholder="Cari bahan obat..."
                            emptyText="Bahan obat tidak ditemukan."
                            disabled={disabled || loadingMedicines}
                            className="h-7 text-xs rounded-none w-full"
                          />
                        </div>
                      </div>
                    </td>
                    <td colSpan={6} className="py-1.5 px-2 text-[11px] text-muted-foreground">
                      Pilih bahan obat untuk ditambahkan ke racikan ini (isi dosis lalu jumlah).
                    </td>
                  </tr>
                </Fragment>
              );
            })}

            {/* Inline Adder Row (Non-Racikan) */}
            <tr className="bg-muted/10">
              <td className="py-2 px-3 w-[420px] min-w-[380px]">
                <Combobox
                  options={comboboxOptions}
                  value={newMedicineValue}
                  onValueChange={handleAddNonRacikan}
                  placeholder={disabled ? 'Pilih ruangan dulu...' : '+ Cari & pilih obat...'}
                  searchPlaceholder="Ketik nama obat..."
                  emptyText="Obat dengan stok tersedia tidak ditemukan."
                  disabled={disabled || loadingMedicines}
                  className="h-8 text-xs rounded-none w-full"
                />
              </td>
              <td colSpan={6} className="py-2 px-2 text-[11px] text-muted-foreground">
                Pilih obat pada kolom kiri untuk langsung menambahkan baris dan mengisi jumlah, signa 1, signa 2, serta catatan.
              </td>
            </tr>
          </tbody>
          <tfoot className="bg-muted/30 border-t">
            <tr>
              <td colSpan={5} className="py-2.5 px-3 text-right font-semibold text-[11px] uppercase tracking-wider text-muted-foreground">
                Grand Total
              </td>
              <td className="py-2.5 px-3 text-right font-mono font-bold text-sm text-foreground">
                {formatCurrency(totalAmount)}
              </td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
