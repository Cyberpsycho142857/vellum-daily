import { Hono } from 'hono';
import type { TaskRequest, TaskResponse } from '@devvit/web/server';
import { context } from '@devvit/web/server';
import { ensureDailyPost } from '../core/post.ts';

export const schedulerRoutes = new Hono();

schedulerRoutes.post('/daily-post', async (c) => {
  let taskName = 'daily-shadowbox-post';
  try {
    const rawText = await c.req.text();
    if (rawText.trim().length > 0) {
      const input = JSON.parse(rawText) as Partial<TaskRequest>;
      if (typeof input?.name === 'string' && input.name.length > 0) {
        taskName = input.name;
      }
    }
  } catch {
    return c.json({ ok: false, error: 'Invalid scheduler task payload' }, 400);
  }

  try {
    const result = await ensureDailyPost();
    console.info(
      `[scheduler:${taskName}] r/${context.subredditName} day=${result.dayKey} created=${result.created} postId=${result.postId}`
    );
    return c.json<TaskResponse>({}, 200);
  } catch (error) {
    console.error(`[scheduler:${taskName}] Failed to create daily post:`, error);
    return c.json({ ok: false, error: 'Failed to publish scheduled daily post' }, 500);
  }
});
