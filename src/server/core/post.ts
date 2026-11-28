import { reddit } from '@devvit/web/server';
import { getDayNumber, getTodayUtcDayKey } from '../../shared/levels.ts';

export const createPost = async () => {
  const dayKey = getTodayUtcDayKey();
  const dayNumber = getDayNumber(dayKey);
  return await reddit.submitCustomPost({
    title: `VELLUM #${String(dayNumber).padStart(3, '0')} — Daily Cut-Paper Shadowbox`,
  });
};
