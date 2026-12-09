import { Permission } from './auth/permissions';

export type NavTab =
  | 'dashboard'
  | 'products'
  | 'categories'
  | 'warehouses'
  | 'documents'
  | 'balances'
  | 'movements'
  | 'alerts'
  | 'admin';

/** Her sekmenin adresi ve görmek için gereken yetki. */
export const ROUTES: Record<NavTab, { path: string; permission: Permission }> = {
  dashboard: { path: '/', permission: 'read' },
  products: { path: '/urunler', permission: 'read' },
  categories: { path: '/kategoriler', permission: 'read' },
  warehouses: { path: '/depolar', permission: 'read' },
  documents: { path: '/fisler', permission: 'read' },
  balances: { path: '/bakiyeler', permission: 'read' },
  movements: { path: '/hareketler', permission: 'read' },
  alerts: { path: '/uyarilar', permission: 'read' },
  admin: { path: '/yonetim', permission: 'admin' },
};
