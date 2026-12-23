import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
// UserStatus stays type-only: a value import changes the Swagger metadata of the status query.
import type { JwtPayload, UserStatus } from '@vibe-message/shared-constants';
import { UserStatus as UserStatusValue } from '@vibe-message/shared-constants';

import { AUTH_COOKIES } from '../../auth/constants/auth.constants';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { Roles } from '../../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { AuthService } from '../../auth/services/auth.service';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { DevicesService } from '../../devices/services/devices.service';
import { InternalNotificationService } from '../../system/services/internal-notification.service';
import { UsersService } from '../../users/services/users.service';
import type {
  CreateWarningRequest,
  UpdateAppLimitRequest,
  UpdateUserRoleRequest,
  UpdateUserStatusRequest,
} from '../../users/types/user.types';

@ApiTags('Admin')
@ApiCookieAuth(AUTH_COOKIES.ACCESS_TOKEN)
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('SUPER_ADMIN')
@Controller('admin')
export class AdminController {
  constructor(
    private readonly usersService: UsersService,
    private readonly devicesService: DevicesService,
    private readonly internalNotificationService: InternalNotificationService,
    private readonly authService: AuthService
  ) {}

  @Get('notifications')
  async getNotifications() {
    const notifications = await this.internalNotificationService.getAdminNotifications();
    return { success: true, data: notifications };
  }

  @Get('users')
  async getUsers(@Query('status') status?: UserStatus) {
    const users = await this.usersService.getAllUsers(status);
    return { success: true, data: users };
  }

  @Patch('users/:id/status')
  async updateUserStatus(@Param('id') id: string, @Body() data: UpdateUserStatusRequest) {
    const userId = parseInt(id, 10);
    const user = await this.usersService.updateUserStatus(userId, data);
    if (data.status === UserStatusValue.BANNED) {
      // A ban takes effect at once: every session of the user ends.
      await this.authService.revokeAllSessions(userId);
    }
    return { success: true, data: user };
  }

  @Patch('users/:id/role')
  async updateUserRole(@Param('id') id: string, @Body() data: UpdateUserRoleRequest) {
    const user = await this.usersService.updateUserRole(parseInt(id, 10), data);
    return { success: true, data: user };
  }

  @Patch('users/:id/retention-permission')
  async updateUserRetentionPermission(
    @Param('id') id: string,
    @Body() data: { canManageRetention: boolean }
  ) {
    const user = await this.usersService.updateUserRetentionPermission(
      parseInt(id, 10),
      data.canManageRetention
    );
    return { success: true, data: user };
  }

  @Patch('users/:id/app-limit')
  async updateUserAppLimit(@Param('id') id: string, @Body() data: UpdateAppLimitRequest) {
    const user = await this.usersService.updateUserAppLimit(parseInt(id, 10), data);
    return { success: true, data: user };
  }

  @Patch('users/:id/cron-job-limit')
  async updateUserCronJobLimit(
    @Param('id') id: string,
    @Body() body: { cronJobLimit: number | null }
  ) {
    const user = await this.usersService.updateUserCronJobLimit(
      parseInt(id, 10),
      body.cronJobLimit
    );
    return { success: true, data: user };
  }

  @Post('users/:id/warn')
  async warnUser(
    @CurrentUser() admin: JwtPayload,
    @Param('id') id: string,
    @Body() data: CreateWarningRequest
  ) {
    const warning = await this.usersService.createWarning(parseInt(id, 10), admin.userId, data);
    return { success: true, data: warning };
  }

  @Delete('users/:id')
  async deleteUser(@CurrentUser() admin: JwtPayload, @Param('id') id: string) {
    const userId = parseInt(id, 10);
    const result = await this.usersService.deleteUserBySuperAdmin(userId, admin.userId);
    await this.authService.revokeAllSessions(userId);
    return { success: true, message: 'User deleted successfully', data: result };
  }

  @Delete('devices')
  async deleteAllDevicesSystemWide() {
    await this.devicesService.unregisterAllDevicesSystemWide();
    return { success: true, message: 'All devices unregistered globally' };
  }

  @Post('users/:id/enterprise-key')
  @ApiOperation({ summary: 'Generate and assign an enterprise license key to a user' })
  async generateEnterpriseKey(@Param('id') id: string) {
    const user = await this.usersService.generateEnterpriseKey(parseInt(id, 10));
    return { success: true, data: user };
  }

  @Delete('users/:id/enterprise-key')
  @ApiOperation({ summary: 'Revoke and clear enterprise key for a user' })
  async revokeEnterpriseKey(@Param('id') id: string) {
    const user = await this.usersService.revokeEnterpriseKey(parseInt(id, 10));
    return { success: true, data: user };
  }
}
