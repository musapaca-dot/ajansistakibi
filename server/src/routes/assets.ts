import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { sql } from '../db.js';
import { requireRole, STAFF, notFound, forbidden, HttpError } from '../lib/auth.js';
import { storage } from '../lib/storage.js';
import { notify } from '../lib/notify.js';
import { saveVersion, assetDetail, clientDecision, newToken } from '../lib/proof.js';
import { config } from '../config.js';
import { jobMemberIds } from './jobs.js';

// Müşteri kullanıcısı yalnızca kendi müşterisinin, kendisine gönderilmiş dosyalarını görebilir
async function assertAssetAccess(req: FastifyRequest, assetId: string) {
  if (req.user.role !== 'client') return false;
  const [a] = await sql`select j.client_id, a.status from assets a join jobs j on j.id = a.job_id where a.id = ${assetId}`;
  if (!a) throw notFound('Dosya');
  if (a.clientId !== req.user.clientId || !['musteri_incelemesi', 'onaylandi', 'revizyon_istendi'].includes(a.status)) throw forbidden();
  return true;
}

const routes: FastifyPluginAsync = async (app) => {
  app.get('/jobs/:id/assets', { preHandler: requireRole(...STAFF) }, async (req) => {
    const { id } = req.params as { id: string };
    return sql`
      select a.*, lv.id as latest_version_id, lv.version as latest_version, lv.mime, lv.file_name, lv.created_at as latest_at,
             (select count(*)::int from annotations n join asset_versions v on v.id = n.version_id where v.asset_id = a.id and not n.resolved) as open_notes
      from assets a
      left join lateral (select * from asset_versions v where v.asset_id = a.id order by version desc limit 1) lv on true
      where a.job_id = ${id} order by a.created_at desc`;
  });

  app.post('/jobs/:id/assets', { preHandler: requireRole(...STAFF) }, async (req) => {
    const { id } = req.params as { id: string };
    const parts = req.parts();
    let title = '', taskId: string | null = null, version = null as null | Record<string, unknown>, assetId = '';
    for await (const part of parts) {
      if (part.type === 'field') {
        if (part.fieldname === 'title') title = String(part.value);
        if (part.fieldname === 'taskId' && part.value) taskId = String(part.value);
      } else if (part.type === 'file') {
        if (!assetId) {
          const [a] = await sql`insert into assets ${sql({ jobId: id, taskId, title: title || part.filename, createdBy: req.user.id })} returning id`;
          assetId = a.id;
        }
        version = await saveVersion(assetId, part, req.user.id);
      }
    }
    if (!assetId || !version) throw new HttpError(400, 'Dosya yüklenmedi');
    const [j] = await sql`select owner_id, job_no from jobs where id = ${id}`;
    if (j?.ownerId) await notify([j.ownerId], `İç onay bekliyor: ${j.jobNo} ${title}`, `/onay/${assetId}`, req.user.id);
    return { id: assetId, version };
  });

  app.post('/assets/:id/versions', { preHandler: requireRole(...STAFF) }, async (req) => {
    const { id } = req.params as { id: string };
    const [a] = await sql`select status, title, job_id from assets where id = ${id}`;
    if (!a) throw notFound('Dosya');
    if (a.status === 'onaylandi') throw new HttpError(409, 'Onaylanmış dosyaya yeni versiyon eklenemez. Yeni bir dosya açın.');
    const file = await req.file();
    if (!file) throw new HttpError(400, 'Dosya yüklenmedi');
    const v = await saveVersion(id, file, req.user.id);
    await sql`update assets set status = 'ic_inceleme' where id = ${id}`;
    const [j] = await sql`select owner_id, job_no from jobs where id = ${a.jobId}`;
    if (j?.ownerId) await notify([j.ownerId], `Yeni versiyon (v${v.version}) iç onay bekliyor: ${a.title}`, `/onay/${id}`, req.user.id);
    return v;
  });

  app.get('/assets/:id', { preHandler: requireRole() }, async (req) => {
    const { id } = req.params as { id: string };
    const clientView = await assertAssetAccess(req, id);
    return assetDetail(id, { clientView });
  });

  app.patch('/assets/:id', { preHandler: requireRole(...STAFF) }, async (req) => {
    const { id } = req.params as { id: string };
    const b = z.object({ title: z.string().min(1) }).parse(req.body);
    await sql`update assets set title = ${b.title} where id = ${id}`;
    return { ok: true };
  });
  app.delete('/assets/:id', { preHandler: requireRole('admin', 'manager', 'traffic') }, async (req) => {
    const { id } = req.params as { id: string };
    await sql`delete from assets where id = ${id}`;
    return { ok: true };
  });

  app.get('/files/:versionId', { preHandler: requireRole() }, async (req, reply) => {
    const { versionId } = req.params as { versionId: string };
    const [v] = await sql`select * from asset_versions where id = ${versionId}`;
    if (!v) throw notFound('Dosya');
    if (await assertAssetAccess(req, v.assetId)) {
      const [sent] = await sql`select 1 from share_links_versions where version_id = ${versionId}`;
      if (!sent) throw forbidden();
    }
    reply.header('content-type', v.mime).header('content-disposition', `inline; filename*=UTF-8''${encodeURIComponent(v.fileName)}`);
    return reply.send(await storage.get(v.fileKey));
  });

  app.post('/versions/:id/annotations', { preHandler: requireRole() }, async (req) => {
    const { id } = req.params as { id: string };
    const b = z.object({
      body: z.string().min(1).max(5000), x: z.number().min(0).max(1).nullable().optional(), y: z.number().min(0).max(1).nullable().optional(),
      page: z.number().int().min(1).nullable().optional(), timeSec: z.number().min(0).nullable().optional(),
    }).parse(req.body);
    const [v] = await sql`select v.asset_id, a.status from asset_versions v join assets a on a.id = v.asset_id where v.id = ${id}`;
    if (!v) throw notFound('Versiyon');
    const clientView = await assertAssetAccess(req, v.assetId);
    const internal = !clientView && v.status !== 'musteri_incelemesi';
    const [n] = await sql`insert into annotations ${sql({
      versionId: id, authorId: req.user.id, authorName: req.user.name, x: b.x ?? null, y: b.y ?? null,
      page: b.page ?? null, timeSec: b.timeSec ?? null, body: b.body, internal,
    })} returning *`;
    return n;
  });
  app.patch('/annotations/:id', { preHandler: requireRole(...STAFF) }, async (req) => {
    const { id } = req.params as { id: string };
    const b = z.object({ resolved: z.boolean(), body: z.string().min(1) }).partial().parse(req.body);
    const [n] = await sql`update annotations set ${sql(b)} where id = ${id} returning *`;
    if (!n) throw notFound('Not');
    return n;
  });

  // İç onay (kreatif direktör / yönetici / trafik)
  app.post('/assets/:id/internal-decision', { preHandler: requireRole('admin', 'manager', 'traffic') }, async (req) => {
    const { id } = req.params as { id: string };
    const b = z.object({ decision: z.enum(['onay', 'revizyon']), note: z.string().default('') }).parse(req.body);
    const [a] = await sql`select status, title, job_id from assets where id = ${id}`;
    if (!a) throw notFound('Dosya');
    if (a.status !== 'ic_inceleme') throw new HttpError(409, 'Dosya iç incelemede değil');
    const [v] = await sql`select id, uploaded_by from asset_versions where asset_id = ${id} order by version desc limit 1`;
    await sql.begin(async (tx) => {
      await tx`insert into approvals ${tx({ assetId: id, versionId: v.id, stage: 'ic', decision: b.decision, byUserId: req.user.id, byName: req.user.name, note: b.note })}`;
      await tx`update assets set status = ${b.decision === 'onay' ? 'ic_onayli' : 'revizyon_istendi'} where id = ${id}`;
    });
    if (v.uploadedBy) await notify([v.uploadedBy], b.decision === 'onay' ? `İç onay verildi: ${a.title}` : `İç revizyon istendi: ${a.title}`, `/onay/${id}`, req.user.id);
    return { ok: true };
  });

  // Müşteriye gönder: revizyon turunu artırır, paylaşım linki üretir
  app.post('/assets/:id/send', { preHandler: requireRole(...STAFF) }, async (req) => {
    const { id } = req.params as { id: string };
    const b = z.object({ days: z.number().int().min(1).max(90).default(30) }).parse(req.body ?? {});
    const [a] = await sql`select a.status, a.title, a.round, a.job_id, j.client_id, j.revision_limit, j.job_no
                          from assets a join jobs j on j.id = a.job_id where a.id = ${id}`;
    if (!a) throw notFound('Dosya');
    if (a.status !== 'ic_onayli') throw new HttpError(409, 'Müşteriye göndermeden önce iç onay gerekli');
    const [v] = await sql`select id, version from asset_versions where asset_id = ${id} order by version desc limit 1`;
    const token = newToken();
    const round = a.round + 1;
    await sql.begin(async (tx) => {
      await tx`update assets set status = 'musteri_incelemesi', round = ${round} where id = ${id}`;
      await tx`insert into share_links_versions ${tx({ assetId: id, versionId: v.id, sentBy: req.user.id })} on conflict do nothing`;
      await tx`insert into share_links ${tx({ token, assetId: id, createdBy: req.user.id, expiresAt: new Date(Date.now() + b.days * 86400000) })}`;
    });
    const clients = await sql`select id from users where role = 'client' and client_id = ${a.clientId} and active`;
    await notify(clients.map((c) => c.id), `Onayınızı bekleyen dosya: ${a.title} (v${v.version})`, `/onay/${id}`);
    const overLimit = round > a.revisionLimit;
    if (overLimit) {
      await notify(await jobMemberIds(a.jobId), `${a.jobNo} "${a.title}" revizyon limiti aşıldı (${round}/${a.revisionLimit}). Ek ücret konuşulmalı.`, `/onay/${id}`);
    }
    return { token, url: `${config.publicUrl}/p/${token}`, round, revisionLimit: a.revisionLimit, overLimit };
  });

  // Giriş yapmış müşteri kullanıcısının kararı
  app.post('/assets/:id/client-decision', { preHandler: requireRole('client', 'admin', 'manager', 'traffic', 'member') }, async (req) => {
    const { id } = req.params as { id: string };
    const b = z.object({ decision: z.enum(['onay', 'revizyon']), note: z.string().default(''), onBehalfOf: z.string().optional() }).parse(req.body);
    await assertAssetAccess(req, id);
    // Ajans çalışanı, müşterinin e-posta/telefonla verdiği kararı onun adına kaydedebilir
    const name = req.user.role === 'client' ? req.user.name : `${b.onBehalfOf || 'Müşteri'} (kaydeden: ${req.user.name})`;
    await clientDecision(id, b.decision, name, req.user.id, b.note);
    return { ok: true };
  });

  // Müşteri portalı listesi
  app.get('/portal/assets', { preHandler: requireRole('client') }, async (req) => {
    return sql`
      select a.id, a.title, a.status, a.round, j.job_no, j.title as job_title, b.name as brand_name,
             (select max(sent_at) from share_links_versions s where s.asset_id = a.id) as sent_at
      from assets a join jobs j on j.id = a.job_id join brands b on b.id = j.brand_id
      where j.client_id = ${req.user.clientId} and a.status in ('musteri_incelemesi','onaylandi','revizyon_istendi')
      order by (a.status = 'musteri_incelemesi') desc, sent_at desc nulls last`;
  });

  // Onay bekleyenler (ajans içi)
  app.get('/approvals/pending', { preHandler: requireRole(...STAFF) }, async () => {
    return sql`
      select a.id, a.title, a.status, a.round, j.revision_limit, j.job_no, j.title as job_title, j.id as job_id, c.name as client_name,
             (select max(created_at) from asset_versions v where v.asset_id = a.id) as updated_at
      from assets a join jobs j on j.id = a.job_id join clients c on c.id = j.client_id
      where a.status in ('ic_inceleme','ic_onayli','musteri_incelemesi','revizyon_istendi')
      order by updated_at desc`;
  });
};
export default routes;
