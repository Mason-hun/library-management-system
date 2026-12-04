import 'reflect-metadata';
import { randomBytes } from 'node:crypto';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BookingStatus, Role } from '../src/generated/prisma/enums.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('Bookings API (e2e)', () => {
  let app: INestApplication<App>;
  let jwtService: JwtService;

  const transactionClient = {
    space: { findUnique: vi.fn() },
    booking: { findFirst: vi.fn(), create: vi.fn() },
  };

  const prismaMock = {
    space: { findMany: vi.fn() },
    booking: { findMany: vi.fn() },
    $transaction: vi.fn(
      async (
        callback: (client: typeof transactionClient) => Promise<unknown>,
      ) => callback(transactionClient),
    ),
  };

  beforeEach(() => {
    transactionClient.space.findUnique.mockReset().mockResolvedValue({
      id: 1,
      isAvailable: true,
    });
    transactionClient.booking.findFirst.mockReset().mockResolvedValue(null);
    transactionClient.booking.create
      .mockReset()
      .mockImplementation(async ({ data }) => ({ id: 17, ...data }));
    prismaMock.space.findMany.mockReset().mockResolvedValue([
      {
        id: 1,
        name: 'Quiet Study Room',
        location: 'Level 1',
        capacity: 4,
        description: 'Quiet individual study',
      },
    ]);
    prismaMock.booking.findMany.mockReset().mockResolvedValue([
      {
        id: 17,
        userId: 23,
        spaceId: 1,
        date: new Date('2026-12-09T21:00:00.000Z'),
        startTime: new Date('2026-12-10T06:00:00.000Z'),
        endTime: new Date('2026-12-10T08:00:00.000Z'),
        status: BookingStatus.CONFIRMED,
        createdAt: new Date('2026-12-04T06:00:00.000Z'),
        user: {
          id: 23,
          name: 'Patron',
          email: 'patron@example.com',
        },
        space: {
          id: 1,
          name: 'Quiet Study Room',
          location: 'Level 1',
          capacity: 4,
          description: 'Quiet individual study',
          isAvailable: true,
        },
      },
    ]);
    prismaMock.$transaction.mockClear();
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

  it('requires patron authentication and derives booking user ID from the token', async () => {
    const payload = {
      spaceId: 1,
      date: '2099-12-10',
      startTime: '09:00',
      endTime: '11:00',
    };

    await request(app.getHttpServer())
      .post('/bookings')
      .send(payload)
      .expect(401);

    const librarianToken = await tokenFor(Role.LIBRARIAN, 4);
    await request(app.getHttpServer())
      .post('/bookings')
      .set('Authorization', `Bearer ${librarianToken}`)
      .send(payload)
      .expect(403);

    const patronToken = await tokenFor(Role.PATRON, 23);
    await request(app.getHttpServer())
      .post('/bookings')
      .set('Authorization', `Bearer ${patronToken}`)
      .send({ ...payload, userId: 999, status: BookingStatus.CANCELLED })
      .expect(201);

    expect(transactionClient.booking.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: 23,
        spaceId: 1,
        status: BookingStatus.CONFIRMED,
      }),
    });
  });

  it('protects the administrative list and returns no password fields', async () => {
    await request(app.getHttpServer()).get('/admin/bookings').expect(401);

    const patronToken = await tokenFor(Role.PATRON, 23);
    await request(app.getHttpServer())
      .get('/admin/bookings')
      .set('Authorization', `Bearer ${patronToken}`)
      .expect(403);

    const librarianToken = await tokenFor(Role.LIBRARIAN, 4);
    const response = await request(app.getHttpServer())
      .get('/admin/bookings')
      .set('Authorization', `Bearer ${librarianToken}`)
      .expect(200);

    expect(response.body[0].user).toEqual({
      id: 23,
      name: 'Patron',
      email: 'patron@example.com',
    });
    expect(JSON.stringify(response.body)).not.toContain('password');
    expect(prismaMock.booking.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        select: expect.objectContaining({
          user: { select: { id: true, name: true, email: true } },
        }),
      }),
    );
  });

  it('returns available spaces for discovery', async () => {
    const response = await request(app.getHttpServer())
      .get('/spaces')
      .expect(200);

    expect(response.body).toEqual([
      {
        id: 1,
        name: 'Quiet Study Room',
        location: 'Level 1',
        capacity: 4,
        description: 'Quiet individual study',
      },
    ]);
    expect(prismaMock.space.findMany).toHaveBeenCalledOnce();
  });
});
