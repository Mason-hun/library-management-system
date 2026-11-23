import { describe, expect, it, vi } from 'vitest';
import { Role } from '../../generated/prisma/enums.js';
import { RolesGuard } from './roles.guard.js';

describe('RolesGuard', () => {
  const context = (role?: Role) =>
    ({
      getHandler: vi.fn(),
      getClass: vi.fn(),
      switchToHttp: () => ({
        getRequest: () => ({ user: role ? { role } : undefined }),
      }),
    }) as never;

  it('allows matching roles and denies non-matching roles', () => {
    const reflector = {
      getAllAndOverride: vi.fn().mockReturnValue([Role.LIBRARIAN]),
    };
    const guard = new RolesGuard(reflector as never);

    expect(guard.canActivate(context(Role.LIBRARIAN))).toBe(true);
    expect(guard.canActivate(context(Role.PATRON))).toBe(false);
    expect(guard.canActivate(context())).toBe(false);
  });

  it('allows routes without role metadata', () => {
    const guard = new RolesGuard({
      getAllAndOverride: vi.fn().mockReturnValue(undefined),
    } as never);

    expect(guard.canActivate(context())).toBe(true);
  });
});
