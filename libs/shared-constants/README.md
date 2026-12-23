# @vibe-message/shared-constants

Contract constants with no Nest dependency (`type:contract`; it imports nothing).

- `ErrorCodes` (format `<domain>.<kebab-reason>`) and `ERROR_DEFINITIONS` (HTTP status and default message per code). Codes are a client contract: append new ones, never rename or reuse.
- `UserRole`, `UserStatus`, `AppMemberRole`, `NotificationLogStatus` (const objects + types).
- Shared types: `NotificationPayload`, `PushSubscription`, `JwtPayload`.
