import { z } from 'zod';

export const ROLES = ['customer', 'owner', 'agent', 'admin', 'super_admin'] as const;
export const roleSchema = z.enum(ROLES);
export type Role = z.infer<typeof roleSchema>;

export const PERMISSIONS = ['users:read', 'users:suspend', 'users:set_role', 'audit:read'] as const;
export type Permission = (typeof PERMISSIONS)[number];

/** The only place that says what a role may do. The server enforces it on every request. */
export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  customer: [],
  owner: [],
  agent: [],
  admin: ['users:read', 'users:suspend', 'audit:read'],
  super_admin: PERMISSIONS,
};

/** Staff need a 15 character password, a second factor and shorter sessions. */
export const isStaff = (role: Role) => role === 'admin' || role === 'super_admin';
export const can = (role: Role, permission: Permission) =>
  ROLE_PERMISSIONS[role].includes(permission);
