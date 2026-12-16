import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Loader2, Pill, Save } from 'lucide-react';

import { PageShell, PageHeader, PageContent } from '@/components/layout/page-shell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { setPageTitle } from '@/lib/page-title';
import { roomsApi, getPharmacyRoomMedicines } from '@/lib/api';
import { pharmacySalesApi } from '@/lib/api/pharmacy-sales';
import {
  SaleItemsTable,
  flattenEntriesToPayload,
  mapSaleItemsToEntries,
  validateSaleEntries,
  type RoomMedicineOption,
  type SaleCartEntry,
} from './sale-items-table';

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

  const [entries, setEntries] = useState<SaleCartEntry[]>([]);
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
        for (const si of sale.items || []) {
          origMap[si.medicine_id] = (origMap[si.medicine_id] || 0) + si.quantity;
        }
        setOriginalQtyByMed(origMap);
        setEntries(mapSaleItemsToEntries(sale.items || []));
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
        setEntries((prev) =>
          prev.map((entry) => {
            if (entry.kind === 'non_racikan') {
              const match = list.find((rm: any) => rm.medicine?.id === entry.medicine_id);
              const effectiveStock = (match?.quantity || 0) + (originalQtyByMed[entry.medicine_id] || 0);
              return { ...entry, available_stock: effectiveStock };
            }
            return {
              ...entry,
              components: entry.components.map((comp) => {
                const match = list.find((rm: any) => rm.medicine?.id === comp.medicine_id);
                const effectiveStock = (match?.quantity || 0) + (originalQtyByMed[comp.medicine_id] || 0);
                return { ...comp, available_stock: effectiveStock };
              }),
            };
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRoomId || !buyerName.trim()) {
      toast({ variant: 'destructive', title: 'Validasi', description: 'Lengkapi ruangan dan nama pembeli.' });
      return;
    }
    const validationErr = validateSaleEntries(entries);
    if (validationErr) {
      toast({ variant: 'destructive', title: 'Validasi', description: validationErr });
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
        items: flattenEntriesToPayload(entries),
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

          <SaleItemsTable
            entries={entries}
            onChange={setEntries}
            medicineOptions={medicineOptions}
            disabled={!selectedRoomId}
            loadingMedicines={loadingMedicines}
            onDuplicateWarning={(msg) =>
              toast({ variant: 'destructive', title: 'Obat sudah ada', description: msg })
            }
          />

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
              disabled={submitting || entries.length === 0}
            >
              {submitting ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <Save className="h-4 w-4 mr-1.5" />}
              Simpan Perubahan
            </Button>
          </div>
        </form>
      </PageContent>
    </PageShell>
  );
}
