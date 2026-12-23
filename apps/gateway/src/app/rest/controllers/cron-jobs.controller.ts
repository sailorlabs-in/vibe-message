import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { JwtPayload } from '@vibe-message/shared-constants';

import { AUTH_COOKIES } from '../../auth/constants/auth.constants';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { ApprovedGuard } from '../../auth/guards/approved.guard';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { HttpCronService } from '../../http-cron/services/http-cron.service';
import type { CreateCronJobDto, UpdateCronJobDto } from '../dtos/request/cron-job.dto';

@ApiTags('Cron Jobs')
@ApiCookieAuth(AUTH_COOKIES.ACCESS_TOKEN)
@UseGuards(JwtAuthGuard, ApprovedGuard)
@Controller('cron-jobs')
export class CronJobsController {
  constructor(private readonly cronService: HttpCronService) {}

  @Get()
  @ApiOperation({ summary: 'List all scheduled HTTP cron jobs for the current user' })
  @ApiResponse({ status: 200, description: 'List of cron jobs with latest status' })
  async listCronJobs(@CurrentUser() user: JwtPayload) {
    const jobs = await this.cronService.findAll(user.userId);
    return { success: true, data: jobs };
  }

  @Post()
  @ApiOperation({ summary: 'Create a new scheduled HTTP cron job' })
  @ApiResponse({ status: 201, description: 'Created cron job' })
  async createCronJob(@CurrentUser() user: JwtPayload, @Body() dto: CreateCronJobDto) {
    const job = await this.cronService.create(user.userId, dto);
    return { success: true, data: job };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get details of a specific cron job' })
  @ApiResponse({ status: 200, description: 'Cron job details' })
  async getCronJob(@CurrentUser() user: JwtPayload, @Param('id', ParseIntPipe) id: number) {
    const job = await this.cronService.findOne(id, user.userId);
    return { success: true, data: job };
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a cron job configuration' })
  @ApiResponse({ status: 200, description: 'Updated cron job' })
  async updateCronJob(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateCronJobDto
  ) {
    const job = await this.cronService.update(id, user.userId, dto);
    return { success: true, data: job };
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a cron job and stop its scheduler' })
  @ApiResponse({ status: 200, description: 'Deletion confirmation' })
  async deleteCronJob(@CurrentUser() user: JwtPayload, @Param('id', ParseIntPipe) id: number) {
    await this.cronService.delete(id, user.userId);
    return { success: true, message: 'Cron job deleted successfully' };
  }

  @Post(':id/run')
  @ApiOperation({ summary: 'Trigger an immediate run of the cron job' })
  @ApiResponse({ status: 200, description: 'Execution triggered' })
  async runNow(@CurrentUser() user: JwtPayload, @Param('id', ParseIntPipe) id: number) {
    return this.cronService.runNow(id, user.userId);
  }

  @Patch(':id/toggle')
  @ApiOperation({ summary: 'Toggle enable/pause state of the cron job' })
  @ApiResponse({ status: 200, description: 'New state of the cron job' })
  async toggleCronJob(@CurrentUser() user: JwtPayload, @Param('id', ParseIntPipe) id: number) {
    const job = await this.cronService.toggleEnabled(id, user.userId);
    return { success: true, data: job };
  }

  @Get(':id/logs')
  @ApiOperation({ summary: 'Get execution history logs for a cron job' })
  @ApiResponse({ status: 200, description: 'List of execution logs' })
  async getLogs(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseIntPipe) id: number,
    @Query('limit') limit?: string
  ) {
    const limitNum = limit ? parseInt(limit, 10) : 50;
    const logs = await this.cronService.getLogs(id, user.userId, limitNum);
    return { success: true, data: logs };
  }
}
