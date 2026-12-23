import { Body, Controller, Get, Put, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { AUTH_COOKIES } from '../../auth/constants/auth.constants';
import { Roles } from '../../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import {
  SystemService,
  type UpdateSystemSettingsInput,
} from '../../system/services/system.service';

@ApiTags('System')
@Controller('system')
export class SystemController {
  constructor(private readonly systemService: SystemService) {}

  @Get('public-settings')
  @ApiOperation({
    summary: 'Get encrypted public system configurations for login/signup rendering',
  })
  async getPublicSettings() {
    return { success: true, data: await this.systemService.getPublicSettings() };
  }

  @Get('settings')
  @ApiCookieAuth(AUTH_COOKIES.ACCESS_TOKEN)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('SUPER_ADMIN')
  @ApiOperation({ summary: 'Get global system settings (Super Admin only)' })
  async getSettings() {
    return { success: true, data: await this.systemService.getSettings() };
  }

  @Put('settings')
  @ApiCookieAuth(AUTH_COOKIES.ACCESS_TOKEN)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('SUPER_ADMIN')
  @ApiOperation({ summary: 'Update global system settings (Super Admin only)' })
  async updateSettings(@Body() body: UpdateSystemSettingsInput) {
    const data = await this.systemService.updateSettings(body ?? {});
    return { success: true, message: 'System settings updated successfully', data };
  }
}
