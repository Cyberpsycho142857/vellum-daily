import React, { useState } from 'react';
import { Check, ShareNetwork, Trophy, X } from '@phosphor-icons/react';
import type {
  LeaderboardRow,
  PlayerDailyProgress,
  PlayerStats,
  StudioSeriesProgress,
} from '../../shared/api.ts';
import type { PlayMode, ShadowboxLevel } from '../../shared/types.ts';

type FolioModalProps = {
  open: boolean;
  mode: PlayMode;
  dayNumber: number;
  dailyStages: ShadowboxLevel[];
  dailyProgress: PlayerDailyProgress;
  studioProgress: StudioSeriesProgress;
  player: PlayerStats;
  leaderboard: LeaderboardRow[];
  percentile: number | null;
  shareToast: string | null;
  sharing?: boolean;
  onSelectDailyStage: (stageIndex: number) => void;
  onShareDaily: () => void | Promise<void>;
  onClose: () => void;
};

export const FolioModal: React.FC<FolioModalProps> = ({
  open,
  mode,
  dayNumber,
  dailyStages,
  dailyProgress,
  studioProgress,
  player,
  leaderboard,
  percentile,
  shareToast,
  sharing = false,
  onSelectDailyStage,
  onShareDaily,
  onClose,
}) => {
  const [localSharing, setLocalSharing] = useState(false);

  if (!open) return null;

  const dailySolvedCount = dailyProgress.completedStages.filter(Boolean).length;
  const studioSolvedCount = studioProgress.completed.filter(Boolean).length;
  const totalMoves = dailyProgress.stageMoves.reduce((a, b) => a + b, 0);
  const totalPar = dailyStages.reduce((a, s) => a + s.parMoves, 0);
  const isBusy = sharing || localSharing;

  const handleShareClick = async () => {
    if (dailySolvedCount === 0 || isBusy) return;
    setLocalSharing(true);
    try {
      await onShareDaily();
    } finally {
      setLocalSharing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#181511]/45 p-3 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Vellum Atelier Report"
      onClick={onClose}
    >
      <div
        className="atelier-card relative max-h-[88dvh] w-full max-w-md overflow-y-auto rounded-2xl p-4 text-[#1e1b18] sm:p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="craft-btn absolute top-4 right-4 flex h-8 w-8 items-center justify-center rounded-full"
          aria-label="Close atelier report"
        >
          <X size={15} weight="bold" />
        </button>

        <div className="flex items-center gap-1.5 pr-10 text-[11px] font-bold tracking-[0.14em] text-[#6e665b] uppercase">
          <Trophy size={14} weight="fill" className="shrink-0 text-[#c9952a]" />
          <span className="truncate">
            {mode === 'daily'
              ? `Daily #${String(dayNumber).padStart(3, '0')} · Atelier Folio`
              : mode === 'community'
                ? 'Community Exhibition · Atelier Folio'
                : `Studio Series · ${studioSolvedCount}/18 Archived`}
          </span>
        </div>

        <h2 className="font-editorial mt-1 pr-10 text-xl font-semibold text-[#1e1b18] sm:text-2xl">
          {mode === 'studio'
            ? studioSolvedCount === 18
              ? 'All 18 Studio Masterworks Archived'
              : `${studioSolvedCount} of 18 Studio Works Archived`
            : mode === 'community'
              ? 'Community Atelier & Daily Folio'
              : dailySolvedCount === dailyStages.length
                ? 'All 6 Daily Shadowboxes Complete'
                : `${dailySolvedCount} of ${dailyStages.length} Daily Boxes Crafted`}
        </h2>

        <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl border border-[#3a2e1e]/12 bg-[#efe9dc] p-3 text-center">
          <div>
            <div className="num-tabular text-lg font-bold text-[#1e1b18]">
              {totalMoves || '—'}
              <span className="text-xs font-medium text-[#6e665b]">/{totalPar}</span>
            </div>
            <div className="text-[11px] text-[#6e665b]">Daily Moves</div>
          </div>
          <div>
            <div className="num-tabular text-lg font-bold text-[#1e1b18]">{studioSolvedCount}/18</div>
            <div className="text-[11px] text-[#6e665b]">Studio Series</div>
          </div>
          <div>
            <div className="num-tabular text-lg font-bold text-[#148052]">
              {percentile ? `Top ${100 - percentile + 1}%` : `${player.currentStreak}d`}
            </div>
            <div className="text-[11px] text-[#6e665b]">
              {percentile ? 'Standing' : 'Streak'}
            </div>
          </div>
        </div>

        <div className="mt-3 space-y-1.5">
          {dailyStages.map((st, idx) => {
            const done = dailyProgress.completedStages[idx];
            const moves = dailyProgress.stageMoves[idx] ?? 0;
            const isPar = done && moves <= st.parMoves;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => onSelectDailyStage(idx)}
                className="flex w-full items-center justify-between rounded-lg border border-[#3a2e1e]/10 bg-[#faf6ee] px-3 py-1.5 text-left text-xs transition-colors hover:border-[#1e1b18]/40"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                      done ? 'bg-[#1e1b18] text-[#f6f1e6]' : 'bg-[#e6dfd1] text-[#6e665b]'
                    }`}
                  >
                    {done ? <Check size={11} weight="bold" /> : idx + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="font-editorial truncate text-[13px] leading-tight font-semibold text-[#1e1b18] italic">
                      «{st.stageName}»
                    </div>
                    {st.artMovement && (
                      <div className="truncate text-[10px] text-[#7a7266]">{st.artMovement}</div>
                    )}
                  </div>
                </div>
                <div className="num-tabular flex shrink-0 items-center gap-2">
                  {done ? (
                    <>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          isPar
                            ? 'bg-[#148052]/14 text-[#106641]'
                            : 'bg-[#f0b318]/24 text-[#7c5c00]'
                        }`}
                      >
                        {isPar ? '★ Par' : 'Crafted'}
                      </span>
                      <span className="font-semibold text-[#1e1b18]">
                        {moves}/{st.parMoves}
                      </span>
                    </>
                  ) : (
                    <span className="text-[#877e71]">Play →</span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {leaderboard.length > 0 && (
          <div className="mt-3 rounded-xl border border-[#3a2e1e]/10 bg-[#faf6ee] p-2.5">
            <div className="mb-1.5 text-[10px] font-bold tracking-[0.12em] text-[#6e665b] uppercase">
              Today&apos;s Cleanest Craft Runs
            </div>
            <div className="space-y-1">
              {leaderboard.slice(0, 4).map((row) => (
                <div
                  key={row.username}
                  className="num-tabular flex items-center justify-between text-xs"
                >
                  <span className="font-medium text-[#1e1b18]">
                    #{row.rank} u/{row.username}
                  </span>
                  <span className="text-[#6e665b]">
                    {row.totalMoves} moves · {row.parStages}/6 Par
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="mt-4">
          <button
            type="button"
            disabled={dailySolvedCount === 0 || isBusy}
            onClick={() => void handleShareClick()}
            className="craft-btn-ink flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-45"
          >
            <ShareNetwork size={15} weight="bold" />
            <span>
              {dailySolvedCount === 0
                ? 'Solve a Daily Box to Post Stamp'
                : isBusy
                  ? 'Posting Shadowbox Stamp…'
                  : 'Post Shadowbox Stamp to Reddit'}
            </span>
          </button>
        </div>

        {shareToast && (
          <p className="mt-2 text-center text-xs font-semibold text-[#148052]">{shareToast}</p>
        )}
      </div>
    </div>
  );
};
