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

// Pilot kurulum: departmanlar ve Boyner müşterisi (yalnızca hiç müşteri yoksa)
if (process.env.PILOT_SEED === 'true') {
  const [{ c }] = await sql`select count(*)::int as c from clients`;
  if (c === 0) {
    for (const name of ['Müşteri İlişkileri', 'Strateji', 'Kreatif', 'Trafik', 'Prodüksiyon', 'Dijital']) {
      await sql`insert into departments (name) values (${name}) on conflict do nothing`;
    }
    const [boy] = await sql`insert into clients (name, code) values ('Boyner', 'BOY') returning id`;
    await sql`insert into brands (client_id, name, code) values (${boy.id}, 'Boyner', 'BYN'), (${boy.id}, 'Boyner Online', 'ONL')`;
    console.log('Pilot verisi eklendi: departmanlar ve Boyner');
  }
}

const app = await buildApp({ logger: true });
await app.listen({ port: config.port, host: '0.0.0.0' });
