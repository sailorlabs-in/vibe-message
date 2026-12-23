import { Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { JwtPayload } from '@vibe-message/shared-constants';

import { AUTH_COOKIES } from '../../auth/constants/auth.constants';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { UsersService } from '../../users/services/users.service';

@ApiTags('Internal App APIs')
@Controller('user')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Post('enterprise-key/request')
  @ApiCookieAuth(AUTH_COOKIES.ACCESS_TOKEN)
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Request an enterprise license key for self-hosting' })
  async requestEnterpriseKey(@CurrentUser() user: JwtPayload) {
    const result = await this.usersService.requestEnterpriseKey(user.userId);
    return { success: true, data: result };
  }

  @Post('enterprise-key/shuffle')
  @ApiCookieAuth(AUTH_COOKIES.ACCESS_TOKEN)
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Regenerate/shuffle the enterprise license key' })
  async shuffleEnterpriseKey(@CurrentUser() user: JwtPayload) {
    const result = await this.usersService.shuffleEnterpriseKey(user.userId);
    return { success: true, data: result };
  }

  @Get('verify-license')
  @ApiTags('External Notifications APIs')
  @ApiOperation({ summary: 'Verify an enterprise license key from a self-hosted instance' })
  @ApiQuery({
    name: 'licenseKey',
    description: 'The enterprise license key to verify',
    required: true,
  })
  @ApiResponse({ status: 200, description: 'License verification status' })
  async verifyLicense(@Query('licenseKey') licenseKey: string) {
    const result = await this.usersService.verifyLicenseKey(licenseKey);
    return { success: true, data: result };
  }
}
