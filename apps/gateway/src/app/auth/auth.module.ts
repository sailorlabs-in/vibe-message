import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '@vibe-message/database';

import { EmailModule } from '../email/email.module';

import { ApprovedGuard } from './guards/approved.guard';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { RolesGuard } from './guards/roles.guard';
import { AuthService } from './services/auth.service';

@Module({
  imports: [TypeOrmModule.forFeature([User]), EmailModule],
  providers: [AuthService, JwtAuthGuard, RolesGuard, ApprovedGuard],
  exports: [AuthService, JwtAuthGuard, RolesGuard, ApprovedGuard],
})
export class AuthModule {}
