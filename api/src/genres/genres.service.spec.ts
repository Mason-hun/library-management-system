import { ConflictException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../prisma/prisma.service.js';
import { GenresService } from './genres.service.js';

describe('GenresService', () => {
  const findUnique = vi.fn();
  const create = vi.fn();
  const deleteGenre = vi.fn();
  let service: GenresService;

  beforeEach(() => {
    findUnique.mockReset();
    create.mockReset();
    deleteGenre.mockReset();
    service = new GenresService({
      genre: { findUnique, create, delete: deleteGenre },
    } as unknown as PrismaService);
  });

  it('returns 404 for a missing genre', async () => {
    findUnique.mockResolvedValue(null);

    await expect(service.findOne(404)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('returns 409 for a duplicate genre name', async () => {
    create.mockRejectedValue(Object.assign(new Error(), { code: 'P2002' }));

    await expect(service.create({ name: 'Fiction' })).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('returns 409 when a referenced genre cannot be deleted', async () => {
    findUnique.mockResolvedValue({ id: 1 });
    deleteGenre.mockRejectedValue(Object.assign(new Error(), { code: 'P2003' }));

    await expect(service.remove(1)).rejects.toBeInstanceOf(ConflictException);
  });
});
