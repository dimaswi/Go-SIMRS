import { Route } from 'react-router-dom';
import { lazy } from 'react';
import { ProtectedRoute as PermissionGuard } from '@/components/protected-route';

// Master Menu Makanan
const NutritionMenusIndex = lazy(() => import('@/pages/nutrition/menus/index'));
const NutritionMenusCreate = lazy(() => import('@/pages/nutrition/menus/create'));
const NutritionMenusEdit = lazy(() => import('@/pages/nutrition/menus/edit'));
const NutritionMenusShow = lazy(() => import('@/pages/nutrition/menus/show'));

// Master Bahan Gizi
const NutritionIngredientsIndex = lazy(() => import('@/pages/nutrition/ingredients/index'));
const NutritionIngredientsCreate = lazy(() => import('@/pages/nutrition/ingredients/create'));
const NutritionIngredientsEdit = lazy(() => import('@/pages/nutrition/ingredients/edit'));
const NutritionIngredientsShow = lazy(() => import('@/pages/nutrition/ingredients/show'));

// Master Paket Makanan
const NutritionMealPackagesIndex = lazy(() => import('@/pages/nutrition/meal-packages/index'));
const NutritionMealPackagesCreate = lazy(() => import('@/pages/nutrition/meal-packages/create'));
const NutritionMealPackagesEdit = lazy(() => import('@/pages/nutrition/meal-packages/edit'));
const NutritionMealPackagesShow = lazy(() => import('@/pages/nutrition/meal-packages/show'));

// Faktur Bahan Gizi
const NutritionInvoicesIndex = lazy(() => import('@/pages/nutrition/invoices/index'));
const NutritionInvoicesCreate = lazy(() => import('@/pages/nutrition/invoices/create'));
const NutritionInvoicesEdit = lazy(() => import('@/pages/nutrition/invoices/edit'));
const NutritionInvoicesShow = lazy(() => import('@/pages/nutrition/invoices/show'));

// Dapur
const KitchenDashboard = lazy(() => import('@/pages/nutrition/kitchen/index'));

export function NutritionRoutes(ProtectedRoute: React.ComponentType<{ children: React.ReactNode }>) {
  return (
    <>
      {/* Master Menu Makanan */}
      <Route path="/nutrition/menus" element={<ProtectedRoute><PermissionGuard permission="nutrition.menus.view"><NutritionMenusIndex /></PermissionGuard></ProtectedRoute>} />
      <Route path="/nutrition/menus/create" element={<ProtectedRoute><PermissionGuard permission="nutrition.menus.view"><NutritionMenusCreate /></PermissionGuard></ProtectedRoute>} />
      <Route path="/nutrition/menus/:id" element={<ProtectedRoute><PermissionGuard permission="nutrition.menus.view"><NutritionMenusShow /></PermissionGuard></ProtectedRoute>} />
      <Route path="/nutrition/menus/:id/edit" element={<ProtectedRoute><PermissionGuard permission="nutrition.menus.view"><NutritionMenusEdit /></PermissionGuard></ProtectedRoute>} />

      {/* Master Bahan Gizi */}
      <Route path="/nutrition/ingredients" element={<ProtectedRoute><PermissionGuard permission="nutrition.ingredients.view"><NutritionIngredientsIndex /></PermissionGuard></ProtectedRoute>} />
      <Route path="/nutrition/ingredients/create" element={<ProtectedRoute><PermissionGuard permission="nutrition.ingredients.view"><NutritionIngredientsCreate /></PermissionGuard></ProtectedRoute>} />
      <Route path="/nutrition/ingredients/:id" element={<ProtectedRoute><PermissionGuard permission="nutrition.ingredients.view"><NutritionIngredientsShow /></PermissionGuard></ProtectedRoute>} />
      <Route path="/nutrition/ingredients/:id/edit" element={<ProtectedRoute><PermissionGuard permission="nutrition.ingredients.view"><NutritionIngredientsEdit /></PermissionGuard></ProtectedRoute>} />

      {/* Master Paket Makanan */}
      <Route path="/nutrition/meal-packages" element={<ProtectedRoute><PermissionGuard permission="nutrition.packages.view"><NutritionMealPackagesIndex /></PermissionGuard></ProtectedRoute>} />
      <Route path="/nutrition/meal-packages/create" element={<ProtectedRoute><PermissionGuard permission="nutrition.packages.view"><NutritionMealPackagesCreate /></PermissionGuard></ProtectedRoute>} />
      <Route path="/nutrition/meal-packages/:id" element={<ProtectedRoute><PermissionGuard permission="nutrition.packages.view"><NutritionMealPackagesShow /></PermissionGuard></ProtectedRoute>} />
      <Route path="/nutrition/meal-packages/:id/edit" element={<ProtectedRoute><PermissionGuard permission="nutrition.packages.view"><NutritionMealPackagesEdit /></PermissionGuard></ProtectedRoute>} />

      {/* Faktur Bahan Gizi */}
      <Route path="/nutrition/invoices" element={<ProtectedRoute><PermissionGuard permission="nutrition.invoices.view"><NutritionInvoicesIndex /></PermissionGuard></ProtectedRoute>} />
      <Route path="/nutrition/invoices/create" element={<ProtectedRoute><PermissionGuard permission="nutrition.invoices.view"><NutritionInvoicesCreate /></PermissionGuard></ProtectedRoute>} />
      <Route path="/nutrition/invoices/:id" element={<ProtectedRoute><PermissionGuard permission="nutrition.invoices.view"><NutritionInvoicesShow /></PermissionGuard></ProtectedRoute>} />
      <Route path="/nutrition/invoices/:id/edit" element={<ProtectedRoute><PermissionGuard permission="nutrition.invoices.view"><NutritionInvoicesEdit /></PermissionGuard></ProtectedRoute>} />

      {/* Dapur */}
      <Route path="/nutrition/kitchen" element={<ProtectedRoute><PermissionGuard permission="nutrition.kitchen.view"><KitchenDashboard /></PermissionGuard></ProtectedRoute>} />
    </>
  );
}
