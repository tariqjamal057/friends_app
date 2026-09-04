import { SetMetadata } from '@nestjs/common';
import type { UserRole } from '@friend-live/contracts';

export const ROLES_KEY = 'roles';

/** Restricts a route to the given roles. */
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);
