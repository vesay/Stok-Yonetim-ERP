import { ROLE_META, UserRole } from '../types/api';

/** Arayüzde gösterilecek işlemler; backend'deki yetki politikalarıyla birebir aynıdır. */
export type Permission = 'read' | 'edit' | 'approve' | 'admin';

const MINIMUM_ROLE: Record<Permission, UserRole> = {
  read: 'Viewer',
  edit: 'Operator',
  approve: 'Manager',
  admin: 'Admin',
};

export function hasPermission(role: UserRole | undefined | null, permission: Permission): boolean {
  if (!role) return false;
  return ROLE_META[role].level >= ROLE_META[MINIMUM_ROLE[permission]].level;
}
