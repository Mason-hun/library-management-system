import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateGenreDto } from './dto/create-genre.dto.js';
import { UpdateGenreDto } from './dto/update-genre.dto.js';

@Injectable()
export class GenresService {
  constructor(private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.genre.findMany({
      include: { _count: { select: { books: true } } },
    });
  }

  async findOne(id: number) {
    const genre = await this.prisma.genre.findUnique({
      where: { id },
      include: { _count: { select: { books: true } } },
    });

    if (!genre) {
      throw new NotFoundException(`Genre with ID ${id} not found`);
    }

    return genre;
  }

  async create(dto: CreateGenreDto) {
    try {
      return await this.prisma.genre.create({ data: dto });
    } catch (error) {
      if (this.isPrismaError(error, 'P2002')) {
        throw new ConflictException('A genre with this name already exists');
      }

      throw error;
    }
  }

  async update(id: number, dto: UpdateGenreDto) {
    await this.ensureExists(id);

    try {
      return await this.prisma.genre.update({
        where: { id },
        data: dto,
      });
    } catch (error) {
      if (this.isPrismaError(error, 'P2002')) {
        throw new ConflictException('A genre with this name already exists');
      }

      throw error;
    }
  }

  async remove(id: number) {
    await this.ensureExists(id);

    try {
      await this.prisma.genre.delete({ where: { id } });
      return { message: `Genre with ID ${id} successfully deleted` };
    } catch (error) {
      if (this.isPrismaError(error, 'P2003')) {
        throw new ConflictException(
          'Cannot delete a genre while books are assigned to it',
        );
      }

      throw error;
    }
  }

  private async ensureExists(id: number) {
    const genre = await this.prisma.genre.findUnique({ where: { id } });
    if (!genre) {
      throw new NotFoundException(`Genre with ID ${id} not found`);
    }
  }

  private isPrismaError(error: unknown, code: string): boolean {
    return (
      error instanceof Error &&
      'code' in error &&
      error.code === code
    );
  }
}
