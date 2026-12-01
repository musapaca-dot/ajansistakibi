import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { sql } from '../db.js';
import { HttpError, notFound } from '../lib/auth.js';
import { storage } from '../lib/storage.js';
import { assetDetail, clientDecision } from '../lib/proof.js';

// Giriş yapmadan, e-postadaki linkten müşteri onayı
async function resolveToken(token: string) {
  const [l] = await sql`select asset_id, expires_at from share_links where token = ${token}`;
  if (!l) throw notFound('Link');
  if (new Date(l.expiresAt) < new Date()) throw new HttpError(410, 'Bu linkin süresi dolmuş. Ajansınızdan yeni link isteyin.');
  return l.assetId as string;
}

const routes: FastifyPluginAsync = async (app) => {
  app.get('/public/proof/:token', async (req) => {
    const assetId = await resolveToken((req.params as { token: string }).token);
    const d = await assetDetail(assetId, { clientView: true });
    // Paylaşılan görünümde iç alanları gizle
    return {
      id: d.id, title: d.title, status: d.status, round: d.round, jobNo: d.jobNo, jobTitle: d.jobTitle,
      clientName: d.clientName, brandName: d.brandName, versions: d.versions.map((v: Record<string, unknown>) => ({ id: v.id, version: v.version, fileName: v.fileName, mime: v.mime, createdAt: v.createdAt })),
      annotations: d.annotations, approvals: d.approvals,
    };
  });

  app.get('/public/proof/:token/file/:versionId', async (req, reply) => {
    const { token, versionId } = req.params as { token: string; versionId: string };
    const assetId = await resolveToken(token);
    const [v] = await sql`select v.* from asset_versions v join share_links_versions s on s.version_id = v.id
                          where v.id = ${versionId} and v.asset_id = ${assetId}`;
    if (!v) throw notFound('Dosya');
    reply.header('content-type', v.mime).header('content-disposition', `inline; filename*=UTF-8''${encodeURIComponent(v.fileName)}`);
    return reply.send(await storage.get(v.fileKey));
  });

  app.post('/public/proof/:token/annotations', async (req) => {
    const assetId = await resolveToken((req.params as { token: string }).token);
    const b = z.object({
      name: z.string().min(2).max(100), versionId: z.string().uuid(), body: z.string().min(1).max(5000),
      x: z.number().min(0).max(1).nullable().optional(), y: z.number().min(0).max(1).nullable().optional(),
      page: z.number().int().min(1).nullable().optional(), timeSec: z.number().min(0).nullable().optional(),
    }).parse(req.body);
    const [ok] = await sql`select 1 from share_links_versions where version_id = ${b.versionId} and asset_id = ${assetId}`;
    if (!ok) throw notFound('Versiyon');
    const [n] = await sql`insert into annotations ${sql({
      versionId: b.versionId, authorId: null, authorName: b.name, x: b.x ?? null, y: b.y ?? null,
      page: b.page ?? null, timeSec: b.timeSec ?? null, body: b.body, internal: false,
    })} returning *`;
    return n;
  });

  app.post('/public/proof/:token/decision', async (req) => {
    const assetId = await resolveToken((req.params as { token: string }).token);
    const b = z.object({ name: z.string().min(2).max(100), decision: z.enum(['onay', 'revizyon']), note: z.string().max(5000).default('') }).parse(req.body);
    await clientDecision(assetId, b.decision, b.name, null, b.note);
    return { ok: true };
  });
};
export default routes;
