import 'reflect-metadata';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../prisma/prisma.service.js';
import { FindBooksQueryDto } from './dto/find-books-query.dto.js';
import { BooksService } from './books.service.js';

describe('BooksService.findAll', () => {
  const findMany = vi.fn();
  let service: BooksService;

  beforeEach(() => {
    findMany.mockReset();
    service = new BooksService({
      book: { findMany },
    } as unknown as PrismaService);
  });

  it('filters by genre and title or author, and applies pagination', async () => {
    findMany.mockResolvedValue([]);
    const query = Object.assign(new FindBooksQueryDto(), {
      genreId: 3,
      search: 'sagan',
      page: 2,
      limit: 5,
    });

    await expect(service.findAll(query)).resolves.toEqual([]);
    expect(findMany).toHaveBeenCalledWith({
      where: {
        genreId: 3,
        OR: [
          { title: { contains: 'sagan', mode: 'insensitive' } },
          { author: { contains: 'sagan', mode: 'insensitive' } },
        ],
      },
      skip: 5,
      take: 5,
      include: { genre: true },
    });
  });

  it('returns an empty result unchanged when no books match', async () => {
    findMany.mockResolvedValue([]);
    const query = new FindBooksQueryDto();

    await expect(service.findAll(query)).resolves.toEqual([]);
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ skip: 0, take: 10 }),
    );
  });
});
