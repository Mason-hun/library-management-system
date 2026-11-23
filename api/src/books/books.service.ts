import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateBookDto } from './dto/create-book.dto.js';
import { UpdateBookDto } from './dto/update-book.dto.js';
import { FindBooksQueryDto } from './dto/find-books-query.dto.js';

@Injectable()
export class BooksService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: FindBooksQueryDto) {
    const { genreId, search, page, limit } = query;
    return this.prisma.book.findMany({
      where: {
        ...(genreId !== undefined ? { genreId } : {}),
        ...(search
          ? {
              OR: [
                { title: { contains: search, mode: 'insensitive' } },
                { author: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      skip: (page - 1) * limit,
      take: limit,
      include: { genre: true },
    });
  }

  async findOne(id: number) {
    const book = await this.prisma.book.findUnique({
      where: { id },
      include: {
        genre: { select: { id: true, name: true } },
      },
    });

    if (!book) {
      throw new NotFoundException(`Book with ID ${id} not found`);
    }

    return book;
  }

  async create(dto: CreateBookDto) {
    const genre = await this.prisma.genre.findUnique({
      where: { id: dto.genreId },
    });

    if (!genre) {
      throw new NotFoundException(`Genre with ID ${dto.genreId} not found`);
    }

    try {
      return await this.prisma.book.create({
        data: dto,
        include: { genre: true },
      });
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'P2002') {
        throw new ConflictException('A book with this ISBN already exists');
      }

      throw error;
    }
  }

  async update(id: number, dto: UpdateBookDto) {
    const existingBook = await this.prisma.book.findUnique({
      where: { id },
    });

    if (!existingBook) {
      throw new NotFoundException(`Book with ID ${id} not found`);
    }

    if (dto.genreId !== undefined) {
      const genre = await this.prisma.genre.findUnique({
        where: { id: dto.genreId },
      });

      if (!genre) {
        throw new NotFoundException(`Genre with ID ${dto.genreId} not found`);
      }
    }

    try {
      return await this.prisma.book.update({
        where: { id },
        data: dto,
        include: { genre: true },
      });
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'P2002') {
        throw new ConflictException('A book with this ISBN already exists');
      }

      throw error;
    }
  }

  async remove(id: number) {
    const existingBook = await this.prisma.book.findUnique({
      where: { id },
    });

    if (!existingBook) {
      throw new NotFoundException(`Book with ID ${id} not found`);
    }

    try {
      await this.prisma.book.delete({
        where: { id },
      });

      return {
        message: `Book with ID ${id} successfully deleted`,
      };
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'P2003') {
        throw new ConflictException(
          'Cannot delete this book because it has associated records',
        );
      }

      throw error;
    }
  }
}
