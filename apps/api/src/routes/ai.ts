import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { prisma } from '../database/prisma.js';
import { chatRequestSchema, runResearchChat } from '../services/groq/chat.js';
import { jsonSafe } from '../utils/json.js';

const conversationsQuery = z.object({ limit: z.coerce.number().int().min(1).max(100).default(20) });

export const aiRoutes: FastifyPluginAsync = async (app) => {
  app.post('/ai/chat', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (request) => {
    return jsonSafe(await runResearchChat(chatRequestSchema.parse(request.body)));
  });

  app.get('/ai/conversations', async (request) => {
    const { limit } = conversationsQuery.parse(request.query);
    return jsonSafe(await prisma.aiConversation.findMany({ orderBy: { updatedAt: 'desc' }, take: limit, include: { messages: { orderBy: { createdAt: 'asc' } } } }));
  });
};
