import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { setPageTitle } from '@/lib/page-title';
import {
  getCategoryConfig,
  type DatePresetId,
  type ReportCategoryId,
} from './report-types';
import { getDateRangeForPreset } from './report-helpers';
import {
  ReportWorkspaceShell,
  type WorkspaceToolbarActions,
} from './components/report-workspace-shell';
import { VisitsReportView } from './views/visits-view';
import { BpjsReportView } from './views/bpjs-view';
import { BillingReportView } from './views/billing-view';
import { InpatientReportView } from './views/inpatient-view';
import { PharmacyReportView } from './views/pharmacy-view';
import { PenunjangReportView } from './views/penunjang-view';
import { ServicesReportView } from './views/services-view';
import { InventoryReportView } from './views/inventory-view';
import { HrReportView } from './views/hr-view';
import { KemenkesReportView } from './views/kemenkes-view';

const SHOW_CHART_STORAGE_KEY = 'simrs_reports_show_chart';

function readInitialShowChart(): boolean {
  try {
    const saved = window.localStorage.getItem(SHOW_CHART_STORAGE_KEY);
    return saved === 'true';
  } catch {
    return false;
  }
}

export function ReportsWorkspacePage({
  defaultCategory,
}: {
  defaultCategory?: ReportCategoryId;
} = {}) {
  const { category: paramCategory } = useParams<{ category?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const resolvedCategoryConfig = getCategoryConfig(paramCategory || defaultCategory || 'visits');
  const categoryId = resolvedCategoryConfig.id;

  const urlTab = searchParams.get('tab');
  const activeSubTab =
    resolvedCategoryConfig.items.find((it) => it.id === urlTab)?.id ||
    resolvedCategoryConfig.items[0].id;

  const [datePreset, setDatePreset] = useState<DatePresetId>('this_month');
  const [{ startDate, endDate }, setDateRange] = useState(() => getDateRangeForPreset('this_month'));
  const [showChart, setShowChart] = useState<boolean>(readInitialShowChart);
  const [refreshTick, setRefreshTick] = useState<number>(0);
  const [toolbarActions, setToolbarActions] = useState<WorkspaceToolbarActions>({});

  useEffect(() => {
    const activeItem = resolvedCategoryConfig.items.find((it) => it.id === activeSubTab);
    setPageTitle(`Laporan ${resolvedCategoryConfig.shortLabel}${activeItem ? ` - ${activeItem.label}` : ''}`);
  }, [resolvedCategoryConfig, activeSubTab]);

  const handleSelectReport = useCallback(
    (nextCat: ReportCategoryId, nextSub?: string) => {
      const targetConfig = getCategoryConfig(nextCat);
      const targetSub = nextSub || targetConfig.items[0].id;
      if (nextCat === categoryId) {
        setSearchParams({ tab: targetSub }, { replace: true });
      } else {
        navigate(`/reports/${nextCat}?tab=${encodeURIComponent(targetSub)}`);
      }
    },
    [categoryId, navigate, setSearchParams],
  );

  const handlePresetChange = useCallback((preset: Exclude<DatePresetId, 'custom'>) => {
    setDatePreset(preset);
    setDateRange(getDateRangeForPreset(preset));
  }, []);

  const handleStartDateChange = useCallback((val: string) => {
    setDatePreset('custom');
    setDateRange((prev) => ({ ...prev, startDate: val }));
  }, []);

  const handleEndDateChange = useCallback((val: string) => {
    setDatePreset('custom');
    setDateRange((prev) => ({ ...prev, endDate: val }));
  }, []);

  const handleToggleChart = useCallback(() => {
    setShowChart((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SHOW_CHART_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  }, []);

  const handleRefresh = useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  const sharedProps = {
    activeSubTab,
    startDate,
    endDate,
    showChart,
    refreshTick,
    onExportHandlersChange: setToolbarActions,
  };

  return (
    <ReportWorkspaceShell
      categoryId={categoryId}
      subTabId={activeSubTab}
      onSelectReport={handleSelectReport}
      datePreset={datePreset}
      startDate={startDate}
      endDate={endDate}
      onPresetChange={handlePresetChange}
      onStartDateChange={handleStartDateChange}
      onEndDateChange={handleEndDateChange}
      showChart={showChart}
      onToggleChart={handleToggleChart}
      onRefresh={handleRefresh}
      actions={toolbarActions}
    >
      {categoryId === 'visits' && <VisitsReportView {...sharedProps} />}
      {categoryId === 'bpjs' && <BpjsReportView {...sharedProps} />}
      {categoryId === 'billing' && <BillingReportView {...sharedProps} />}
      {categoryId === 'inpatient' && <InpatientReportView {...sharedProps} />}
      {categoryId === 'pharmacy' && <PharmacyReportView {...sharedProps} />}
      {categoryId === 'penunjang' && <PenunjangReportView {...sharedProps} />}
      {categoryId === 'services' && <ServicesReportView {...sharedProps} />}
      {categoryId === 'inventory' && <InventoryReportView {...sharedProps} />}
      {categoryId === 'hr' && <HrReportView {...sharedProps} />}
      {categoryId === 'kemenkes' && <KemenkesReportView {...sharedProps} />}
    </ReportWorkspaceShell>
  );
}

export default ReportsWorkspacePage;

// Named exports kept for compatibility with any direct route imports
export function ReportVisitsPage() {
  return <ReportsWorkspacePage defaultCategory="visits" />;
}
export function ReportBPJSPage() {
  return <ReportsWorkspacePage defaultCategory="bpjs" />;
}
export function ReportBillingPage() {
  return <ReportsWorkspacePage defaultCategory="billing" />;
}
export function ReportInpatientPage() {
  return <ReportsWorkspacePage defaultCategory="inpatient" />;
}
export function ReportPharmacyPage() {
  return <ReportsWorkspacePage defaultCategory="pharmacy" />;
}
export function ReportPenunjangPage() {
  return <ReportsWorkspacePage defaultCategory="penunjang" />;
}
export function ReportServicesPage() {
  return <ReportsWorkspacePage defaultCategory="services" />;
}
export function ReportInventoryPage() {
  return <ReportsWorkspacePage defaultCategory="inventory" />;
}
export function ReportHRPage() {
  return <ReportsWorkspacePage defaultCategory="hr" />;
}
export function ReportKemenkesPage() {
  return <ReportsWorkspacePage defaultCategory="kemenkes" />;
}
