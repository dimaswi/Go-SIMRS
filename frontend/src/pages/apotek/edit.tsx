import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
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

export default function ApotekSaleEdit() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [saleNumber, setSaleNumber] = useState('');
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
  const [originalQtyByMed, setOriginalQtyByMed] = useState<Record<number, number>>({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setPageTitle('Edit Penjualan Apotek');
    const init = async () => {
      try {
        const [roomsRes, saleRes] = await Promise.all([
          roomsApi.getPharmacyRooms(),
          pharmacySalesApi.getById(Number(id)),
        ]);
        const roomsList = roomsRes.data?.data || roomsRes.data || [];
        setPharmacyRooms(roomsList);

        const sale = saleRes.data?.data;
        if (!sale) throw new Error('Transaksi tidak ditemukan');
        if (sale.payment_status === 'paid' || sale.status === 'cancelled') {
          toast({ variant: 'destructive', title: 'Tidak dapat diedit', description: 'Transaksi sudah lunas atau dibatalkan.' });
          navigate(`/apotek/${sale.id}`);
          return;
        }

        setSaleNumber(sale.sale_number);
        setSelectedRoomId(String(sale.pharmacy_room_id));
        setBuyerName(sale.buyer_name || '');
        setBuyerPhone(sale.buyer_phone || '');
        setBuyerAddress(sale.buyer_address || '');
        setNotes(sale.notes || '');

        const origMap: Record<number, number> = {};
        const mappedItems: CartItem[] = (sale.items || []).map((si) => {
          origMap[si.medicine_id] = (origMap[si.medicine_id] || 0) + si.quantity;
          return {
            medicine_id: si.medicine_id,
            medicine_name: si.medicine_name,
            medicine_code: si.medicine_code || '',
            unit: si.unit || '',
            available_stock: si.quantity,
            quantity: si.quantity,
            unit_price: si.unit_price,
            notes: si.notes || '',
          };
        });
        setOriginalQtyByMed(origMap);
        setItems(mappedItems);
      } catch (error: any) {
        toast({
          variant: 'destructive',
          title: 'Gagal memuat transaksi',
          description: error.response?.data?.error || error.message || 'Transaksi tidak ditemukan.',
        });
        navigate('/apotek');
      } finally {
        setLoading(false);
      }
    };
    void init();
  }, [id, navigate, toast]);

  useEffect(() => {
    if (!selectedRoomId) return;
    setLoadingMedicines(true);
    getPharmacyRoomMedicines(Number(selectedRoomId))
      .then((res) => {
        const list = Array.isArray(res) ? res : (res as any)?.data || [];
        setRoomMedicines(list.filter((rm: any) => rm.medicine));
        setItems((prev) =>
          prev.map((it) => {
            const match = list.find((rm: any) => rm.medicine?.id === it.medicine_id);
            const currentStock = match?.quantity || 0;
            const origQty = originalQtyByMed[it.medicine_id] || 0;
            return { ...it, available_stock: currentStock + origQty };
          })
        );
      })
      .catch(() => {
        setRoomMedicines([]);
      })
      .finally(() => {
        setLoadingMedicines(false);
      });
  }, [selectedRoomId, originalQtyByMed]);

  const medicineOptions: MedicinePickerOption[] = useMemo(
    () =>
      roomMedicines
        .filter((rm: any) => (rm.quantity || 0) + (originalQtyByMed[rm.medicine?.id] || 0) > 0)
        .map((rm: any) => {
          const effectiveStock = (rm.quantity || 0) + (originalQtyByMed[rm.medicine?.id] || 0);
          return {
            medicine_id: rm.medicine.id,
            medicine_name: rm.medicine.name,
            medicine_code: rm.medicine.code || '',
            unit: rm.medicine.unit || '',
            available_stock: effectiveStock,
            unit_price: Number(rm.unit_price || rm.medicine.selling_price || 0),
          };
        }),
    [roomMedicines, originalQtyByMed]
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
            ? { ...it, available_stock: opt.available_stock, quantity: Math.min(opt.available_stock, it.quantity + 1) }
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
    if (!selectedRoomId || !buyerName.trim() || items.length === 0) {
      toast({ variant: 'destructive', title: 'Validasi', description: 'Lengkapi ruangan, nama pembeli, dan minimal satu obat.' });
      return;
    }

    setSubmitting(true);
    try {
      await pharmacySalesApi.update(Number(id), {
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
      toast({ title: 'Berhasil', description: `Transaksi ${saleNumber} berhasil diperbarui.` });
      navigate(`/apotek/${id}`);
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Gagal memperbarui',
        description: error.response?.data?.error || 'Terjadi kesalahan saat memperbarui transaksi.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <PageShell>
        <PageContent>
          <div className="flex items-center justify-center h-64">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        </PageContent>
      </PageShell>
    );
  }

  return (
    <PageShell>
      <PageHeader
        title={`Edit Penjualan (${saleNumber})`}
        description="Perbarui daftar obat atau data pembeli sebelum tagihan dibayar di kasir."
        icon={Pill}
        onBack={() => navigate(`/apotek/${id}`)}
      />

      <PageContent>
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="space-y-4">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Data Pembeli & Ruangan</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs">Ruangan Apotek *</Label>
                <Select value={selectedRoomId} onValueChange={setSelectedRoomId} disabled>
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
                      <td className="py-2 px-3 text-right font-mono text-muted-foreground">{item.available_stock}</td>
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

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => navigate(`/apotek/${id}`)} disabled={submitting}>
                Batal
              </Button>
              <Button type="submit" disabled={submitting || items.length === 0}>
                {submitting ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <Save className="h-4 w-4 mr-1.5" />}
                Simpan Perubahan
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
