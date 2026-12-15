import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { prisma } from '../database/prisma.js';
import { jsonSafe } from '../utils/json.js';

const dateParams = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) });

export const reportRoutes: FastifyPluginAsync = async (app) => {
  app.get('/reports/latest', async (_request, reply) => {
    const report = await prisma.dailyAiReport.findFirst({ orderBy: [{ publishedAt: 'desc' }, { createdAt: 'desc' }], include: { session: true } });
    return report ? jsonSafe(report) : reply.code(404).send({ error: 'No reports have been generated yet' });
  });

  app.get('/reports', async () => jsonSafe(await prisma.dailyAiReport.findMany({ orderBy: { createdAt: 'desc' }, take: 100, include: { session: { select: { sessionDate: true, status: true, completeness: true } } } })));

  app.get('/reports/:date', async (request, reply) => {
    const { date } = dateParams.parse(request.params);
    const report = await prisma.dailyAiReport.findFirst({ where: { session: { sessionDate: new Date(`${date}T00:00:00.000Z`) } }, include: { session: true } });
    return report ? jsonSafe(report) : reply.code(404).send({ error: `No report found for ${date}` });
  });
};
