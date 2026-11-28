import React, { StrictMode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  ArrowClockwise,
  ArrowCounterClockwise,
  ArrowRight,
  ArrowsLeftRight,
  ArrowUUpLeft,
  CaretLeft,
  CaretRight,
  Check,
  Columns,
  Lightbulb,
  Play,
  SpeakerHigh,
  SpeakerSlash,
  SquareHalf,
  SquaresFour,
  Swap,
  Trophy,
  X,
} from '@phosphor-icons/react';
import './index.css';
import type {
  LeaderboardRow,
  PlayerDailyProgress,
  PlayerStats,
  SharedShadowboxWork,
  StudioSeriesProgress,
} from '../shared/api.ts';
import {
  getDailyShadowboxes,
  getDayNumber,
  getStudioSeriesLevels,
  getTodayUtcDayKey,
} from '../shared/levels.ts';
import {
  compareShadowboxGrids,
  compositeShadowboxGrid,
  computeSingleHint,
  getCutoutSvgPath,
  getMaterialLabel,
  getPigmentHex,
  INVERT_FRAME_SVG,
  SHAPE_LABELS,
} from '../shared/vellumEngine.ts';
import {
  DAILY_STAGE_COUNT,
  STUDIO_SERIES_COUNT,
  type PaperSheet,
  type PlayMode,
  type RotationSteps,
  type ShadowboxLevel,
  type StageTier,
} from '../shared/types.ts';
import { FolioModal } from './components/FolioModal.tsx';
import { ShadowboxCanvas } from './components/ShadowboxCanvas.tsx';
import {
  completeDailyShadowboxes,
  fetchGameState,
  loadStudioSeriesProgress,
  saveDailyStageWork,
  saveStudioStageProgress,
  shareShadowboxFolio,
} from './lib/apiClient.ts';
import {
  isSoundMuted,
  playDepthReorder,
  playShadowboxComplete,
  playSheetTurn,
  playVellumSlide,
  setSoundMuted,
} from './lib/sound.ts';

function shiftDayKey(dayKey: string, deltaDays: number): string {
  const parts = dayKey.split('-').map(Number);
  const utc = Date.UTC(parts[0] ?? 2026, (parts[1] ?? 11) - 1, (parts[2] ?? 28) + deltaDays);
  return new Date(utc).toISOString().slice(0, 10);
}

const STUDIO_CHAPTERS = [
  { label: 'I · Craft', start: 0, count: 6 },
  { label: 'II · Aperture', start: 6, count: 6 },
  { label: 'III · Master', start: 12, count: 6 },
] as const;

export const VellumApp: React.FC = () => {
  const [playMode, setPlayMode] = useState<PlayMode>('studio');
  const [dayKey, setDayKey] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('day') || getTodayUtcDayKey();
  });
  const dayNumber = useMemo(() => getDayNumber(dayKey), [dayKey]);
  const dailyStages = useMemo(() => getDailyShadowboxes(dayKey), [dayKey]);
  const studioStages = useMemo(() => getStudioSeriesLevels(), []);

  const [dailyIdx, setDailyIdx] = useState<StageTier>(0);
  const [studioIdx, setStudioIdx] = useState<number>(0);

  const activeStages = playMode === 'daily' ? dailyStages : studioStages;
  const activeStageIndex = playMode === 'daily' ? dailyIdx : studioIdx;
  const currentLevel: ShadowboxLevel = activeStages[activeStageIndex] ?? activeStages[0]!;

  const [sheets, setSheets] = useState<PaperSheet[]>(() =>
    currentLevel.initialSheets.map((s) => ({ ...s }))
  );
  const [undoStack, setUndoStack] = useState<PaperSheet[][]>([]);
  const [movesUsed, setMovesUsed] = useState(0);
  const [slidePulse, setSlidePulse] = useState(0);
  const [lastChangedSheetId, setLastChangedSheetId] = useState<string | null>(null);
  const [hoveredSheetId, setHoveredSheetId] = useState<string | null>(null);
  const [showCompare, setShowCompare] = useState(false);
  const [swapColorSourceId, setSwapColorSourceId] = useState<string | null>(null);
  const [dragSheetIdx, setDragSheetIdx] = useState<number | null>(null);
  const [hintBanner, setHintBanner] = useState<string | null>(null);
  const [highlightedSheetId, setHighlightedSheetId] = useState<string | null>(null);

  // Layer-by-layer victory assembly replay (`null` = show all sheets, `1..N` = animating stack!)
  const [replayVisibleCount, setReplayVisibleCount] = useState<number | null>(null);

  const [muted, setMuted] = useState<boolean>(() => isSoundMuted());
  const [player, setPlayer] = useState<PlayerStats>({
    username: 'you',
    currentStreak: 1,
    bestStreak: 1,
    totalDaysSolved: 0,
    lastSolvedDayKey: null,
  });
  const [dailyProgress, setDailyProgress] = useState<PlayerDailyProgress>({
    dayKey,
    completedStages: Array.from({ length: DAILY_STAGE_COUNT }, () => false),
    stageMoves: Array.from({ length: DAILY_STAGE_COUNT }, () => 0),
    stageSolvedSheets: Array.from({ length: DAILY_STAGE_COUNT }, () => null),
    completedAll: false,
  });
  const [studioProgress, setStudioProgress] = useState<StudioSeriesProgress>(() =>
    loadStudioSeriesProgress()
  );
  const [community, setCommunity] = useState<SharedShadowboxWork[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardRow[]>([]);
  const [percentile, setPercentile] = useState<number | null>(null);

  const [showReport, setShowReport] = useState(false);
  const [showGallery, setShowGallery] = useState(false);
  const [shareToast, setShareToast] = useState<string | null>(null);

  const celebratedLevelRef = useRef<string | null>(null);

  const targetGrid = useMemo(
    () => compositeShadowboxGrid(currentLevel.targetSheets),
    [currentLevel.targetSheets]
  );
  const candidateGrid = useMemo(() => compositeShadowboxGrid(sheets), [sheets]);
  const diff = useMemo(
    () => compareShadowboxGrids(targetGrid, candidateGrid),
    [targetGrid, candidateGrid]
  );
  const solved = diff.exactMatch;

  // Hydrate daily state from API / localStorage
  useEffect(() => {
    let cancelled = false;
    void fetchGameState(dayKey).then((res) => {
      if (cancelled) return;
      setPlayer(res.player);
      setDailyProgress(res.progress);
      setCommunity(res.communityWorks);
      setLeaderboard(res.leaderboard);
    });
    return () => {
      cancelled = true;
    };
  }, [dayKey]);

  const loadLevel = useCallback(
    (targetMode: PlayMode, idx: number, forceFresh = false) => {
      const list = targetMode === 'daily' ? dailyStages : studioStages;
      const lvl = list[idx] ?? list[0]!;
      const saved =
        !forceFresh
          ? targetMode === 'daily'
            ? dailyProgress.stageSolvedSheets[idx]
            : studioProgress.solvedSheets[idx]
          : null;

      setPlayMode(targetMode);
      if (targetMode === 'daily') setDailyIdx(idx as StageTier);
      else setStudioIdx(idx);

      setUndoStack([]);
      setShowCompare(false);
      setSwapColorSourceId(null);
      setHintBanner(null);
      setHighlightedSheetId(null);
      setHoveredSheetId(null);
      setReplayVisibleCount(null);

      if (saved && saved.length === lvl.targetSheets.length) {
        celebratedLevelRef.current = lvl.id;
        setSheets(saved.map((s) => ({ ...s })));
        setMovesUsed(
          (targetMode === 'daily' ? dailyProgress.stageMoves[idx] : studioProgress.bestMoves[idx]) ||
            lvl.parMoves
        );
      } else {
        celebratedLevelRef.current = null;
        setSheets(lvl.initialSheets.map((s) => ({ ...s })));
        setMovesUsed(0);
      }
    },
    [dailyStages, studioStages, dailyProgress, studioProgress]
  );

  const handleChangeDay = useCallback((deltaDays: number) => {
    const nextDay = shiftDayKey(dayKey, deltaDays);
    const st0 = getDailyShadowboxes(nextDay)[0]!;
    setDayKey(nextDay);
    setPlayMode('daily');
    setDailyIdx(0);
    celebratedLevelRef.current = null;
    setSheets(st0.initialSheets.map((s) => ({ ...s })));
    setUndoStack([]);
    setMovesUsed(0);
    setShowCompare(false);
    setSwapColorSourceId(null);
    setHintBanner(null);
    setHighlightedSheetId(null);
    setHoveredSheetId(null);
    setReplayVisibleCount(null);
  }, [dayKey]);

  const handleVictorySolved = useCallback(
    (finalSheets: PaperSheet[], finalMoves: number) => {
      if (celebratedLevelRef.current === currentLevel.id) return;
      celebratedLevelRef.current = currentLevel.id;
      setShowCompare(false);
      setHintBanner(null);
      setHighlightedSheetId(null);
      setSwapColorSourceId(null);
      setHoveredSheetId(null);
      playShadowboxComplete();

      const snapshot = finalSheets.map((s) => ({ ...s }));
      if (currentLevel.mode === 'studio') {
        const updated = saveStudioStageProgress(currentLevel.stageIndex, finalMoves, snapshot);
        setStudioProgress(updated);
        return;
      }

      const sIdx = currentLevel.stageIndex as StageTier;
      setDailyProgress((prev) => {
        const nextDone = [...prev.completedStages];
        const nextMoves = [...prev.stageMoves];
        const nextSheets = [...prev.stageSolvedSheets];
        nextDone[sIdx] = true;
        nextMoves[sIdx] =
          prev.stageMoves[sIdx]! > 0 ? Math.min(prev.stageMoves[sIdx]!, finalMoves) : finalMoves;
        nextSheets[sIdx] = snapshot;
        const allDone = nextDone.every(Boolean);

        if (allDone && !prev.completedAll) {
          void completeDailyShadowboxes({
            dayKey,
            stageMoves: nextMoves,
            stagePars: dailyStages.map((s) => s.parMoves),
          }).then((res) => {
            setPlayer(res.player);
            setLeaderboard(res.leaderboard);
            setPercentile(res.percentile);
          });
        }

        return {
          ...prev,
          completedStages: nextDone,
          stageMoves: nextMoves,
          stageSolvedSheets: nextSheets,
          completedAll: allDone,
        };
      });

      void saveDailyStageWork({
        dayKey,
        stageIndex: sIdx,
        movesUsed: finalMoves,
        parMoves: currentLevel.parMoves,
        sheets: snapshot,
      }).then((res) => {
        setCommunity((prev) => [res.work, ...prev.filter((x) => x.id !== res.work.id)].slice(0, 12));
      });
    },
    [currentLevel, dayKey, dailyStages]
  );

  // Step-by-step victory assembly replay timer
  useEffect(() => {
    if (replayVisibleCount === null) return;
    if (replayVisibleCount >= sheets.length) {
      const doneTimer = window.setTimeout(() => setReplayVisibleCount(null), 900);
      return () => window.clearTimeout(doneTimer);
    }
    const timer = window.setTimeout(() => {
      const nextCount = replayVisibleCount + 1;
      setReplayVisibleCount(nextCount);
      setLastChangedSheetId(sheets[nextCount - 1]?.id ?? null);
      setSlidePulse((p) => p + 1);
      playVellumSlide(0.95 + nextCount * 0.08);
    }, 680);
    return () => window.clearTimeout(timer);
  }, [replayVisibleCount, sheets]);

  const applySheetChange = useCallback(
    (
      changedId: string,
      updater: (prev: PaperSheet[]) => PaperSheet[],
      sound: 'turn' | 'reorder' | 'invert'
    ) => {
      if (solved) return;
      const nextSheets = updater(sheets);
      const nextMoves = movesUsed + 1;
      setUndoStack((hist) => [...hist.slice(-29), sheets.map((s) => ({ ...s }))]);
      setSheets(nextSheets);
      setMovesUsed(nextMoves);
      setLastChangedSheetId(changedId);
      setSlidePulse((p) => p + 1);
      setHintBanner(null);
      setHighlightedSheetId(null);

      const nextDiff = compareShadowboxGrids(targetGrid, compositeShadowboxGrid(nextSheets));
      if (nextDiff.exactMatch) {
        handleVictorySolved(nextSheets, nextMoves);
      } else if (sound === 'turn') {
        playSheetTurn(560);
      } else if (sound === 'invert') {
        playSheetTurn(720);
      } else {
        playDepthReorder();
      }
    },
    [solved, sheets, movesUsed, targetGrid, handleVictorySolved]
  );

  const handleUndo = useCallback(() => {
    if (solved || undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1]!;
    setUndoStack((hist) => hist.slice(0, -1));
    setSheets(previous);
    setMovesUsed((m) => Math.max(0, m - 1));
    setLastChangedSheetId(null);
    setSlidePulse((p) => p + 1);
    setSwapColorSourceId(null);
    playVellumSlide(0.85);
  }, [solved, undoStack]);

  const handleRotateSheet = useCallback(
    (sheetId: string) => {
      applySheetChange(
        sheetId,
        (prev) =>
          prev.map((s) =>
            s.id === sheetId ? { ...s, rotation: ((s.rotation + 1) % 4) as RotationSteps } : s
          ),
        'turn'
      );
    },
    [applySheetChange]
  );

  const handleFlipSheet = useCallback(
    (sheetId: string) => {
      if (!currentLevel.allowFlip) return;
      applySheetChange(
        sheetId,
        (prev) => prev.map((s) => (s.id === sheetId ? { ...s, flipped: !s.flipped } : s)),
        'turn'
      );
    },
    [currentLevel.allowFlip, applySheetChange]
  );

  const handleInvertSheet = useCallback(
    (sheetId: string) => {
      if (!currentLevel.allowInvert) return;
      applySheetChange(
        sheetId,
        (prev) => prev.map((s) => (s.id === sheetId ? { ...s, inverted: !s.inverted } : s)),
        'invert'
      );
    },
    [currentLevel.allowInvert, applySheetChange]
  );

  const handleMoveSheet = useCallback(
    (fromIdx: number, toIdx: number) => {
      if (toIdx < 0 || toIdx >= sheets.length || fromIdx === toIdx) return;
      const movedId = sheets[fromIdx]!.id;
      applySheetChange(
        movedId,
        (prev) => {
          const next = [...prev];
          const [moved] = next.splice(fromIdx, 1);
          next.splice(toIdx, 0, moved!);
          return next;
        },
        'reorder'
      );
    },
    [sheets, applySheetChange]
  );

  const handleColorSwapTap = useCallback(
    (sheetId: string) => {
      if (!currentLevel.allowColorSwap || solved) return;
      if (!swapColorSourceId) {
        setSwapColorSourceId(sheetId);
        return;
      }
      if (swapColorSourceId === sheetId) {
        setSwapColorSourceId(null);
        return;
      }
      const srcId = swapColorSourceId;
      setSwapColorSourceId(null);
      applySheetChange(
        sheetId,
        (prev) => {
          const a = prev.find((s) => s.id === srcId);
          const b = prev.find((s) => s.id === sheetId);
          if (!a || !b) return prev;
          return prev.map((s) => {
            if (s.id === a.id) return { ...s, pigment: b.pigment, material: b.material };
            if (s.id === b.id) return { ...s, pigment: a.pigment, material: a.material };
            return s;
          });
        },
        'reorder'
      );
    },
    [currentLevel.allowColorSwap, solved, swapColorSourceId, applySheetChange]
  );

  const handleHintClick = () => {
    if (solved) return;
    const hint = computeSingleHint(currentLevel.targetSheets, sheets);
    if (!hint) return;

    if (highlightedSheetId === hint.sheetId && hintBanner === hint.message) {
      if (hint.action === 'color') {
        applySheetChange(
          hint.sheetId,
          (prev) => {
            const donor = prev.find(
              (s) =>
                s.id !== hint.sheetId &&
                s.pigment === hint.targetPigment &&
                s.material === hint.targetMaterial
            );
            const cur = prev.find((s) => s.id === hint.sheetId);
            if (!cur) return prev;
            return prev.map((s) => {
              if (s.id === cur.id)
                return { ...s, pigment: hint.targetPigment, material: hint.targetMaterial };
              if (donor && s.id === donor.id)
                return { ...s, pigment: cur.pigment, material: cur.material };
              return s;
            });
          },
          'reorder'
        );
      } else if (hint.action === 'invert') {
        applySheetChange(
          hint.sheetId,
          (prev) =>
            prev.map((s) => (s.id === hint.sheetId ? { ...s, inverted: hint.targetInverted } : s)),
          'invert'
        );
      } else if (hint.action === 'flip') {
        applySheetChange(
          hint.sheetId,
          (prev) =>
            prev.map((s) => (s.id === hint.sheetId ? { ...s, flipped: hint.targetFlipped } : s)),
          'turn'
        );
      } else if (hint.action === 'rotate') {
        applySheetChange(
          hint.sheetId,
          (prev) =>
            prev.map((s) => (s.id === hint.sheetId ? { ...s, rotation: hint.targetRotation } : s)),
          'turn'
        );
      } else if (hint.action === 'reorder') {
        const curIdx = sheets.findIndex((s) => s.id === hint.sheetId);
        if (curIdx !== -1) handleMoveSheet(curIdx, hint.targetIndex);
      }
      return;
    }

    setHighlightedSheetId(hint.sheetId);
    setHintBanner(hint.message);
  };

  // Keyboard shortcuts: Hold Space for Diff Compare, Ctrl+Z / Z for Undo
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (showReport || showGallery) return;
      if ((e.ctrlKey || e.metaKey || !e.altKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
        return;
      }
      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        if (solved) {
          const maxCount = playMode === 'daily' ? DAILY_STAGE_COUNT : STUDIO_SERIES_COUNT;
          if (activeStageIndex < maxCount - 1) {
            loadLevel(playMode, activeStageIndex + 1);
          } else {
            setShowReport(true);
          }
        } else {
          setShowCompare(true);
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !solved) {
        setShowCompare(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [showReport, showGallery, solved, playMode, activeStageIndex, loadLevel, handleUndo]);

  const handleShareDaily = async () => {
    const res = await shareShadowboxFolio({
      dayKey,
      dayNumber,
      stageMoves: dailyProgress.stageMoves,
      stagePars: dailyStages.map((s) => s.parMoves),
      streak: player.currentStreak,
    });
    setShareToast(res.message);
    window.setTimeout(() => setShareToast(null), 2600);
  };

  const currentStudioChapter = Math.floor(studioIdx / 6);
  const displayedStudioSheets =
    replayVisibleCount !== null ? sheets.slice(0, replayVisibleCount) : sheets;

  return (
    <div className="atelier-desk flex h-dvh w-full flex-col items-center justify-between overflow-hidden px-3 py-2 sm:px-6 sm:py-3.5">
      <div className="flex h-full w-full max-w-[820px] flex-col justify-between gap-1.5 sm:gap-2.5">
        {/* 1. Museum Editorial Header (Zero-overflow on 390px mobile, 714px tablet & 1280px desktop) */}
        <header className="flex shrink-0 flex-wrap items-center justify-between gap-x-2 gap-y-1.5 md:flex-nowrap">
          <div className="order-1 flex shrink-0 items-center gap-1.5 sm:gap-2.5">
            <h1 className="font-editorial text-lg leading-none font-semibold tracking-[0.06em] text-[#1e1b18] uppercase sm:text-[26px]">
              VELLUM
            </h1>

            {/* Mode Toggle Pill: Studio 18 <-> Daily #018 */}
            <div className="num-tabular flex shrink-0 items-center rounded-full border border-[#3a2e1e]/20 bg-[#e6dfd1]/85 p-0.5 text-[10px] font-bold sm:text-[11px]">
              <button
                type="button"
                onClick={() => loadLevel('studio', studioIdx)}
                className={`rounded-full px-2 py-0.5 transition-colors ${
                  playMode === 'studio'
                    ? 'bg-[#1e1b18] text-[#f6f1e6]'
                    : 'text-[#5b5349] hover:text-[#1e1b18]'
                }`}
              >
                Studio 18
              </button>
              <button
                type="button"
                onClick={() => loadLevel('daily', dailyIdx)}
                className={`rounded-full px-2 py-0.5 transition-colors ${
                  playMode === 'daily'
                    ? 'bg-[#1e1b18] text-[#f6f1e6]'
                    : 'text-[#5b5349] hover:text-[#1e1b18]'
                }`}
              >
                Daily #{String(dayNumber).padStart(3, '0')}
              </button>
            </div>
          </div>

          {/* Center Stage Navigator: 6 Daily circles OR Chapter + 6 Studio circles */}
          <nav className="num-tabular order-3 flex w-full shrink-0 items-center justify-center gap-1 md:order-2 md:w-auto md:gap-1.5">
            {playMode === 'daily' ? (
              <>
                <button
                  type="button"
                  onClick={() => handleChangeDay(-1)}
                  className="flex h-6 w-6 items-center justify-center rounded-full text-[#4d463c] hover:bg-[#1e1b18]/8"
                  title="Previous day"
                  aria-label="Previous day"
                >
                  <CaretLeft size={12} weight="bold" />
                </button>
                {dailyStages.map((st, idx) => {
                  const active = idx === dailyIdx;
                  const done = dailyProgress.completedStages[idx];
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => loadLevel('daily', idx)}
                      className={`relative flex h-6.5 w-6.5 items-center justify-center rounded-full border text-[11px] font-semibold transition-all sm:h-7.5 sm:w-7.5 sm:text-xs ${
                        active
                          ? 'border-[#1e1b18] bg-[#1e1b18] text-[#f6f1e6]'
                          : done
                            ? 'border-[#148052]/55 bg-[#148052]/10 text-[#105f3d] hover:bg-[#148052]/18'
                            : 'border-[#1e1b18]/45 text-[#1e1b18] hover:bg-[#1e1b18]/6'
                      }`}
                      title={`Daily ${idx + 1}: ${st.stageName}`}
                    >
                      {idx + 1}
                      {done && !active && (
                        <span className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-[#148052] ring-1 ring-[#ece7dc]" />
                      )}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => handleChangeDay(1)}
                  className="flex h-6 w-6 items-center justify-center rounded-full text-[#4d463c] hover:bg-[#1e1b18]/8"
                  title="Next day"
                  aria-label="Next day"
                >
                  <CaretRight size={12} weight="bold" />
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() =>
                    loadLevel('studio', ((currentStudioChapter + 2) % 3) * 6)
                  }
                  className="flex h-6 w-6 items-center justify-center rounded-full text-[#4d463c] hover:bg-[#1e1b18]/8"
                  title="Previous chapter"
                  aria-label="Previous chapter"
                >
                  <CaretLeft size={12} weight="bold" />
                </button>
                {Array.from({ length: 6 }, (_, offset) => {
                  const idx = currentStudioChapter * 6 + offset;
                  const st = studioStages[idx]!;
                  const active = idx === studioIdx;
                  const done = studioProgress.completed[idx];
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => loadLevel('studio', idx)}
                      className={`relative flex h-6.5 w-6.5 items-center justify-center rounded-full border text-[10.5px] font-semibold transition-all sm:h-7.5 sm:w-7.5 sm:text-xs ${
                        active
                          ? 'border-[#1e1b18] bg-[#1e1b18] text-[#f6f1e6]'
                          : done
                            ? 'border-[#148052]/55 bg-[#148052]/10 text-[#105f3d] hover:bg-[#148052]/18'
                            : 'border-[#1e1b18]/45 text-[#1e1b18] hover:bg-[#1e1b18]/6'
                      }`}
                      title={`#${idx + 1} ${st.stageName}`}
                    >
                      {idx + 1}
                      {done && !active && (
                        <span className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-[#148052] ring-1 ring-[#ece7dc]" />
                      )}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() =>
                    loadLevel('studio', ((currentStudioChapter + 1) % 3) * 6)
                  }
                  className="flex h-6 w-6 items-center justify-center rounded-full text-[#4d463c] hover:bg-[#1e1b18]/8"
                  title="Next chapter"
                  aria-label="Next chapter"
                >
                  <CaretRight size={12} weight="bold" />
                </button>
              </>
            )}
          </nav>

          {/* Right Minimal Circular Atelier Icons (Compare, Undo, Gallery, Report, Mute) */}
          <div className="order-2 flex shrink-0 items-center gap-1 md:order-3 md:gap-1.5">
            <button
              type="button"
              onClick={() => setShowCompare((v) => !v)}
              disabled={solved}
              className={`flex h-7 w-7 items-center justify-center rounded-full border transition-colors sm:h-8 sm:w-8 ${
                showCompare
                  ? 'border-[#1e1b18] bg-[#1e1b18] text-[#f6f1e6]'
                  : 'border-[#1e1b18]/45 text-[#1e1b18] hover:bg-[#1e1b18]/8 disabled:opacity-35'
              }`}
              title="Toggle Diff Highlight Compare (or hold Space)"
              aria-label="Compare Diff Highlight"
            >
              <Columns size={14} weight="bold" />
            </button>

            <button
              type="button"
              onClick={handleUndo}
              disabled={solved || undoStack.length === 0}
              className="flex h-7 w-7 items-center justify-center rounded-full border border-[#1e1b18]/45 text-[#1e1b18] transition-colors hover:bg-[#1e1b18]/8 disabled:opacity-30 sm:h-8 sm:w-8"
              title="Undo last move (Z)"
              aria-label="Undo last move"
            >
              <ArrowUUpLeft size={14} weight="bold" />
            </button>

            <button
              type="button"
              onClick={() => setShowGallery(true)}
              className="flex h-7 w-7 items-center justify-center rounded-full border border-[#1e1b18]/45 text-[#1e1b18] transition-colors hover:bg-[#1e1b18]/8 sm:h-8 sm:w-8"
              title="All 18 Studio & Daily Shadowboxes"
              aria-label="Shadowbox Catalog"
            >
              <SquaresFour size={14} weight="bold" />
            </button>

            <button
              type="button"
              onClick={() => setShowReport(true)}
              className="flex h-7 w-7 items-center justify-center rounded-full border border-[#1e1b18]/45 text-[#1e1b18] transition-colors hover:bg-[#1e1b18]/8 sm:h-8 sm:w-8"
              title="Atelier Folio Report"
              aria-label="Atelier Folio Report"
            >
              <Trophy size={14} weight="regular" />
            </button>

            <button
              type="button"
              onClick={() => {
                const next = !muted;
                setMuted(next);
                setSoundMuted(next);
              }}
              className="flex h-7 w-7 items-center justify-center rounded-full border border-[#1e1b18]/45 text-[#1e1b18] transition-colors hover:bg-[#1e1b18]/8 sm:h-8 sm:w-8"
              title={muted ? 'Unmute paper acoustics' : 'Mute paper acoustics'}
              aria-label={muted ? 'Unmute paper acoustics' : 'Mute paper acoustics'}
            >
              {muted ? <SpeakerSlash size={13} weight="bold" /> : <SpeakerHigh size={13} weight="bold" />}
            </button>
          </div>
        </header>

        {/* 2. Twin Pale-Ash Museum Shadowboxes */}
        <main className="flex min-h-0 flex-1 flex-col items-center justify-center gap-1.5 sm:gap-2">
          {/* Stage Descriptor + Mechanic Badges */}
          <div className="flex w-full max-w-[740px] items-center justify-between gap-2 px-0.5">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="font-bold tracking-[0.12em] text-[#6e665b] uppercase">
                  {currentLevel.chapterLabel
                    ? `${currentLevel.chapterLabel} · #${String(activeStageIndex + 1).padStart(2, '0')}`
                    : `Daily ${activeStageIndex + 1}`}
                </span>
                <span className="text-[#b6ad9f]">·</span>
                <span className="font-bold text-[#1e1b18]">{currentLevel.stageName}</span>
                {currentLevel.allowInvert && (
                  <span className="rounded-full bg-[#1e1b18]/10 px-2 py-0.5 text-[10px] font-bold text-[#1e1b18]">
                    ◩ Window Mat
                  </span>
                )}
                {currentLevel.allowFlip && (
                  <span className="rounded-full bg-[#5e2e87]/12 px-2 py-0.5 text-[10px] font-bold text-[#5e2e87]">
                    ⇄ Flip
                  </span>
                )}
                {currentLevel.allowColorSwap && (
                  <span className="rounded-full bg-[#1d55ca]/12 px-2 py-0.5 text-[10px] font-bold text-[#1d55ca]">
                    ⇄ Pigment Swap
                  </span>
                )}
              </div>
              <p className="truncate text-[11px] text-[#6e665b]">
                {hintBanner
                  ? `Hint: ${hintBanner} (tap Apply Hint)`
                  : swapColorSourceId
                    ? 'Tap a second pigment pill below to swap their paper materials'
                    : currentLevel.subtitle}
              </p>
            </div>

            <div className="num-tabular flex shrink-0 items-center gap-2 text-[11px] font-semibold text-[#5a5349]">
              <span>
                Moves {movesUsed}/{currentLevel.parMoves}
              </span>
            </div>
          </div>

          {/* Two Side-by-Side Ash-Wood Shadowboxes */}
          <div className="grid w-full max-w-[740px] grid-cols-2 gap-3 sm:gap-7">
            <div className="flex flex-col items-center gap-1 sm:gap-1.5">
              <div className="text-[10px] font-bold tracking-[0.16em] text-[#3a342c] uppercase sm:text-[11px]">
                TARGET BOX
              </div>
              <div className="w-full max-w-[min(44vw,calc(100dvh-318px),338px)]">
                <ShadowboxCanvas
                  sheets={currentLevel.targetSheets}
                  ariaLabel={`Target Shadowbox: ${currentLevel.stageName}`}
                />
              </div>
            </div>

            <div className="flex flex-col items-center gap-1 sm:gap-1.5">
              <div
                className={`num-tabular text-[10px] font-bold tracking-[0.16em] uppercase transition-colors sm:text-[11px] ${
                  solved ? 'text-[#148052]' : 'text-[#3a342c]'
                }`}
              >
                {replayVisibleCount !== null
                  ? `ASSEMBLING SHEET 0${replayVisibleCount}/0${sheets.length}`
                  : solved
                    ? 'STUDIO BOX · 100% EXACT'
                    : `STUDIO BOX · ${diff.matchPercent}% MATCH`}
              </div>
              <div className="w-full max-w-[min(44vw,calc(100dvh-318px),338px)]">
                <ShadowboxCanvas
                  sheets={displayedStudioSheets}
                  compareSheets={currentLevel.targetSheets}
                  showCompare={showCompare}
                  hoveredSheetId={hoveredSheetId}
                  slidePulse={slidePulse}
                  lastChangedSheetId={lastChangedSheetId}
                  solved={solved}
                  ariaLabel={`Studio Shadowbox ${diff.matchPercent}% Match`}
                />
              </div>
            </div>
          </div>
        </main>

        {/* 3. Bottom Framed "PAPER SHEETS · BACK → FRONT" Tray (Aligned 1:1 to 740px!) */}
        <footer className="relative mx-auto w-full max-w-[740px] shrink-0 pt-1.5 sm:pt-2">
          {solved ? (
            <div className="atelier-card flex flex-col items-center justify-between gap-2.5 rounded-2xl px-4 py-3 sm:flex-row sm:px-5">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#148052] text-[#f6f1e6]">
                  <Check size={16} weight="bold" />
                </span>
                <div>
                  <div className="text-sm font-bold text-[#1e1b18]">
                    {movesUsed <= currentLevel.parMoves
                      ? `★ Par Shadowbox Crafted (${movesUsed}/${currentLevel.parMoves} moves)`
                      : `Shadowbox Crafted in ${movesUsed} Moves`}
                  </div>
                  <div className="text-xs text-[#6e665b]">
                    {currentLevel.catalogCode} · {currentLevel.stageName} archived
                  </div>
                </div>
              </div>

              <div className="flex w-full shrink-0 items-center gap-1.5 sm:w-auto">
                <button
                  type="button"
                  onClick={() => {
                    setReplayVisibleCount(1);
                    setLastChangedSheetId(sheets[0]?.id ?? null);
                    setSlidePulse((p) => p + 1);
                    playVellumSlide(0.95);
                  }}
                  className="craft-btn flex items-center justify-center gap-1 rounded-xl px-2.5 py-2 text-xs font-semibold"
                  title="Watch layer-by-layer assembly"
                >
                  <Play size={12} weight="fill" />
                  <span>Watch Stack</span>
                </button>
                <button
                  type="button"
                  onClick={() => loadLevel(playMode, activeStageIndex, true)}
                  className="craft-btn flex items-center justify-center gap-1 rounded-xl px-2.5 py-2 text-xs font-semibold"
                >
                  <ArrowCounterClockwise size={12} weight="bold" />
                  <span>Retry</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const maxCount = playMode === 'daily' ? DAILY_STAGE_COUNT : STUDIO_SERIES_COUNT;
                    if (activeStageIndex < maxCount - 1) {
                      loadLevel(playMode, activeStageIndex + 1);
                    } else {
                      setShowReport(true);
                    }
                  }}
                  className="craft-btn-ink flex flex-1 items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold sm:flex-initial"
                >
                  <span>
                    {activeStageIndex <
                    (playMode === 'daily' ? DAILY_STAGE_COUNT : STUDIO_SERIES_COUNT) - 1
                      ? `Next: ${activeStages[activeStageIndex + 1]!.stageName}`
                      : 'View Folio'}
                  </span>
                  <ArrowRight size={14} weight="bold" />
                </button>
              </div>
            </div>
          ) : (
            <div className="relative rounded-xl border border-[#1e1b18]/26 bg-[#ece7dc]/50 px-2 pt-3 pb-2 sm:px-3 sm:pt-3.5 sm:pb-2.5">
              <div className="pointer-events-none absolute -top-2.5 right-0 left-0 flex items-center justify-center">
                <span className="bg-[#ece7dc] px-2.5 text-[10px] font-bold tracking-[0.16em] text-[#2e2923] uppercase">
                  PAPER SHEETS · BACK → FRONT
                </span>
              </div>

              <div
                className={`grid gap-1.5 sm:gap-2.5 ${
                  sheets.length <= 3
                    ? 'grid-cols-3'
                    : sheets.length === 4
                      ? 'grid-cols-2 sm:grid-cols-4'
                      : 'grid-cols-3 sm:grid-cols-5'
                }`}
              >
                {sheets.map((sheet, idx) => {
                  const isCutout = sheet.material === 'cutout';
                  const isHighlighted = highlightedSheetId === sheet.id;
                  const isSwapSelected = swapColorSourceId === sheet.id;
                  const fillHex = getPigmentHex(sheet.pigment, sheet.material);

                  return (
                    <div
                      key={sheet.id}
                      draggable
                      onMouseEnter={() => setHoveredSheetId(sheet.id)}
                      onMouseLeave={() =>
                        setHoveredSheetId((cur) => (cur === sheet.id ? null : cur))
                      }
                      onDragStart={() => setDragSheetIdx(idx)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => {
                        if (dragSheetIdx !== null && dragSheetIdx !== idx) {
                          handleMoveSheet(dragSheetIdx, idx);
                        }
                        setDragSheetIdx(null);
                      }}
                      onDragEnd={() => setDragSheetIdx(null)}
                      className={`group relative flex flex-col justify-between rounded-lg border p-1.5 shadow-[0_2px_6px_rgba(32,24,14,0.06)] transition-all select-none sm:p-2 ${
                        isCutout
                          ? 'border-[#62594e]/35 bg-[#d5cec2]'
                          : 'border-[#3a2e1e]/20 bg-[#f7f3ea]'
                      } ${
                        isHighlighted
                          ? 'ring-2 ring-[#1d55ca] ring-offset-1 ring-offset-[#ece7dc]'
                          : isSwapSelected
                            ? 'ring-2 ring-[#e04231] ring-offset-1 ring-offset-[#ece7dc]'
                            : 'hover:border-[#1e1b18]/50'
                      }`}
                    >
                      {/* Top Row: Sheet Index + Depth Reorder Arrows (Never overflows at any width!) */}
                      <div className="flex items-center justify-between gap-0.5">
                        <span className="num-tabular text-[10px] font-bold text-[#2b2620] sm:text-xs">
                          0{idx + 1}
                        </span>

                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => handleMoveSheet(idx, idx - 1)}
                            disabled={idx === 0}
                            className="flex h-5 w-4.5 items-center justify-center rounded text-[#2b2620] hover:bg-[#1e1b18]/10 disabled:opacity-25 sm:h-5.5 sm:w-5"
                            title="Move deeper (behind)"
                            aria-label={`Move sheet ${idx + 1} back`}
                          >
                            <CaretLeft size={11} weight="bold" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleMoveSheet(idx, idx + 1)}
                            disabled={idx === sheets.length - 1}
                            className="flex h-5 w-4.5 items-center justify-center rounded text-[#2b2620] hover:bg-[#1e1b18]/10 disabled:opacity-25 sm:h-5.5 sm:w-5"
                            title="Move closer (in front)"
                            aria-label={`Move sheet ${idx + 1} forward`}
                          >
                            <CaretRight size={11} weight="bold" />
                          </button>
                        </div>
                      </div>

                      {/* Middle Row: Colored Cut-Paper Thumbnail + Right-Edge Vertical Micro-Toolbar (1:1 with Vellum Mockup!) */}
                      <div className="my-0.5 flex items-center justify-between gap-1 sm:my-1">
                        <button
                          type="button"
                          onClick={() => handleRotateSheet(sheet.id)}
                          className="mx-auto flex h-10 w-10 items-center justify-center rounded-md transition-transform active:scale-95 sm:h-15 sm:w-15"
                          title={`Tap to rotate ${SHAPE_LABELS[sheet.shape]} (${sheet.rotation * 90}°)`}
                        >
                          <svg
                            viewBox="0 0 240 240"
                            className="h-full w-full overflow-visible drop-shadow-[1px_2px_2px_rgba(30,22,12,0.22)]"
                          >
                            {sheet.inverted ? (
                              <path
                                d={`${INVERT_FRAME_SVG} ${getCutoutSvgPath(sheet.shape)}`}
                                fillRule="evenodd"
                                fill={isCutout ? '#F7F3EA' : fillHex}
                                fillOpacity={sheet.material === 'vellum' ? 0.84 : 1}
                                stroke={isCutout ? 'rgba(64,52,36,0.32)' : 'rgba(30,22,12,0.12)'}
                                strokeWidth={3}
                                transform={`translate(120 120) rotate(${sheet.rotation * 90}) scale(${
                                  sheet.flipped ? -1 : 1
                                } 1) translate(-120 -120)`}
                              />
                            ) : (
                              <g
                                transform={`translate(120 120) rotate(${sheet.rotation * 90}) scale(${
                                  sheet.flipped ? -1 : 1
                                } 1) translate(-120 -120)`}
                              >
                                <path
                                  d={getCutoutSvgPath(sheet.shape)}
                                  fill={isCutout ? '#F7F3EA' : fillHex}
                                  fillOpacity={sheet.material === 'vellum' ? 0.84 : 1}
                                  stroke={isCutout ? 'rgba(64,52,36,0.34)' : 'rgba(30,22,12,0.10)'}
                                  strokeWidth={3}
                                />
                              </g>
                            )}
                          </svg>
                        </button>

                        {/* Crisp Right-Edge Vertical Action Column (Rotate / Flip / Invert) */}
                        <div className="flex shrink-0 flex-col items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => handleRotateSheet(sheet.id)}
                            className="flex h-5 w-5 items-center justify-center rounded text-[#1e1b18] hover:bg-[#1e1b18]/12 sm:h-5.5 sm:w-5.5"
                            title={`Rotate ${SHAPE_LABELS[sheet.shape]} 90°`}
                            aria-label={`Rotate ${SHAPE_LABELS[sheet.shape]} 90 degrees`}
                          >
                            <ArrowClockwise size={11.5} weight="bold" />
                          </button>

                          {currentLevel.allowFlip && (
                            <button
                              type="button"
                              onClick={() => handleFlipSheet(sheet.id)}
                              className={`flex h-5 w-5 items-center justify-center rounded sm:h-5.5 sm:w-5.5 ${
                                sheet.flipped
                                  ? 'bg-[#5e2e87] text-[#f6f1e6]'
                                  : 'text-[#1e1b18] hover:bg-[#1e1b18]/12'
                              }`}
                              title="Flip silhouette horizontally (⇄)"
                              aria-label={`Flip ${SHAPE_LABELS[sheet.shape]} horizontally`}
                            >
                              <ArrowsLeftRight size={11} weight="bold" />
                            </button>
                          )}

                          {currentLevel.allowInvert && (
                            <button
                              type="button"
                              onClick={() => handleInvertSheet(sheet.id)}
                              className={`flex h-5 w-5 items-center justify-center rounded sm:h-5.5 sm:w-5.5 ${
                                sheet.inverted
                                  ? 'bg-[#1e1b18] text-[#f6f1e6]'
                                  : 'text-[#1e1b18] hover:bg-[#1e1b18]/12'
                              }`}
                              title="Toggle Window Mat Invert (◩)"
                              aria-label={`Invert ${SHAPE_LABELS[sheet.shape]} window mat`}
                            >
                              <SquareHalf size={11.5} weight="fill" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Bottom Material & Pigment Pill */}
                      <button
                        type="button"
                        onClick={() => {
                          if (currentLevel.allowColorSwap) {
                            handleColorSwapTap(sheet.id);
                          } else {
                            handleRotateSheet(sheet.id);
                          }
                        }}
                        className={`flex w-full items-center justify-center gap-1 rounded-full border px-1 py-0.5 text-[9px] font-semibold tracking-tight transition-colors sm:text-[10px] ${
                          currentLevel.allowColorSwap
                            ? isSwapSelected
                              ? 'border-[#e04231] bg-[#e04231] text-[#fffaf2]'
                              : 'border-[#1e1b18]/25 bg-[#1e1b18]/6 text-[#1e1b18] hover:bg-[#1e1b18]/14'
                            : 'border-[#1e1b18]/18 bg-[#faf6ee]/80 text-[#2b2620]'
                        }`}
                        title={
                          currentLevel.allowColorSwap
                            ? 'Tap to swap paper pigment with another sheet'
                            : getMaterialLabel(sheet.pigment, sheet.material)
                        }
                      >
                        <span
                          className="h-2 w-2 shrink-0 rounded-full border border-[#1e1b18]/25 sm:h-2.5 sm:w-2.5"
                          style={{
                            background:
                              sheet.material === 'vellum'
                                ? `linear-gradient(135deg, ${fillHex} 55%, rgba(255,255,255,0.6) 100%)`
                                : fillHex,
                          }}
                        />
                        <span className="truncate">
                          {getMaterialLabel(sheet.pigment, sheet.material)}
                        </span>
                        {currentLevel.allowColorSwap && (
                          <Swap size={10} weight="bold" className="shrink-0 opacity-75" />
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Bottom Studio Controls Strip */}
              <div className="mt-2 flex items-center justify-between gap-2 px-0.5 text-[11px] text-[#6e665b]">
                <span className="truncate">
                  Hover card to locate · Tap shape to rotate · Drag or ‹ › for depth
                </span>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleHintClick}
                    className={`craft-btn flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-semibold ${
                      hintBanner ? 'border-[#1d55ca]/45 text-[#1d55ca]' : 'text-[#3a342c]'
                    }`}
                  >
                    <Lightbulb size={12} weight="fill" className="text-[#d49a1a]" />
                    <span>{hintBanner ? 'Apply Hint' : 'Hint'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => loadLevel(playMode, activeStageIndex, true)}
                    className="craft-btn flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-semibold text-[#3a342c]"
                  >
                    <ArrowCounterClockwise size={12} weight="bold" />
                    <span>Reset</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </footer>
      </div>

      {/* Full Exhibition Catalog Modal (Browse All 18 Studio Series + Today's 6 Daily Shadowboxes!) */}
      {showGallery && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-[#181511]/45 p-3 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Vellum Shadowbox Catalog"
          onClick={() => setShowGallery(false)}
        >
          <div
            className="atelier-card relative max-h-[86dvh] w-full max-w-2xl overflow-y-auto rounded-2xl p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setShowGallery(false)}
              className="craft-btn absolute top-4 right-4 flex h-8 w-8 items-center justify-center rounded-full"
              aria-label="Close catalog"
            >
              <X size={15} weight="bold" />
            </button>

            <div className="text-[11px] font-bold tracking-[0.14em] text-[#6e665b] uppercase">
              Atelier Catalog · 18 Curated Works + Daily #{String(dayNumber).padStart(3, '0')}
            </div>
            <h2 className="font-editorial mt-0.5 text-2xl font-semibold text-[#1e1b18]">
              Studio Exhibition Series
            </h2>

            {STUDIO_CHAPTERS.map((chap) => (
              <div key={chap.label} className="mt-4">
                <div className="mb-2 flex items-center justify-between border-b border-[#3a2e1e]/12 pb-1 text-xs font-bold tracking-wider text-[#5a5349] uppercase">
                  <span>{chap.label}</span>
                  <span className="num-tabular text-[11px] font-medium">
                    {studioProgress.completed.slice(chap.start, chap.start + chap.count).filter(Boolean).length}
                    /{chap.count}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-6">
                  {studioStages.slice(chap.start, chap.start + chap.count).map((st) => {
                    const done = studioProgress.completed[st.stageIndex];
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => {
                          setShowGallery(false);
                          loadLevel('studio', st.stageIndex);
                        }}
                        className="flex flex-col items-start rounded-xl border border-[#3a2e1e]/12 bg-[#faf6ee] p-1.5 text-left transition-all hover:border-[#1e1b18]/45"
                      >
                        <div className="w-full">
                          <ShadowboxCanvas
                            sheets={st.targetSheets}
                            ariaLabel={`Studio #${st.stageIndex + 1} ${st.stageName}`}
                          />
                        </div>
                        <div className="mt-1.5 flex w-full items-center justify-between text-[10px] font-bold text-[#1e1b18]">
                          <span className="truncate">
                            {String(st.stageIndex + 1).padStart(2, '0')} {st.stageName}
                          </span>
                          {done && <Check size={11} weight="bold" className="shrink-0 text-[#148052]" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

            {/* Today's 6 Daily Shadowboxes Section */}
            <div className="mt-5">
              <div className="mb-2 flex items-center justify-between border-b border-[#3a2e1e]/12 pb-1 text-xs font-bold tracking-wider text-[#5a5349] uppercase">
                <span>Daily #{String(dayNumber).padStart(3, '0')} Suite</span>
                <span className="num-tabular text-[11px] font-medium">
                  {dailyProgress.completedStages.filter(Boolean).length}/6 · {community.length} shared
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-6">
                {dailyStages.map((st, idx) => {
                  const done = dailyProgress.completedStages[idx];
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => {
                        setShowGallery(false);
                        loadLevel('daily', idx);
                      }}
                      className="flex flex-col items-start rounded-xl border border-[#3a2e1e]/12 bg-[#faf6ee] p-1.5 text-left transition-all hover:border-[#1e1b18]/45"
                    >
                      <div className="w-full">
                        <ShadowboxCanvas
                          sheets={st.targetSheets}
                          ariaLabel={`Daily ${idx + 1} ${st.stageName}`}
                        />
                      </div>
                      <div className="mt-1.5 flex w-full items-center justify-between text-[10px] font-bold text-[#1e1b18]">
                        <span className="truncate">
                          D{idx + 1} {st.stageName}
                        </span>
                        {done && <Check size={11} weight="bold" className="shrink-0 text-[#148052]" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Folio Report Modal */}
      <FolioModal
        open={showReport}
        mode={playMode}
        dayNumber={dayNumber}
        dailyStages={dailyStages}
        dailyProgress={dailyProgress}
        studioProgress={studioProgress}
        player={player}
        leaderboard={leaderboard}
        percentile={percentile}
        shareToast={shareToast}
        onShareDaily={() => void handleShareDaily()}
        onClose={() => setShowReport(false)}
      />
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <VellumApp />
  </StrictMode>
);
