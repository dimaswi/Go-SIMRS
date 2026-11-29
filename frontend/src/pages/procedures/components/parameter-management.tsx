import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { useToast } from "@/hooks/use-toast";
import {
  Plus,
  Pencil,
  Trash2,
  GripVertical,
  Loader2,
  Download,
  Settings,
  RefreshCw,
} from "lucide-react";
import {
  procedureParametersApi,
  INPUT_TYPES,
  getInputTypeLabel,
  formatNormalRange,
} from "@/lib/api/procedures";
import type {
  ProcedureParameter,
  CreateParameterRequest,
  ParameterInputType,
  ProcedureType,
} from "@/lib/api/procedures";

interface ParameterManagementProps {
  procedureId: number;
  procedureType: ProcedureType;
  procedureName: string;
}

export function ParameterManagement({
  procedureId,
  procedureType,
  procedureName,
}: ParameterManagementProps) {
  const { toast } = useToast();
  const [parameters, setParameters] = useState<ProcedureParameter[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [editingParameter, setEditingParameter] = useState<ProcedureParameter | null>(null);
  const [parameterToDelete, setParameterToDelete] = useState<number | null>(null);
  const [showApplyTemplateDialog, setShowApplyTemplateDialog] = useState(false);

  const [formData, setFormData] = useState<CreateParameterRequest>({
    code: "",
    name: "",
    description: "",
    input_type: "text",
    options: "",
    unit: "",
    normal_min: undefined,
    normal_max: undefined,
    normal_text: "",
    critical_min: undefined,
    critical_max: undefined,
    decimal_places: 0,
    is_required: false,
    sort_order: 0,
    is_active: true,
  });

  useEffect(() => {
    loadParameters();
  }, [procedureId]);

  const loadParameters = async () => {
    try {
      setLoading(true);
      const res = await procedureParametersApi.getAll(procedureId);
      setParameters(res.data.data || []);
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: "Gagal memuat data parameter.",
      });
    } finally {
      setLoading(false);
    }
  };

  const generateParamCode = (name?: string) => {
    if (name && name.trim()) {
      const slug = name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 30);
      if (slug) return slug;
    }
    return `PRM${Date.now().toString().slice(-6)}`;
  };

  const resetForm = () => {
    setFormData({
      code: generateParamCode(),
      name: "",
      description: "",
      input_type: "text",
      options: "",
      unit: "",
      normal_min: undefined,
      normal_max: undefined,
      normal_text: "",
      critical_min: undefined,
      critical_max: undefined,
      decimal_places: 0,
      is_required: false,
      sort_order: parameters.length + 1,
      is_active: true,
    });
    setEditingParameter(null);
  };

  const handleNameChange = (nameValue: string) => {
    setFormData((prev) => {
      const isAuto = !prev.code || prev.code.startsWith("PRM") || prev.code === generateParamCode(prev.name);
      return {
        ...prev,
        name: nameValue,
        code: isAuto && nameValue.trim() ? generateParamCode(nameValue) : prev.code,
      };
    });
  };

  const handleAdd = () => {
    resetForm();
    setShowAddDialog(true);
  };

  const handleEdit = (param: ProcedureParameter) => {
    setEditingParameter(param);
    setFormData({
      code: param.code,
      name: param.name,
      description: param.description || "",
      input_type: param.input_type,
      options: param.options || "",
      unit: param.unit || "",
      normal_min: param.normal_min,
      normal_max: param.normal_max,
      normal_text: param.normal_text || "",
      critical_min: param.critical_min,
      critical_max: param.critical_max,
      decimal_places: param.decimal_places || 0,
      is_required: param.is_required,
      sort_order: param.sort_order,
      is_active: param.is_active,
    });
    setShowAddDialog(true);
  };

  const handleDelete = (id: number) => {
    setParameterToDelete(id);
    setShowDeleteDialog(true);
  };

  const confirmDelete = async () => {
    if (!parameterToDelete) return;

    try {
      await procedureParametersApi.delete(procedureId, parameterToDelete);
      toast({
        variant: "success",
        title: "Berhasil!",
        description: "Parameter berhasil dihapus.",
      });
      loadParameters();
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: error.response?.data?.error || "Gagal menghapus parameter.",
      });
    } finally {
      setShowDeleteDialog(false);
      setParameterToDelete(null);
    }
  };

  const handleSubmit = async () => {
    if (!formData.code || !formData.name) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: "Kode dan nama parameter wajib diisi.",
      });
      return;
    }

    setSaving(true);
    try {
      if (editingParameter) {
        await procedureParametersApi.update(procedureId, editingParameter.id, formData);
        toast({
          variant: "success",
          title: "Berhasil!",
          description: "Parameter berhasil diperbarui.",
        });
      } else {
        await procedureParametersApi.create(procedureId, formData);
        toast({
          variant: "success",
          title: "Berhasil!",
          description: "Parameter berhasil ditambahkan.",
        });
      }
      setShowAddDialog(false);
      loadParameters();
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: error.response?.data?.error || "Gagal menyimpan parameter.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleApplyTemplate = async (templateName: string) => {
    try {
      setSaving(true);
      const res = await procedureParametersApi.applyDefaults(procedureId, templateName);
      toast({
        variant: "success",
        title: "Berhasil!",
        description: res.data.message || "Template berhasil diterapkan.",
      });
      setShowApplyTemplateDialog(false);
      loadParameters();
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: error.response?.data?.error || "Gagal menerapkan template.",
      });
    } finally {
      setSaving(false);
    }
  };

  const updateField = (field: keyof CreateParameterRequest, value: any) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  // Get template options based on procedure type
  const getTemplateOptions = () => {
    switch (procedureType) {
      case "medical":
        return [{ code: "medical", label: "Parameter Tindakan Medis" }];
      case "radiology":
        return [{ code: "radiology", label: "Parameter Radiologi" }];
      case "laboratory":
        return [
          { code: "lab_dl", label: "Darah Lengkap (DL)" },
          { code: "lab_kimia_darah", label: "Kimia Darah" },
        ];
      default:
        return [];
    }
  };

  const showLabFields = procedureType === "laboratory" || formData.input_type === "number";
  const templateOptions = getTemplateOptions();

  return (
    <section className="p-4 sm:p-5 space-y-4">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
            Parameter Tindakan
          </h3>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            Kelola parameter hasil untuk tindakan {procedureName}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 px-2.5 py-1 text-[11px] font-mono text-muted-foreground">
            {parameters.length} parameter
          </span>
          {templateOptions.length > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowApplyTemplateDialog(true)}
              className="h-8 rounded-none text-xs gap-1.5 shadow-none"
            >
              <Download className="h-3.5 w-3.5" />
              Gunakan Template
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            onClick={handleAdd}
            className="h-8 rounded-none text-xs gap-1.5 bg-neutral-900 hover:bg-neutral-800 text-white dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200 shadow-none"
          >
            <Plus className="h-3.5 w-3.5" />
            Tambah Parameter
          </Button>
        </div>
      </div>

      {/* Table / Empty / Loading */}
      {loading ? (
        <div className="border border-neutral-200 dark:border-neutral-800 flex items-center justify-center py-10 min-h-[160px]">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : parameters.length === 0 ? (
        <div className="border border-dashed border-neutral-300 dark:border-neutral-700 py-10 px-4 text-center">
          <Settings className="mx-auto h-7 w-7 mb-2 text-muted-foreground opacity-60" />
          <p className="text-xs font-medium text-foreground">Belum ada parameter untuk tindakan ini.</p>
          <p className="text-[11px] text-muted-foreground mt-1">
            Klik tombol &quot;Tambah Parameter&quot;{templateOptions.length > 0 ? ' atau "Gunakan Template"' : ""} untuk memulai.
          </p>
        </div>
      ) : (
        <div className="border border-neutral-200 dark:border-neutral-800 overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-neutral-50 dark:bg-neutral-900 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground border-b border-neutral-200 dark:border-neutral-800">
                <th className="w-14 px-3 py-2 text-left">#</th>
                <th className="px-3 py-2 text-left">Kode</th>
                <th className="px-3 py-2 text-left">Nama Parameter</th>
                <th className="px-3 py-2 text-left">Tipe Input</th>
                {procedureType === "laboratory" && (
                  <>
                    <th className="px-3 py-2 text-left">Satuan</th>
                    <th className="px-3 py-2 text-left">Nilai Normal</th>
                  </>
                )}
                <th className="px-3 py-2 text-left">Status</th>
                <th className="w-24 px-3 py-2 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {parameters.map((param, index) => (
                <tr
                  key={param.id}
                  className="hover:bg-neutral-50/50 dark:hover:bg-neutral-900/30 transition-colors"
                >
                  <td className="px-3 py-2.5 font-mono text-muted-foreground">
                    <div className="flex items-center gap-1.5">
                      <GripVertical className="h-3.5 w-3.5 text-muted-foreground/70" />
                      <span>{index + 1}</span>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 font-mono font-medium text-foreground whitespace-nowrap">
                    {param.code}
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="font-medium text-foreground">{param.name}</div>
                    {param.description && (
                      <div className="text-[11px] text-muted-foreground mt-0.5">{param.description}</div>
                    )}
                  </td>
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    <Badge variant="outline" className="rounded-none text-[10px] h-5 px-1.5">
                      {getInputTypeLabel(param.input_type)}
                    </Badge>
                  </td>
                  {procedureType === "laboratory" && (
                    <>
                      <td className="px-3 py-2.5 text-muted-foreground whitespace-nowrap">
                        {param.unit || "-"}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px] text-muted-foreground whitespace-nowrap">
                        {formatNormalRange(param)}
                      </td>
                    </>
                  )}
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    <Badge
                      variant={param.is_active ? "default" : "secondary"}
                      className="rounded-none text-[10px] h-5 px-1.5"
                    >
                      {param.is_active ? "Aktif" : "Nonaktif"}
                    </Badge>
                  </td>
                  <td className="px-3 py-2.5 text-right whitespace-nowrap">
                    <div className="flex justify-end gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 rounded-none"
                        title="Edit"
                        onClick={() => handleEdit(param)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 rounded-none text-destructive hover:text-destructive hover:bg-destructive/10"
                        title="Hapus"
                        onClick={() => handleDelete(param.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Add/Edit Dialog */}
      <Dialog open={showAddDialog} onOpenChange={setShowAddDialog}>
        <DialogContent className="sm:max-w-[680px] p-0 gap-0 rounded-none overflow-hidden max-h-[90vh] flex flex-col">
          <DialogHeader className="px-5 py-4 border-b border-neutral-200 dark:border-neutral-800 space-y-1 shrink-0">
            <DialogTitle className="text-xs font-bold uppercase tracking-wider">
              {editingParameter ? "Edit Parameter" : "Tambah Parameter"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              {editingParameter
                ? "Edit data parameter tindakan"
                : "Tambah parameter baru untuk tindakan ini"}
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto divide-y divide-neutral-200 dark:divide-neutral-800 [&_input]:h-9 [&_input]:rounded-none [&_input]:text-xs [&_textarea]:rounded-none [&_textarea]:text-xs">
            {/* Basic Info */}
            <div className="p-5 space-y-4">
              <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
                Informasi Parameter
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="param_code" className="text-[11px] font-medium text-muted-foreground">
                    Kode Parameter
                  </Label>
                  <div className="flex items-stretch">
                    <Input
                      id="param_code"
                      value={formData.code}
                      onChange={(e) => updateField("code", e.target.value)}
                      placeholder="Contoh: hemoglobin (otomatis terisi)"
                      className="flex-1 font-mono"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={() => updateField("code", generateParamCode(formData.name))}
                      title="Generate Kode Otomatis"
                      className="h-9 w-9 rounded-none border-l-0 shrink-0 shadow-none"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="param_name" className="text-[11px] font-medium text-muted-foreground">
                    Nama Parameter <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="param_name"
                    value={formData.name}
                    onChange={(e) => handleNameChange(e.target.value)}
                    placeholder="Contoh: Hemoglobin (Hb)"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="param_description" className="text-[11px] font-medium text-muted-foreground">
                  Deskripsi
                </Label>
                <Textarea
                  id="param_description"
                  value={formData.description}
                  onChange={(e) => updateField("description", e.target.value)}
                  placeholder="Deskripsi parameter..."
                  rows={2}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="input_type" className="text-[11px] font-medium text-muted-foreground">
                    Tipe Input <span className="text-destructive">*</span>
                  </Label>
                  <Select
                    value={formData.input_type}
                    onValueChange={(v) => updateField("input_type", v as ParameterInputType)}
                  >
                    <SelectTrigger id="input_type" className="h-9 rounded-none text-xs">
                      <SelectValue placeholder="Pilih tipe input" />
                    </SelectTrigger>
                    <SelectContent className="rounded-none">
                      {INPUT_TYPES.map((type) => (
                        <SelectItem key={type.code} value={type.code} className="text-xs">
                          {type.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="sort_order" className="text-[11px] font-medium text-muted-foreground">
                    Urutan
                  </Label>
                  <Input
                    id="sort_order"
                    type="number"
                    value={formData.sort_order}
                    onChange={(e) => updateField("sort_order", parseInt(e.target.value) || 0)}
                    className="font-mono"
                  />
                </div>
              </div>

              {formData.input_type === "select" && (
                <div className="space-y-1.5">
                  <Label htmlFor="options" className="text-[11px] font-medium text-muted-foreground">
                    Pilihan (pisahkan dengan koma)
                  </Label>
                  <Textarea
                    id="options"
                    value={formData.options}
                    onChange={(e) => updateField("options", e.target.value)}
                    placeholder="Contoh: Positif, Negatif, Tidak Diperiksa"
                    rows={2}
                  />
                </div>
              )}
            </div>

            {/* Lab-specific fields */}
            {showLabFields && (
              <div className="p-5 space-y-4">
                <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
                  Pengaturan Nilai (Laboratorium)
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="unit" className="text-[11px] font-medium text-muted-foreground">Satuan</Label>
                    <Input
                      id="unit"
                      value={formData.unit}
                      onChange={(e) => updateField("unit", e.target.value)}
                      placeholder="g/dL"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="decimal_places" className="text-[11px] font-medium text-muted-foreground">Desimal</Label>
                    <Input
                      id="decimal_places"
                      type="number"
                      min={0}
                      max={4}
                      value={formData.decimal_places}
                      onChange={(e) => updateField("decimal_places", parseInt(e.target.value) || 0)}
                      className="font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="normal_min" className="text-[11px] font-medium text-muted-foreground">Nilai Normal Min</Label>
                    <Input
                      id="normal_min"
                      type="number"
                      step="0.01"
                      value={formData.normal_min ?? ""}
                      onChange={(e) =>
                        updateField("normal_min", e.target.value ? parseFloat(e.target.value) : undefined)
                      }
                      placeholder="12.0"
                      className="font-mono"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="normal_max" className="text-[11px] font-medium text-muted-foreground">Nilai Normal Max</Label>
                    <Input
                      id="normal_max"
                      type="number"
                      step="0.01"
                      value={formData.normal_max ?? ""}
                      onChange={(e) =>
                        updateField("normal_max", e.target.value ? parseFloat(e.target.value) : undefined)
                      }
                      placeholder="16.0"
                      className="font-mono"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="normal_text" className="text-[11px] font-medium text-muted-foreground">Nilai Normal (Teks)</Label>
                  <Input
                    id="normal_text"
                    value={formData.normal_text}
                    onChange={(e) => updateField("normal_text", e.target.value)}
                    placeholder="Contoh: Negatif, atau 12-16 g/dL"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="critical_min" className="text-[11px] font-medium text-muted-foreground">Nilai Kritis Min</Label>
                    <Input
                      id="critical_min"
                      type="number"
                      step="0.01"
                      value={formData.critical_min ?? ""}
                      onChange={(e) =>
                        updateField("critical_min", e.target.value ? parseFloat(e.target.value) : undefined)
                      }
                      placeholder="7.0"
                      className="font-mono"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="critical_max" className="text-[11px] font-medium text-muted-foreground">Nilai Kritis Max</Label>
                    <Input
                      id="critical_max"
                      type="number"
                      step="0.01"
                      value={formData.critical_max ?? ""}
                      onChange={(e) =>
                        updateField("critical_max", e.target.value ? parseFloat(e.target.value) : undefined)
                      }
                      placeholder="20.0"
                      className="font-mono"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Flags */}
            <div className="p-5 space-y-3">
              <div className="border-l-2 border-neutral-900 dark:border-neutral-100 pl-2.5 text-xs font-bold uppercase tracking-wider text-neutral-900 dark:text-neutral-100">
                Status &amp; Ketentuan
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="h-9 border border-neutral-200 dark:border-neutral-800 px-3 flex items-center justify-between gap-2">
                  <Label htmlFor="is_required" className="text-xs font-medium cursor-pointer">Wajib Diisi</Label>
                  <Switch
                    id="is_required"
                    checked={formData.is_required}
                    onCheckedChange={(v) => updateField("is_required", v)}
                  />
                </div>
                <div className="h-9 border border-neutral-200 dark:border-neutral-800 px-3 flex items-center justify-between gap-2">
                  <Label htmlFor="param_is_active" className="text-xs font-medium cursor-pointer">Aktif</Label>
                  <Switch
                    id="param_is_active"
                    checked={formData.is_active}
                    onCheckedChange={(v) => updateField("is_active", v)}
                  />
                </div>
              </div>
            </div>
          </div>

          <DialogFooter className="px-5 py-3 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-900/30 flex justify-end gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowAddDialog(false)}
              disabled={saving}
              className="h-8 rounded-none text-xs shadow-none"
            >
              Batal
            </Button>
            <Button
              type="button"
              onClick={handleSubmit}
              disabled={saving}
              className="h-8 rounded-none text-xs gap-1.5 bg-neutral-900 hover:bg-neutral-800 text-white dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200 shadow-none"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {editingParameter ? "Simpan Perubahan" : "Tambah Parameter"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Apply Template Dialog */}
      <Dialog open={showApplyTemplateDialog} onOpenChange={setShowApplyTemplateDialog}>
        <DialogContent className="sm:max-w-[460px] p-0 gap-0 rounded-none overflow-hidden">
          <DialogHeader className="px-5 py-4 border-b border-neutral-200 dark:border-neutral-800 space-y-1">
            <DialogTitle className="text-xs font-bold uppercase tracking-wider">
              Gunakan Template Parameter
            </DialogTitle>
            <DialogDescription className="text-xs">
              Pilih template parameter sesuai jenis tindakan. Parameter yang sudah ada akan tetap dipertahankan.
            </DialogDescription>
          </DialogHeader>

          <div className="p-5 space-y-2">
            {templateOptions.map((template) => (
              <Button
                key={template.code}
                type="button"
                variant="outline"
                className="w-full justify-start h-auto py-3 px-3.5 rounded-none shadow-none border-neutral-200 dark:border-neutral-800 hover:border-neutral-900 dark:hover:border-neutral-100"
                onClick={() => handleApplyTemplate(template.code)}
                disabled={saving}
              >
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                <div className="text-left">
                  <div className="text-xs font-bold uppercase tracking-wider text-foreground">
                    {template.label}
                  </div>
                  <div className="text-[11px] text-muted-foreground mt-0.5">
                    Terapkan parameter standar untuk {template.label.toLowerCase()}
                  </div>
                </div>
              </Button>
            ))}
          </div>

          <DialogFooter className="px-5 py-3 border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-900/30 flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowApplyTemplateDialog(false)}
              className="h-8 rounded-none text-xs shadow-none"
            >
              Batal
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={showDeleteDialog}
        onOpenChange={setShowDeleteDialog}
        onConfirm={confirmDelete}
        title="Hapus Parameter"
        description="Apakah Anda yakin ingin menghapus parameter ini? Tindakan ini tidak dapat dibatalkan."
        confirmText="Hapus"
        cancelText="Batal"
        variant="destructive"
      />
    </section>
  );
}
