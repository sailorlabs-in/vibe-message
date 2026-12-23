// Required env for @vibe-message/config, which validates process.env as soon as
// DatabaseModule (imported through @vibe-message/database) is loaded. Unit specs
// never connect to anything; these values only satisfy the schema.
process.env['DATABASE_URL'] ??= 'postgres://test:test@localhost:5432/vibe_message_unit_test';
process.env['JWT_SECRET'] ??= 'unit-test-jwt-secret';
process.env['SUPER_ADMIN_EMAIL'] ??= 'admin@test.local';
process.env['SUPER_ADMIN_PASSWORD'] ??= 'unit-test-password';
