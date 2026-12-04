import dotenv from 'dotenv';
import path from 'node:path';
import bcrypt from 'bcrypt';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';

// Load environment variables from api/.env or fallback to repository root .env
dotenv.config();
dotenv.config({ path: path.resolve(process.cwd(), '../.env') });

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL,
});

const prisma = new PrismaClient({ adapter });

const genres = [
  {
    name: 'Fiction',
    description: 'Imaginative stories, novels, and literary works.',
  },
  {
    name: 'Science',
    description:
      'Books exploring scientific knowledge, astronomy, and discovery.',
  },
  {
    name: 'Philosophy',
    description:
      'Works exploring fundamental questions about existence, ethics, and knowledge.',
  },
  {
    name: 'History',
    description:
      'Chronicles documenting world events, civilizations, and historical analyses.',
  },
];

const books = [
  {
    title: 'The Alchemist',
    author: 'Paulo Coelho',
    isbn: '9780061122415',
    publishedYear: 1988,
    totalCopies: 5,
    genre: 'Fiction',
  },
  {
    title: '1984',
    author: 'George Orwell',
    isbn: '9780451524935',
    publishedYear: 1949,
    totalCopies: 5,
    genre: 'Fiction',
  },
  {
    title: 'The Name of the Wind',
    author: 'Patrick Rothfuss',
    isbn: '9780756404741',
    publishedYear: 2007,
    totalCopies: 5,
    genre: 'Fiction',
  },
  {
    title: 'Dune',
    author: 'Frank Herbert',
    isbn: '9780441172719',
    publishedYear: 1965,
    totalCopies: 5,
    genre: 'Fiction',
  },
  {
    title: 'Siddhartha',
    author: 'Hermann Hesse',
    isbn: '9780553208849',
    publishedYear: 1922,
    totalCopies: 5,
    genre: 'Philosophy',
  },
  {
    title: 'Meditations',
    author: 'Marcus Aurelius',
    isbn: '9780812968255',
    publishedYear: 180,
    totalCopies: 5,
    genre: 'Philosophy',
  },
  {
    title: 'The Republic',
    author: 'Plato',
    isbn: '9780140449143',
    publishedYear: -375,
    totalCopies: 5,
    genre: 'Philosophy',
  },
  {
    title: 'The Kybalion',
    author: 'Three Initiates',
    isbn: '9781585420590',
    publishedYear: 1908,
    totalCopies: 5,
    genre: 'Philosophy',
  },
  {
    title: 'Beyond Good and Evil',
    author: 'Friedrich Nietzsche',
    isbn: '9780140449235',
    publishedYear: 1886,
    totalCopies: 5,
    genre: 'Philosophy',
  },
  {
    title: 'Cosmos',
    author: 'Carl Sagan',
    isbn: '9780345539434',
    publishedYear: 1980,
    totalCopies: 5,
    genre: 'Science',
  },
  {
    title: 'A Brief History of Time',
    author: 'Stephen Hawking',
    isbn: '9780553380163',
    publishedYear: 1988,
    totalCopies: 5,
    genre: 'Science',
  },
  {
    title: 'The Selfish Gene',
    author: 'Richard Dawkins',
    isbn: '9780198788607',
    publishedYear: 1976,
    totalCopies: 5,
    genre: 'Science',
  },
  {
    title: 'The Gene: An Intimate History',
    author: 'Siddhartha Mukherjee',
    isbn: '9781476733500',
    publishedYear: 2016,
    totalCopies: 5,
    genre: 'Science',
  },
  {
    title: 'Sapiens: A Brief History of Humankind',
    author: 'Yuval Noah Harari',
    isbn: '9780062316097',
    publishedYear: 2011,
    totalCopies: 5,
    genre: 'History',
  },
  {
    title: 'Guns, Germs, and Steel',
    author: 'Jared Diamond',
    isbn: '9780393317558',
    publishedYear: 1997,
    totalCopies: 5,
    genre: 'History',
  },
];

const spaces = [
  {
    name: 'Quiet Study Room',
    location: 'Library, Level 1',
    capacity: 4,
    description: 'Quiet study room for individual study.',
    isAvailable: true,
  },
  {
    name: 'Group Study Room',
    location: 'Library, Level 2',
    capacity: 10,
    description: 'Study room for group work.',
    isAvailable: true,
  },
  {
    name: 'Reading Area',
    location: 'Library, Ground Floor',
    capacity: 20,
    description: 'Shared area for reading and study.',
    isAvailable: true,
  },
] satisfies Array<{
  name: string;
  location: string;
  capacity: number;
  description: string;
  isAvailable: boolean;
}>;

async function main() {
  console.log('Seeding genres...');
  const genreMap = new Map<string, number>();

  for (const genre of genres) {
    const upserted = await prisma.genre.upsert({
      where: { name: genre.name },
      update: { description: genre.description },
      create: genre,
    });
    genreMap.set(upserted.name, upserted.id);
  }
  console.log(`Seeded ${genreMap.size} genres.`);

  console.log('Seeding books...');
  for (const book of books) {
    const genreId = genreMap.get(book.genre);
    if (!genreId) {
      throw new Error(`Genre not found for book: ${book.title}`);
    }

    await prisma.book.upsert({
      where: { isbn: book.isbn },
      update: {
        title: book.title,
        author: book.author,
        publishedYear: book.publishedYear,
        totalCopies: book.totalCopies,
        genreId,
      },
      create: {
        title: book.title,
        author: book.author,
        isbn: book.isbn,
        publishedYear: book.publishedYear,
        totalCopies: book.totalCopies,
        genreId,
      },
    });
  }
  console.log(`Seeded ${books.length} books with one-to-many genre relations.`);

  console.log('Seeding study spaces...');
  for (const space of spaces) {
    const existing = await prisma.space.findFirst({
      where: { name: space.name, location: space.location },
      select: { id: true },
    });

    if (existing) {
      await prisma.space.update({
        where: { id: existing.id },
        data: {
          name: space.name,
          location: space.location,
          capacity: space.capacity,
          description: space.description,
        },
      });
    } else {
      await prisma.space.create({ data: space });
    }
  }
  console.log(`Seeded ${spaces.length} study spaces.`);

  const librarianName = process.env.LIBRARIAN_NAME;
  const librarianEmail = process.env.LIBRARIAN_EMAIL;
  const librarianPassword = process.env.LIBRARIAN_PASSWORD;
  const librarianConfig = [librarianName, librarianEmail, librarianPassword];

  if (
    librarianConfig.some(Boolean) &&
    librarianConfig.some((value) => !value)
  ) {
    throw new Error(
      'Set LIBRARIAN_NAME, LIBRARIAN_EMAIL, and LIBRARIAN_PASSWORD together',
    );
  }

  if (librarianName && librarianEmail && librarianPassword) {
    if (
      librarianPassword.length < 8 ||
      Buffer.byteLength(librarianPassword, 'utf8') > 72
    ) {
      throw new Error(
        'LIBRARIAN_PASSWORD must be at least 8 characters and at most 72 bytes',
      );
    }

    await prisma.user.upsert({
      where: { email: librarianEmail.trim().toLowerCase() },
      update: {
        name: librarianName.trim(),
        password: await bcrypt.hash(librarianPassword, 12),
        role: 'LIBRARIAN',
      },
      create: {
        name: librarianName.trim(),
        email: librarianEmail.trim().toLowerCase(),
        password: await bcrypt.hash(librarianPassword, 12),
        role: 'LIBRARIAN',
      },
    });
    console.log('Seeded configured LIBRARIAN account.');
  } else {
    console.log(
      'Skipped LIBRARIAN account; configure LIBRARIAN_NAME, LIBRARIAN_EMAIL, and LIBRARIAN_PASSWORD to create one.',
    );
  }
}

main()
  .catch((error) => {
    console.error('Seeding failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
