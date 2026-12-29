import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Combobox } from "@/components/ui/combobox";
import { useToast } from "@/hooks/use-toast";
import { visitsApi, roomsApi, employeesApi } from "@/lib/api";
import type { RoomStaff } from "@/lib/api";
import { Loader2, Stethoscope } from "lucide-react";

interface EditDoctorDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  visitId: number;
  roomId: number;
  currentDoctorId?: number | null;
  onSuccess?: () => void;
}

export function EditDoctorDialog({
  open,
  onOpenChange,
  visitId,
  roomId,
  currentDoctorId,
  onSuccess,
}: EditDoctorDialogProps) {
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [roomStaff, setRoomStaff] = useState<RoomStaff[]>([]);
  const [selectedDoctorId, setSelectedDoctorId] = useState<number | null>(null);

  useEffect(() => {
    if (open) {
      setSelectedDoctorId(currentDoctorId || null);
      loadRoomStaff();
    }
  }, [open, currentDoctorId, roomId]);

  const loadRoomStaff = async () => {
    setLoading(true);
    try {
      let doctors: RoomStaff[] = [];
      if (roomId > 0) {
        try {
          const response = await roomsApi.getStaff(roomId);
          const allStaff = response.data?.data || response.data || [];
          doctors = allStaff.filter(
            (staff: RoomStaff) =>
              staff.employee?.tipe_karyawan?.toLowerCase() === "dokter"
          );
        } catch {
          // Room might be archived/soft-deleted; fallback to all doctors below
        }
      }

      if (doctors.length === 0) {
        const empRes = await employeesApi.getLookup({ tipe_karyawan: "Dokter", is_active: "true" });
        const allEmployees = empRes.data?.data || (empRes.data as any) || [];
        doctors = (Array.isArray(allEmployees) ? allEmployees : [])
          .filter((emp: any) => emp?.tipe_karyawan?.toLowerCase() === "dokter")
          .map((emp: any) => ({
            id: emp.id,
            room_id: roomId,
            employee_id: emp.id,
            employee: emp,
            role_type: "primary",
            is_primary: true,
            start_date: "",
            notes: "",
            created_at: "",
            updated_at: "",
          }));
      }

      setRoomStaff(doctors);
    } catch (error: any) {
      console.error("Failed to load room staff:", error);
      toast({
        variant: "destructive",
        title: "Error",
        description: "Gagal memuat data dokter",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!selectedDoctorId) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Pilih dokter terlebih dahulu",
      });
      return;
    }

    setSaving(true);
    try {
      await visitsApi.update(visitId, {
        doctor_id: selectedDoctorId,
      });

      toast({
        title: "Berhasil",
        description: "Dokter berhasil diubah",
      });

      // Trigger refresh print options dan final visit
      window.dispatchEvent(new CustomEvent("refresh-print-options"));
      window.dispatchEvent(new CustomEvent("refresh-final-visit"));

      onOpenChange(false);
      if (onSuccess) {
        onSuccess();
      }
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Gagal",
        description: error.response?.data?.error || "Gagal mengubah dokter",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[440px] p-0 gap-0 overflow-hidden">
        <DialogHeader className="!m-0 flex-row items-center gap-2.5 border-b border-[var(--line)] bg-[var(--canvas)] px-5 py-3.5 pr-12 text-left space-y-0">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-[6px] border border-[var(--wa)]/15 bg-[var(--wa-tint)] text-[var(--wa)]">
            <Stethoscope className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <DialogTitle className="text-sm font-bold uppercase tracking-tight text-[var(--ink)]">
              Ubah Dokter DPJP
            </DialogTitle>
            <DialogDescription className="mt-0.5 font-mono text-[11px] text-[var(--ink-3)]">
              Pilih dokter penanggung jawab untuk kunjungan ini
            </DialogDescription>
          </div>
        </DialogHeader>

        <div className="space-y-2 bg-[var(--subtle)] px-5 py-4">
          <Label
            htmlFor="doctor"
            className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-3)]"
          >
            Dokter DPJP *
          </Label>
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-4 text-xs text-[var(--ink-3)]">
              <Loader2 className="h-4 w-4 animate-spin text-[var(--wa)]" />
              Memuat daftar dokter...
            </div>
          ) : roomStaff.length > 0 ? (
            <Combobox
              options={roomStaff.map((staff) => ({
                value: staff.employee_id.toString(),
                label: staff.employee?.nama_lengkap || "Unknown",
              }))}
              value={selectedDoctorId?.toString() || ""}
              onValueChange={(value) =>
                setSelectedDoctorId(value ? Number(value) : null)
              }
              placeholder="Pilih dokter..."
              className="h-8 rounded-[5px] bg-[var(--canvas)] text-xs"
            />
          ) : (
            <p className="text-xs text-[var(--ink-3)]">
              Tidak ada dokter yang terdaftar di ruangan ini.
            </p>
          )}
        </div>

        <DialogFooter className="!m-0 border-t border-[var(--line)] bg-[var(--canvas)] px-5 py-3 sm:justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            disabled={saving}
            className="h-8 rounded-[5px] text-xs"
          >
            Batal
          </Button>
          <Button
            type="button"
            variant="brand"
            size="sm"
            onClick={handleSave}
            disabled={saving || !selectedDoctorId || loading}
            className="h-8 rounded-[5px] text-xs"
          >
            {saving && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
            Simpan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

