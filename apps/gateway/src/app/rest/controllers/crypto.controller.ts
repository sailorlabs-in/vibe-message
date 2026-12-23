import { Body, Controller, Get, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { ErrorCodes } from '@vibe-message/shared-constants';

import { CustomExceptionFactory } from '../../common/exceptions/custom-exception.factory';
import { PASSWORD_ALGORITHM } from '../../crypto/constants/crypto.constants';
import { CryptoService } from '../../crypto/services/crypto.service';

@ApiTags('Internal App APIs')
@Controller('crypto')
export class CryptoController {
  constructor(private readonly cryptoService: CryptoService) {}

  @Get('public-key')
  @ApiOperation({
    summary: 'RSA public key for encrypting passwords',
    description:
      'Returns the SPKI PEM public key. Clients encrypt the UTF-8 password with RSA-OAEP (SHA-256) and send the ciphertext base64-encoded.',
  })
  @ApiResponse({
    status: 200,
    schema: {
      type: 'object',
      properties: {
        success: { type: 'boolean', example: true },
        data: {
          type: 'object',
          properties: {
            publicKey: {
              type: 'string',
              example: '-----BEGIN PUBLIC KEY-----\nMIIBIjANBgkqh...\n-----END PUBLIC KEY-----',
            },
            algorithm: { type: 'string', example: PASSWORD_ALGORITHM },
          },
        },
      },
    },
  })
  getPublicKey() {
    return { publicKey: this.cryptoService.publicKey, algorithm: PASSWORD_ALGORITHM };
  }

  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @Post('encrypt')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Encrypt a password with the public key (non-production only)',
    description:
      'Swagger helper: returns the base64 ciphertext to paste into a password field of /auth/login, /auth/signup, /auth/change-password or /auth/reset-password. Responds 404 in production.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['password'],
      properties: { password: { type: 'string', example: 'Password@123' } },
    },
  })
  encrypt(@Body('password') password: unknown) {
    if (process.env.NODE_ENV === 'production' || typeof password !== 'string') {
      throw CustomExceptionFactory.create(ErrorCodes.NOT_FOUND);
    }
    return { encryptedPassword: this.cryptoService.encryptPassword(password) };
  }
}
