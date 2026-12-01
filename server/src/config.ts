export const config = {
  port: Number(process.env.PORT ?? 3000),
  databaseUrl: process.env.DATABASE_URL ?? 'postgres://ajans:ajans@localhost:5432/ajans',
  jwtSecret: process.env.JWT_SECRET ?? 'gelistirme-icin-degistirin',
  // Render, RENDER_EXTERNAL_URL değişkenini kendisi verir
  publicUrl: process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || 'http://localhost:5173',
  // Dosya deposu: 'local' (sunucu diski), 's3' (AWS S3, Cloudflare R2, MinIO) ya da 'db' (PostgreSQL içinde)
  storage: (process.env.STORAGE ?? 'local') as 'local' | 's3' | 'db',
  uploadDir: process.env.UPLOAD_DIR ?? './uploads',
  s3: {
    endpoint: process.env.S3_ENDPOINT,
    region: process.env.S3_REGION ?? 'auto',
    bucket: process.env.S3_BUCKET ?? 'ajans',
    accessKeyId: process.env.S3_ACCESS_KEY ?? '',
    secretAccessKey: process.env.S3_SECRET_KEY ?? '',
  },
  maxUploadMb: Number(process.env.MAX_UPLOAD_MB ?? 500),
  webDist: process.env.WEB_DIST ?? new URL('../../web/dist', import.meta.url).pathname,
};
