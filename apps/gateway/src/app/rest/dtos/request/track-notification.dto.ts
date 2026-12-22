import { ApiProperty } from '@nestjs/swagger';

export class TrackNotificationDto {
  @ApiProperty({
    description:
      'The notification log ID received inside the push payload (notificationLogId field)',
    example: 42,
    type: Number,
  })
  logId!: number;

  @ApiProperty({
    description: 'Delivery outcome reported by the service worker',
    enum: ['DELIVERED', 'FAILED'],
    example: 'DELIVERED',
  })
  status!: 'DELIVERED' | 'FAILED';

  @ApiProperty({
    description: 'Optional error details when status is FAILED',
    example: 'SW_SHOW_NOTIFICATION_ERROR: Permission denied',
    required: false,
    type: String,
  })
  errorMessage?: string;
}
