import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Prisma } from '../generated/prisma/client.js';
import { BorrowStatus } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { BorrowRequestsService } from './borrow-requests.service.js';

const books = [
  { id: 1, title: 'Book One', author: 'Author One' },
  { id: 2, title: 'Book Two', author: 'Author Two' },
];

const transaction = {
  book: { findMany: vi.fn() },
  borrowRequest: {
    create: vi.fn(),
    findUnique: vi.fn(),
    updateMany: vi.fn(),
  },
};

const runTransaction = vi.fn(
  async (callback: (client: typeof transaction) => Promise<unknown>) =>
    callback(transaction),
);

const prismaMock = {
  borrowRequest: { findMany: vi.fn() },
  $transaction: runTransaction,
};

describe('BorrowRequestsService', () => {
  let service: BorrowRequestsService;

  beforeEach(() => {
    transaction.book.findMany.mockReset().mockResolvedValue(books);
    transaction.borrowRequest.create
      .mockReset()
      .mockImplementation(async ({ data }) => ({ id: 1, ...data }));
    transaction.borrowRequest.findUnique.mockReset();
    transaction.borrowRequest.updateMany
      .mockReset()
      .mockResolvedValue({ count: 1 });
    prismaMock.borrowRequest.findMany.mockReset();
    runTransaction
      .mockClear()
      .mockImplementation(async (callback) => callback(transaction));
    service = new BorrowRequestsService(prismaMock as unknown as PrismaService);
  });

  it('creates one requested record per book using trusted book details and patron ID', async () => {
    await expect(service.createForPatron(23, [2, 1])).resolves.toEqual([
      {
        id: 1,
        userId: 23,
        bookId: 2,
        bookTitle: 'Book Two',
        bookAuthor: 'Author Two',
        status: BorrowStatus.REQUESTED,
      },
      {
        id: 1,
        userId: 23,
        bookId: 1,
        bookTitle: 'Book One',
        bookAuthor: 'Author One',
        status: BorrowStatus.REQUESTED,
      },
    ]);

    expect(runTransaction).toHaveBeenCalledOnce();
    expect(transaction.book.findMany).toHaveBeenCalledWith({
      where: { id: { in: [2, 1] } },
      select: { id: true, title: true, author: true },
    });
    expect(transaction.borrowRequest.create).toHaveBeenNthCalledWith(1, {
      data: {
        userId: 23,
        bookId: 2,
        bookTitle: 'Book Two',
        bookAuthor: 'Author Two',
        status: BorrowStatus.REQUESTED,
      },
    });
  });

  it('rejects invalid and duplicate book IDs before opening a transaction', async () => {
    await expect(service.createForPatron(23, [])).rejects.toThrow(
      BadRequestException,
    );
    await expect(service.createForPatron(23, [1, 1])).rejects.toThrow(
      BadRequestException,
    );
    await expect(service.createForPatron(23, [0])).rejects.toThrow(
      BadRequestException,
    );
    expect(runTransaction).not.toHaveBeenCalled();
  });

  it('rejects nonexistent books before creating any requests', async () => {
    transaction.book.findMany.mockResolvedValue([books[0]]);

    await expect(service.createForPatron(23, [1, 2])).rejects.toThrow(
      NotFoundException,
    );
    expect(transaction.borrowRequest.create).not.toHaveBeenCalled();
  });

  it('runs every create in one transaction and propagates a failed write', async () => {
    transaction.borrowRequest.create
      .mockResolvedValueOnce({ id: 1 })
      .mockRejectedValueOnce(new Error('write failed'));

    await expect(service.createForPatron(23, [1, 2])).rejects.toThrow(
      'write failed',
    );
    expect(runTransaction).toHaveBeenCalledOnce();
    expect(transaction.borrowRequest.create).toHaveBeenCalledTimes(2);
  });

  it('rejects invalid status transitions', async () => {
    transaction.borrowRequest.findUnique.mockResolvedValue({
      id: 9,
      status: BorrowStatus.REQUESTED,
    });

    await expect(
      service.updateStatus(9, { status: BorrowStatus.RETURNED }),
    ).rejects.toThrow(BadRequestException);
    expect(transaction.borrowRequest.updateMany).not.toHaveBeenCalled();
  });

  it('requires a valid stored due date before returning a request', async () => {
    transaction.borrowRequest.findUnique.mockResolvedValue({
      id: 9,
      status: BorrowStatus.BORROWED,
      dueDate: null,
    });

    await expect(
      service.updateStatus(9, { status: BorrowStatus.RETURNED }),
    ).rejects.toThrow(BadRequestException);
    expect(transaction.borrowRequest.updateMany).not.toHaveBeenCalled();
  });

  it('rejects borrowing when neither a new nor stored due date is valid', async () => {
    transaction.borrowRequest.findUnique.mockResolvedValue({
      id: 9,
      status: BorrowStatus.APPROVED,
      dueDate: null,
    });

    await expect(
      service.updateStatus(9, { status: BorrowStatus.BORROWED }),
    ).rejects.toThrow(BadRequestException);
    expect(transaction.borrowRequest.updateMany).not.toHaveBeenCalled();
  });

  it('accepts borrowing with a valid supplied due date', async () => {
    const dueDate = new Date('2026-01-10T12:00:00.000Z');
    transaction.borrowRequest.findUnique
      .mockResolvedValueOnce({
        id: 9,
        status: BorrowStatus.APPROVED,
        dueDate: null,
      })
      .mockResolvedValueOnce({
        id: 9,
        status: BorrowStatus.BORROWED,
        dueDate,
      });

    await expect(
      service.updateStatus(9, {
        status: BorrowStatus.BORROWED,
        dueDate,
      }),
    ).resolves.toEqual({
      id: 9,
      status: BorrowStatus.BORROWED,
      dueDate,
    });
    expect(transaction.borrowRequest.updateMany).toHaveBeenCalledWith({
      where: { id: 9, status: BorrowStatus.APPROVED },
      data: { status: BorrowStatus.BORROWED, dueDate },
    });
  });

  it('rejects a stale update when the conditional update matches no request', async () => {
    transaction.borrowRequest.findUnique.mockResolvedValue({
      id: 9,
      status: BorrowStatus.APPROVED,
      dueDate: new Date('2026-01-10T12:00:00.000Z'),
    });
    transaction.borrowRequest.updateMany.mockResolvedValue({ count: 0 });

    await expect(
      service.updateStatus(9, { status: BorrowStatus.BORROWED }),
    ).rejects.toThrow(ConflictException);
    expect(transaction.borrowRequest.findUnique).toHaveBeenCalledOnce();
  });

  it('calculates the return fine from the stored due date and ignores client fine data', async () => {
    const dueDate = new Date('2026-01-01T12:00:00.000Z');
    const returnedAt = new Date('2026-01-04T12:00:00.000Z');
    transaction.borrowRequest.findUnique
      .mockResolvedValueOnce({
        id: 9,
        status: BorrowStatus.BORROWED,
        dueDate,
      })
      .mockResolvedValueOnce({
        id: 9,
        status: BorrowStatus.RETURNED,
        dueDate,
        returnDate: returnedAt,
        fineAmount: 30,
      });

    vi.useFakeTimers({ now: returnedAt, toFake: ['Date'] });
    try {
      await service.updateStatus(
        9,
        Object.assign({ status: BorrowStatus.RETURNED }, { fineAmount: 999 }),
      );
    } finally {
      vi.useRealTimers();
    }

    const updateData =
      transaction.borrowRequest.updateMany.mock.calls[0][0].data;
    expect(transaction.borrowRequest.updateMany).toHaveBeenCalledWith({
      where: { id: 9, status: BorrowStatus.BORROWED },
      data: expect.objectContaining({
        status: BorrowStatus.RETURNED,
        returnDate: returnedAt,
      }),
    });
    expect(updateData.fineAmount).toBeInstanceOf(Prisma.Decimal);
    expect(updateData.fineAmount.toString()).toBe('30');
  });
});
