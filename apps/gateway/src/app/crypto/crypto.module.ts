import { Module } from '@nestjs/common';

import { CryptoService } from './services/crypto.service';

/** RSA key pair for passwords in transit (RedisModule and ConfigModule are global). */
@Module({
  providers: [CryptoService],
  exports: [CryptoService],
})
export class CryptoModule {}
