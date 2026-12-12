import type { Routes } from '@angular/router';
import { adminGuard, adminOnlyGuard, loginPageGuard } from './core/guards';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./layout/site-layout').then((m) => m.SiteLayout),
    children: [
      { path: '', title: 'Gamerzhood | Racing Simulator & PS5 Parlour', loadComponent: () => import('./features/home/home.page').then((m) => m.HomePage) },
      { path: 'book', title: 'Book a slot | Gamerzhood', loadComponent: () => import('./features/booking/booking.page').then((m) => m.BookingPage) },
      { path: 'my-bookings', title: 'My bookings | Gamerzhood', loadComponent: () => import('./features/my-bookings/my-bookings.page').then((m) => m.MyBookingsPage) },
    ],
  },
  {
    path: 'admin/login',
    title: 'Staff login | Gamerzhood',
    canActivate: [loginPageGuard],
    loadComponent: () => import('./features/admin/login.page').then((m) => m.AdminLoginPage),
  },
  {
    path: 'admin',
    canActivate: [adminGuard],
    loadComponent: () => import('./features/admin/admin-shell').then((m) => m.AdminShell),
    children: [
      { path: '', title: 'Live board | Gamerzhood admin', loadComponent: () => import('./features/admin/board.page').then((m) => m.BoardPage) },
      { path: 'bookings', title: 'Bookings | Gamerzhood admin', loadComponent: () => import('./features/admin/bookings.page').then((m) => m.BookingsPage) },
      { path: 'settings', title: 'Settings | Gamerzhood admin', canActivate: [adminOnlyGuard], loadComponent: () => import('./features/admin/settings.page').then((m) => m.SettingsPage) },
      { path: 'reports', title: 'Reports | Gamerzhood admin', canActivate: [adminOnlyGuard], loadComponent: () => import('./features/admin/reports.page').then((m) => m.ReportsPage) },
    ],
  },
  { path: '**', loadComponent: () => import('./features/not-found.page').then((m) => m.NotFoundPage) },
];
