import { Hono } from 'hono';
import type { OnAppInstallRequest, TriggerResponse } from '@devvit/web/shared';
import { context } from '@devvit/web/server';
import { ensureDailyPost } from '../core/post.ts';

export const triggers = new Hono();

triggers.post('/on-app-install', async (c) => {
  let triggerType = 'OnAppInstall';
  try {
    const input = await c.req.json<Partial<OnAppInstallRequest>>();
    if (typeof input?.type === 'string' && input.type.length > 0) {
      triggerType = input.type;
    }
  } catch {
    return c.json<TriggerResponse>(
      { status: 'error', message: 'Invalid onAppInstall request payload' },
      400
    );
  }

  try {
    const result = await ensureDailyPost();
    const message = result.created
      ? `Vellum post created in r/${context.subredditName} (${result.postId}, trigger: ${triggerType})`
      : `Vellum Daily #${String(result.dayNumber).padStart(3, '0')} already posted in r/${context.subredditName} (${result.postId}, trigger: ${triggerType})`;

    return c.json<TriggerResponse>({ status: 'success', message }, 200);
  } catch (error) {
    console.error(`Error creating Vellum install post: ${error}`);
    return c.json<TriggerResponse>({ status: 'error', message: 'Failed to create post' }, 400);
  }
});
