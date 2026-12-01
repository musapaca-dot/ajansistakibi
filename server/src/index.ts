import bcrypt from 'bcryptjs';
import { buildApp } from './app.js';
import { config } from './config.js';
import { migrate } from './migrate.js';
import { sql } from './db.js';

await migrate();

// İlk kurulum: hiç kullanıcı yoksa ortam değişkenlerinden bir yönetici aç
const [{ n }] = await sql`select count(*)::int as n from users`;
if (n === 0 && process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
  await sql`insert into users ${sql({
    email: process.env.ADMIN_EMAIL.toLowerCase(), name: process.env.ADMIN_NAME ?? 'Yönetici', role: 'admin',
    passwordHash: await bcrypt.hash(process.env.ADMIN_PASSWORD, 10),
  })}`;
  console.log(`İlk yönetici oluşturuldu: ${process.env.ADMIN_EMAIL}`);
}

const app = await buildApp({ logger: true });
await app.listen({ port: config.port, host: '0.0.0.0' });
