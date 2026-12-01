import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { requireRole, STAFF } from '../lib/auth.js';
import { computeCapacity } from '../lib/capacity.js';
import { today } from '../lib/dates.js';

const routes: FastifyPluginAsync = async (app) => {
  app.get('/capacity', { preHandler: requireRole(...STAFF) }, async (req) => {
    const q = z.object({
      from: z.string().date().optional(), weeks: z.coerce.number().int().min(1).max(26).default(6),
      departmentId: z.string().uuid().optional(),
    }).parse(req.query);
    return computeCapacity(q.from ?? today(), q.weeks, q.departmentId);
  });
};
export default routes;
