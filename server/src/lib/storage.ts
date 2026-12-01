import { mkdir, readFile, writeFile, stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { S3Client, PutObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { config } from '../config.js';
import { sql } from '../db.js';

export interface Storage {
  put(key: string, body: Buffer, mime: string): Promise<void>;
  get(key: string): Promise<Readable>;
}

class LocalStorage implements Storage {
  constructor(private root: string) {}
  private p(key: string) {
    const full = path.resolve(this.root, key);
    if (!full.startsWith(path.resolve(this.root))) throw new Error('geçersiz anahtar');
    return full;
  }
  async put(key: string, body: Buffer) {
    const full = this.p(key);
    await mkdir(path.dirname(full), { recursive: true });
    await writeFile(full, body);
  }
  async get(key: string) {
    const full = this.p(key);
    await stat(full);
    return createReadStream(full);
  }
}

class S3Storage implements Storage {
  private client = new S3Client({
    region: config.s3.region,
    endpoint: config.s3.endpoint,
    forcePathStyle: !!config.s3.endpoint,
    credentials: { accessKeyId: config.s3.accessKeyId, secretAccessKey: config.s3.secretAccessKey },
  });
  async put(key: string, body: Buffer, mime: string) {
    await this.client.send(new PutObjectCommand({ Bucket: config.s3.bucket, Key: key, Body: body, ContentType: mime }));
  }
  async get(key: string) {
    const r = await this.client.send(new GetObjectCommand({ Bucket: config.s3.bucket, Key: key }));
    return r.Body as Readable;
  }
}

// Ücretsiz planlarda kalıcı disk yoksa dosyalar PostgreSQL'de tutulur. Küçük ekipler ve deneme içindir.
class DbStorage implements Storage {
  async put(key: string, body: Buffer, mime: string) {
    await sql`insert into file_blobs (key, mime, data) values (${key}, ${mime}, ${body})
              on conflict (key) do update set data = excluded.data, mime = excluded.mime`;
  }
  async get(key: string) {
    const [r] = await sql`select data from file_blobs where key = ${key}`;
    if (!r) throw Object.assign(new Error('Dosya bulunamadı'), { statusCode: 404 });
    return Readable.from(r.data as Buffer);
  }
}

export const storage: Storage =
  config.storage === 's3' ? new S3Storage() : config.storage === 'db' ? new DbStorage() : new LocalStorage(config.uploadDir);
export { readFile };
