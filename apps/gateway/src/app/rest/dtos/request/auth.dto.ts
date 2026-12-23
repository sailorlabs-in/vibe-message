import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsEmail, IsNotEmpty, IsOptional, IsString } from 'class-validator';

/** Passwords are RSA-OAEP (SHA-256) ciphertext, base64; see GET /api/crypto/public-key. */
const ENCRYPTED_PASSWORD = {
  description:
    'RSA-OAEP (SHA-256) ciphertext of the password, base64. Key: GET /api/crypto/public-key. Non-production helper: POST /api/crypto/encrypt.',
};

export class SignupDto {
  @ApiProperty()
  @IsString()
  name!: string;

  @ApiProperty()
  @IsEmail()
  email!: string;

  @ApiProperty(ENCRYPTED_PASSWORD)
  @IsString()
  @IsNotEmpty()
  password!: string;
}

export class LoginDto {
  @ApiProperty()
  @IsEmail()
  email!: string;

  @ApiProperty(ENCRYPTED_PASSWORD)
  @IsString()
  @IsNotEmpty()
  password!: string;

  @ApiProperty({
    required: false,
    default: false,
    description:
      'Long session (JWT_REFRESH_EXPIRATION) with cookies that survive a browser restart, instead of a short-term one.',
  })
  @IsOptional()
  @IsBoolean()
  keepMeSignedIn?: boolean;
}

export class UpdateProfileDto {
  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsEmail()
  email?: string;
}

export class ChangePasswordDto {
  @ApiProperty(ENCRYPTED_PASSWORD)
  @IsString()
  @IsNotEmpty()
  oldPassword!: string;

  @ApiProperty(ENCRYPTED_PASSWORD)
  @IsString()
  @IsNotEmpty()
  newPassword!: string;
}

export class ForgotPasswordDto {
  @ApiProperty()
  @IsEmail()
  email!: string;
}

export class ResetPasswordDto {
  @ApiProperty()
  @IsString()
  token!: string;

  @ApiProperty(ENCRYPTED_PASSWORD)
  @IsString()
  @IsNotEmpty()
  newPassword!: string;
}

export class VerifyEmailDto {
  @ApiProperty()
  @IsString()
  token!: string;
}

export class ResendVerificationDto {
  @ApiProperty()
  @IsEmail()
  email!: string;
}
