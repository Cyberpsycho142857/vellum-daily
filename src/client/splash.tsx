import React, { StrictMode, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { requestExpandedMode } from '@devvit/web/client';
import { ArrowRight, Flame, Stack } from '@phosphor-icons/react';
import './index.css';
import { getDailyShadowboxes, getDayNumber, getTodayUtcDayKey } from '../shared/levels.ts';
import { ShadowboxCanvas } from './components/ShadowboxCanvas.tsx';
import { fetchSplashSummary } from './lib/apiClient.ts';

export const VellumSplash: React.FC = () => {
  const dayKey = useMemo(() => getTodayUtcDayKey(), []);
  const dayNumber = useMemo(() => getDayNumber(dayKey), [dayKey]);
  const showcase = useMemo(() => getDailyShadowboxes(dayKey)[2]!, [dayKey]);

  const [visibleCount, setVisibleCount] = useState(1);
  const [craftersToday, setCraftersToday] = useState<number | null>(null);
  const [streak, setStreak] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    void fetchSplashSummary(dayKey).then((res) => {
      if (cancelled) return;
      setCraftersToday(res.craftersToday);
      setStreak(res.streak);
    });
    return () => {
      cancelled = true;
    };
  }, [dayKey]);

  useEffect(() => {
    const id = window.setInterval(() => {
      setVisibleCount((prev) => (prev >= showcase.targetSheets.length ? 1 : prev + 1));
    }, 1350);
    return () => window.clearInterval(id);
  }, [showcase.targetSheets.length]);

  const currentSheets = useMemo(
    () => showcase.targetSheets.slice(0, visibleCount),
    [showcase.targetSheets, visibleCount]
  );

  const handleOpenAtelier = async (e: React.MouseEvent<HTMLButtonElement>) => {
    try {
      await requestExpandedMode(e.nativeEvent, 'game');
    } catch {
      window.location.href = '/game.html';
    }
  };

  return (
    <div className="atelier-desk flex h-dvh w-full items-center justify-center overflow-hidden p-2 sm:p-4">
      <div className="atelier-card flex max-h-full w-full max-w-[660px] flex-col items-center justify-center gap-2.5 rounded-2xl p-3 min-[460px]:flex-row min-[460px]:gap-5 min-[460px]:rounded-3xl min-[460px]:p-4 sm:gap-6 sm:p-5">
        <div className="flex w-[min(34dvh,124px)] shrink-0 flex-col items-center gap-1 min-[460px]:w-[min(56dvh,220px)] min-[460px]:gap-1.5">
          <ShadowboxCanvas
            sheets={currentSheets}
            animatedSprings
            ariaLabel={`Vellum Daily #${dayNumber}: ${showcase.stageName}`}
          />
          <div className="w-full text-center">
            <div className="font-editorial truncate text-[11px] leading-tight font-semibold text-[#1e1b18] italic min-[460px]:text-xs sm:text-sm">
              «{showcase.stageName}»
            </div>
            {showcase.artMovement && (
              <div className="hidden truncate text-[10px] font-medium text-[#726a5f] [@media(min-height:430px)]:block">
                {showcase.artMovement}
              </div>
            )}
          </div>
        </div>

        <div className="flex min-w-0 flex-1 flex-col items-center text-center min-[460px]:items-start min-[460px]:text-left">
          <div className="num-tabular inline-flex max-w-full items-center gap-1.5 rounded-full border border-[#3a2e1e]/16 bg-[#eae3d5] px-2.5 py-0.5 text-[9.5px] font-bold tracking-[0.11em] whitespace-nowrap text-[#544c42] uppercase min-[460px]:text-[10px]">
            <Stack size={12} weight="fill" className="shrink-0 text-[#148052]" />
            <span className="truncate">Daily #{String(dayNumber).padStart(3, '0')} · Cut-Paper Shadowbox</span>
          </div>

          <h1 className="font-editorial mt-1.5 text-2xl leading-none font-semibold tracking-[0.06em] text-[#1e1b18] uppercase min-[460px]:mt-2 min-[460px]:text-3xl sm:text-4xl">
            VELLUM
          </h1>
          <p className="mt-1.5 max-w-[300px] text-[11px] leading-snug text-[#645c52] min-[460px]:text-xs sm:text-sm [@media(max-height:420px)]:line-clamp-1">
            Layer translucent colored vellum, opaque cardstock, and die-cut window mats to assemble
            illustrated paper-cut artworks.
          </p>

          <div className="num-tabular mt-2 flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-[11px] font-semibold whitespace-nowrap text-[#564f45] min-[460px]:justify-start sm:mt-3 sm:text-xs">
            <span>30 Artworks · 6 Daily</span>
            <span className="text-[#c5bcb0]">•</span>
            <span>{craftersToday !== null ? `${craftersToday} Crafters` : '— Crafters'}</span>
            {streak !== null && streak > 0 && (
              <>
                <span className="text-[#c5bcb0]">•</span>
                <span className="inline-flex items-center gap-0.5 text-[#148052]">
                  <Flame size={12} weight="fill" />
                  {streak}d
                </span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={(e) => void handleOpenAtelier(e)}
            className="craft-btn-ink mt-2.5 inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-bold min-[460px]:mt-3 min-[460px]:w-auto min-[460px]:px-5 min-[460px]:py-2.5 min-[460px]:text-sm"
          >
            <span>Open Paper Atelier</span>
            <ArrowRight size={15} weight="bold" />
          </button>
        </div>
      </div>
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <VellumSplash />
  </StrictMode>
);
