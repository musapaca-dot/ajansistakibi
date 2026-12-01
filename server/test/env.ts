process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? 'postgres://ajans:ajans@localhost:5432/ajans_test';
process.env.UPLOAD_DIR = process.env.UPLOAD_DIR ?? '/tmp/ajans-test-uploads';
process.env.WEB_DIST = '/nonexistent';
