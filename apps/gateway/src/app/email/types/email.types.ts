export interface AccountApprovedData {
  name: string;
}

export interface AccountBannedData {
  name: string;
}

export interface AccountWarningData {
  name: string;
  warningMessage: string;
}

export interface AppLimitUpdatedData {
  name: string;
  oldLimit: number | null;
  newLimit: number | null;
}

export interface AppSharedAccessData {
  name: string;
  appName: string;
  role: 'moderator' | 'viewer';
  ownerName: string;
  isUpdate: boolean;
}

export interface PasswordResetData {
  name: string;
  resetUrl: string;
}

export interface EmailVerificationData {
  name: string;
  verifyUrl: string;
}
