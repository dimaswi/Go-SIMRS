import { useMemo, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { Info, Loader2, Search, X } from 'lucide-react';

export type RolePermissionItem = {
  id: number;
  name: string;
  module?: string;
  category?: string;
  description?: string;
};

export interface RoleFormValues {
  name: string;
  description: string;
  permission_ids: number[];
}

interface RoleFormProps {
  formId?: string;
  values: RoleFormValues;
  onChange: (values: RoleFormValues) => void;
  groupedPermissions: Record<string, RolePermissionItem[]>;
  submitLabel: string;
  loading?: boolean;
  onSubmit: (event: React.FormEvent) => void;
  onCancel: () => void;
  onShowPermissionInfo?: (permission: RolePermissionItem) => void;
}

// Gunakan suffix setelah "." hanya jika seluruh permission dalam modul punya prefix yang sama & unik
function buildPermissionLabels(items: RolePermissionItem[]): Record<number, string> {
  const prefixes = new Set(
    items.map((p) => {
      const idx = p.name.indexOf('.');
      return idx >= 0 ? p.name.slice(0, idx) : '';
    })
  );
  const suffixes = items.map((p) => {
    const idx = p.name.indexOf('.');
    return idx >= 0 ? p.name.slice(idx + 1) : p.name;
  });
  const canStrip =
    prefixes.size === 1 &&
    !prefixes.has('') &&
    new Set(suffixes).size === items.length;

  const map: Record<number, string> = {};
  items.forEach((p, i) => {
    map[p.id] = canStrip ? suffixes[i] : p.name;
  });
  return map;
}

export function RoleForm({
  formId = 'role-form',
  values,
  onChange,
  groupedPermissions,
  submitLabel,
  loading = false,
  onSubmit,
  onCancel,
  onShowPermissionInfo,
}: RoleFormProps) {
  const [search, setSearch] = useState('');
  const [selectedOnly, setSelectedOnly] = useState(false);

  const selected = useMemo(() => new Set(values.permission_ids), [values.permission_ids]);

  const allIds = useMemo(
    () => Object.values(groupedPermissions).flatMap((items) => items.map((p) => p.id)),
    [groupedPermissions]
  );

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return Object.entries(groupedPermissions)
      .map(([module, items]) => {
        const moduleMatches = q && module.toLowerCase().includes(q);
        const visible = items.filter((p) => {
          if (selectedOnly && !selected.has(p.id)) return false;
          if (!q || moduleMatches) return true;
          return [p.name, p.category, p.description].filter(Boolean).join(' ').toLowerCase().includes(q);
        });
        return { module, items, visible };
      })
      .filter((row) => row.visible.length > 0)
      .sort((a, b) => a.module.localeCompare(b.module));
  }, [groupedPermissions, search, selectedOnly, selected]);

  const activeModuleCount = useMemo(
    () => Object.values(groupedPermissions).filter((items) => items.some((p) => selected.has(p.id))).length,
    [groupedPermissions, selected]
  );

  const setIds = (ids: number[]) => onChange({ ...values, permission_ids: ids });

  const togglePermission = (id: number) => {
    setIds(selected.has(id) ? values.permission_ids.filter((x) => x !== id) : [...values.permission_ids, id]);
  };

  const toggleGroup = (ids: number[]) => {
    const allOn = ids.every((id) => selected.has(id));
    if (allOn) {
      const drop = new Set(ids);
      setIds(values.permission_ids.filter((id) => !drop.has(id)));
    } else {
      setIds([...new Set([...values.permission_ids, ...ids])]);
    }
  };

  const visibleIds = rows.flatMap((r) => r.visible.map((p) => p.id));

  return (
    <form id={formId} onSubmit={onSubmit} className="flex flex-col">
      {/* Identitas + ringkasan */}
      <div className="grid gap-3.5 border-b border-[var(--line)] bg-[var(--canvas)] px-5 py-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto] lg:items-end">
        <div className="space-y-1.5">
          <Label htmlFor="role-name" className="text-[11px] font-medium text-[var(--ink-2)]">
            Nama Role <span className="text-destructive">*</span>
          </Label>
          <Input
            id="role-name"
            required
            placeholder="Contoh: Admin Rawat Jalan"
            value={values.name}
            onChange={(e) => onChange({ ...values, name: e.target.value })}
            className="h-8 rounded-[5px] text-xs"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="role-desc" className="text-[11px] font-medium text-[var(--ink-2)]">
            Deskripsi
          </Label>
          <Textarea
            id="role-desc"
            rows={1}
            placeholder="Jelaskan ruang lingkup dan tujuan role ini..."
            value={values.description}
            onChange={(e) => onChange({ ...values, description: e.target.value })}
            className="min-h-8 resize-none rounded-[5px] py-1.5 text-xs"
          />
        </div>
        <div className="flex items-stretch divide-x divide-[var(--line)] rounded-[6px] border border-[var(--line)] bg-[var(--subtle)] font-mono">
          <div className="px-3 py-1.5">
            <div className="text-[10px] uppercase tracking-wider text-[var(--ink-3)]">Permission</div>
            <div className="text-xs font-bold tabular-nums text-[var(--ink)]">
              {values.permission_ids.length}
              <span className="font-normal text-[var(--ink-3)]">/{allIds.length}</span>
            </div>
          </div>
          <div className="px-3 py-1.5">
            <div className="text-[10px] uppercase tracking-wider text-[var(--ink-3)]">Modul Aktif</div>
            <div className="text-xs font-bold tabular-nums text-[var(--ink)]">
              {activeModuleCount}
              <span className="font-normal text-[var(--ink-3)]">/{Object.keys(groupedPermissions).length}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Toolbar permission */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[var(--line)] bg-[var(--subtle)] px-5 py-2.5">
        <div className="relative w-full sm:w-80">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-3)]" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari modul atau permission..."
            className="h-8 rounded-[5px] bg-[var(--canvas)] pl-8 pr-7 text-xs"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--ink-3)] hover:text-[var(--ink)]"
              aria-label="Hapus pencarian"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <Button
          type="button"
          size="sm"
          variant={selectedOnly ? 'brand' : 'outline'}
          className="h-8 rounded-[5px] text-xs"
          onClick={() => setSelectedOnly((v) => !v)}
        >
          Hanya Terpilih
        </Button>
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 rounded-[5px] text-xs"
            onClick={() => setIds(allIds)}
            disabled={values.permission_ids.length === allIds.length}
          >
            Pilih Semua
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 rounded-[5px] text-xs"
            onClick={() => setIds([...new Set([...values.permission_ids, ...visibleIds])])}
            disabled={visibleIds.length === 0}
          >
            Pilih Terlihat
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 rounded-[5px] text-xs"
            onClick={() => setIds([])}
            disabled={values.permission_ids.length === 0}
          >
            Kosongkan
          </Button>
        </div>
      </div>

      {/* Matriks modul x aksi */}
      <div className="flex-1 divide-y divide-[var(--line)] bg-[var(--canvas)]">
        {rows.length === 0 ? (
          <div className="px-5 py-12 text-center text-xs text-[var(--ink-3)]">
            Tidak ada modul atau permission yang cocok dengan pencarian.
          </div>
        ) : (
          rows.map(({ module, items, visible }) => {
            const ids = items.map((p) => p.id);
            const count = ids.filter((id) => selected.has(id)).length;
            const allOn = count === ids.length;
            const partial = count > 0 && !allOn;
            const labels = buildPermissionLabels(items);

            return (
              <div
                key={module}
                className={cn(
                  'grid gap-x-4 gap-y-2 px-5 py-3 md:grid-cols-[240px_minmax(0,1fr)]',
                  count > 0 && 'bg-[var(--subtle)]/60'
                )}
              >
                <label className="flex cursor-pointer items-center gap-2.5 self-start pt-0.5">
                  <Checkbox
                    checked={allOn ? true : partial ? 'indeterminate' : false}
                    onCheckedChange={() => toggleGroup(ids)}
                  />
                  <span className="min-w-0 flex-1 truncate text-xs font-semibold text-[var(--ink)]">{module}</span>
                  <span
                    className={cn(
                      'inline-flex h-[18px] min-w-[34px] items-center justify-center rounded-[4px] border px-1.5 font-mono text-[10px] font-bold tabular-nums',
                      count > 0
                        ? 'border-[var(--wa)]/30 bg-[var(--wa-tint)] text-[var(--wa-ink)]'
                        : 'border-[var(--line)] bg-[var(--canvas)] text-[var(--ink-3)]'
                    )}
                  >
                    {count}/{ids.length}
                  </span>
                </label>

                <div className="flex flex-wrap gap-1.5">
                  {visible.map((permission) => {
                    const on = selected.has(permission.id);
                    return (
                      <div
                        key={permission.id}
                        className={cn(
                          'inline-flex h-7 items-stretch overflow-hidden rounded-[5px] border text-xs transition-colors',
                          on
                            ? 'border-[var(--wa)] bg-[var(--wa)] text-white'
                            : 'border-[var(--line)] bg-[var(--canvas)] text-[var(--ink-2)] hover:bg-[var(--subtle)]'
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => togglePermission(permission.id)}
                          title={permission.description || permission.name}
                          className="px-2.5 font-mono text-[11px] font-medium"
                        >
                          {labels[permission.id]}
                        </button>
                        {onShowPermissionInfo && (
                          <button
                            type="button"
                            onClick={() => onShowPermissionInfo(permission)}
                            aria-label={`Detail ${permission.name}`}
                            className={cn(
                              'flex w-6 items-center justify-center border-l',
                              on ? 'border-white/20 hover:bg-white/10' : 'border-[var(--line)] hover:bg-[var(--subtle)]'
                            )}
                          >
                            <Info className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Footer aksi */}
      <div className="flex items-center justify-between gap-2 border-t border-[var(--line)] bg-[var(--canvas)] px-5 py-3.5">
        <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--ink-3)]">
          {values.permission_ids.length} permission • {activeModuleCount} modul
        </span>
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="sm" className="h-8 rounded-[5px] px-4 text-xs font-medium" onClick={onCancel}>
            Batal
          </Button>
          <Button type="submit" variant="brand" size="sm" className="h-8 rounded-[5px] px-4 text-xs font-semibold" disabled={loading}>
            {loading ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}
            {submitLabel}
          </Button>
        </div>
      </div>
    </form>
  );
}
