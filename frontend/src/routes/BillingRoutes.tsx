import { lazy } from 'react';
import { Route, Routes } from 'react-router-dom';

const BillingIndex = lazy(() => import('@/pages/billing'));
const BillingShow = lazy(() => import('@/pages/billing/show'));
const BillingPayment = lazy(() => import('@/pages/billing/payment'));

export default function BillingRoutes() {
  return (
    <Routes>
      <Route index element={<BillingIndex />} />
      <Route path=":id" element={<BillingShow />} />
      <Route path=":id/payment" element={<BillingPayment />} />
    </Routes>
  );
}
