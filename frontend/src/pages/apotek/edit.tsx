import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Loader2, Pill, Save, Trash2 } from 'lucide-react';

import { PageShell, PageHeader, PageContent } from '@/components/layout/page-shell';
import { Button } from '@/components/ui/button';
import { Combobox, type ComboboxOption } from '@/components/ui/combobox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { setPageTitle } from '@/lib/page-title';
import { roomsApi, getPharmacyRoomMedicines } from '@/lib/api';
import { pharmacySalesApi } from '@/lib/api/pharmacy-sales';

interface CartItem {
  medicine_id: number;
  medicine_name: string;
  medicine_code: string;
  unit: string;
  available_stock: number;
  quantity: number;
  quantity_input: string;
  unit_price: number;
  signa: string;
  notes: string;
}

interface RoomMedicineOption {
  medicine_id: number;
  medicine_name: string;
  medicine_code: string;
  unit: string;
  available_stock: number;
  unit_price: number;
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

  const [items, setItems] = useState<CartItem[]>([]);
  const [newMedicineValue, setNewMedicineValue] = useState('');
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
            quantity_input: String(si.quantity),
            unit_price: si.unit_price,
            signa: si.signa || '',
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

  const medicineOptions: RoomMedicineOption[] = useMemo(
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
        label: `${opt.medicine_name} • Stok ${opt.available_stock}`,
      })),
    [medicineOptions]
  );

  const handleAddMedicineById = (val: string) => {
    const medId = Number(val);
    const opt = medicineMap.get(medId);
    setNewMedicineValue('');
    if (!opt) return;

    const existingIdx = items.findIndex((i) => i.medicine_id === opt.medicine_id);
    if (existingIdx >= 0) {
      setItems((prev) =>
        prev.map((it, idx) => {
          if (idx !== existingIdx) return it;
          const nextQty = Math.min(opt.available_stock, it.quantity + 1);
          return { ...it, available_stock: opt.available_stock, quantity: nextQty, quantity_input: String(nextQty) };
        })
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
          quantity_input: '1',
          unit_price: opt.unit_price,
          signa: '',
          notes: '',
        },
      ]);
    }
  };

  const handleReplaceMedicine = (rowIdx: number, val: string) => {
    const medId = Number(val);
    const opt = medicineMap.get(medId);
    if (!opt) return;

    const duplicateIdx = items.findIndex((it, idx) => idx !== rowIdx && it.medicine_id === medId);
    if (duplicateIdx >= 0) {
      toast({
        variant: 'destructive',
        title: 'Obat sudah ada',
        description: `${opt.medicine_name} sudah ada di daftar obat.`,
      });
      return;
    }

    setItems((prev) =>
      prev.map((it, idx) => {
        if (idx !== rowIdx) return it;
        const clampedQty = Math.max(1, Math.min(opt.available_stock, it.quantity || 1));
        return {
          ...it,
          medicine_id: opt.medicine_id,
          medicine_name: opt.medicine_name,
          medicine_code: opt.medicine_code,
          unit: opt.unit,
          available_stock: opt.available_stock,
          quantity: clampedQty,
          quantity_input: String(clampedQty),
          unit_price: opt.unit_price,
        };
      })
    );
  };

  const handleQuantityChange = (rowIdx: number, raw: string) => {
    if (raw === '') {
      setItems((prev) => prev.map((it, idx) => (idx === rowIdx ? { ...it, quantity_input: '', quantity: 0 } : it)));
      return;
    }
    const parsed = parseInt(raw, 10);
    if (Number.isNaN(parsed)) return;
    setItems((prev) =>
      prev.map((it, idx) => {
        if (idx !== rowIdx) return it;
        const capped = Math.min(it.available_stock, Math.max(0, parsed));
        return { ...it, quantity: capped, quantity_input: String(capped) };
      })
    );
  };

  const handleQuantityBlur = (rowIdx: number) => {
    setItems((prev) =>
      prev.map((it, idx) => {
        if (idx !== rowIdx) return it;
        const safeQty = Math.max(1, Math.min(it.available_stock, it.quantity || 1));
        return { ...it, quantity: safeQty, quantity_input: String(safeQty) };
      })
    );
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
    const invalidQty = items.find((it) => it.quantity < 1 || it.quantity > it.available_stock);
    if (invalidQty) {
      toast({
        variant: 'destructive',
        title: 'Validasi Jumlah',
        description: `Jumlah ${invalidQty.medicine_name} harus antara 1 sampai ${invalidQty.available_stock}.`,
      });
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
          signa: it.signa.trim() || undefined,
          notes: it.notes.trim() || undefined,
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
        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Compact 1-Line Buyer & Room Bar */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">Ruangan Apotek *</Label>
              <Select value={selectedRoomId} onValueChange={setSelectedRoomId} disabled>
                <SelectTrigger className="h-9 text-xs rounded-none">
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

            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">Nama Pembeli *</Label>
              <Input
                value={buyerName}
                onChange={(e) => setBuyerName(e.target.value)}
                placeholder="Nama lengkap pembeli"
                className="h-9 text-xs rounded-none"
                required
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">No. HP (Opsional)</Label>
              <Input
                value={buyerPhone}
                onChange={(e) => setBuyerPhone(e.target.value)}
                placeholder="08xxxxxxxxxx"
                className="h-9 text-xs rounded-none"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">Alamat (Opsional)</Label>
              <Input
                value={buyerAddress}
                onChange={(e) => setBuyerAddress(e.target.value)}
                placeholder="Alamat pembeli"
                className="h-9 text-xs rounded-none"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">Catatan Transaksi</Label>
              <Input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Catatan tambahan..."
                className="h-9 text-xs rounded-none"
              />
            </div>
          </div>

          {/* Inline Daftar Obat Table */}
          <div className="border-t pt-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 border-l-2 border-foreground pl-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">Daftar Obat</h3>
                <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold bg-foreground text-background">
                  {items.length} Entri
                </span>
                <span className="px-1.5 py-0.5 text-[10px] font-mono border text-foreground">
                  {formatCurrency(totalAmount)}
                </span>
              </div>
              {loadingMedicines && (
                <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Memuat stok obat...
                </span>
              )}
            </div>

            <div className="border overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-muted/40 border-b text-[11px] uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="py-2 px-3 text-left font-semibold w-[235px]">Obat</th>
                    <th className="py-2 px-2 text-left font-semibold w-[90px]">Jumlah</th>
                    <th className="py-2 px-2 text-left font-semibold min-w-[200px]">Signa / Aturan Pakai</th>
                    <th className="py-2 px-2 text-left font-semibold min-w-[180px]">Catatan</th>
                    <th className="py-2 px-3 text-right font-semibold w-[130px]">Harga</th>
                    <th className="py-2 px-2 text-center font-semibold w-[52px]">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {items.map((item, idx) => (
                    <tr key={`${item.medicine_id}-${idx}`} className="align-middle hover:bg-muted/20">
                      <td className="py-2 px-3 w-[235px]">
                        <Combobox
                          options={comboboxOptions}
                          value={String(item.medicine_id)}
                          onValueChange={(val) => handleReplaceMedicine(idx, val)}
                          placeholder="Pilih obat..."
                          searchPlaceholder="Cari nama obat..."
                          emptyText="Obat tidak ditemukan."
                          className="h-8 text-xs rounded-none w-full"
                        />
                      </td>
                      <td className="py-2 px-2 w-[90px]">
                        <Input
                          type="number"
                          min={1}
                          max={item.available_stock}
                          value={item.quantity_input}
                          onChange={(e) => handleQuantityChange(idx, e.target.value)}
                          onBlur={() => handleQuantityBlur(idx)}
                          className="h-8 text-xs font-mono rounded-none"
                          title={`Maksimal stok tersedia: ${item.available_stock}`}
                        />
                      </td>
                      <td className="py-2 px-2">
                        <Input
                          value={item.signa}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((it, i) => (i === idx ? { ...it, signa: e.target.value } : it))
                            )
                          }
                          placeholder="Contoh: 3x1 setelah makan"
                          className="h-8 text-xs rounded-none"
                        />
                      </td>
                      <td className="py-2 px-2">
                        <Input
                          value={item.notes}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((it, i) => (i === idx ? { ...it, notes: e.target.value } : it))
                            )
                          }
                          placeholder="Catatan..."
                          className="h-8 text-xs rounded-none"
                        />
                      </td>
                      <td className="py-2 px-3 text-right font-mono">
                        <div className="text-[10px] text-muted-foreground">@ {formatCurrency(item.unit_price)}</div>
                        <div className="font-semibold text-foreground">{formatCurrency(item.quantity * item.unit_price)}</div>
                      </td>
                      <td className="py-2 px-2 text-center">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-destructive hover:text-destructive rounded-none"
                          onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </td>
                    </tr>
                  ))}

                  {/* Inline Adder Row */}
                  <tr className="bg-muted/10">
                    <td className="py-2 px-3 w-[235px]">
                      <Combobox
                        options={comboboxOptions}
                        value={newMedicineValue}
                        onValueChange={handleAddMedicineById}
                        placeholder="+ Cari & pilih obat..."
                        searchPlaceholder="Ketik nama obat..."
                        emptyText="Obat dengan stok tersedia tidak ditemukan."
                        disabled={!selectedRoomId || loadingMedicines}
                        className="h-8 text-xs rounded-none w-full"
                      />
                    </td>
                    <td colSpan={5} className="py-2 px-2 text-[11px] text-muted-foreground">
                      Pilih obat pada kolom kiri untuk langsung menambahkan baris dan mengisi jumlah, signa, serta catatan.
                    </td>
                  </tr>
                </tbody>
                <tfoot className="bg-muted/30 border-t">
                  <tr>
                    <td colSpan={4} className="py-2.5 px-3 text-right font-semibold text-[11px] uppercase tracking-wider text-muted-foreground">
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

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                className="rounded-none h-9 text-xs"
                onClick={() => navigate(`/apotek/${id}`)}
                disabled={submitting}
              >
                Batal
              </Button>
              <Button
                type="submit"
                className="rounded-none h-9 text-xs"
                disabled={submitting || items.length === 0}
              >
                {submitting ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <Save className="h-4 w-4 mr-1.5" />}
                Simpan Perubahan
              </Button>
            </div>
          </div>
        </form>
      </PageContent>
    </PageShell>
  );
}
