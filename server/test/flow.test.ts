import './env.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { sql } from '../src/db.js';
import { migrate } from '../src/migrate.js';
import { buildApp } from '../src/app.js';
import { today, addDays } from '../src/lib/dates.js';

type App = Awaited<ReturnType<typeof buildApp>>;
let app: App;
const cookies: Record<string, string> = {};

async function login(email: string) {
  const r = await app.inject({ method: 'POST', url: '/api/auth/login', payload: { email, password: 'sifre1234' } });
  assert.equal(r.statusCode, 200, r.body);
  cookies[email] = String(r.headers['set-cookie']).split(';')[0];
}
async function api(email: string, method: string, url: string, payload?: unknown) {
  const r = await app.inject({ method: method as 'GET', url: '/api' + url, payload: payload as object, headers: { cookie: cookies[email] } });
  return { status: r.statusCode, body: r.body ? JSON.parse(r.body) : null, raw: r.body };
}
function multipart(fields: Record<string, string>, file: { name: string; type: string; data: Buffer }) {
  const boundary = '----test' + Math.random().toString(16).slice(2);
  const chunks: Buffer[] = [];
  for (const [k, v] of Object.entries(fields)) chunks.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`));
  chunks.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${file.name}"\r\nContent-Type: ${file.type}\r\n\r\n`), file.data, Buffer.from(`\r\n--${boundary}--\r\n`));
  return { payload: Buffer.concat(chunks), headers: { 'content-type': `multipart/form-data; boundary=${boundary}` } };
}

before(async () => {
  await sql.unsafe('drop schema public cascade; create schema public;');
  await migrate();
  app = await buildApp();
  const pw = await bcrypt.hash('sifre1234', 4);
  const [d] = await sql`insert into departments (name) values ('Kreatif') returning id`;
  await sql`insert into users ${sql([
    { email: 'admin@ajans.test', name: 'Admin', role: 'admin', passwordHash: pw, departmentId: d.id },
    { email: 'kd@ajans.test', name: 'Ece Kreatif', role: 'manager', passwordHash: pw, departmentId: d.id },
    { email: 'metin@ajans.test', name: 'Can Metin', role: 'member', passwordHash: pw, departmentId: d.id },
    { email: 'sanat@ajans.test', name: 'Selin Sanat', role: 'member', passwordHash: pw, departmentId: d.id, weeklyCapacityHours: 10 },
  ])}`;
  for (const e of ['admin@ajans.test', 'kd@ajans.test', 'metin@ajans.test', 'sanat@ajans.test']) await login(e);
});
after(async () => { await app.close(); await sql.end(); });

let clientId = '', brandId = '', jobId = '', jobNo = '';
const ids: Record<string, string> = {};

test('müşteri, marka ve iş numarası', async () => {
  const c = await api('admin@ajans.test', 'POST', '/clients', { name: 'Boyner', code: 'boy' });
  assert.equal(c.status, 200); assert.equal(c.body.code, 'BOY'); clientId = c.body.id;
  const b = await api('admin@ajans.test', 'POST', `/clients/${clientId}/brands`, { name: 'Boyner', code: 'BYN' });
  brandId = b.body.id;
  const due = addDays(today(), 30);
  const j1 = await api('admin@ajans.test', 'POST', '/jobs', { brandId, title: 'Yılbaşı filmi', jobType: 'tv_filmi', dueDate: due });
  assert.equal(j1.status, 200, j1.raw);
  jobId = j1.body.id; jobNo = j1.body.jobNo;
  assert.match(jobNo, new RegExp(`^BOY-BYN-${today().slice(0, 4)}-001$`));
  const j2 = await api('admin@ajans.test', 'POST', '/jobs', { brandId, title: 'Sosyal Aralık', jobType: 'sosyal_aylik', dueDate: due });
  assert.match(j2.body.jobNo, /-002$/);
  const tasks = await api('admin@ajans.test', 'GET', `/jobs/${jobId}/tasks`);
  assert.equal(tasks.body.length, 10, 'TV filmi şablonu 10 görev açmalı');
  assert.ok(tasks.body.every((t: { dueDate: string }) => t.dueDate >= today()), 'şablon tarihleri geçmişte olmamalı');
  const dup = await api('admin@ajans.test', 'POST', '/clients', { name: 'Başka', code: 'BOY' });
  assert.equal(dup.status, 409);
});

test('brief onayı aşamayı ilerletir, üye onaylayamaz', async () => {
  await api('metin@ajans.test', 'PUT', `/jobs/${jobId}/brief`, { hedef: 'Yılbaşı satışları', mecralar: ['TV', 'Dijital'] });
  await api('metin@ajans.test', 'POST', `/jobs/${jobId}/brief/gonder`);
  assert.equal((await api('metin@ajans.test', 'POST', `/jobs/${jobId}/brief/onayla`)).status, 403);
  assert.equal((await api('kd@ajans.test', 'POST', `/jobs/${jobId}/brief/onayla`)).status, 200);
  const j = await api('metin@ajans.test', 'GET', `/jobs/${jobId}`);
  assert.equal(j.body.briefStatus, 'onaylandi');
  assert.equal(j.body.stage, 'fikir');
  assert.equal(j.body.brief.hedef, 'Yılbaşı satışları');
});

test('çoklu atama, bağımlılık ve döngü engeli', async () => {
  const a = await api('admin@ajans.test', 'POST', '/tasks', { jobId, title: 'Fikir', estimateHours: 20, dueDate: addDays(today(), 3) });
  const b = await api('admin@ajans.test', 'POST', '/tasks', { jobId, title: 'Sunum' });
  ids.a = a.body.id; ids.b = b.body.id;
  const users = (await api('admin@ajans.test', 'GET', '/users')).body as { id: string; email: string }[];
  const uid = (e: string) => users.find((u) => u.email === e)!.id;
  ids.metin = uid('metin@ajans.test'); ids.sanat = uid('sanat@ajans.test');
  const r = await api('admin@ajans.test', 'PUT', `/tasks/${ids.a}/assignees`, { userIds: [ids.metin, ids.sanat] });
  assert.equal(r.body.assignees.length, 2);
  assert.equal((await api('admin@ajans.test', 'PUT', `/tasks/${ids.b}/dependencies`, { dependsOn: [ids.a] })).status, 200);
  assert.equal((await api('admin@ajans.test', 'PUT', `/tasks/${ids.a}/dependencies`, { dependsOn: [ids.b] })).status, 400);
  assert.equal((await api('admin@ajans.test', 'PATCH', `/tasks/${ids.b}`, { status: 'tamam' })).status, 409);
  const notes = await api('metin@ajans.test', 'GET', '/notifications');
  assert.ok(notes.body.some((n: { title: string }) => n.title.includes('Size görev atandı')));
});

test('zaman girişi, sayaç, gönderme ve onay', async () => {
  const e = await api('metin@ajans.test', 'POST', '/time', { jobId, taskId: ids.a, date: today(), minutes: 90, note: 'fikir' });
  assert.equal(e.status, 200);
  const s = await api('metin@ajans.test', 'POST', '/time/timer/start', { jobId, taskId: ids.a });
  assert.ok(s.body.running);
  await api('metin@ajans.test', 'POST', '/time/timer/stop');
  const list = await api('metin@ajans.test', 'GET', `/time?from=${today()}&to=${today()}`);
  assert.equal(list.body.length, 1, 'aynı gün aynı görev tek kayıtta toplanmalı');
  assert.ok(list.body[0].minutes >= 91);
  const sub = await api('metin@ajans.test', 'POST', '/time/submit', { weekStart: today() });
  assert.equal(sub.body.submitted, 1);
  assert.equal((await api('metin@ajans.test', 'GET', '/time/approvals')).status, 403);
  const pend = await api('kd@ajans.test', 'GET', '/time/approvals');
  assert.equal(pend.body.length, 1);
  await api('kd@ajans.test', 'POST', '/time/review', { ids: [pend.body[0].id], decision: 'onaylandi' });
  assert.equal((await api('metin@ajans.test', 'DELETE', `/time/${pend.body[0].id}`)).status, 409);
  assert.equal((await api('metin@ajans.test', 'GET', `/time?from=${today()}&to=${today()}&userId=${ids.sanat}`)).status, 403);
});

test('kapasite hesabı aşırı yüklemeyi gösterir', async () => {
  const c = await api('admin@ajans.test', 'GET', `/capacity?from=${today()}&weeks=2`);
  assert.equal(c.status, 200);
  const sanat = c.body.users.find((u: { id: string }) => u.id === ids.sanat);
  const planned = sanat.weeks.reduce((s: number, w: { planned: number }) => s + w.planned, 0);
  // 20 saatlik görev iki kişiye bölünür; Can'ın girdiği ~1,5 saat düşülür
  assert.ok(planned > 8 && planned < 10, `planlanan ${planned}`);
});

test('revizyon ve onay akışı, müşteri linki', async () => {
  const png = Buffer.from('89504e470d0a1a0a', 'hex');
  const up = multipart({ title: 'Afiş' }, { name: 'afis v1.png', type: 'image/png', data: png });
  const r = await app.inject({ method: 'POST', url: `/api/jobs/${jobId}/assets`, ...up, headers: { ...up.headers, cookie: cookies['sanat@ajans.test'] } });
  assert.equal(r.statusCode, 200, r.body);
  const assetId = JSON.parse(r.body).id;
  assert.equal((await api('sanat@ajans.test', 'POST', `/assets/${assetId}/send`)).status, 409, 'iç onaysız gönderilemez');
  const d = await api('sanat@ajans.test', 'GET', `/assets/${assetId}`);
  const v1 = d.body.versions[0].id;
  await api('kd@ajans.test', 'POST', `/versions/${v1}/annotations`, { body: 'Logo büyüsün', x: 0.5, y: 0.2 });
  await api('kd@ajans.test', 'POST', `/assets/${assetId}/internal-decision`, { decision: 'onay' });
  const sent = await api('kd@ajans.test', 'POST', `/assets/${assetId}/send`);
  assert.equal(sent.status, 200); assert.equal(sent.body.round, 1);

  const pub = await app.inject({ method: 'GET', url: `/api/public/proof/${sent.body.token}` });
  const pv = JSON.parse(pub.body);
  assert.equal(pv.versions.length, 1);
  assert.equal(pv.annotations.length, 0, 'iç notlar müşteriye görünmemeli');
  const f = await app.inject({ method: 'GET', url: `/api/public/proof/${sent.body.token}/file/${v1}` });
  assert.equal(f.statusCode, 200); assert.equal(f.headers['content-type'], 'image/png');
  await app.inject({ method: 'POST', url: `/api/public/proof/${sent.body.token}/annotations`, payload: { name: 'Ayşe (Boyner)', versionId: v1, body: 'Fiyatı kaldıralım', x: 0.1, y: 0.9 } });
  const dec = await app.inject({ method: 'POST', url: `/api/public/proof/${sent.body.token}/decision`, payload: { name: 'Ayşe (Boyner)', decision: 'revizyon', note: 'Notlara bakın' } });
  assert.equal(dec.statusCode, 200);

  // v2 → iç onay → müşteri onayı
  const up2 = multipart({}, { name: 'afis v2.png', type: 'image/png', data: png });
  const r2 = await app.inject({ method: 'POST', url: `/api/assets/${assetId}/versions`, ...up2, headers: { ...up2.headers, cookie: cookies['sanat@ajans.test'] } });
  assert.equal(JSON.parse(r2.body).version, 2);
  await api('kd@ajans.test', 'POST', `/assets/${assetId}/internal-decision`, { decision: 'onay' });
  const sent2 = await api('kd@ajans.test', 'POST', `/assets/${assetId}/send`);
  assert.equal(sent2.body.round, 2);
  await app.inject({ method: 'POST', url: `/api/public/proof/${sent2.body.token}/decision`, payload: { name: 'Ayşe (Boyner)', decision: 'onay' } });
  const fin = await api('kd@ajans.test', 'GET', `/assets/${assetId}`);
  assert.equal(fin.body.status, 'onaylandi');
  assert.equal(fin.body.lockedVersionId, fin.body.versions[1].id);
  const up3 = multipart({}, { name: 'v3.png', type: 'image/png', data: png });
  const r3 = await app.inject({ method: 'POST', url: `/api/assets/${assetId}/versions`, ...up3, headers: { ...up3.headers, cookie: cookies['sanat@ajans.test'] } });
  assert.equal(r3.statusCode, 409, 'onaylı dosyaya versiyon eklenemez');
  const bad = await app.inject({ method: 'GET', url: `/api/public/proof/yanlis-token` });
  assert.equal(bad.statusCode, 404);
});

test('panolar ve dışa aktarma', async () => {
  const me = await api('metin@ajans.test', 'GET', '/dashboard/me');
  assert.equal(me.status, 200); assert.ok(me.body.tasks.length >= 1);
  const tr = await api('admin@ajans.test', 'GET', '/dashboard/traffic');
  assert.equal(tr.status, 200, tr.raw);
  assert.ok(tr.body.clientHours.length === 1);
  const csv = await app.inject({ method: 'GET', url: `/api/export/time.csv?from=${addDays(today(), -7)}&to=${today()}`, headers: { cookie: cookies['admin@ajans.test'] } });
  assert.equal(csv.statusCode, 200); assert.ok(csv.body.includes(jobNo));
  const s = await api('metin@ajans.test', 'GET', '/search?q=Yılbaşı');
  assert.equal(s.body.jobs.length, 1);
});
