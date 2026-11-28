import React, { StrictMode, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { requestExpandedMode } from '@devvit/web/client';
import { ArrowRight, Flame, Stack } from '@phosphor-icons/react';
import './index.css';
import { getDailyShadowboxes, getDayNumber, getTodayUtcDayKey } from '../shared/levels.ts';
import { ShadowboxCanvas } from './components/ShadowboxCanvas.tsx';
import { fetchGameState } from './lib/apiClient.ts';

export const VellumSplash: React.FC = () => {
  const dayKey = useMemo(() => getTodayUtcDayKey(), []);
  const dayNumber = useMemo(() => getDayNumber(dayKey), [dayKey]);
  const showcase = useMemo(() => getDailyShadowboxes(dayKey)[2]!, [dayKey]);

  const [visibleCount, setVisibleCount] = useState(1);
  const [craftersToday, setCraftersToday] = useState(78);
  const [streak, setStreak] = useState(1);

  useEffect(() => {
    void fetchGameState(dayKey).then((res) => {
      setCraftersToday(res.totalCraftersToday);
      setStreak(res.player.currentStreak);
    });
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
    <div className="atelier-desk flex h-dvh w-full items-center justify-center overflow-hidden p-3 sm:p-5">
      <div className="atelier-card flex h-full max-h-[450px] w-full max-w-[660px] flex-col items-center justify-between gap-4 rounded-3xl p-4 sm:flex-row sm:gap-6 sm:p-6">
        <div className="flex w-44 shrink-0 flex-col items-center gap-2 sm:w-64">
          <ShadowboxCanvas
            sheets={currentSheets}
            animatedSprings
            ariaLabel={`Vellum Daily #${dayNumber}: ${showcase.stageName}`}
          />
          <div className="text-center">
            <div className="font-editorial text-xs font-semibold text-[#1e1b18] italic sm:text-sm">
              «{showcase.stageName}»
            </div>
            {showcase.artMovement && (
              <div className="text-[10px] font-medium text-[#726a5f]">{showcase.artMovement}</div>
            )}
          </div>
        </div>

        <div className="flex flex-1 flex-col items-center text-center sm:items-start sm:text-left">
          <div className="num-tabular inline-flex items-center gap-1.5 rounded-full border border-[#3a2e1e]/16 bg-[#eae3d5] px-2.5 py-0.5 text-[10.5px] font-bold tracking-[0.14em] text-[#544c42] uppercase">
            <Stack size={13} weight="fill" className="text-[#148052]" />
            <span>Daily #{String(dayNumber).padStart(3, '0')} · Cut-Paper Shadowbox</span>
          </div>

          <h1 className="font-editorial mt-2 text-3xl leading-none font-semibold tracking-[0.06em] text-[#1e1b18] uppercase sm:text-4xl">
            VELLUM
          </h1>
          <p className="mt-2 max-w-xs text-xs leading-relaxed text-[#645c52] sm:text-sm">
            Layer translucent colored vellum, opaque gouache cardstock, and die-cut window mats to
            assemble 30 illustrated paper-cut artworks — from Red Foxes to Kyoto Torii Gates.
          </p>

          <div className="num-tabular mt-3 flex items-center gap-2.5 text-xs font-semibold text-[#564f45]">
            <span>18 Studio + 6 Daily</span>
            <span className="text-[#c5bcb0]">•</span>
            <span>{craftersToday} Crafters Today</span>
            {streak > 0 && (
              <>
                <span className="text-[#c5bcb0]">•</span>
                <span className="inline-flex items-center gap-0.5 text-[#148052]">
                  <Flame size={13} weight="fill" />
                  {streak}d
                </span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={(e) => void handleOpenAtelier(e)}
            className="craft-btn-ink mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold sm:w-auto"
          >
            <span>Open Paper Atelier</span>
            <ArrowRight size={16} weight="bold" />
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
