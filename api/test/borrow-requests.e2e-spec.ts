import 'reflect-metadata';
import { randomBytes } from 'node:crypto';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BorrowStatus, Role } from '../src/generated/prisma/enums.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('Borrow Requests API (e2e)', () => {
  let app: INestApplication<App>;
  let jwtService: JwtService;

  const books = [
    { id: 1, title: 'Book One', author: 'Author One' },
    { id: 2, title: 'Book Two', author: 'Author Two' },
  ];

  const transactionClient = {
    book: { findMany: vi.fn() },
    borrowRequest: {
      create: vi.fn(),
      findUnique: vi.fn(),
      updateMany: vi.fn(),
    },
  };

  const prismaMock = {
    borrowRequest: { findMany: vi.fn() },
    $transaction: vi.fn(
      async (
        callback: (client: typeof transactionClient) => Promise<unknown>,
      ) => callback(transactionClient),
    ),
  };

  const resetPrismaMocks = () => {
    transactionClient.book.findMany.mockReset().mockResolvedValue(books);
    transactionClient.borrowRequest.create
      .mockReset()
      .mockImplementation(async ({ data }) => ({
        id: 100 + transactionClient.borrowRequest.create.mock.calls.length,
        requestDate: new Date('2026-01-01T00:00:00.000Z'),
        dueDate: null,
        returnDate: null,
        fineAmount: 0,
        ...data,
      }));
    transactionClient.borrowRequest.findUnique.mockReset();
    transactionClient.borrowRequest.updateMany
      .mockReset()
      .mockResolvedValue({ count: 1 });
    prismaMock.borrowRequest.findMany.mockReset().mockResolvedValue([]);
    prismaMock.$transaction.mockClear();
  };

  beforeEach(() => {
    resetPrismaMocks();
  });

  beforeAll(async () => {
    process.env.JWT_SECRET ??= randomBytes(32).toString('hex');
    const { AppModule } = await import('../src/app.module.js');
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prismaMock)
      .compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true }),
    );
    await app.init();
    jwtService = moduleFixture.get(JwtService);
  });

  afterAll(async () => {
    await app.close();
  });

  const tokenFor = (role: Role, userId: number) =>
    jwtService.signAsync({
      sub: userId,
      email: `${role.toLowerCase()}@example.com`,
      role,
    });

  it('requires patron authentication and derives the patron identity from the JWT', async () => {
    await request(app.getHttpServer())
      .post('/borrow-requests')
      .send({ bookIds: [1] })
      .expect(401);

    const librarianToken = await tokenFor(Role.LIBRARIAN, 4);
    await request(app.getHttpServer())
      .post('/borrow-requests')
      .set('Authorization', `Bearer ${librarianToken}`)
      .send({ bookIds: [1] })
      .expect(403);

    const patronToken = await tokenFor(Role.PATRON, 23);
    const response = await request(app.getHttpServer())
      .post('/borrow-requests')
      .set('Authorization', `Bearer ${patronToken}`)
      .send({
        bookIds: [1, 2],
        userId: 999,
        status: BorrowStatus.APPROVED,
        fineAmount: 999,
        bookTitle: 'Untrusted title',
        bookAuthor: 'Untrusted author',
      })
      .expect(201);

    expect(response.body).toHaveLength(2);
    expect(transactionClient.borrowRequest.create).toHaveBeenNthCalledWith(1, {
      data: {
        userId: 23,
        bookId: 1,
        bookTitle: 'Book One',
        bookAuthor: 'Author One',
        status: BorrowStatus.REQUESTED,
      },
    });
  });

  it('rejects malformed, duplicate, and nonexistent book IDs', async () => {
    const patronToken = await tokenFor(Role.PATRON, 23);
    const auth = { Authorization: `Bearer ${patronToken}` };

    await request(app.getHttpServer())
      .post('/borrow-requests')
      .set(auth)
      .send({ bookIds: [] })
      .expect(400);
    await request(app.getHttpServer())
      .post('/borrow-requests')
      .set(auth)
      .send({ bookIds: [1, 1] })
      .expect(400);
    await request(app.getHttpServer())
      .post('/borrow-requests')
      .set(auth)
      .send({ bookIds: [0] })
      .expect(400);
    await request(app.getHttpServer())
      .post('/borrow-requests')
      .set(auth)
      .send({ bookIds: ['1'] })
      .expect(400);

    transactionClient.book.findMany.mockResolvedValue([books[0]]);
    await request(app.getHttpServer())
      .post('/borrow-requests')
      .set(auth)
      .send({ bookIds: [1, 2] })
      .expect(404);
    expect(transactionClient.borrowRequest.create).not.toHaveBeenCalled();
  });

  it('protects administration routes and lists user and book information for librarians', async () => {
    const record = {
      id: 17,
      userId: 23,
      bookId: 1,
      bookTitle: 'Book One',
      bookAuthor: 'Author One',
      status: BorrowStatus.REQUESTED,
      requestDate: new Date('2026-01-01T00:00:00.000Z'),
      dueDate: null,
      returnDate: null,
      fineAmount: 0,
      user: { id: 23, name: 'Patron', email: 'patron@example.com' },
      book: books[0],
    };
    prismaMock.borrowRequest.findMany.mockResolvedValue([record]);

    await request(app.getHttpServer())
      .get('/admin/borrow-requests')
      .expect(401);

    const patronToken = await tokenFor(Role.PATRON, 23);
    await request(app.getHttpServer())
      .get('/admin/borrow-requests')
      .set('Authorization', `Bearer ${patronToken}`)
      .expect(403);

    const librarianToken = await tokenFor(Role.LIBRARIAN, 4);
    const response = await request(app.getHttpServer())
      .get('/admin/borrow-requests')
      .set('Authorization', `Bearer ${librarianToken}`)
      .expect(200);
    expect(response.body).toEqual([
      { ...record, requestDate: record.requestDate.toISOString() },
    ]);

    expect(prismaMock.borrowRequest.findMany).toHaveBeenCalledWith({
      include: {
        user: { select: { id: true, name: true, email: true, role: true } },
        book: { select: { id: true, title: true, author: true } },
      },
      orderBy: [{ requestDate: 'desc' }, { id: 'desc' }],
    });
  });

  it('allows librarian updates, validates transitions, and rejects returns without a due date', async () => {
    const patronToken = await tokenFor(Role.PATRON, 23);
    await request(app.getHttpServer())
      .patch('/admin/borrow-requests/17')
      .set('Authorization', `Bearer ${patronToken}`)
      .send({ status: BorrowStatus.CANCELLED })
      .expect(403);

    const librarianToken = await tokenFor(Role.LIBRARIAN, 4);
    const auth = { Authorization: `Bearer ${librarianToken}` };
    const requested = {
      id: 17,
      status: BorrowStatus.REQUESTED,
      dueDate: null,
    };
    transactionClient.borrowRequest.findUnique.mockResolvedValue(requested);
    await request(app.getHttpServer())
      .patch('/admin/borrow-requests/17')
      .set(auth)
      .send({ status: BorrowStatus.RETURNED })
      .expect(400);
    expect(transactionClient.borrowRequest.updateMany).not.toHaveBeenCalled();

    transactionClient.borrowRequest.findUnique.mockReset().mockResolvedValue({
      id: 17,
      status: BorrowStatus.BORROWED,
      dueDate: null,
    });
    await request(app.getHttpServer())
      .patch('/admin/borrow-requests/17')
      .set(auth)
      .send({ status: BorrowStatus.RETURNED })
      .expect(400);
    expect(transactionClient.borrowRequest.updateMany).not.toHaveBeenCalled();

    await request(app.getHttpServer())
      .patch('/admin/borrow-requests/not-an-id')
      .set(auth)
      .send({ status: BorrowStatus.RETURNED })
      .expect(400);
  });

  it('uses the supplied due date when marking a request borrowed', async () => {
    const librarianToken = await tokenFor(Role.LIBRARIAN, 4);
    const dueDate = '2026-01-10T12:00:00.000Z';
    transactionClient.borrowRequest.findUnique
      .mockResolvedValueOnce({
        id: 17,
        status: BorrowStatus.APPROVED,
        dueDate: null,
      })
      .mockResolvedValueOnce({
        id: 17,
        status: BorrowStatus.BORROWED,
        dueDate: new Date(dueDate),
      });

    await request(app.getHttpServer())
      .patch('/admin/borrow-requests/17')
      .set('Authorization', `Bearer ${librarianToken}`)
      .send({
        status: BorrowStatus.BORROWED,
        dueDate,
        fineAmount: 999,
      })
      .expect(200);

    expect(transactionClient.borrowRequest.updateMany).toHaveBeenCalledWith({
      where: { id: 17, status: BorrowStatus.APPROVED },
      data: { status: BorrowStatus.BORROWED, dueDate: new Date(dueDate) },
    });
  });
});
