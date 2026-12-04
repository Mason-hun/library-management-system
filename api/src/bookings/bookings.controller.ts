import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { Role } from '../generated/prisma/enums.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/roles.decorator.js';
import { BookingsService } from './bookings.service.js';
import { CreateBookingDto } from './dto/create-booking.dto.js';

interface AuthenticatedRequest {
  user: { userId: number; role: Role };
}

@Controller()
export class BookingsController {
  constructor(private readonly bookingsService: BookingsService) {}

  @Post('bookings')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.PATRON)
  create(@Req() request: AuthenticatedRequest, @Body() dto: CreateBookingDto) {
    return this.bookingsService.createForPatron(request.user.userId, dto);
  }

  @Get('admin/bookings')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.LIBRARIAN)
  findAllForAdmin() {
    return this.bookingsService.findAllForAdmin();
  }

  @Get('spaces')
  findAvailableSpaces() {
    return this.bookingsService.findAvailableSpaces();
  }
}
