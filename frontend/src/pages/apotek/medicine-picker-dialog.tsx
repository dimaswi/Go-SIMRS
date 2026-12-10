import { useMemo, useState } from 'react';
import { Check, Loader2, Plus, Search } from 'lucide-react';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';

export interface MedicinePickerOption {
  medicine_id: number;
  medicine_name: string;
  medicine_code: string;
  unit: string;
  available_stock: number;
  unit_price: number;
}

interface MedicinePickerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  options: MedicinePickerOption[];
  loading?: boolean;
  selectedQuantities: Record<number, number>;
  onSelect: (option: MedicinePickerOption) => void;
}

const formatCurrency = (val: number) =>
  new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(val || 0);

export function MedicinePickerDialog({
  open,
  onOpenChange,
  options,
  loading = false,
  selectedQuantities,
  onSelect,
}: MedicinePickerDialogProps) {
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.medicine_name.toLowerCase().includes(q) ||
        opt.medicine_code.toLowerCase().includes(q)
    );
  }, [options, search]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>Pilih Obat dari Stok Ruangan</DialogTitle>
          <DialogDescription>
            Cari dan pilih obat yang tersedia di ruangan apotek untuk ditambahkan ke daftar penjualan.
          </DialogDescription>
        </DialogHeader>

        <div className="relative">
          <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama atau kode obat..."
            className="pl-9 h-9 text-xs"
            autoFocus
          />
        </div>

        <div className="flex-1 min-h-[260px] max-h-[420px] overflow-y-auto border-y">
          {loading ? (
            <div className="flex items-center justify-center h-48 text-xs text-muted-foreground gap-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              Memuat stok obat ruangan...
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex items-center justify-center h-48 text-xs text-muted-foreground">
              Obat tidak ditemukan atau stok kosong.
            </div>
          ) : (
            <table className="w-full text-xs">
              <thead className="bg-muted/40 sticky top-0 border-b">
                <tr>
                  <th className="py-2 px-3 text-left font-semibold">Obat</th>
                  <th className="py-2 px-3 text-right font-semibold w-24">Stok</th>
                  <th className="py-2 px-3 text-right font-semibold w-32">Harga</th>
                  <th className="py-2 px-3 text-right font-semibold w-28">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filtered.map((opt) => {
                  const selectedQty = selectedQuantities[opt.medicine_id] || 0;
                  const reachedMax = selectedQty >= opt.available_stock;
                  return (
                    <tr key={opt.medicine_id} className="hover:bg-muted/30">
                      <td className="py-2 px-3">
                        <div className="flex items-center gap-2">
                          <span className="font-medium">{opt.medicine_name}</span>
                          {selectedQty > 0 && (
                            <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                              <Check className="h-2.5 w-2.5 mr-0.5" />
                              Dipilih: {selectedQty}
                            </Badge>
                          )}
                        </div>
                        <p className="text-[11px] text-muted-foreground font-mono">
                          {opt.medicine_code || '-'} {opt.unit ? `• ${opt.unit}` : ''}
                        </p>
                      </td>
                      <td className="py-2 px-3 text-right font-mono text-muted-foreground">
                        {opt.available_stock}
                      </td>
                      <td className="py-2 px-3 text-right font-mono">
                        {formatCurrency(opt.unit_price)}
                      </td>
                      <td className="py-2 px-3 text-right">
                        <Button
                          type="button"
                          size="sm"
                          variant={selectedQty > 0 ? 'outline' : 'default'}
                          className="h-7 text-xs"
                          disabled={reachedMax}
                          onClick={() => onSelect(opt)}
                        >
                          <Plus className="h-3.5 w-3.5 mr-1" />
                          {selectedQty > 0 ? 'Tambah (+1)' : 'Pilih'}
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Selesai
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
