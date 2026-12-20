import { Route, Routes } from 'react-router-dom';
import { lazy, Suspense } from 'react';
import { Loader2 } from 'lucide-react';

const ReportsWorkspace = lazy(() => import('@/pages/reports/index'));

function Loading() {
  return (
    <div className="flex items-center justify-center h-48">
      <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
    </div>
  );
}

export default function ReportRoutes() {
  return (
    <Suspense fallback={<Loading />}>
      <Routes>
        <Route index element={<ReportsWorkspace />} />
        <Route path=":category" element={<ReportsWorkspace />} />
      </Routes>
    </Suspense>
  );
}
