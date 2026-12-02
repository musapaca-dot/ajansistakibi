import bcrypt from 'bcryptjs';
import { buildApp } from './app.js';
import { config } from './config.js';
import { migrate } from './migrate.js';
import { sql } from './db.js';

await migrate();

// Yönetici hesabı: ADMIN_EMAIL ve ADMIN_PASSWORD verilmişse ve bu e-postada kullanıcı yoksa yönetici açılır.
// ADMIN_RESET_PASSWORD=true ise var olan hesabın şifresi ADMIN_PASSWORD'e sıfırlanır ve hesap yönetici yapılır.
const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const adminPassword = process.env.ADMIN_PASSWORD;
if (adminEmail && adminPassword) {
  if (adminPassword.length < 8) {
    console.warn('ADMIN_PASSWORD en az 8 karakter olmalı; yönetici hesabı oluşturulmadı.');
  } else {
    const [existing] = await sql`select id from users where lower(email) = ${adminEmail}`;
    if (!existing) {
      await sql`insert into users ${sql({
        email: adminEmail, name: process.env.ADMIN_NAME ?? 'Yönetici', role: 'admin',
        passwordHash: await bcrypt.hash(adminPassword, 10),
      })}`;
      console.log(`Yönetici oluşturuldu: ${adminEmail}`);
    } else if (process.env.ADMIN_RESET_PASSWORD === 'true') {
      await sql`update users set password_hash = ${await bcrypt.hash(adminPassword, 10)}, role = 'admin', active = true where id = ${existing.id}`;
      console.log(`Yönetici şifresi sıfırlandı: ${adminEmail}`);
    }
  }
} else {
  const [{ n }] = await sql`select count(*)::int as n from users`;
  if (n === 0) console.warn('Henüz kullanıcı yok. Giriş için ADMIN_EMAIL ve ADMIN_PASSWORD ortam değişkenlerini tanımlayıp yeniden başlatın.');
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
