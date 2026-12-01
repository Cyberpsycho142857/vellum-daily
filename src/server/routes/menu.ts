import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { createPost } from '../core/post.ts';

export const menu = new Hono();

menu.post('/post-create', async (c) => {
  try {
    const { navigateUrl } = await createPost();
    return c.json<UiResponse>({ navigateTo: navigateUrl }, 200);
  } catch (error) {
    console.error(`Error creating Vellum post: ${error}`);
    return c.json<UiResponse>({ showToast: 'Failed to create Vellum post' }, 400);
  }
});
