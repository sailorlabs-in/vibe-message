import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { JwtPayload } from '@vibe-message/shared-constants';
import type { Request, Response } from 'express';

import {
  AUTH_COOKIES,
  AUTH_REFRESH_COOKIE_PATH,
  AUTH_ROUTE,
} from '../../auth/constants/auth.constants';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { AuthCookieService } from '../../auth/services/auth-cookie.service';
import { AuthService } from '../../auth/services/auth.service';
import type { AuthResult } from '../../auth/types/auth.types';
import { ENCRYPTED_PASSWORD_STEPS } from '../../crypto/constants/crypto.constants';
import { UsersService } from '../../users/services/users.service';
import {
  ChangePasswordDto,
  ForgotPasswordDto,
  LoginDto,
  ResendVerificationDto,
  ResetPasswordDto,
  SignupDto,
  UpdateProfileDto,
  VerifyEmailDto,
} from '../dtos/request/auth.dto';

const SESSION_COOKIES_DESCRIPTION = `On success the access token (${AUTH_COOKIES.ACCESS_TOKEN}, path /) and refresh token (${AUTH_COOKIES.REFRESH_TOKEN}, path ${AUTH_REFRESH_COOKIE_PATH}) are set as signed httpOnly cookies; tokens are never returned in the body. With keepMeSignedIn the session lasts JWT_REFRESH_EXPIRATION and the cookies survive a browser restart; otherwise it lasts JWT_REFRESH_EXPIRATION_SHORT_TERM and the cookies end with the browser.`;

@ApiTags('Internal App APIs')
@Controller(AUTH_ROUTE)
@UseGuards(ThrottlerGuard)
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly usersService: UsersService,
    private readonly cookieService: AuthCookieService
  ) {}

  /** Moves the session tokens into cookies and returns the body. */
  private respond(res: Response, result: AuthResult) {
    this.cookieService.setSessionCookies(res, result.session);
    return { success: true, data: { user: result.user } };
  }

  @Post('signup')
  @ApiOperation({
    summary: 'Register a new user and start a cookie session',
    description: `${ENCRYPTED_PASSWORD_STEPS} ${SESSION_COOKIES_DESCRIPTION}`,
  })
  @ApiResponse({ status: 201, description: 'User created successfully' })
  async signup(@Body() signupDto: SignupDto, @Res({ passthrough: true }) res: Response) {
    return this.respond(res, await this.authService.signup(signupDto));
  }

  @Post('login')
  @ApiOperation({
    summary: 'Sign in and start a cookie session',
    description: `${ENCRYPTED_PASSWORD_STEPS} ${SESSION_COOKIES_DESCRIPTION}`,
  })
  @ApiResponse({ status: 201, description: 'Login successful' })
  async login(@Body() loginDto: LoginDto, @Res({ passthrough: true }) res: Response) {
    return this.respond(res, await this.authService.login(loginDto));
  }

  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiCookieAuth(AUTH_COOKIES.REFRESH_TOKEN)
  @ApiOperation({
    summary: 'Rotate the refresh token and issue a new access token',
    description:
      'Reads the refresh cookie and sets fresh session cookies. Each refresh token works once; presenting a used one ends the session. Role and status are reloaded from the database.',
  })
  @ApiResponse({ status: 200, description: 'Session refreshed' })
  @ApiResponse({ status: 401, description: 'Missing, expired or revoked session' })
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    try {
      const session = await this.authService.refresh(this.cookieService.getRefreshToken(req));
      this.cookieService.setSessionCookies(res, session);
      return { success: true };
    } catch (error) {
      this.cookieService.clearSessionCookies(res);
      throw error;
    }
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiCookieAuth(AUTH_COOKIES.ACCESS_TOKEN)
  @ApiOperation({
    summary: 'End this session',
    description: 'Revokes the session and clears the auth cookies. Always succeeds.',
  })
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.authService.logout(
      this.cookieService.getAccessToken(req),
      this.cookieService.getRefreshToken(req)
    );
    this.cookieService.clearSessionCookies(res);
    return { success: true };
  }

  @Get('me')
  @ApiCookieAuth(AUTH_COOKIES.ACCESS_TOKEN)
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Get current user profile' })
  async getProfile(@CurrentUser() user: JwtPayload) {
    const profile = await this.authService.getUserById(user.userId);
    return { success: true, data: profile };
  }

  @Patch('profile')
  @ApiCookieAuth(AUTH_COOKIES.ACCESS_TOKEN)
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Update user profile' })
  async updateProfile(@CurrentUser() user: JwtPayload, @Body() updateProfileDto: UpdateProfileDto) {
    const updated = await this.usersService.updateUserProfile(
      user.userId,
      updateProfileDto.name,
      updateProfileDto.email
    );
    return { success: true, data: updated, message: 'Profile updated successfully' };
  }

  @Delete('account')
  @ApiCookieAuth(AUTH_COOKIES.ACCESS_TOKEN)
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Delete user account' })
  async deleteAccount(@CurrentUser() user: JwtPayload, @Res({ passthrough: true }) res: Response) {
    await this.usersService.deleteUserAccount(user.userId);
    await this.authService.revokeAllSessions(user.userId);
    this.cookieService.clearSessionCookies(res);
    return { success: true, message: 'Account deleted successfully' };
  }

  @Patch('change-password')
  @ApiCookieAuth(AUTH_COOKIES.ACCESS_TOKEN)
  @UseGuards(JwtAuthGuard)
  @ApiOperation({
    summary: 'Change user password (signs out every other session)',
    description: ENCRYPTED_PASSWORD_STEPS,
  })
  async changePassword(
    @CurrentUser() user: JwtPayload,
    @Body() changePasswordDto: ChangePasswordDto
  ) {
    await this.authService.changePassword(
      user.userId,
      changePasswordDto.oldPassword,
      changePasswordDto.newPassword,
      user.sid
    );
    return { success: true, message: 'Password changed successfully' };
  }

  @Post('forgot-password')
  @ApiOperation({ summary: 'Request a password reset email' })
  @ApiResponse({ status: 200, description: 'Reset email sent if account exists' })
  async forgotPassword(@Body() forgotPasswordDto: ForgotPasswordDto) {
    await this.authService.forgotPassword(forgotPasswordDto.email);
    return {
      success: true,
      message: 'If an account with that email exists, a password reset link has been sent.',
    };
  }

  @Post('reset-password')
  @ApiOperation({
    summary: 'Reset password using token from email (signs out every session)',
    description: ENCRYPTED_PASSWORD_STEPS,
  })
  @ApiResponse({ status: 200, description: 'Password reset successfully' })
  async resetPassword(@Body() resetPasswordDto: ResetPasswordDto) {
    await this.authService.resetPassword(resetPasswordDto.token, resetPasswordDto.newPassword);
    return { success: true, message: 'Password reset successfully' };
  }

  @Post('verify-email')
  @ApiOperation({ summary: 'Verify email using token' })
  @ApiResponse({ status: 200, description: 'Email verified successfully' })
  async verifyEmail(@Body() verifyEmailDto: VerifyEmailDto) {
    const user = await this.authService.verifyEmail(verifyEmailDto.token);
    return { success: true, data: user, message: 'Email verified successfully!' };
  }

  @Post('resend-verification')
  @ApiOperation({ summary: 'Resend email verification' })
  @ApiResponse({ status: 200, description: 'Verification email resent if pending' })
  async resendVerification(@Body() resendVerificationDto: ResendVerificationDto) {
    await this.authService.resendVerificationEmail(resendVerificationDto.email);
    return { success: true, message: 'Verification email has been resent successfully!' };
  }
}
