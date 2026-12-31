process.env.NODE_ENV = 'test';
process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? 'postgresql://app_user:app_user@127.0.0.1:5433/audit_test';
process.env.DATABASE_MIGRATOR_URL =
  process.env.TEST_DATABASE_MIGRATOR_URL ??
  'postgresql://app_migrator:app_migrator@127.0.0.1:5433/audit_test';
process.env.APP_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString('base64');
process.env.LOCAL_STORAGE_DIR = require('node:path').resolve(
  __dirname,
  '../../../.local/test-files',
);
