import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { BorrowStatus } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { calculateFine } from './fine-calculator.js';
import { UpdateBorrowRequestDto } from './dto/update-borrow-request.dto.js';

const allowedTransitions: Record<BorrowStatus, readonly BorrowStatus[]> = {
  [BorrowStatus.REQUESTED]: [BorrowStatus.APPROVED, BorrowStatus.CANCELLED],
  [BorrowStatus.APPROVED]: [BorrowStatus.BORROWED, BorrowStatus.CANCELLED],
  [BorrowStatus.BORROWED]: [BorrowStatus.RETURNED, BorrowStatus.OVERDUE],
  [BorrowStatus.RETURNED]: [],
  [BorrowStatus.OVERDUE]: [BorrowStatus.RETURNED],
  [BorrowStatus.CANCELLED]: [],
};

@Injectable()
export class BorrowRequestsService {
  constructor(private readonly prisma: PrismaService) {}

  async createForPatron(userId: number, bookIds: number[]) {
    if (
      !Number.isInteger(userId) ||
      userId < 1 ||
      !Array.isArray(bookIds) ||
      bookIds.length === 0 ||
      bookIds.some((id) => !Number.isInteger(id) || id < 1) ||
      new Set(bookIds).size !== bookIds.length
    ) {
      throw new BadRequestException('Provide unique positive integer book IDs');
    }

    return this.prisma.$transaction(async (transaction) => {
      const books = await transaction.book.findMany({
        where: { id: { in: bookIds } },
        select: { id: true, title: true, author: true },
      });
      const booksById = new Map(books.map((book) => [book.id, book]));
      const missingBookIds = bookIds.filter((id) => !booksById.has(id));

      if (missingBookIds.length > 0) {
        throw new NotFoundException(
          `Books not found: ${missingBookIds.join(', ')}`,
        );
      }

      const requests = [];
      for (const bookId of bookIds) {
        const book = booksById.get(bookId);
        if (!book) {
          throw new NotFoundException(`Book with ID ${bookId} not found`);
        }

        requests.push(
          await transaction.borrowRequest.create({
            data: {
              userId,
              bookId,
              bookTitle: book.title,
              bookAuthor: book.author,
              status: BorrowStatus.REQUESTED,
            },
          }),
        );
      }

      return requests;
    });
  }

  findAllForAdmin() {
    return this.prisma.borrowRequest.findMany({
      include: {
        user: { select: { id: true, name: true, email: true, role: true } },
        book: { select: { id: true, title: true, author: true } },
      },
      orderBy: [{ requestDate: 'desc' }, { id: 'desc' }],
    });
  }

  async updateStatus(id: number, dto: UpdateBorrowRequestDto) {
    if (!Number.isInteger(id) || id < 1) {
      throw new BadRequestException('Request ID must be a positive integer');
    }

    if (dto.dueDate === null) {
      throw new BadRequestException('dueDate must be a valid date');
    }

    if (
      dto.dueDate !== undefined &&
      (!(dto.dueDate instanceof Date) ||
        !Number.isFinite(dto.dueDate.getTime()))
    ) {
      throw new BadRequestException('dueDate must be a valid date');
    }

    if (dto.dueDate !== undefined && dto.status !== BorrowStatus.BORROWED) {
      throw new BadRequestException(
        'dueDate can only be supplied when marking a request BORROWED',
      );
    }

    return this.prisma.$transaction(async (transaction) => {
      const existing = await transaction.borrowRequest.findUnique({
        where: { id },
      });

      if (!existing) {
        throw new NotFoundException(`Borrow request with ID ${id} not found`);
      }

      if (!allowedTransitions[existing.status].includes(dto.status)) {
        throw new BadRequestException(
          `Cannot change borrow request from ${existing.status} to ${dto.status}`,
        );
      }

      if (
        dto.status === BorrowStatus.BORROWED &&
        dto.dueDate === undefined &&
        (!(existing.dueDate instanceof Date) ||
          !Number.isFinite(existing.dueDate.getTime()))
      ) {
        throw new BadRequestException(
          'A valid dueDate is required when borrowing this book',
        );
      }

      const data: {
        status: BorrowStatus;
        dueDate?: Date;
        returnDate?: Date;
        fineAmount?: Prisma.Decimal;
      } = { status: dto.status };

      if (dto.dueDate !== undefined) {
        data.dueDate = dto.dueDate;
      }

      if (dto.status === BorrowStatus.RETURNED) {
        if (
          !(existing.dueDate instanceof Date) ||
          !Number.isFinite(existing.dueDate.getTime())
        ) {
          throw new BadRequestException(
            'A valid dueDate is required before returning this book',
          );
        }

        const returnDate = new Date();
        data.returnDate = returnDate;
        data.fineAmount = new Prisma.Decimal(
          calculateFine(existing.dueDate, returnDate),
        );
      }

      const updateResult = await transaction.borrowRequest.updateMany({
        where: { id, status: existing.status },
        data,
      });

      if (updateResult.count !== 1) {
        throw new ConflictException(
          'Borrow request status changed; reload and try again',
        );
      }

      const updated = await transaction.borrowRequest.findUnique({
        where: { id },
      });

      if (!updated) {
        throw new NotFoundException(`Borrow request with ID ${id} not found`);
      }

      return updated;
    });
  }
}
