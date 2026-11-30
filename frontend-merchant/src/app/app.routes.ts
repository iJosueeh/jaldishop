import { Routes } from '@angular/router';
import { merchantGuard } from './core/guards/merchant-guard';
import { adminGuard } from './core/guards/admin-guard';

export const routes: Routes = [
  {
    path: 'login',
    loadComponent: () => import('./features/auth/login/login').then((m) => m.LoginComponent),
  },
  {
    path: 'register',
    loadComponent: () => import('./features/auth/register/register').then((m) => m.Register),
  },
  {
    path: 'terms',
    loadComponent: () => import('./features/legal/legal').then((m) => m.Legal),
  },
  {
    path: 'forgot-password',
    loadComponent: () =>
      import('./features/auth/forgot-password/forgot-password').then((m) => m.ForgotPassword),
  },
  {
    path: 'reset-password',
    loadComponent: () =>
      import('./features/auth/reset-password/reset-password').then((m) => m.ResetPassword),
  },
  {
    path: 'auth/verify-email',
    loadComponent: () =>
      import('./features/auth/verify-email/verify-email').then((m) => m.VerifyEmail),
  },
  {
    path: 'auth/confirm-email-change',
    loadComponent: () =>
      import('./features/auth/confirm-email-change/confirm-email-change').then(
        (m) => m.ConfirmEmailChange,
      ),
  },
  {
    path: 'confirm-email-change',
    redirectTo: 'auth/confirm-email-change',
    pathMatch: 'full',
  },
  {
    path: 'verify-email',
    redirectTo: 'auth/verify-email',
    pathMatch: 'full',
  },
  {
    path: 'unauthorized',
    loadComponent: () =>
      import('./shared/components/unauthorized/unauthorized').then((m) => m.Unauthorized),
  },
  {
    path: '404',
    loadComponent: () => import('./shared/components/not-found/not-found').then((m) => m.NotFound),
  },
  {
    path: 'admin',
    loadComponent: () => import('./layouts/admin-layout/admin-layout').then((m) => m.AdminLayout),
    canActivate: [adminGuard],
    loadChildren: () => import('./features/admin/admin.routes').then((m) => m.ADMIN_ROUTES),
  },
  {
    path: '',
    loadComponent: () =>
      import('./layouts/merchant-layout/merchant-layout').then((m) => m.MerchantLayout),
    canActivate: [merchantGuard],
    children: [
      {
        path: 'dashboard',
        loadComponent: () => import('./features/dashboards/dashboards').then((m) => m.Dashboards),
      },
      {
        path: 'store',
        loadComponent: () => import('./features/store/store').then((m) => m.Store),
      },
      {
        path: '',
        redirectTo: 'dashboard',
        pathMatch: 'full',
      },
      {
        path: 'profile',
        loadComponent: () => import('./features/profile/profile').then((m) => m.Profile),
      },
      {
        path: 'capacity',
        loadComponent: () => import('./features/capacity/capacity').then((m) => m.Capacity),
      },
      {
        path: 'orders',
        loadComponent: () => import('./features/orders/orders').then((m) => m.Orders),
      },
      {
        path: 'analytics',
        data: { mode: 'analytics' },
        loadComponent: () => import('./features/finances/finances').then((m) => m.Finances),
      },
      {
        path: 'settlements',
        data: { mode: 'settlements' },
        loadComponent: () => import('./features/finances/finances').then((m) => m.Finances),
      },
      {
        path: 'finances',
        redirectTo: 'analytics',
        pathMatch: 'full',
      },
      {
        path: 'products',
        loadComponent: () => import('./features/products/products').then((m) => m.Products),
      },
      {
        path: 'inventory',
        loadComponent: () => import('./features/inventory/inventory').then((m) => m.Inventory),
      },
      {
        path: 'customers',
        loadComponent: () => import('./features/customers/customers').then((m) => m.Customers),
      },
      {
        path: 'promo-codes',
        loadComponent: () =>
          import('./features/promo-codes/merchant-promo-codes').then((m) => m.MerchantPromoCodes),
      },
      {
        path: 'settings',
        loadComponent: () => import('./features/settings/settings').then((m) => m.Settings),
      },
    ],
  },
  {
    path: '**',
    redirectTo: '404',
  },
];
