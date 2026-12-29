import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import { PageContent, PageHeader, PageShell } from "@/components/layout/page-shell";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { permissionsApi } from "@/lib/api";
import { setPageTitle } from "@/lib/page-title";
import { cn } from "@/lib/utils";
import { Check, ChevronsUpDown, Loader2, Lock, Save } from "lucide-react";

const moduleOptions = [
  "User Management",
  "Role Management",
  "Permission Management",
  "Dashboard",
  "System Settings",
  "Profile Management",
];

const categoryOptions = [
  "Users",
  "Roles",
  "Permissions",
  "Analytics",
  "Settings",
  "Account",
];

const actionOptions = [
  { id: "view", label: "View", description: "Melihat atau membaca data." },
  { id: "create", label: "Create", description: "Membuat data baru." },
  { id: "update", label: "Update", description: "Mengubah data yang ada." },
  { id: "delete", label: "Delete", description: "Menghapus data." },
  { id: "assign", label: "Assign", description: "Memberikan atau mengaitkan akses." },
];

function generatePermissionName(module: string, action: string) {
  if (!module || !action) return "";

  const moduleMap: Record<string, string> = {
    "User Management": "users",
    "Role Management": "roles",
    "Permission Management": "permissions",
    Dashboard: "dashboard",
    "System Settings": "settings",
    "Profile Management": "profile",
  };

  const moduleKey = moduleMap[module] || module.toLowerCase().replace(/\s+/g, "_");
  return `${moduleKey}.${action}`;
}

export default function PermissionCreate() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [openModule, setOpenModule] = useState(false);
  const [openCategory, setOpenCategory] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    module: "",
    category: "",
    description: "",
    action: "",
  });

  useEffect(() => {
    setPageTitle("Tambah Permission");
  }, []);

  useEffect(() => {
    if (formData.module && formData.action) {
      setFormData((current) => ({
        ...current,
        name: generatePermissionName(current.module, current.action),
      }));
    }
  }, [formData.module, formData.action]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);

    try {
      const submitData = {
        ...formData,
        actions: JSON.stringify([formData.action]),
      };
      delete (submitData as any).action;

      await permissionsApi.create(submitData);
      toast({
        variant: "success",
        title: "Berhasil!",
        description: "Permission berhasil dibuat.",
      });
      setTimeout(() => navigate("/permissions"), 500);
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: error.response?.data?.error || "Gagal membuat permission.",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <PageShell>
      <PageHeader
        title="Tambah Permission"
        description="Tentukan modul, kategori, dan aksi untuk membuat permission akses baru."
        icon={Lock}
        onBack={() => navigate("/permissions")}
      />

      <PageContent noPadding className="flex-none min-w-0">
        <form onSubmit={handleSubmit}>
          <div className="divide-y divide-[var(--line)]">
            {/* Band 1: Konteks Permission */}
            <section className="bg-[var(--canvas)] p-5 space-y-4">
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                  Konteks Permission
                </h2>
                <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">
                  Pilih modul, kategori, dan aksi utama untuk membentuk nama permission otomatis.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
                <div className="space-y-1.5">
                  <Label>Module *</Label>
                  <Popover open={openModule} onOpenChange={setOpenModule}>
                    <PopoverTrigger asChild>
                      <Button
                        type="button"
                        variant="outline"
                        role="combobox"
                        aria-expanded={openModule}
                        className="h-8 w-full justify-between rounded-[5px] bg-[var(--canvas)] text-xs font-normal"
                      >
                        <span className="truncate">
                          {formData.module || "Pilih atau ketik module..."}
                        </span>
                        <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-[--radix-popover-trigger-width] min-w-[260px] p-0">
                      <Command>
                        <CommandInput
                          placeholder="Cari atau ketik module baru..."
                          value={formData.module}
                          onValueChange={(value) =>
                            setFormData((current) => ({ ...current, module: value }))
                          }
                        />
                        <CommandList>
                          <CommandEmpty>Tidak ada module ditemukan.</CommandEmpty>
                          <CommandGroup>
                            {moduleOptions.map((module) => (
                              <CommandItem
                                key={module}
                                value={module}
                                onSelect={(currentValue) => {
                                  setFormData((current) => ({ ...current, module: currentValue }));
                                  setOpenModule(false);
                                }}
                              >
                                <Check
                                  className={cn(
                                    "mr-2 h-3.5 w-3.5",
                                    formData.module === module ? "opacity-100" : "opacity-0",
                                  )}
                                />
                                {module}
                              </CommandItem>
                            ))}
                          </CommandGroup>
                        </CommandList>
                      </Command>
                    </PopoverContent>
                  </Popover>
                </div>

                <div className="space-y-1.5">
                  <Label>Category</Label>
                  <Popover open={openCategory} onOpenChange={setOpenCategory}>
                    <PopoverTrigger asChild>
                      <Button
                        type="button"
                        variant="outline"
                        role="combobox"
                        aria-expanded={openCategory}
                        className="h-8 w-full justify-between rounded-[5px] bg-[var(--canvas)] text-xs font-normal"
                      >
                        <span className="truncate">
                          {formData.category || "Pilih atau ketik category..."}
                        </span>
                        <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-[--radix-popover-trigger-width] min-w-[260px] p-0">
                      <Command>
                        <CommandInput
                          placeholder="Cari atau ketik category baru..."
                          value={formData.category}
                          onValueChange={(value) =>
                            setFormData((current) => ({ ...current, category: value }))
                          }
                        />
                        <CommandList>
                          <CommandEmpty>Tidak ada category ditemukan.</CommandEmpty>
                          <CommandGroup>
                            {categoryOptions.map((category) => (
                              <CommandItem
                                key={category}
                                value={category}
                                onSelect={(currentValue) => {
                                  setFormData((current) => ({
                                    ...current,
                                    category: currentValue,
                                  }));
                                  setOpenCategory(false);
                                }}
                              >
                                <Check
                                  className={cn(
                                    "mr-2 h-3.5 w-3.5",
                                    formData.category === category ? "opacity-100" : "opacity-0",
                                  )}
                                />
                                {category}
                              </CommandItem>
                            ))}
                          </CommandGroup>
                        </CommandList>
                      </Command>
                    </PopoverContent>
                  </Popover>
                </div>

                <div className="space-y-1.5">
                  <Label>Action *</Label>
                  <Select
                    value={formData.action}
                    onValueChange={(value) =>
                      setFormData((current) => ({ ...current, action: value }))
                    }
                  >
                    <SelectTrigger className="h-8 rounded-[5px] bg-[var(--canvas)] text-xs">
                      <SelectValue placeholder="Pilih action..." />
                    </SelectTrigger>
                    <SelectContent>
                      {actionOptions.map((action) => (
                        <SelectItem key={action.id} value={action.id} className="text-xs">
                          {action.label} — {action.description}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </section>

            {/* Band 2: Identitas & Deskripsi */}
            <section className="bg-[var(--subtle)] p-5 space-y-4">
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                  Identitas &amp; Deskripsi
                </h2>
                <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">
                  Nama permission terisi otomatis namun tetap dapat disesuaikan bila diperlukan.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-12">
                <div className="space-y-1.5 md:col-span-4">
                  <Label htmlFor="name">Nama Permission *</Label>
                  <Input
                    id="name"
                    required
                    placeholder="Contoh: users.view"
                    value={formData.name}
                    onChange={(event) =>
                      setFormData((current) => ({ ...current, name: event.target.value }))
                    }
                    className="h-8 rounded-[5px] bg-[var(--canvas)] font-mono text-xs"
                  />
                </div>

                <div className="space-y-1.5 md:col-span-8">
                  <Label htmlFor="description">Deskripsi</Label>
                  <Textarea
                    id="description"
                    rows={3}
                    placeholder="Jelaskan hak akses yang diberikan oleh permission ini..."
                    value={formData.description}
                    onChange={(event) =>
                      setFormData((current) => ({ ...current, description: event.target.value }))
                    }
                    className="rounded-[5px] bg-[var(--canvas)] text-xs"
                  />
                </div>
              </div>
            </section>
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-[var(--line)] bg-[var(--canvas)] px-5 py-3.5">
            <Button
              type="button"
              variant="outline"
              onClick={() => navigate("/permissions")}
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
              Simpan Permission
            </Button>
          </div>
        </form>
      </PageContent>
    </PageShell>
  );
}
