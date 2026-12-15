import type { FastifyPluginAsync } from 'fastify';
import { config } from '../config.js';
import { subscribe } from '../services/events.js';

export const streamRoutes: FastifyPluginAsync = async (app) => {
  app.get('/stream', async (request, reply) => {
    const origin = request.headers.origin;
    const allowedOrigins = config.CORS_ORIGIN.split(',').map((value) => value.trim());
    const corsHeaders = origin && allowedOrigins.includes(origin)
      ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Credentials': 'true', Vary: 'Origin' }
      : {};
    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
      ...corsHeaders,
    });
    reply.raw.write(`event: connected\ndata: ${JSON.stringify({ at: new Date().toISOString() })}\n\n`);
    const unsubscribe = subscribe((event) => reply.raw.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`));
    const heartbeat = setInterval(() => reply.raw.write(`: heartbeat ${Date.now()}\n\n`), 20_000);
    request.raw.on('close', () => { clearInterval(heartbeat); unsubscribe(); });
    await new Promise<void>((resolve) => request.raw.on('close', resolve));
  });
};
