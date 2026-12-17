import { Route } from 'react-router-dom';
import { lazy, type ComponentType, type ReactNode } from 'react';
import { ProtectedRoute as PermissionGuard } from '@/components/protected-route';

const ClinicalPackagesIndex = lazy(() => import('@/pages/clinical-packages/index'));
const ClinicalPackagesCreate = lazy(() => import('@/pages/clinical-packages/create'));
const ClinicalPackagesEdit = lazy(() => import('@/pages/clinical-packages/edit'));
const ClinicalPackagesShow = lazy(() => import('@/pages/clinical-packages/show'));

export function ClinicalPackageRoutes(ProtectedRoute: ComponentType<{ children: ReactNode }>) {
  return (
    <>
      <Route path="/clinical-packages" element={<ProtectedRoute><PermissionGuard permission="clinical_packages.view"><ClinicalPackagesIndex /></PermissionGuard></ProtectedRoute>} />
      <Route path="/clinical-packages/create" element={<ProtectedRoute><PermissionGuard permission="clinical_packages.view"><ClinicalPackagesCreate /></PermissionGuard></ProtectedRoute>} />
      <Route path="/clinical-packages/:id" element={<ProtectedRoute><PermissionGuard permission="clinical_packages.view"><ClinicalPackagesShow /></PermissionGuard></ProtectedRoute>} />
      <Route path="/clinical-packages/:id/edit" element={<ProtectedRoute><PermissionGuard permission="clinical_packages.view"><ClinicalPackagesEdit /></PermissionGuard></ProtectedRoute>} />
    </>
  );
}