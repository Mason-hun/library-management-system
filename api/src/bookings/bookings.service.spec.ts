import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Prisma } from '../generated/prisma/client.js';
import { BookingStatus } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { BookingsService } from './bookings.service.js';
import { CreateBookingDto } from './dto/create-booking.dto.js';

const transaction = {
  space: { findUnique: vi.fn() },
  booking: { findFirst: vi.fn(), create: vi.fn() },
};

const prismaMock = {
  space: { findMany: vi.fn() },
  booking: { findMany: vi.fn() },
  $transaction: vi.fn(
    async (
      callback: (client: typeof transaction) => Promise<unknown>,
      _options?: { isolationLevel: string },
    ) => callback(transaction),
  ),
};

const validDto = {
  spaceId: 1,
  date: '2026-12-10',
  startTime: '09:00',
  endTime: '11:00',
} satisfies CreateBookingDto;

describe('BookingsService', () => {
  let service: BookingsService;

  beforeEach(() => {
    transaction.space.findUnique.mockReset().mockResolvedValue({
      id: 1,
      isAvailable: true,
    });
    transaction.booking.findFirst.mockReset().mockResolvedValue(null);
    transaction.booking.create
      .mockReset()
      .mockImplementation(async ({ data }) => ({ id: 10, ...data }));
    prismaMock.space.findMany.mockReset().mockResolvedValue([]);
    prismaMock.booking.findMany.mockReset().mockResolvedValue([]);
    prismaMock.$transaction
      .mockReset()
      .mockImplementation(async (callback) => callback(transaction));
    service = new BookingsService(prismaMock as unknown as PrismaService);
  });

  it('creates a confirmed booking with the patron identity and EAT-converted times', async () => {
    const now = new Date('2026-12-04T06:00:00.000Z');
    vi.useFakeTimers({ now, toFake: ['Date'] });
    try {
      await expect(service.createForPatron(23, validDto)).resolves.toEqual({
        id: 10,
        userId: 23,
        spaceId: 1,
        date: new Date('2026-12-09T21:00:00.000Z'),
        startTime: new Date('2026-12-10T06:00:00.000Z'),
        endTime: new Date('2026-12-10T08:00:00.000Z'),
        status: BookingStatus.CONFIRMED,
      });
    } finally {
      vi.useRealTimers();
    }

    expect(transaction.booking.create).toHaveBeenCalledWith({
      data: {
        userId: 23,
        spaceId: 1,
        date: new Date('2026-12-09T21:00:00.000Z'),
        startTime: new Date('2026-12-10T06:00:00.000Z'),
        endTime: new Date('2026-12-10T08:00:00.000Z'),
        status: BookingStatus.CONFIRMED,
      },
    });
    expect(prismaMock.$transaction).toHaveBeenCalledWith(expect.any(Function), {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    });
  });

  it.each([
    ['non-positive space ID', { ...validDto, spaceId: 0 }],
    ['non-integer space ID', { ...validDto, spaceId: 1.5 }],
    ['invalid date format', { ...validDto, date: '2026-2-10' }],
    ['invalid calendar date', { ...validDto, date: '2026-02-30' }],
    ['invalid start time', { ...validDto, startTime: '24:00' }],
    ['invalid end time', { ...validDto, endTime: '09:60' }],
  ])('rejects %s', async (_label, dto) => {
    await expect(
      service.createForPatron(23, dto as CreateBookingDto),
    ).rejects.toThrow(BadRequestException);
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it.each([
    ['before', '09:00', '08:00'],
    ['equal to', '09:00', '09:00'],
  ])('rejects an end time %s the start time', async (_label, start, end) => {
    await expect(
      service.createForPatron(23, {
        ...validDto,
        startTime: start,
        endTime: end,
      }),
    ).rejects.toThrow(BadRequestException);
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it('rejects past booking dates and past start times in EAT', async () => {
    vi.useFakeTimers({
      now: new Date('2026-12-04T06:00:00.000Z'),
      toFake: ['Date'],
    });
    try {
      await expect(
        service.createForPatron(23, {
          ...validDto,
          date: '2026-12-03',
        }),
      ).rejects.toThrow(BadRequestException);
      await expect(
        service.createForPatron(23, {
          ...validDto,
          date: '2026-12-04',
          startTime: '08:59',
          endTime: '10:00',
        }),
      ).rejects.toThrow(BadRequestException);
    } finally {
      vi.useRealTimers();
    }
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it('rejects a nonexistent space', async () => {
    transaction.space.findUnique.mockResolvedValue(null);

    await expect(service.createForPatron(23, validDto)).rejects.toThrow(
      NotFoundException,
    );
    expect(transaction.booking.create).not.toHaveBeenCalled();
  });

  it('rejects an unavailable space', async () => {
    transaction.space.findUnique.mockResolvedValue({
      id: 1,
      isAvailable: false,
    });

    await expect(service.createForPatron(23, validDto)).rejects.toThrow(
      BadRequestException,
    );
    expect(transaction.booking.findFirst).not.toHaveBeenCalled();
    expect(transaction.booking.create).not.toHaveBeenCalled();
  });

  it('rejects overlapping confirmed bookings using the strict overlap bounds', async () => {
    transaction.booking.findFirst.mockResolvedValue({ id: 9 });
    vi.useFakeTimers({
      now: new Date('2026-12-04T06:00:00.000Z'),
      toFake: ['Date'],
    });
    try {
      await expect(service.createForPatron(23, validDto)).rejects.toThrow(
        ConflictException,
      );
    } finally {
      vi.useRealTimers();
    }

    expect(transaction.booking.findFirst).toHaveBeenCalledWith({
      where: {
        spaceId: 1,
        date: new Date('2026-12-09T21:00:00.000Z'),
        status: BookingStatus.CONFIRMED,
        startTime: { lt: new Date('2026-12-10T08:00:00.000Z') },
        endTime: { gt: new Date('2026-12-10T06:00:00.000Z') },
      },
      select: { id: true },
    });
  });

  it.each([BookingStatus.CANCELLED, BookingStatus.COMPLETED])(
    'allows a booking when existing %s bookings are excluded',
    async () => {
      vi.useFakeTimers({
        now: new Date('2026-12-04T06:00:00.000Z'),
        toFake: ['Date'],
      });
      try {
        await expect(
          service.createForPatron(23, validDto),
        ).resolves.toMatchObject({ status: BookingStatus.CONFIRMED });
      } finally {
        vi.useRealTimers();
      }

      expect(transaction.booking.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: BookingStatus.CONFIRMED,
          }),
        }),
      );
    },
  );

  it('allows adjacent bookings', async () => {
    vi.useFakeTimers({
      now: new Date('2026-12-04T06:00:00.000Z'),
      toFake: ['Date'],
    });
    try {
      await expect(
        service.createForPatron(23, {
          ...validDto,
          startTime: '11:00',
          endTime: '13:00',
        }),
      ).resolves.toMatchObject({ status: BookingStatus.CONFIRMED });
    } finally {
      vi.useRealTimers();
    }

    expect(transaction.booking.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          startTime: { lt: new Date('2026-12-10T10:00:00.000Z') },
          endTime: { gt: new Date('2026-12-10T08:00:00.000Z') },
        }),
      }),
    );
  });

  it('maps serializable transaction conflicts to HTTP conflicts', async () => {
    prismaMock.$transaction.mockRejectedValue({ code: 'P2034' });

    await expect(service.createForPatron(23, validDto)).rejects.toThrow(
      ConflictException,
    );
  });

  it('lists only available spaces with discovery fields', async () => {
    await service.findAvailableSpaces();

    expect(prismaMock.space.findMany).toHaveBeenCalledWith({
      where: { isAvailable: true },
      select: {
        id: true,
        name: true,
        location: true,
        capacity: true,
        description: true,
      },
      orderBy: { id: 'asc' },
    });
  });

  it('lists newest bookings with related user fields excluding passwords', async () => {
    await service.findAllForAdmin();

    expect(prismaMock.booking.findMany).toHaveBeenCalledWith({
      select: {
        id: true,
        userId: true,
        spaceId: true,
        date: true,
        startTime: true,
        endTime: true,
        status: true,
        createdAt: true,
        user: { select: { id: true, name: true, email: true } },
        space: {
          select: {
            id: true,
            name: true,
            location: true,
            capacity: true,
            description: true,
            isAvailable: true,
          },
        },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
  });
});
