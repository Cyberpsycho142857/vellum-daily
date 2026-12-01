import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import { createServer, getServerPort } from '@devvit/web/server';
import { api } from './routes/api.ts';
import { menu } from './routes/menu.ts';
import { schedulerRoutes } from './routes/scheduler.ts';
import { triggers } from './routes/triggers.ts';

const app = new Hono();
const internal = new Hono();

internal.route('/menu', menu);
internal.route('/triggers', triggers);
internal.route('/scheduler', schedulerRoutes);

app.route('/api', api);
app.route('/internal', internal);

app.notFound((c) => c.json({ ok: false, error: 'Not found' }, 404));

app.onError((err, c) => {
  console.error('Unhandled Vellum server error:', err);
  return c.json({ ok: false, error: 'Internal server error' }, 500);
});

serve({
  fetch: app.fetch,
  createServer,
  port: getServerPort(),
});
