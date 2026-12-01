// Örnek veri: Boyner pilotu için başlangıç kurulumu. Tekrar çalıştırılabilir; var olan kayıtlara dokunmaz.
import bcrypt from 'bcryptjs';
import { sql } from './db.js';
import { migrate } from './migrate.js';

await migrate();
const pw = await bcrypt.hash(process.env.SEED_PASSWORD ?? 'degistir123', 10);

const depts = ['Müşteri İlişkileri', 'Strateji', 'Kreatif', 'Trafik', 'Prodüksiyon', 'Dijital'];
for (const name of depts) await sql`insert into departments (name) values (${name}) on conflict do nothing`;
const dep = Object.fromEntries((await sql`select id, name from departments`).map((d) => [d.name, d.id]));

const people = [
  { email: 'admin@ajans.local', name: 'Sistem Yöneticisi', role: 'admin', dept: 'Trafik', title: 'Yönetici' },
  { email: 'trafik@ajans.local', name: 'Deniz Trafik', role: 'traffic', dept: 'Trafik', title: 'Trafik Müdürü' },
  { email: 'kd@ajans.local', name: 'Ece Kreatif', role: 'manager', dept: 'Kreatif', title: 'Kreatif Direktör' },
  { email: 'metin@ajans.local', name: 'Can Metin', role: 'member', dept: 'Kreatif', title: 'Metin Yazarı' },
  { email: 'sanat@ajans.local', name: 'Selin Sanat', role: 'member', dept: 'Kreatif', title: 'Sanat Yönetmeni' },
  { email: 'account@ajans.local', name: 'Mert Account', role: 'manager', dept: 'Müşteri İlişkileri', title: 'Grup Başkanı' },
];
for (const p of people) {
  await sql`insert into users ${sql({ email: p.email, name: p.name, role: p.role, title: p.title, departmentId: dep[p.dept], passwordHash: pw })}
            on conflict (email) do nothing`;
}

await sql`insert into clients (name, code) values ('Boyner', 'BOY') on conflict (code) do nothing`;
const [boyner] = await sql`select id from clients where code = 'BOY'`;
for (const [name, code] of [['Boyner', 'BYN'], ['Boyner Online', 'ONL']]) {
  await sql`insert into brands (client_id, name, code) values (${boyner.id}, ${name}, ${code}) on conflict do nothing`;
}
await sql`insert into users ${sql({ email: 'musteri@boyner.local', name: 'Boyner Pazarlama', role: 'client', clientId: boyner.id, passwordHash: pw, weeklyCapacityHours: 0 })}
          on conflict (email) do nothing`;

console.log('Örnek veri hazır. Giriş: admin@ajans.local /', process.env.SEED_PASSWORD ? '(SEED_PASSWORD)' : 'degistir123');
await sql.end();
