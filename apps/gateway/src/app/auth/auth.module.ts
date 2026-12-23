import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '@vibe-message/database';

import { CryptoModule } from '../crypto/crypto.module';
import { EmailModule } from '../email/email.module';

import { ApprovedGuard } from './guards/approved.guard';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { RolesGuard } from './guards/roles.guard';
import { AuthCookieService } from './services/auth-cookie.service';
import { AuthSessionService } from './services/auth-session.service';
import { AuthService } from './services/auth.service';

@Module({
  imports: [TypeOrmModule.forFeature([User]), EmailModule, CryptoModule],
  providers: [
    AuthService,
    AuthSessionService,
    AuthCookieService,
    JwtAuthGuard,
    RolesGuard,
    ApprovedGuard,
  ],
  exports: [AuthService, AuthCookieService, JwtAuthGuard, RolesGuard, ApprovedGuard],
})
export class AuthModule {}
