import { sql } from '../db.js';

export async function notify(userIds: Iterable<string>, title: string, link: string, exceptUserId?: string) {
  const ids = [...new Set(userIds)].filter((id) => id && id !== exceptUserId);
  if (!ids.length) return;
  await sql`insert into notifications ${sql(ids.map((userId) => ({ userId, title, link })))}`;
}

// "@Ayşe Yılmaz" ya da "@ayse" biçimindeki bahsetmeleri kullanıcı kimliklerine çevirir.
export async function mentionedUserIds(body: string): Promise<string[]> {
  if (!body.includes('@')) return [];
  const users = await sql<{ id: string; name: string; email: string }[]>`select id, name, email from users where active and role <> 'client'`;
  const lower = body.toLocaleLowerCase('tr');
  return users
    .filter((u) => lower.includes('@' + u.name.toLocaleLowerCase('tr')) || lower.includes('@' + u.email.split('@')[0].toLocaleLowerCase('tr')))
    .map((u) => u.id);
}
