import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { BookingStatus } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateBookingDto } from './dto/create-booking.dto.js';

const eastAfricaOffsetMilliseconds = 3 * 60 * 60 * 1000;

function parseEastAfricaDate(date: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new BadRequestException('date must use YYYY-MM-DD format');
  }

  const [year, month, day] = date.split('-').map(Number);
  if (year === undefined || month === undefined || day === undefined) {
    throw new BadRequestException('date must be a valid calendar date');
  }

  const calendarDate = new Date(0);
  calendarDate.setUTCHours(0, 0, 0, 0);
  calendarDate.setUTCFullYear(year, month - 1, day);

  if (
    year < 1 ||
    calendarDate.getUTCFullYear() !== year ||
    calendarDate.getUTCMonth() !== month - 1 ||
    calendarDate.getUTCDate() !== day
  ) {
    throw new BadRequestException('date must be a valid calendar date');
  }

  return new Date(calendarDate.getTime() - eastAfricaOffsetMilliseconds);
}

function parseTime(time: string): number {
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) {
    throw new BadRequestException('time must use 24-hour HH:mm format');
  }

  const [hours, minutes] = time.split(':').map(Number);
  if (hours === undefined || minutes === undefined) {
    throw new BadRequestException('time must use 24-hour HH:mm format');
  }

  return (hours * 60 + minutes) * 60 * 1000;
}

function isSerializationConflict(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === 'P2034'
  );
}

@Injectable()
export class BookingsService {
  constructor(private readonly prisma: PrismaService) {}

  async createForPatron(userId: number, dto: CreateBookingDto) {
    if (!Number.isInteger(userId) || userId < 1) {
      throw new BadRequestException('User ID must be a positive integer');
    }

    if (!Number.isInteger(dto.spaceId) || dto.spaceId < 1) {
      throw new BadRequestException('spaceId must be a positive integer');
    }

    const date = parseEastAfricaDate(dto.date);
    const startOffset = parseTime(dto.startTime);
    const endOffset = parseTime(dto.endTime);

    if (endOffset <= startOffset) {
      throw new BadRequestException('endTime must be later than startTime');
    }

    const startTime = new Date(date.getTime() + startOffset);
    const endTime = new Date(date.getTime() + endOffset);
    const now = Date.now();
    const todayInEastAfrica = new Date(now + eastAfricaOffsetMilliseconds)
      .toISOString()
      .slice(0, 10);

    if (dto.date < todayInEastAfrica || startTime.getTime() <= now) {
      throw new BadRequestException(
        'Booking date and start time must be in the future',
      );
    }

    try {
      return await this.prisma.$transaction(
        async (transaction) => {
          const space = await transaction.space.findUnique({
            where: { id: dto.spaceId },
            select: { id: true, isAvailable: true },
          });

          if (!space) {
            throw new NotFoundException(
              `Space with ID ${dto.spaceId} not found`,
            );
          }

          if (!space.isAvailable) {
            throw new BadRequestException('Space is not available');
          }

          const overlappingBooking = await transaction.booking.findFirst({
            where: {
              spaceId: dto.spaceId,
              date,
              status: BookingStatus.CONFIRMED,
              startTime: { lt: endTime },
              endTime: { gt: startTime },
            },
            select: { id: true },
          });

          if (overlappingBooking) {
            throw new ConflictException(
              'The space is already booked for part of this time',
            );
          }

          return transaction.booking.create({
            data: {
              userId,
              spaceId: dto.spaceId,
              date,
              startTime,
              endTime,
              status: BookingStatus.CONFIRMED,
            },
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      if (isSerializationConflict(error)) {
        throw new ConflictException(
          'A concurrent booking changed availability; try another time',
        );
      }

      throw error;
    }
  }

  findAllForAdmin() {
    return this.prisma.booking.findMany({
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
  }

  findAvailableSpaces() {
    return this.prisma.space.findMany({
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
  }
}
