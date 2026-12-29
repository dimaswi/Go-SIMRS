import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { masterDataApi, type MasterData, type MasterDataRequest } from '@/lib/api';
import { useToast } from '@/hooks/use-toast';
import { setPageTitle } from '@/lib/page-title';
import { Loader2, Save, RefreshCw, Database } from 'lucide-react';
import { Combobox } from '@/components/ui/combobox';
import { resolveBackendFileUrl } from '@/lib/api/client';
import { PageShell, PageHeader, PageContent } from '@/components/layout/page-shell';

const generateMasterDataCode = (name: string) => {
  const cleaned = name
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || `MD_${Date.now().toString().slice(-6)}`;
};

// Category options
const CATEGORY_OPTIONS = [
  { value: 'gender', label: 'Jenis Kelamin' },
  { value: 'religion', label: 'Agama' },
  { value: 'marital_status', label: 'Status Perkawinan' },
  { value: 'education_level', label: 'Pendidikan Terakhir' },
  { value: 'employee_type', label: 'Tipe Karyawan' },
  { value: 'employment_status', label: 'Status Kepegawaian' },
  { value: 'blood_type', label: 'Golongan Darah' },
  { value: 'relationship', label: 'Hubungan Keluarga' },
  { value: 'bank', label: 'Bank' },
  { value: 'department', label: 'Departemen' },
  { value: 'position', label: 'Jabatan' },
  { value: 'specialization', label: 'Spesialisasi' },
  { value: 'body_marker_category', label: 'Kategori Marker Tubuh' },
  { value: 'body_marker_image', label: 'Gambar Marker Tubuh' },
  { value: 'o2_type', label: 'Jenis Oksigen' },
];

export default function CreateMasterDataPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [searchParams] = useSearchParams();
  const categoryFromUrl = searchParams.get('category');

  const [loading, setLoading] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [markerCategories, setMarkerCategories] = useState<MasterData[]>([]);
  const [bodyMarkerImageUrl, setBodyMarkerImageUrl] = useState('');
  const [o2Price, setO2Price] = useState('');
  const [formData, setFormData] = useState<MasterDataRequest>({
    category: categoryFromUrl || '',
    code: '',
    name: '',
    description: '',
    sort_order: 0,
    is_active: true,
    is_default: false,
  });

  useEffect(() => {
    setPageTitle('Tambah Master Data');
  }, []);

  const isBodyMarkerImageCategory = formData.category === 'body_marker_image';
  const isO2TypeCategory = formData.category === 'o2_type';

  useEffect(() => {
    if (!isBodyMarkerImageCategory) {
      setMarkerCategories([]);
      return;
    }

    let active = true;
    const loadMarkerCategories = async () => {
      try {
        const response = await masterDataApi.getByCategory('body_marker_category', { include_inactive: true });
        if (!active) return;
        setMarkerCategories(response.data.data || []);
      } catch {
        if (!active) return;
        setMarkerCategories([]);
      }
    };

    loadMarkerCategories();

    return () => {
      active = false;
    };
  }, [isBodyMarkerImageCategory]);

  const handleUploadImage = async (file?: File) => {
    if (!file) return;

    setUploadingImage(true);
    try {
      const response = await masterDataApi.uploadImage(file);
      const imageUrl = response.data.url;
      setBodyMarkerImageUrl(imageUrl);
      toast({
        variant: 'success',
        title: 'Berhasil!',
        description: 'Gambar marker berhasil diunggah.',
      });
    } catch {
      toast({
        variant: 'destructive',
        title: 'Error!',
        description: 'Gagal mengunggah gambar marker.',
      });
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.category || !formData.code || !formData.name) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: "Kategori, kode, dan nama wajib diisi.",
      });
      return;
    }

    if (isBodyMarkerImageCategory) {
      if (!formData.parent_id) {
        toast({
          variant: 'destructive',
          title: 'Error!',
          description: 'Kategori gambar marker wajib dipilih.',
        });
        return;
      }

      if (!bodyMarkerImageUrl) {
        toast({
          variant: 'destructive',
          title: 'Error!',
          description: 'Gambar marker wajib diunggah.',
        });
        return;
      }
    }

    setLoading(true);
    try {
      const payload: MasterDataRequest = {
        ...formData,
        metadata: isBodyMarkerImageCategory
          ? JSON.stringify({ image_url: bodyMarkerImageUrl })
          : isO2TypeCategory
            ? JSON.stringify({ price: parseInt(o2Price) || 0 })
            : formData.metadata,
      };

      await masterDataApi.create(payload);
      toast({
        variant: "success",
        title: "Berhasil!",
        description: "Data berhasil ditambahkan.",
      });

      // Navigate back to category list or master data index
      if (formData.category) {
        navigate(`/master-data/category/${formData.category}`);
      } else {
        navigate('/master-data');
      }
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error!",
        description: error.response?.data?.error || "Gagal menambahkan data.",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (field: keyof MasterDataRequest, value: any) => {
    if (field === 'category' && value !== 'body_marker_image') {
      setBodyMarkerImageUrl('');
    }

    if (field === 'name') {
      const newName = String(value || '');
      setFormData(prev => {
        const isCodeAuto = !prev.code || prev.code === generateMasterDataCode(prev.name || '') || prev.code.startsWith('MD_');
        return {
          ...prev,
          name: newName,
          code: isCodeAuto && newName.trim() ? generateMasterDataCode(newName) : prev.code,
        };
      });
      return;
    }

    setFormData(prev => ({ ...prev, [field]: value }));
  };

  return (
    <PageShell>
      <PageHeader
        icon={Database}
        title="Tambah Referensi Data"
        description="Tambahkan data referensi master baru"
        onBack={() => navigate(-1)}
      />
      <PageContent noPadding className="flex-none min-w-0">
        <form onSubmit={handleSubmit} className="flex flex-col">
          <fieldset
            disabled={loading}
            className="divide-y divide-[var(--line)] [&_input]:h-8 [&_input]:rounded-[5px] [&_input]:text-xs [&_textarea]:rounded-[5px] [&_textarea]:text-xs [&_[role=combobox]]:h-8 [&_[role=combobox]]:rounded-[5px] [&_[role=combobox]]:text-xs"
          >
            <section className="bg-[var(--canvas)] p-5 space-y-4">
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                  Informasi Referensi Data
                </h2>
                <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">
                  Tentukan kategori, kode unik, nama tampilan, serta urutan item referensi.
                </p>
              </div>

              <div className="grid gap-3.5 md:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="category" className="text-[11px] font-medium text-[var(--ink-2)]">
                    Kategori <span className="text-destructive">*</span>
                  </Label>
                  <Combobox
                    options={CATEGORY_OPTIONS}
                    value={formData.category}
                    onValueChange={(value) => handleChange('category', value)}
                    placeholder="Pilih kategori"
                    searchPlaceholder="Cari kategori..."
                    emptyText="Kategori tidak ditemukan"
                    disabled={!!categoryFromUrl}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="code" className="text-[11px] font-medium text-[var(--ink-2)]">Kode</Label>
                  <div className="flex items-stretch gap-1.5">
                    <Input
                      id="code"
                      value={formData.code}
                      onChange={(e) => handleChange('code', e.target.value.toUpperCase())}
                      placeholder="Contoh: L, P, ISLAM, S1 (otomatis terisi)"
                      className="flex-1 font-mono"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={() => handleChange('code', generateMasterDataCode(formData.name || ''))}
                      title="Generate Kode Otomatis"
                      className="h-8 w-8 rounded-[5px] shrink-0"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </div>

              <div className="grid gap-3.5 md:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="name" className="text-[11px] font-medium text-[var(--ink-2)]">
                    Nama <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="name"
                    value={formData.name}
                    onChange={(e) => handleChange('name', e.target.value)}
                    placeholder="Nama data"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="sort_order" className="text-[11px] font-medium text-[var(--ink-2)]">Urutan</Label>
                  <Input
                    id="sort_order"
                    type="number"
                    value={formData.sort_order}
                    onChange={(e) => handleChange('sort_order', parseInt(e.target.value) || 0)}
                    placeholder="0"
                    className="font-mono"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="description" className="text-[11px] font-medium text-[var(--ink-2)]">Deskripsi</Label>
                <Textarea
                  id="description"
                  value={formData.description || ''}
                  onChange={(e) => handleChange('description', e.target.value)}
                  placeholder="Deskripsi data (opsional)"
                  rows={2}
                />
              </div>
            </section>

            {isBodyMarkerImageCategory && (
              <section className="bg-[var(--subtle)] p-5 space-y-4">
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                    Pengaturan Gambar Marker
                  </h2>
                  <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">
                    Pilih kategori marker dan unggah gambar anatomi yang digunakan di rekam medis.
                  </p>
                </div>

                <div className="grid gap-3.5 md:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label className="text-[11px] font-medium text-[var(--ink-2)]">
                      Kategori Gambar Marker <span className="text-destructive">*</span>
                    </Label>
                    <Combobox
                      options={markerCategories.map((item) => ({
                        value: String(item.id),
                        label: item.name,
                      }))}
                      value={formData.parent_id ? String(formData.parent_id) : ''}
                      onValueChange={(value) => handleChange('parent_id', value ? Number(value) : undefined)}
                      placeholder="Pilih kategori gambar"
                      searchPlaceholder="Cari kategori..."
                      emptyText="Kategori marker belum tersedia"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="marker-image-upload" className="text-[11px] font-medium text-[var(--ink-2)]">
                      Upload Gambar Marker <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      id="marker-image-upload"
                      type="file"
                      accept="image/png,image/jpeg,image/jpg,image/webp,image/svg+xml"
                      onChange={(e) => handleUploadImage(e.target.files?.[0])}
                      disabled={uploadingImage}
                    />
                    {uploadingImage && (
                      <p className="text-[11px] text-[var(--ink-3)]">Mengunggah gambar...</p>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="marker-image-url" className="text-[11px] font-medium text-[var(--ink-2)]">URL Gambar</Label>
                  <Input
                    id="marker-image-url"
                    value={bodyMarkerImageUrl}
                    onChange={(e) => setBodyMarkerImageUrl(e.target.value)}
                    placeholder="/uploads/master-data/your-image.png"
                    className="font-mono"
                  />
                  {bodyMarkerImageUrl && (
                    <div className="rounded-[6px] border border-[var(--line)] bg-[var(--canvas)] p-3">
                      <img
                        src={resolveBackendFileUrl(bodyMarkerImageUrl)}
                        alt="Preview marker"
                        className="max-h-48 w-auto rounded-[5px] border border-[var(--line)] bg-white"
                      />
                    </div>
                  )}
                </div>
              </section>
            )}

            {isO2TypeCategory && (
              <section className="bg-[var(--subtle)] p-5 space-y-3">
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                    Tarif Oksigen
                  </h2>
                  <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">
                    Atur harga satuan per liter untuk pemakaian oksigen jenis ini.
                  </p>
                </div>
                <div className="space-y-1.5 max-w-sm">
                  <Label htmlFor="o2-price" className="text-[11px] font-medium text-[var(--ink-2)]">
                    Harga per Liter (Rp) <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="o2-price"
                    type="number"
                    min="0"
                    value={o2Price}
                    onChange={(e) => setO2Price(e.target.value)}
                    placeholder="Contoh: 120000"
                    className="font-mono"
                  />
                </div>
              </section>
            )}

            <section className="bg-[var(--subtle)] p-5 space-y-3">
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--ink)]">
                  Status &amp; Pengaturan
                </h2>
                <p className="mt-0.5 text-[11px] text-[var(--ink-3)]">
                  Atur status aktif dan apakah opsi ini dipilih secara otomatis.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex h-10 items-center justify-between gap-2 rounded-[6px] border border-[var(--line)] bg-[var(--canvas)] px-3.5">
                  <Label htmlFor="is_active" className="text-xs font-medium text-[var(--ink)] cursor-pointer">Aktif</Label>
                  <Switch
                    id="is_active"
                    checked={formData.is_active}
                    onCheckedChange={(checked) => handleChange('is_active', checked)}
                  />
                </div>
                <div className="flex h-10 items-center justify-between gap-2 rounded-[6px] border border-[var(--line)] bg-[var(--canvas)] px-3.5">
                  <Label htmlFor="is_default" className="text-xs font-medium text-[var(--ink)] cursor-pointer">Jadikan Default</Label>
                  <Switch
                    id="is_default"
                    checked={formData.is_default}
                    onCheckedChange={(checked) => handleChange('is_default', checked)}
                  />
                </div>
              </div>
            </section>
          </fieldset>

          <div className="flex items-center justify-between gap-2 border-t border-[var(--line)] bg-[var(--canvas)] px-5 py-3.5">
            <Button
              type="button"
              variant="outline"
              onClick={() => navigate(-1)}
              className="h-8 rounded-[5px] px-4 text-xs font-medium"
            >
              Batal
            </Button>
            <Button
              type="submit"
              variant="brand"
              disabled={loading}
              className="h-8 rounded-[5px] px-4 text-xs font-semibold gap-1.5"
            >
              {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              Simpan Data
            </Button>
          </div>
        </form>
      </PageContent>
    </PageShell>
  );
}
