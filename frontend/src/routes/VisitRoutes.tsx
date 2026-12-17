import { lazy } from 'react';
import { Route, Routes } from 'react-router-dom';

const VisitsIndex = lazy(() => import('@/pages/visits'));
const VisitShow = lazy(() => import('@/pages/visits/show'));
const BedsideView = lazy(() => import('@/pages/visits/bedside'));

export default function VisitRoutes() {
  return (
    <Routes>
      <Route index element={<VisitsIndex />} />
      <Route path=":id" element={<VisitShow />} />
      <Route path=":id/bedside" element={<BedsideView />} />
    </Routes>
  );
}
