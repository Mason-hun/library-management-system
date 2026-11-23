import bcrypt from 'bcrypt';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../prisma/prisma.service.js';
import { Role } from '../generated/prisma/enums.js';
import { AuthService } from './auth.service.js';

describe('AuthService', () => {
  const create = vi.fn();
  const findUnique = vi.fn();
  const signAsync = vi.fn();
  let service: AuthService;

  beforeEach(() => {
    create.mockReset();
    findUnique.mockReset();
    signAsync.mockReset();
    service = new AuthService(
      { user: { create, findUnique } } as unknown as PrismaService,
      { signAsync } as never,
    );
  });

  it('stores a bcrypt hash and returns no password during registration', async () => {
    create.mockImplementation(async ({ data }) => ({
      id: 1,
      name: data.name,
      email: data.email,
      role: Role.PATRON,
    }));

    const result = await service.register({
      name: 'Patron',
      email: 'PATRON@example.com',
      password: 'a-valid-password',
    });

    const persistedPassword = create.mock.calls[0][0].data.password as string;
    expect(persistedPassword).not.toBe('a-valid-password');
    await expect(
      bcrypt.compare('a-valid-password', persistedPassword),
    ).resolves.toBe(true);
    expect(create.mock.calls[0][0].select).not.toHaveProperty('password');
    expect(result.user).not.toHaveProperty('password');
  });

  it('verifies passwords and returns a token with a sanitized user', async () => {
    const passwordHash = await bcrypt.hash('a-valid-password', 4);
    findUnique.mockResolvedValue({
      id: 9,
      name: 'Librarian',
      email: 'librarian@example.com',
      password: passwordHash,
      role: Role.LIBRARIAN,
    });
    signAsync.mockResolvedValue('signed-token');

    const result = await service.login({
      email: 'LIBRARIAN@example.com',
      password: 'a-valid-password',
    });

    expect(result).toEqual({
      accessToken: 'signed-token',
      user: {
        id: 9,
        name: 'Librarian',
        email: 'librarian@example.com',
        role: Role.LIBRARIAN,
      },
    });
    expect(result.user).not.toHaveProperty('password');
  });
});
