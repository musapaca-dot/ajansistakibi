import { randomBytes } from 'node:crypto';
import type { MultipartFile } from '@fastify/multipart';
import { sql } from '../db.js';
import { storage } from './storage.js';
import { HttpError, notFound } from './auth.js';
import { notify } from './notify.js';

export async function saveVersion(assetId: string, file: MultipartFile, userId: string | null) {
  const buf = await file.toBuffer();
  if (file.file.truncated) throw new HttpError(413, 'Dosya çok büyük');
  const [m] = await sql`select coalesce(max(version), 0) + 1 as v from asset_versions where asset_id = ${assetId}`;
  const version = Number(m.v);
  const safe = file.filename.replace(/[^\w.\-]+/g, '_').slice(-120) || 'dosya';
  const key = `assets/${assetId}/v${version}/${safe}`;
  await storage.put(key, buf, file.mimetype);
  const [v] = await sql`insert into asset_versions ${sql({
    assetId, version, fileKey: key, fileName: file.filename, mime: file.mimetype, size: buf.length, uploadedBy: userId,
  })} returning *`;
  return v;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function assetDetail(assetId: string, opts: { clientView: boolean }): Promise<Record<string, any>> {
  const [asset] = await sql`
    select a.*, j.job_no, j.title as job_title, j.revision_limit, j.client_id, j.id as job_id, c.name as client_name, b.name as brand_name
    from assets a join jobs j on j.id = a.job_id join clients c on c.id = j.client_id join brands b on b.id = j.brand_id
    where a.id = ${assetId}`;
  if (!asset) throw notFound('Dosya');
  let versions = await sql`select v.*, u.name as uploaded_by_name from asset_versions v left join users u on u.id = v.uploaded_by
                           where v.asset_id = ${assetId} order by v.version`;
  if (opts.clientView) {
    // Müşteri yalnızca kendisine gönderilmiş versiyonları görür
    const sent = await sql`select version_id from share_links_versions where asset_id = ${assetId}`;
    const ids = new Set(sent.map((s) => s.versionId));
    versions = versions.filter((v) => ids.has(v.id)) as typeof versions;
  }
  const vIds = versions.map((v) => v.id);
  const annotations = vIds.length
    ? await sql`select * from annotations where version_id in ${sql(vIds)} ${opts.clientView ? sql`and not internal` : sql``} order by created_at`
    : [];
  const approvals = await sql`select * from approvals where asset_id = ${assetId} ${opts.clientView ? sql`and stage = 'musteri'` : sql``} order by created_at`;
  return { ...asset, versions, annotations, approvals, overLimit: asset.round > asset.revisionLimit };
}

export async function clientDecision(assetId: string, decision: 'onay' | 'revizyon', byName: string, byUserId: string | null, note: string) {
  const [a] = await sql`select a.status, a.title, a.job_id, j.job_no from assets a join jobs j on j.id = a.job_id where a.id = ${assetId}`;
  if (!a) throw notFound('Dosya');
  if (a.status !== 'musteri_incelemesi') throw new HttpError(409, 'Bu dosya şu anda müşteri onayında değil');
  const [v] = await sql`select id from asset_versions where asset_id = ${assetId} order by version desc limit 1`;
  await sql.begin(async (tx) => {
    await tx`insert into approvals ${tx({ assetId, versionId: v.id, stage: 'musteri', decision, byUserId, byName, note })}`;
    if (decision === 'onay') await tx`update assets set status = 'onaylandi', locked_version_id = ${v.id} where id = ${assetId}`;
    else await tx`update assets set status = 'revizyon_istendi' where id = ${assetId}`;
  });
  const members = await sql`select user_id from job_members where job_id = ${a.jobId} union select owner_id from jobs where id = ${a.jobId} and owner_id is not null`;
  await notify(members.map((m) => m.userId),
    decision === 'onay' ? `Müşteri onayladı: ${a.jobNo} ${a.title}` : `Müşteri revizyon istedi: ${a.jobNo} ${a.title}`,
    `/onay/${assetId}`);
}

export const newToken = () => randomBytes(24).toString('base64url');
