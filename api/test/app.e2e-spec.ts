import 'reflect-metadata';
import { randomBytes } from 'node:crypto';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import bcrypt from 'bcrypt';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { JwtService } from '@nestjs/jwt';
import { Role } from '../src/generated/prisma/enums.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

describe('Week 2 API (e2e)', () => {
  let app: INestApplication<App>;
  let jwtService: JwtService;
  let librarianPasswordHash: string;

  const genre = { id: 1, name: 'Fiction', description: 'Stories' };
  const book = {
    id: 1,
    title: 'The Example Book',
    author: 'A. Writer',
    isbn: '9780000000001',
    publishedYear: 2024,
    genreId: 1,
    totalCopies: 5,
    genre,
  };
  const librarian = {
    id: 2,
    name: 'Library Admin',
    email: 'librarian@example.com',
    password: '',
    role: Role.LIBRARIAN,
  };

  const prismaMock = {
    book: {
      count: vi.fn().mockResolvedValue(1),
      findMany: vi.fn().mockResolvedValue([book]),
      findUnique: vi.fn().mockResolvedValue(book),
      create: vi.fn().mockResolvedValue(book),
      update: vi.fn().mockResolvedValue(book),
      delete: vi.fn().mockResolvedValue(book),
    },
    genre: {
      findMany: vi.fn().mockResolvedValue([genre]),
      findUnique: vi.fn().mockResolvedValue(genre),
      create: vi.fn().mockResolvedValue(genre),
      update: vi.fn().mockResolvedValue(genre),
      delete: vi.fn().mockResolvedValue(genre),
    },
    user: {
      create: vi.fn().mockImplementation(({ data }) => ({
        id: 3,
        name: data.name,
        email: data.email,
        role: Role.PATRON,
      })),
      findUnique: vi.fn().mockImplementation(({ where }) =>
        where.email === librarian.email ? librarian : null,
      ),
    },
  };

  beforeAll(async () => {
    process.env.JWT_SECRET ??= randomBytes(32).toString('hex');
    librarianPasswordHash = await bcrypt.hash('local-test-password', 4);
    librarian.password = librarianPasswordHash;

    const { AppModule } = await import('../src/app.module.js');
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prismaMock)
      .compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
    jwtService = moduleFixture.get(JwtService);
  });

  afterAll(async () => {
    await app.close();
  });

  it('serves the existing system routes and book read/filter routes', async () => {
    await request(app.getHttpServer()).get('/').expect(200, 'Hello World!');
    await request(app.getHttpServer())
      .get('/db-check')
      .expect(200, { connected: true, bookCount: 1 });
    await request(app.getHttpServer()).get('/books').expect(200, [book]);
    await request(app.getHttpServer())
      .get('/books/1')
      .expect(200, book);

    await request(app.getHttpServer())
      .get('/books?genreId=1&search=example&page=2&limit=3')
      .expect(200, [book]);
    expect(prismaMock.book.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: {
          genreId: 1,
          OR: [
            { title: { contains: 'example', mode: 'insensitive' } },
            { author: { contains: 'example', mode: 'insensitive' } },
          ],
        },
        skip: 3,
        take: 3,
      }),
    );
    await request(app.getHttpServer()).get('/books?page=-1').expect(400);
  });

  it('protects Book writes and permits librarian operations', async () => {
    const createBook = {
      title: 'The Example Book',
      author: 'A. Writer',
      isbn: '9780000000001',
      publishedYear: 2024,
      totalCopies: 5,
      genreId: 1,
    };

    await request(app.getHttpServer())
      .post('/books')
      .send(createBook)
      .expect(401);

    const patronToken = await jwtService.signAsync({
      sub: 4,
      email: 'patron@example.com',
      role: Role.PATRON,
    });
    await request(app.getHttpServer())
      .post('/books')
      .set('Authorization', `Bearer ${patronToken}`)
      .send(createBook)
      .expect(403);

    const login = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: librarian.email, password: 'local-test-password' })
      .expect(201);
    expect(login.body.user).not.toHaveProperty('password');
    expect(login.body.accessToken).toEqual(expect.any(String));

    const auth = { Authorization: `Bearer ${login.body.accessToken}` };
    await request(app.getHttpServer())
      .post('/books')
      .set(auth)
      .send(createBook)
      .expect(201);
    await request(app.getHttpServer())
      .patch('/books/1')
      .set(auth)
      .send({ title: 'Updated Example Book' })
      .expect(200);
    await request(app.getHttpServer())
      .delete('/books/1')
      .set(auth)
      .expect(200);
  });

  it('serves Genre CRUD and Authentication routes', async () => {
    await request(app.getHttpServer()).get('/genres').expect(200, [genre]);
    await request(app.getHttpServer()).get('/genres/1').expect(200, genre);
    await request(app.getHttpServer())
      .post('/genres')
      .send({ name: 'New Genre', description: 'Example' })
      .expect(201);
    await request(app.getHttpServer())
      .patch('/genres/1')
      .send({ name: 'Updated Genre' })
      .expect(200);
    await request(app.getHttpServer()).delete('/genres/1').expect(200);

    const registration = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        name: 'Example Patron',
        email: 'patron@example.com',
        password: 'local-test-password',
      })
      .expect(201);
    expect(registration.body.user).not.toHaveProperty('password');
    expect(prismaMock.user.create.mock.calls[0][0].select).not.toHaveProperty(
      'password',
    );
  });
});
