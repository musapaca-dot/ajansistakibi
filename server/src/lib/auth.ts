import type { FastifyReply, FastifyRequest } from 'fastify';

export type Role = 'admin' | 'manager' | 'traffic' | 'member' | 'client';
export interface AuthUser { id: string; role: Role; name: string; clientId: string | null }

declare module '@fastify/jwt' {
  interface FastifyJWT { payload: AuthUser; user: AuthUser }
}

export const STAFF: Role[] = ['admin', 'manager', 'traffic', 'member'];
export const PLANNERS: Role[] = ['admin', 'manager', 'traffic'];

export function requireRole(...roles: Role[]) {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    try {
      await req.jwtVerify();
    } catch {
      return reply.code(401).send({ error: 'Oturum açmanız gerekiyor' });
    }
    if (roles.length && !roles.includes(req.user.role)) {
      return reply.code(403).send({ error: 'Bu işlem için yetkiniz yok' });
    }
  };
}

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export const notFound = (what = 'Kayıt') => new HttpError(404, `${what} bulunamadı`);
export const forbidden = () => new HttpError(403, 'Bu işlem için yetkiniz yok');
