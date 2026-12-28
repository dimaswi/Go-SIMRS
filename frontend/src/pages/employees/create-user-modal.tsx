import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { rolesApi, usersApi, type Employee } from "@/lib/api";
import { Loader2, Lock } from "lucide-react";
import { Combobox } from "@/components/ui/combobox";

interface CreateUserModalProps {
  isOpen: boolean;
  onClose: () => void;
  employee: Employee | null;
  onSuccess: () => void;
}

export function CreateUserModal({ isOpen, onClose, employee, onSuccess }: CreateUserModalProps) {
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [roles, setRoles] = useState<{ id: number; name: string }[]>([]);
  const [password, setPassword] = useState("");
  const [roleId, setRoleId] = useState("");

  useEffect(() => {
    if (isOpen) {
      loadRoles();
      setPassword("");
      setRoleId("");
    }
  }, [isOpen]);

  const loadRoles = async () => {
    try {
      const res = await rolesApi.getAll();
      setRoles(res.data.data || []);
    } catch (error) {
      console.error("Failed to load roles:", error);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employee) return;

    setLoading(true);
    try {
      const payload = {
        full_name: employee.nama_lengkap,
        username: employee.nip || employee.nik,
        email: employee.email || "",
        password: password,
        role_id: parseInt(roleId),
        employee_id: employee.id,
      };

      await usersApi.create(payload);
      toast({
        variant: "success",
        title: "Berhasil!",
        description: "Akun user berhasil dibuat.",
      });
      onSuccess();
      onClose();
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Gagal Membuat Akun",
        description: error.response?.data?.error || "Terjadi kesalahan.",
      });
    } finally {
      setLoading(false);
    }
  };

  if (!employee) return null;

  const username = employee.nip || employee.nik;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[480px] p-0 gap-0 overflow-hidden">
        <form onSubmit={handleSubmit} className="w-full min-w-0 flex flex-col">
          <DialogHeader className="!m-0 px-5 py-3.5 border-b border-[var(--line)] bg-[var(--canvas)] space-y-0 text-left">
            <div className="flex items-center gap-2.5 pr-8 min-w-0">
              <div className="size-8 rounded-[6px] bg-[var(--wa-tint)] text-[var(--wa)] border border-[var(--wa)]/15 flex items-center justify-center shrink-0">
                <Lock className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <DialogTitle className="text-sm font-bold uppercase tracking-tight text-[var(--ink)]">
                  Buat Akun Pegawai
                </DialogTitle>
                <DialogDescription className="text-[11px] font-mono text-[var(--ink-3)] leading-snug">
                  NIP/NIK digunakan otomatis sebagai username login.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <div className="p-5 bg-[var(--subtle)] space-y-4 min-w-0">
            <div className="grid grid-cols-2 gap-3 rounded-[6px] border border-[var(--line)] bg-[var(--canvas)] px-3.5 py-2.5">
              <div className="min-w-0">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)] block">
                  Nama Lengkap
                </span>
                <p className="mt-0.5 text-xs font-semibold text-[var(--ink)] truncate" title={employee.nama_lengkap}>
                  {employee.nama_lengkap}
                </p>
              </div>
              <div className="min-w-0">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-3)] block">
                  Username (Otomatis)
                </span>
                <p className="mt-0.5 font-mono text-xs font-semibold text-[var(--wa)] truncate">
                  {username}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1 min-w-0">
                <Label htmlFor="role" className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">
                  Pilih Role <span className="text-destructive">*</span>
                </Label>
                <Combobox
                  options={roles.map(r => ({ value: r.id.toString(), label: r.name }))}
                  value={roleId}
                  onValueChange={setRoleId}
                  placeholder="Pilih role..."
                  searchPlaceholder="Cari role..."
                  emptyText="Role tidak ditemukan."
                  className="h-8 w-full rounded-[5px] bg-[var(--canvas)] text-xs"
                />
              </div>
              <div className="space-y-1 min-w-0">
                <Label htmlFor="password" className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">
                  Password Akses <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password awal..."
                  className="h-8 w-full rounded-[5px] bg-[var(--canvas)] text-xs"
                />
              </div>
            </div>
          </div>

          <DialogFooter className="!m-0 px-5 py-3 border-t border-[var(--line)] bg-[var(--canvas)] gap-2">
            <Button type="button" variant="outline" size="sm" className="h-8 rounded-[5px] px-3 text-xs" onClick={onClose} disabled={loading}>
              Batal
            </Button>
            <Button type="submit" variant="brand" size="sm" className="h-8 rounded-[5px] px-3.5 text-xs" disabled={loading || !password || !roleId}>
              {loading && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
              Buat Akun
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
