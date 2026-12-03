import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { PageShell, PageHeader, PageContent } from '@/components/layout/page-shell';

import { DataTable } from '@/components/ui/data-table';
import { createRoomColumns } from './columns';
import { bpjsApi, roomsApi, masterDataApi, type Room, type MasterData } from '@/lib/api';
import type { AplicareBedItem } from '@/lib/api/bpjs';
import { usePermission } from '@/hooks/usePermission';
import { useToast } from '@/hooks/use-toast';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { setPageTitle } from '@/lib/page-title';
import { Loader2, Plus, DoorOpen } from 'lucide-react';

export default function RoomsPage() {
  const navigate = useNavigate();
  const { hasPermission } = usePermission();
  const { toast } = useToast();
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [roomToDelete, setRoomToDelete] = useState<number | null>(null);
  const [masterData, setMasterData] = useState<Record<string, MasterData[]>>({});
  const [aplicareMappings, setAplicareMappings] = useState<AplicareBedItem[]>([]);

  const loadAplicareMappings = useCallback(async () => {
    try {
      const response = await bpjsApi.aplicareReadBed(1, 500);
      setAplicareMappings(response.data.data || []);
    } catch {
      setAplicareMappings([]);
    }
  }, []);

  const loadData = useCallback(async () => {
    try {
      const [roomsRes, masterDataRes] = await Promise.all([
        roomsApi.getAll({ limit: 100 }),
        masterDataApi.getMultiple(['room_type', 'room_class', 'bed_status'])
      ]);
      setRooms(roomsRes.data.data);
      setMasterData(masterDataRes.data.data || {});
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: error instanceof Error ? error.message : "Gagal memuat data ruangan.",
      });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    setPageTitle('Ruangan');
    loadData();
    loadAplicareMappings();
  }, [loadAplicareMappings, loadData]);

  const confirmDelete = async () => {
    if (!roomToDelete) return;

    try {
      await roomsApi.delete(roomToDelete);
      toast({
        variant: "success",
        title: "Berhasil!",
        description: "Ruangan berhasil dihapus.",
      });
      loadData();
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: error.response?.data?.error || "Gagal menghapus ruangan.",
      });
    } finally {
      setDeleteDialogOpen(false);
      setRoomToDelete(null);
    }
  };

  const handleView = (id: number) => {
    navigate(`/rooms/${id}`);
  };

  const handleEdit = (id: number) => {
    navigate(`/rooms/${id}/edit`);
  };

  const handleDeleteRoom = (id: number) => {
    setRoomToDelete(id);
    setDeleteDialogOpen(true);
  };

  // Helper to get master data name
  const getMasterDataName = (category: string, code: string): string => {
    const items = masterData[category] || [];
    const item = items.find(i => i.code === code);
    return item?.name || code;
  };

  const handleViewQueue = (id: number) => {
    navigate(`/room-queue/room/${id}`);
  };

  const handleViewMonitoring = (id: number) => {
    navigate(`/bed-monitoring/${id}`);
  };

  const isAplicareMapped = (room: Room) =>
    aplicareMappings.some((item) => {
      const kRuang = item.koderuang.toLowerCase();
      if (kRuang === room.code.toLowerCase()) return true;
      return (room.units || []).some((u) => {
        if (u.aplicare_kode_ruang && u.aplicare_kode_ruang.toLowerCase() === kRuang) return true;
        const code = (u.code || "").toLowerCase();
        const shortCode = code.length > 10 ? code.slice(code.length - 10) : code;
        return code === kRuang || shortCode === kRuang;
      });
    });

  const columns = createRoomColumns({
    onView: handleView,
    onEdit: handleEdit,
    onDelete: handleDeleteRoom,
    onViewQueue: handleViewQueue,
    onViewMonitoring: handleViewMonitoring,
    hasViewPermission: hasPermission('rooms.view'),
    hasEditPermission: hasPermission('rooms.update'),
    hasDeletePermission: hasPermission('rooms.delete'),
    isAplicareMapped,
    getMasterDataName,
  });

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <PageShell>
      <PageHeader
        icon={DoorOpen}
        title="Ruangan"
        description="Kelola data ruangan rumah sakit"
        count={rooms.length}
        actions={
          hasPermission('rooms.create') ? (
            <Button onClick={() => navigate('/rooms/create')} size="sm">
              <Plus className="h-4 w-4" />
              Tambah Ruangan
            </Button>
          ) : undefined
        }
      />
      <PageContent noPadding>
        <DataTable
          columns={columns}
          data={rooms}
          searchPlaceholder="Cari ruangan berdasarkan kode atau nama..."
          pageSize={10}
          tableId="rooms"
        />
      </PageContent>

      <ConfirmDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        onConfirm={confirmDelete}
        title="Hapus Ruangan"
        description="Apakah Anda yakin ingin menghapus ruangan ini? Pastikan tidak ada tempat tidur yang terdaftar di ruangan ini."
        confirmText="Hapus"
        cancelText="Batal"
        variant="destructive"
      />
    </PageShell>
  );
}
