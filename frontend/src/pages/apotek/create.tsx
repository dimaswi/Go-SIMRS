import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2, Pill, Plus, Save, Trash2 } from 'lucide-react';

import { PageShell, PageHeader, PageContent } from '@/components/layout/page-shell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { setPageTitle } from '@/lib/page-title';
import { roomsApi, getPharmacyRoomMedicines } from '@/lib/api';
import { pharmacySalesApi } from '@/lib/api/pharmacy-sales';
import { MedicinePickerDialog, type MedicinePickerOption } from './medicine-picker-dialog';

interface CartItem {
  medicine_id: number;
  medicine_name: string;
  medicine_code: string;
  unit: string;
  available_stock: number;
  quantity: number;
  unit_price: number;
  notes: string;
}

const formatCurrency = (val: number) =>
  new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(val || 0);

export default function ApotekSaleCreate() {
  const navigate = useNavigate();
  const { toast } = useToast();

  const [pharmacyRooms, setPharmacyRooms] = useState<Array<{ id: number; name: string; code: string }>>([]);
  const [selectedRoomId, setSelectedRoomId] = useState<string>('');
  const [roomMedicines, setRoomMedicines] = useState<any[]>([]);
  const [loadingMedicines, setLoadingMedicines] = useState(false);

  const [buyerName, setBuyerName] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [buyerAddress, setBuyerAddress] = useState('');
  const [notes, setNotes] = useState('');

  const [pickerOpen, setPickerOpen] = useState(false);
  const [items, setItems] = useState<CartItem[]>([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setPageTitle('Tambah Penjualan Apotek');
    roomsApi
      .getPharmacyRooms()
      .then((res) => {
        const list = res.data?.data || res.data || [];
        setPharmacyRooms(list);
        if (list.length > 0) {
          setSelectedRoomId(String(list[0].id));
        }
      })
      .catch(() => {
        toast({ variant: 'destructive', title: 'Error', description: 'Gagal memuat daftar ruangan apotek.' });
      });
  }, [toast]);

  useEffect(() => {
    if (!selectedRoomId) {
      setRoomMedicines([]);
      return;
    }
    setLoadingMedicines(true);
    getPharmacyRoomMedicines(Number(selectedRoomId))
      .then((res) => {
        const list = Array.isArray(res) ? res : (res as any)?.data || [];
        setRoomMedicines(list.filter((rm: any) => (rm.quantity || 0) > 0 && rm.medicine));
      })
      .catch(() => {
        setRoomMedicines([]);
      })
      .finally(() => {
        setLoadingMedicines(false);
      });
  }, [selectedRoomId]);

  const medicineOptions: MedicinePickerOption[] = useMemo(
    () =>
      roomMedicines.map((rm: any) => ({
        medicine_id: rm.medicine.id,
        medicine_name: rm.medicine.name,
        medicine_code: rm.medicine.code || '',
        unit: rm.medicine.unit || '',
        available_stock: rm.quantity || 0,
        unit_price: Number(rm.unit_price || rm.medicine.selling_price || 0),
      })),
    [roomMedicines]
  );

  const selectedQuantities = useMemo(() => {
    const map: Record<number, number> = {};
    for (const item of items) {
      map[item.medicine_id] = item.quantity;
    }
    return map;
  }, [items]);

  const handleSelectMedicine = (opt: MedicinePickerOption) => {
    const existingIdx = items.findIndex((i) => i.medicine_id === opt.medicine_id);
    if (existingIdx >= 0) {
      setItems((prev) =>
        prev.map((it, idx) =>
          idx === existingIdx
            ? { ...it, quantity: Math.min(it.available_stock, it.quantity + 1) }
            : it
        )
      );
    } else {
      setItems((prev) => [
        ...prev,
        {
          medicine_id: opt.medicine_id,
          medicine_name: opt.medicine_name,
          medicine_code: opt.medicine_code,
          unit: opt.unit,
          available_stock: opt.available_stock,
          quantity: 1,
          unit_price: opt.unit_price,
          notes: '',
        },
      ]);
    }
  };

  const totalAmount = useMemo(
    () => items.reduce((sum, item) => sum + item.quantity * item.unit_price, 0),
    [items]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRoomId) {
      toast({ variant: 'destructive', title: 'Validasi', description: 'Pilih ruangan apotek terlebih dahulu.' });
      return;
    }
    if (!buyerName.trim()) {
      toast({ variant: 'destructive', title: 'Validasi', description: 'Nama pembeli wajib diisi.' });
      return;
    }
    if (items.length === 0) {
      toast({ variant: 'destructive', title: 'Validasi', description: 'Tambahkan minimal satu obat.' });
      return;
    }

    setSubmitting(true);
    try {
      const res = await pharmacySalesApi.create({
        pharmacy_room_id: Number(selectedRoomId),
        buyer_name: buyerName.trim(),
        buyer_phone: buyerPhone.trim() || undefined,
        buyer_address: buyerAddress.trim() || undefined,
        notes: notes.trim() || undefined,
        items: items.map((it) => ({
          medicine_id: it.medicine_id,
          quantity: it.quantity,
          unit_price: it.unit_price,
          notes: it.notes || undefined,
        })),
      });
      const created = res.data?.data;
      toast({
        title: 'Berhasil',
        description: `Transaksi ${created?.sale_number || ''} berhasil disimpan, stok terpotong, dan tagihan kasir telah dibuat.`,
      });
      navigate(`/apotek/${created?.id}`);
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Gagal menyimpan',
        description: error.response?.data?.error || 'Terjadi kesalahan saat menyimpan Penjualan.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PageShell>
      <PageHeader
        title="Tambah Penjualan Apotek"
        description="Catat penjualan langsung tanpa pendaftaran pasien; otomatis memotong stok dan membuat tagihan kasir."
        icon={Pill}
        onBack={() => navigate('/apotek')}
      />

      <PageContent>
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="space-y-4">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Data Pembeli & Ruangan</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs">Ruangan Apotek *</Label>
                <Select
                  value={selectedRoomId}
                  onValueChange={(val) => {
                    setSelectedRoomId(val);
                    setItems([]);
                  }}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder="Pilih ruangan apotek" />
                  </SelectTrigger>
                  <SelectContent>
                    {pharmacyRooms.map((r) => (
                      <SelectItem key={r.id} value={String(r.id)}>
                        {r.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Nama Pembeli *</Label>
                <Input
                  value={buyerName}
                  onChange={(e) => setBuyerName(e.target.value)}
                  placeholder="Nama lengkap pembeli"
                  className="h-9 text-xs"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">No. HP (Opsional)</Label>
                <Input
                  value={buyerPhone}
                  onChange={(e) => setBuyerPhone(e.target.value)}
                  placeholder="08xxxxxxxxxx"
                  className="h-9 text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Alamat (Opsional)</Label>
                <Input
                  value={buyerAddress}
                  onChange={(e) => setBuyerAddress(e.target.value)}
                  placeholder="Alamat pembeli"
                  className="h-9 text-xs"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Catatan (Opsional)</Label>
              <Textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Catatan tambahan transaksi..."
                rows={2}
                className="text-xs resize-none"
              />
            </div>
          </div>

          <div className="border-t pt-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Daftar Obat</h3>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setPickerOpen(true)}
                disabled={!selectedRoomId}
              >
                <Plus className="h-4 w-4 mr-1.5" />
                Pilih Obat
              </Button>
            </div>

            {items.length === 0 ? (
              <div className="border-y border-dashed py-8 text-center text-xs text-muted-foreground">
                Belum ada obat dipilih. Klik tombol <strong>Pilih Obat</strong> untuk menambahkan ke transaksi.
              </div>
            ) : (
              <div className="border-y overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-muted/40 border-b">
                    <tr>
                      <th className="py-2 px-3 text-left font-semibold">Obat</th>
                      <th className="py-2 px-3 text-right font-semibold w-24">Stok</th>
                      <th className="py-2 px-3 text-right font-semibold w-28">Qty</th>
                      <th className="py-2 px-3 text-right font-semibold w-36">Harga Satuan</th>
                      <th className="py-2 px-3 text-right font-semibold w-36">Subtotal</th>
                      <th className="py-2 px-3 text-center font-semibold w-14">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {items.map((item, idx) => (
                      <tr key={`${item.medicine_id}-${idx}`}>
                        <td className="py-2 px-3">
                          <p className="font-medium">{item.medicine_name}</p>
                          <p className="text-[11px] text-muted-foreground font-mono">
                            {item.medicine_code} {item.unit ? `• ${item.unit}` : ''}
                          </p>
                        </td>
                        <td className="py-2 px-3 text-right font-mono text-muted-foreground">
                          {item.available_stock}
                        </td>
                        <td className="py-2 px-3 text-right">
                          <Input
                            type="number"
                            min={1}
                            max={item.available_stock}
                            value={item.quantity}
                            onChange={(e) => {
                              const q = Math.max(1, Math.min(item.available_stock, Number(e.target.value) || 1));
                              setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, quantity: q } : it)));
                            }}
                            className="h-8 text-xs text-right"
                          />
                        </td>
                        <td className="py-2 px-3 text-right">
                          <Input
                            type="number"
                            min={0}
                            value={item.unit_price}
                            onChange={(e) => {
                              const p = Math.max(0, Number(e.target.value) || 0);
                              setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, unit_price: p } : it)));
                            }}
                            className="h-8 text-xs text-right"
                          />
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-semibold">
                          {formatCurrency(item.quantity * item.unit_price)}
                        </td>
                        <td className="py-2 px-3 text-center">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-destructive"
                            onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-muted/30 border-t">
                    <tr>
                      <td colSpan={4} className="py-2.5 px-3 text-right font-semibold text-xs">
                        Total Tagihan
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-sm">
                        {formatCurrency(totalAmount)}
                      </td>
                      <td />
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => navigate('/apotek')} disabled={submitting}>
                Batal
              </Button>
              <Button type="submit" disabled={submitting || items.length === 0}>
                {submitting ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <Save className="h-4 w-4 mr-1.5" />}
                Simpan & Kirim ke Kasir
              </Button>
            </div>
          </div>
        </form>
      </PageContent>

      <MedicinePickerDialog
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        options={medicineOptions}
        loading={loadingMedicines}
        selectedQuantities={selectedQuantities}
        onSelect={handleSelectMedicine}
      />
    </PageShell>
  );
}
