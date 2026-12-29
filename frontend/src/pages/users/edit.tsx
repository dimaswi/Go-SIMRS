import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import { PageContent, PageHeader, PageShell } from "@/components/layout/page-shell";
import { Button } from "@/components/ui/button";
import { Combobox, type ComboboxOption } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { employeesApi, rolesApi, usersApi, type Employee } from "@/lib/api";
import { setPageTitle } from "@/lib/page-title";
import { Loader2, Save, User } from "lucide-react";

export default function UserEdit() {
  const navigate = useNavigate();
  const { id } = useParams();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);
  const [roles, setRoles] = useState<{ id: number; name: string }[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [formData, setFormData] = useState({
    full_name: "",
    role_id: "",
    employee_id: "",
    password: "",
    is_active: true,
  });

  useEffect(() => {
    setPageTitle("Edit User");
    loadData();
  }, [id]);

  const loadData = async () => {
    try {
      const [userRes, rolesRes, employeesRes] = await Promise.all([
        usersApi.getById(Number(id)),
        rolesApi.getAll(),
        employeesApi.getAll(),
      ]);
      const user = userRes.data.data;
      setFormData({
        full_name: user.full_name,
        role_id: String(user.role_id),
        employee_id: user.employee_id ? String(user.employee_id) : "",
        password: "",
        is_active: user.is_active,
      });
      setRoles(rolesRes.data.data || []);
      setEmployees(employeesRes.data.data || []);
    } catch {
      toast({
        variant: "destructive",
        title: "Error!",
        description: "Gagal memuat data user.",
      });
    } finally {
      setFetching(false);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!formData.role_id) {
      toast({
        variant: "destructive",
        title: "Role wajib dipilih",
        description: "Pilih role akses untuk user ini terlebih dahulu.",
      });
      return;
    }

    setLoading(true);
    try {
      await usersApi.update(Number(id), {
        ...formData,
        role_id: parseInt(formData.role_id, 10),
        employee_id: formData.employee_id ? parseInt(formData.employee_id, 10) : null,
      });
      toast({
        variant: "success",
        title: "Berhasil!",
        description: "User berhasil diperbarui.",
      });
      setTimeout(() => navigate("/users"), 500);
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: error.response?.data?.error || "Gagal memperbarui user.",
      });
    } finally {
      setLoading(false);
    }
  };

  const employeeOptions: ComboboxOption[] = employees.map((employee) => ({
    value: String(employee.id),
    label: employee.nama_lengkap,
    badge: employee.nip || employee.nik || undefined,
  }));

  if (fetching) {
    return (
      <div className="flex h-full items-center justify-center gap-2 py-16 text-xs text-[var(--ink-3)]">
        <Loader2 className="h-4 w-4 animate-spin text-[var(--wa)]" />
        Memuat data user...
      </div>
    );
  }

  return (
    <PageShell>
      <PageHeader
        title="Edit User"
        description={formData.full_name ? `Perbarui akses dan kredensial akun ${formData.full_name}.` : "Perbarui informasi dan role akun user."}
        icon={User}
        onBack={() => navigate("/users")}
      />

      <PageContent noPadding className="flex-none min-w-0">
        <form onSubmit={handleSubmit}>
          <div className="divide-y divide-[var(--line)]">
            {/* Band 1: Profil Akun */}
            <section className="bg-[var(--canvas)] p-5 space-y-4">
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                  Profil Akun
                </h2>
                <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">
                  Perbarui nama tampilan akun atau masukkan password baru bila ingin menggantinya.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-1.5 lg:col-span-2">
                  <Label htmlFor="full_name">Nama Lengkap *</Label>
                  <Input
                    id="full_name"
                    required
                    placeholder="Masukkan nama lengkap"
                    value={formData.full_name}
                    onChange={(event) =>
                      setFormData((current) => ({ ...current, full_name: event.target.value }))
                    }
                    className="h-8 rounded-[5px] text-xs"
                  />
                </div>

                <div className="space-y-1.5 lg:col-span-2">
                  <Label htmlFor="password">Ganti Password (Opsional)</Label>
                  <Input
                    id="password"
                    type="password"
                    placeholder="Kosongkan jika tidak mengubah password"
                    value={formData.password || ""}
                    onChange={(event) =>
                      setFormData((current) => ({ ...current, password: event.target.value }))
                    }
                    className="h-8 rounded-[5px] text-xs"
                  />
                </div>
              </div>
            </section>

            {/* Band 2: Akses & Keterkaitan Pegawai */}
            <section className="bg-[var(--subtle)] p-5 space-y-4">
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                  Akses &amp; Keterkaitan Pegawai
                </h2>
                <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">
                  Sinkronkan role akses dan data pegawai yang terhubung dengan akun ini.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-1.5 lg:col-span-2">
                  <Label htmlFor="role_id">Role *</Label>
                  <Select
                    value={formData.role_id}
                    onValueChange={(value) =>
                      setFormData((current) => ({ ...current, role_id: value }))
                    }
                  >
                    <SelectTrigger id="role_id" className="h-8 rounded-[5px] bg-[var(--canvas)] text-xs">
                      <SelectValue placeholder="Pilih role..." />
                    </SelectTrigger>
                    <SelectContent>
                      {roles.map((role) => (
                        <SelectItem key={role.id} value={String(role.id)} className="text-xs">
                          {role.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5 lg:col-span-2">
                  <Label htmlFor="employee_id">Pegawai Terkait (Opsional)</Label>
                  <Combobox
                    options={employeeOptions}
                    value={formData.employee_id}
                    onValueChange={(value) =>
                      setFormData((current) => ({ ...current, employee_id: value }))
                    }
                    placeholder="Pilih pegawai..."
                    searchPlaceholder="Cari nama atau NIP pegawai..."
                    emptyText="Pegawai tidak ditemukan"
                    className="h-8 rounded-[5px] bg-[var(--canvas)] text-xs"
                  />
                </div>
              </div>
            </section>

            {/* Band 3: Status Akun */}
            <section className="bg-[var(--canvas)] p-5">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                    Status Akun
                  </h2>
                  <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">
                    {formData.is_active
                      ? "Akun aktif dan dapat digunakan untuk login harian."
                      : "Akun dinonaktifkan dan tidak dapat mengakses sistem."}
                  </p>
                </div>
                <Switch
                  id="is_active"
                  checked={formData.is_active}
                  onCheckedChange={(checked) =>
                    setFormData((current) => ({ ...current, is_active: checked }))
                  }
                />
              </div>
            </section>
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-[var(--line)] bg-[var(--subtle)] px-5 py-3.5">
            <Button
              type="button"
              variant="outline"
              onClick={() => navigate("/users")}
              className="h-8 rounded-[5px] px-3.5 text-xs"
            >
              Batal
            </Button>
            <Button
              type="submit"
              variant="brand"
              disabled={loading}
              className="h-8 rounded-[5px] px-4 text-xs gap-1.5"
            >
              {loading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              Simpan Perubahan
            </Button>
          </div>
        </form>
      </PageContent>
    </PageShell>
  );
}
