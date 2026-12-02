import React, { StrictMode, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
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
  Heart,
  Lightbulb,
  LinkSimple,
  Play,
  Plus,
  Question,
  SpeakerHigh,
  SpeakerSlash,
  SquareHalf,
  SquaresFour,
  Stack,
  Swap,
  Trophy,
  X,
} from '@phosphor-icons/react';
import './index.css';
import type {
  CommunityPlayerProgress,
  CommunityPuzzleItem,
  LeaderboardRow,
  PlayerDailyProgress,
  PlayerStats,
  StudioSeriesProgress,
} from '../shared/api.ts';
import {
  buildCuratedCommunityPuzzles,
  EPOCH_DAY_KEY,
  getDailyShadowboxes,
  getDayNumber,
  getStudioSeriesLevels,
  getTodayUtcDayKey,
} from '../shared/levels.ts';
import {
  compareShadowboxGrids,
  compositeShadowboxGrid,
  computeSingleHint,
  decodeShadowboxCode,
  getMaterialLabel,
  getPigmentHex,
  getSheetDisplayName,
  getSheetSvgPath,
  INVERT_FRAME_SVG,
  isSheetStrictlyChiral,
  scrambleCustomShadowbox,
  validateCustomShadowbox,
} from '../shared/vellumEngine.ts';
import {
  DAILY_STAGE_COUNT,
  type PaperSheet,
  type PlayMode,
  type RotationSteps,
  type ShadowboxLevel,
  type StageTier,
} from '../shared/types.ts';
import { ComposerModal } from './components/ComposerModal.tsx';
import { FolioModal } from './components/FolioModal.tsx';
import { ShadowboxCanvas } from './components/ShadowboxCanvas.tsx';
import {
  completeDailyShadowboxes,
  fetchGameState,
  loadCommunityPlayerProgress,
  loadStudioSeriesProgress,
  publishCommunityPuzzle,
  recordCommunitySolve,
  saveCommunityPlayerProgress,
  saveDailyStageWork,
  saveStudioStageProgress,
  shareShadowboxFolio,
  upvoteCommunityPuzzle,
} from './lib/apiClient.ts';
import {
  isSoundMuted,
  playDepthReorder,
  playMatchHarmonic,
  playShadowboxComplete,
  playSheetTurn,
  playVellumSlide,
  setSoundMuted,
  unlockAudio,
} from './lib/sound.ts';

function getCompactMaterialLabel(pigment: PaperSheet['pigment'], material: PaperSheet['material']): string {
  if (material === 'cutout') return 'Cream · Cut';
  const base =
    pigment === 1 ? 'Amber' : pigment === 2 ? 'Cobalt' : pigment === 4 ? 'Verm' : 'Cream';
  return material === 'vellum' ? `${base} · Vel` : `${base} · Card`;
}

function shiftDayKey(dayKey: string, deltaDays: number): string {
  const parts = dayKey.split('-').map(Number);
  const utc = Date.UTC(parts[0] ?? 2026, (parts[1] ?? 11) - 1, (parts[2] ?? 28) + deltaDays);
  return new Date(utc).toISOString().slice(0, 10);
}

function initCumulativeAngles(list: readonly PaperSheet[]): Record<string, number> {
  const map: Record<string, number> = {};
  for (const s of list) map[s.id] = s.rotation * 90;
  return map;
}

const STUDIO_CHAPTERS = [
  { label: 'I · Nature & Travel', start: 0, count: 6 },
  { label: 'II · Apertures', start: 6, count: 6 },
  { label: 'III · Masterworks', start: 12, count: 6 },
] as const;

function communityToLevel(item: CommunityPuzzleItem, idx: number): ShadowboxLevel {
  const rate = Math.round((item.solves / Math.max(1, item.attempts)) * 100);
  return {
    id: item.id,
    mode: 'community',
    dayKey: 'community',
    dayNumber: idx + 1,
    stageIndex: idx,
    author: item.author,
    stageName: item.title,
    subtitle: `Crafted by u/${item.author} · Solved by ${rate}% of Redditors`,
    catalogCode: `CM.${String(idx + 1).padStart(2, '0')}`,
    allowFlip: item.allowFlip,
    allowInvert: item.allowInvert,
    allowColorSwap: false,
    parMoves: item.parMoves,
    targetSheets: item.targetSheets,
    initialSheets: item.initialSheets,
  };
}

export const VellumApp: React.FC = () => {
  const urlSharedPuzzle = useMemo<CommunityPuzzleItem | null>(() => {
    const params = new URLSearchParams(window.location.search);
    const boxCode = params.get('box');
    if (!boxCode) return null;
    const decoded = decodeShadowboxCode(boxCode);
    if (!decoded) return null;
    const check = validateCustomShadowbox(decoded);
    if (!check.valid) return null;
    return {
      id: `shared-${boxCode.slice(0, 10)}`,
      title: (params.get('title') || 'Shared Shadowbox').trim().slice(0, 28) || 'Shared Shadowbox',
      author: (params.get('by') || 'redditor').trim().slice(0, 24) || 'redditor',
      targetSheets: decoded,
      initialSheets: scrambleCustomShadowbox(decoded, boxCode),
      allowFlip: check.allowFlip,
      allowInvert: check.allowInvert,
      parMoves: check.parMoves,
      attempts: 1,
      solves: 1,
      upvotes: 1,
      createdAt: 0,
      shareCode: boxCode,
    };
  }, []);

  const todayUtc = useMemo(() => getTodayUtcDayKey(), []);
  const thumbMaskPrefix = useId().replace(/:/g, '');
  const [playMode, setPlayMode] = useState<PlayMode>(() =>
    urlSharedPuzzle ? 'community' : 'daily'
  );
  const [dayKey, setDayKey] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    const paramDay = params.get('day');
    if (
      paramDay &&
      /^\d{4}-\d{2}-\d{2}$/.test(paramDay) &&
      paramDay >= EPOCH_DAY_KEY &&
      paramDay <= todayUtc
    ) {
      return paramDay;
    }
    return todayUtc;
  });
  const dayNumber = useMemo(() => getDayNumber(dayKey), [dayKey]);
  const dailyStages = useMemo(() => getDailyShadowboxes(dayKey), [dayKey]);
  const studioStages = useMemo(() => getStudioSeriesLevels(), []);

  const [communityList, setCommunityList] = useState<CommunityPuzzleItem[]>(() => {
    const seeded = buildCuratedCommunityPuzzles();
    return urlSharedPuzzle
      ? [urlSharedPuzzle, ...seeded.filter((p) => p.shareCode !== urlSharedPuzzle.shareCode)]
      : seeded;
  });
  const communityLevels = useMemo(
    () => communityList.map((item, idx) => communityToLevel(item, idx)),
    [communityList]
  );

  const [dailyIdx, setDailyIdx] = useState<StageTier>(0);
  const [studioIdx, setStudioIdx] = useState<number>(0);
  const [communityIdx, setCommunityIdx] = useState<number>(0);

  const activeStages =
    playMode === 'daily' ? dailyStages : playMode === 'studio' ? studioStages : communityLevels;
  const activeStageIndex =
    playMode === 'daily' ? dailyIdx : playMode === 'studio' ? studioIdx : communityIdx;
  const currentLevel: ShadowboxLevel = activeStages[activeStageIndex] ?? activeStages[0]!;
  const activeCommunityItem = playMode === 'community' ? communityList[communityIdx] ?? null : null;

  const [sheets, setSheets] = useState<PaperSheet[]>(() =>
    currentLevel.initialSheets.map((s) => ({ ...s }))
  );
  const [cumulativeAngles, setCumulativeAngles] = useState<Record<string, number>>(() =>
    initCumulativeAngles(currentLevel.initialSheets)
  );
  const [undoStack, setUndoStack] = useState<PaperSheet[][]>([]);
  const [movesUsed, setMovesUsed] = useState(0);
  const [hoveredSheetId, setHoveredSheetId] = useState<string | null>(null);
  const [showCompare, setShowCompare] = useState(false);
  const [view3D, setView3D] = useState(false);
  const [swapColorSourceId, setSwapColorSourceId] = useState<string | null>(null);
  const [hintBanner, setHintBanner] = useState<string | null>(null);
  const [highlightedSheetId, setHighlightedSheetId] = useState<string | null>(null);
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const [matchDeltaPulse, setMatchDeltaPulse] = useState<{ key: number; delta: number } | null>(null);
  const [freshVictoryKey, setFreshVictoryKey] = useState<number | null>(null);

  // 1:1 Pointer-Event Direct-Manipulation Card Drag State (Apple Design §2!)
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const dragElRef = useRef<HTMLDivElement | null>(null);
  const lastSwapAtRef = useRef(0);
  const [pointerDrag, setPointerDrag] = useState<{
    sheetId: string;
    pointerId: number;
    pointerType: string;
    startX: number;
    startY: number;
    dx: number;
    dy: number;
    committed: boolean;
    hasSwapped: boolean;
    isMultiRow: boolean;
  } | null>(null);
  const pointerDragRef = useRef(pointerDrag);
  useEffect(() => {
    pointerDragRef.current = pointerDrag;
  }, [pointerDrag]);
  const justDraggedRef = useRef(false);

  const [replayVisibleCount, setReplayVisibleCount] = useState<number | null>(null);

  const [muted, setMuted] = useState<boolean>(() => isSoundMuted());
  const [player, setPlayer] = useState<PlayerStats>({
    username: 'you',
    currentStreak: 0,
    bestStreak: 0,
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
  const dailyProgressRef = useRef(dailyProgress);
  useEffect(() => {
    dailyProgressRef.current = dailyProgress;
  }, [dailyProgress]);
  const completedAllSentRef = useRef<Set<string>>(new Set());
  const [studioProgress, setStudioProgress] = useState<StudioSeriesProgress>(() =>
    loadStudioSeriesProgress()
  );
  const [communityProgress, setCommunityProgress] = useState<CommunityPlayerProgress>(() =>
    loadCommunityPlayerProgress()
  );
  const [leaderboard, setLeaderboard] = useState<LeaderboardRow[]>([]);
  const [percentile, setPercentile] = useState<number | null>(null);

  const [showReport, setShowReport] = useState(false);
  const [showGallery, setShowGallery] = useState(false);
  const [showComposer, setShowComposer] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [sharingDaily, setSharingDaily] = useState(false);
  const [shareToast, setShareToast] = useState<string | null>(null);
  const [resetNonce, setResetNonce] = useState(0);

  const celebratedLevelRef = useRef<string | null>(null);
  const playModeRef = useRef<PlayMode>(playMode);
  const dailyIdxRef = useRef<StageTier>(dailyIdx);
  useEffect(() => {
    playModeRef.current = playMode;
    dailyIdxRef.current = dailyIdx;
  }, [playMode, dailyIdx]);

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

  useEffect(() => {
    let cancelled = false;
    void fetchGameState(dayKey).then((res) => {
      if (cancelled) return;
      setPlayer(res.player);
      setDailyProgress(res.progress);
      setLeaderboard(res.leaderboard);
      setCommunityList((prev) => {
        const merged = urlSharedPuzzle
          ? [
              urlSharedPuzzle,
              ...res.communityPuzzles.filter(
                (p) => p.id !== urlSharedPuzzle.id && p.shareCode !== urlSharedPuzzle.shareCode
              ),
            ]
          : res.communityPuzzles;
        return merged.length > 0 ? merged : prev;
      });

      if (
        !urlSharedPuzzle &&
        playModeRef.current === 'daily' &&
        dailyIdxRef.current === 0 &&
        res.progress.stageSolvedSheets[0]
      ) {
        const st0 = getDailyShadowboxes(dayKey)[0]!;
        const saved0 = res.progress.stageSolvedSheets[0];
        const savedMatches =
          saved0.length === st0.targetSheets.length &&
          compareShadowboxGrids(
            compositeShadowboxGrid(st0.targetSheets),
            compositeShadowboxGrid(saved0)
          ).exactMatch;
        if (savedMatches) {
          celebratedLevelRef.current = st0.id;
          const copy = saved0.map((s) => ({ ...s }));
          setSheets(copy);
          setCumulativeAngles(initCumulativeAngles(copy));
          setMovesUsed(res.progress.stageMoves[0] ?? st0.parMoves);
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, [dayKey, urlSharedPuzzle]);

  const loadLevel = useCallback(
    (targetMode: PlayMode, idx: number, forceFresh = false) => {
      const list =
        targetMode === 'daily'
          ? dailyStages
          : targetMode === 'studio'
            ? studioStages
            : communityLevels;
      const lvl = list[idx] ?? list[0]!;
      const saved =
        !forceFresh
          ? targetMode === 'daily'
            ? dailyProgress.stageSolvedSheets[idx]
            : targetMode === 'studio'
              ? studioProgress.solvedSheets[idx]
              : null
          : null;

      setPlayMode(targetMode);
      if (targetMode === 'daily') setDailyIdx(idx as StageTier);
      else if (targetMode === 'studio') setStudioIdx(idx);
      else setCommunityIdx(idx);

      setUndoStack([]);
      setShowCompare(false);
      setView3D(false);
      setSwapColorSourceId(null);
      setHintBanner(null);
      setHighlightedSheetId(null);
      setHoveredSheetId(null);
      setReplayVisibleCount(null);
      setMatchDeltaPulse(null);
      setFreshVictoryKey(null);
      setPointerDrag(null);
      setResetNonce((n) => n + 1);

      const savedValid =
        saved &&
        saved.length === lvl.targetSheets.length &&
        compareShadowboxGrids(
          compositeShadowboxGrid(lvl.targetSheets),
          compositeShadowboxGrid(saved)
        ).exactMatch;

      if (savedValid && saved) {
        celebratedLevelRef.current = lvl.id;
        const copy = saved.map((s) => ({ ...s }));
        setSheets(copy);
        setCumulativeAngles(initCumulativeAngles(copy));
        setMovesUsed(
          (targetMode === 'daily' ? dailyProgress.stageMoves[idx] : studioProgress.bestMoves[idx]) ||
            lvl.parMoves
        );
      } else {
        celebratedLevelRef.current = null;
        const fresh = lvl.initialSheets.map((s) => ({ ...s }));
        setSheets(fresh);
        setCumulativeAngles(initCumulativeAngles(fresh));
        setMovesUsed(0);
      }
    },
    [dailyStages, studioStages, communityLevels, dailyProgress, studioProgress]
  );

  const handleChangeDay = useCallback(
    (deltaDays: number) => {
      const nextDay = shiftDayKey(dayKey, deltaDays);
      if (deltaDays > 0 && nextDay > todayUtc) return;
      if (deltaDays < 0 && nextDay < EPOCH_DAY_KEY) return;
      const st0 = getDailyShadowboxes(nextDay)[0]!;
      const clearedProgress: PlayerDailyProgress = {
        dayKey: nextDay,
        completedStages: Array.from({ length: DAILY_STAGE_COUNT }, () => false),
        stageMoves: Array.from({ length: DAILY_STAGE_COUNT }, () => 0),
        stageSolvedSheets: Array.from({ length: DAILY_STAGE_COUNT }, () => null),
        completedAll: false,
      };
      dailyProgressRef.current = clearedProgress;
      setDailyProgress(clearedProgress);
      setPercentile(null);
      setDayKey(nextDay);
      setPlayMode('daily');
      setDailyIdx(0);
      celebratedLevelRef.current = null;
      const fresh = st0.initialSheets.map((s) => ({ ...s }));
      setSheets(fresh);
      setCumulativeAngles(initCumulativeAngles(fresh));
      setUndoStack([]);
      setMovesUsed(0);
      setShowCompare(false);
      setView3D(false);
      setSwapColorSourceId(null);
      setHintBanner(null);
      setHighlightedSheetId(null);
      setHoveredSheetId(null);
      setReplayVisibleCount(null);
      setMatchDeltaPulse(null);
      setFreshVictoryKey(null);
      setPointerDrag(null);
      setResetNonce((n) => n + 1);
    },
    [dayKey, todayUtc]
  );

  const handleVictorySolved = useCallback(
    (finalSheets: PaperSheet[], finalMoves: number) => {
      if (celebratedLevelRef.current === currentLevel.id) return;
      celebratedLevelRef.current = currentLevel.id;
      setShowCompare(false);
      setView3D(false);
      setHintBanner(null);
      setHighlightedSheetId(null);
      setSwapColorSourceId(null);
      setHoveredSheetId(null);
      setPointerDrag(null);
      setFreshVictoryKey(Date.now());
      playShadowboxComplete();

      const snapshot = finalSheets.map((s) => ({ ...s }));
      if (currentLevel.mode === 'studio') {
        const updated = saveStudioStageProgress(currentLevel.stageIndex, finalMoves, snapshot);
        setStudioProgress(updated);
        return;
      }

      if (currentLevel.mode === 'community') {
        setCommunityList((prev) =>
          prev.map((item) =>
            item.id === currentLevel.id
              ? { ...item, attempts: item.attempts + 1, solves: item.solves + 1 }
              : item
          )
        );
        setCommunityProgress((prev) => {
          if (prev.solvedIds.includes(currentLevel.id)) return prev;
          const next = { ...prev, solvedIds: [...prev.solvedIds, currentLevel.id] };
          saveCommunityPlayerProgress(next);
          return next;
        });
        void recordCommunitySolve(currentLevel.id);
        return;
      }

      const sIdx = currentLevel.stageIndex as StageTier;
      const prevDaily = dailyProgressRef.current;
      const nextDone = [...prevDaily.completedStages];
      const nextMoves = [...prevDaily.stageMoves];
      const nextSheets = [...prevDaily.stageSolvedSheets];
      nextDone[sIdx] = true;
      nextMoves[sIdx] =
        prevDaily.stageMoves[sIdx]! > 0
          ? Math.min(prevDaily.stageMoves[sIdx]!, finalMoves)
          : finalMoves;
      nextSheets[sIdx] = snapshot;
      const allDone = nextDone.every(Boolean);

      const nextProgress: PlayerDailyProgress = {
        ...prevDaily,
        completedStages: nextDone,
        stageMoves: nextMoves,
        stageSolvedSheets: nextSheets,
        completedAll: allDone,
      };
      dailyProgressRef.current = nextProgress;
      setDailyProgress(nextProgress);

      // Fire completion side-effect ONCE outside state updater (StrictMode-safe!)
      if (allDone && !prevDaily.completedAll && !completedAllSentRef.current.has(dayKey)) {
        completedAllSentRef.current.add(dayKey);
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

      void saveDailyStageWork({
        dayKey,
        stageIndex: sIdx,
        movesUsed: finalMoves,
        parMoves: currentLevel.parMoves,
        sheets: snapshot,
      });
    },
    [currentLevel, dayKey, dailyStages]
  );

  // Smooth FLIP helper so reordering cards animates neighbors gliding across rather than teleporting!
  const animateCardFlipSwap = useCallback((mutateOrder: () => void, skipId?: string) => {
    const beforeRects: Record<string, DOMRect> = {};
    for (const [id, el] of Object.entries(cardRefs.current)) {
      if (el) beforeRects[id] = el.getBoundingClientRect();
    }
    mutateOrder();
    window.requestAnimationFrame(() => {
      for (const [id, el] of Object.entries(cardRefs.current)) {
        if (skipId && id === skipId) continue;
        const prev = beforeRects[id];
        if (!el || !prev) continue;
        const next = el.getBoundingClientRect();
        const deltaX = prev.left - next.left;
        const deltaY = prev.top - next.top;
        if (Math.abs(deltaX) > 1 || Math.abs(deltaY) > 1) {
          el.animate(
            [
              { transform: `translate(${deltaX}px, ${deltaY}px)` },
              { transform: 'translate(0px, 0px)' },
            ],
            { duration: 200, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' }
          );
        }
      }
    });
  }, []);

  useEffect(() => {
    if (replayVisibleCount === null) return;
    if (replayVisibleCount >= sheets.length) {
      const doneTimer = window.setTimeout(() => setReplayVisibleCount(null), 900);
      return () => window.clearTimeout(doneTimer);
    }
    const timer = window.setTimeout(() => {
      const nextCount = replayVisibleCount + 1;
      setReplayVisibleCount(nextCount);
      playVellumSlide(0.95 + nextCount * 0.08);
    }, 680);
    return () => window.clearTimeout(timer);
  }, [replayVisibleCount, sheets]);

  const applySheetChange = useCallback(
    (
      updater: (prev: PaperSheet[]) => PaperSheet[],
      sound: 'rotate' | 'flip' | 'invert' | 'reorder',
      countMove = true
    ) => {
      if (solved) return;
      const prevPct = diff.matchPercent;
      const nextSheets = updater(sheets);
      const nextMoves = countMove ? movesUsed + 1 : movesUsed;
      if (countMove) {
        setUndoStack((hist) => [...hist.slice(-29), sheets.map((s) => ({ ...s }))]);
      }
      setSheets(nextSheets);
      setMovesUsed(nextMoves);
      setSwapColorSourceId(null);
      setHintBanner(null);
      setHighlightedSheetId(null);

      const nextDiff = compareShadowboxGrids(targetGrid, compositeShadowboxGrid(nextSheets));
      const pctDelta = nextDiff.matchPercent - prevPct;
      if (pctDelta >= 3 && !nextDiff.exactMatch) {
        setMatchDeltaPulse({ key: Date.now(), delta: pctDelta });
      }

      if (nextDiff.exactMatch) {
        handleVictorySolved(nextSheets, Math.max(1, nextMoves));
      } else {
        if (sound === 'rotate') playSheetTurn(560);
        else if (sound === 'flip') playSheetTurn(650);
        else if (sound === 'invert') playSheetTurn(730);
        else playDepthReorder();
        if (pctDelta >= 3) {
          playMatchHarmonic(nextDiff.matchPercent, pctDelta);
        }
      }
    },
    [solved, diff.matchPercent, sheets, movesUsed, targetGrid, handleVictorySolved]
  );

  const handleUndo = useCallback(() => {
    if (solved || undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1]!;
    setUndoStack((hist) => hist.slice(0, -1));
    animateCardFlipSwap(() => {
      setSheets(previous);
      setCumulativeAngles((prevAng) => {
        const next = { ...prevAng };
        for (const s of previous) {
          const curA = next[s.id] ?? s.rotation * 90;
          const targetMod = s.rotation * 90;
          const diffMod = (((targetMod - curA) % 360) + 540) % 360 - 180;
          next[s.id] = curA + diffMod;
        }
        return next;
      });
    });
    setMovesUsed((m) => Math.max(0, m - 1));
    setSwapColorSourceId(null);
    setHintBanner(null);
    setHighlightedSheetId(null);
    playVellumSlide(0.85);
  }, [solved, undoStack, animateCardFlipSwap]);

  const handleRotateSheet = useCallback(
    (sheetId: string) => {
      if (solved) return;
      setCumulativeAngles((prev) => ({
        ...prev,
        [sheetId]: (prev[sheetId] ?? 0) + 90,
      }));
      applySheetChange(
        (prev) =>
          prev.map((s) =>
            s.id === sheetId ? { ...s, rotation: ((s.rotation + 1) % 4) as RotationSteps } : s
          ),
        'rotate'
      );
    },
    [solved, applySheetChange]
  );

  const handleFlipSheet = useCallback(
    (sheetId: string) => {
      if (!currentLevel.allowFlip || solved) return;
      applySheetChange(
        (prev) => prev.map((s) => (s.id === sheetId ? { ...s, flipped: !s.flipped } : s)),
        'flip'
      );
    },
    [currentLevel.allowFlip, solved, applySheetChange]
  );

  const handleInvertSheet = useCallback(
    (sheetId: string) => {
      if (!currentLevel.allowInvert || solved) return;
      applySheetChange(
        (prev) => prev.map((s) => (s.id === sheetId ? { ...s, inverted: !s.inverted } : s)),
        'invert'
      );
    },
    [currentLevel.allowInvert, solved, applySheetChange]
  );

  const handleMoveSheet = useCallback(
    (fromIdx: number, toIdx: number, countMove = true, skipFlipId?: string) => {
      if (toIdx < 0 || toIdx >= sheets.length || fromIdx === toIdx || solved) return;
      animateCardFlipSwap(() => {
        applySheetChange(
          (prev) => {
            const next = [...prev];
            const [moved] = next.splice(fromIdx, 1);
            next.splice(toIdx, 0, moved!);
            return next;
          },
          'reorder',
          countMove
        );
      }, skipFlipId);
    },
    [sheets.length, solved, animateCardFlipSwap, applySheetChange]
  );

  // Direct 1:1 Window-Tracked Pointer Drag Handlers (never hijacks click events on inner buttons!)
  const sheetsRef = useRef(sheets);
  const handleMoveSheetRef = useRef(handleMoveSheet);
  useEffect(() => {
    sheetsRef.current = sheets;
    handleMoveSheetRef.current = handleMoveSheet;
  }, [sheets, handleMoveSheet]);

  const handleCardPointerDown = (e: React.PointerEvent<HTMLDivElement>, sheetId: string) => {
    if (solved) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest('button[data-no-drag="true"]')) return;

    // Detect if the sheet rack currently wraps into multiple rows (e.g. mobile 2x2 or 3+2 grid)
    const firstEl = sheets[0] ? cardRefs.current[sheets[0].id] : null;
    const lastEl = sheets[sheets.length - 1] ? cardRefs.current[sheets[sheets.length - 1]!.id] : null;
    const isMultiRow = Boolean(
      firstEl && lastEl && Math.abs(firstEl.offsetTop - lastEl.offsetTop) > 16
    );

    dragElRef.current = e.currentTarget;
    setHoveredSheetId(sheetId);
    const nextDrag = {
      sheetId,
      pointerId: e.pointerId,
      pointerType: e.pointerType,
      startX: e.clientX,
      startY: e.clientY,
      dx: 0,
      dy: 0,
      committed: false,
      hasSwapped: false,
      isMultiRow,
    };
    pointerDragRef.current = nextDrag;
    setPointerDrag(nextDrag);
  };

  const isPointerTracking = pointerDrag !== null;
  useEffect(() => {
    if (!isPointerTracking) return;

    const endDrag = (clearHover: boolean) => {
      const cur = pointerDragRef.current;
      if (!cur) return;
      if (cur.committed) {
        try {
          if (dragElRef.current?.hasPointerCapture(cur.pointerId)) {
            dragElRef.current.releasePointerCapture(cur.pointerId);
          }
        } catch {
          // ignore if element unmounted or capture already released
        }
        justDraggedRef.current = true;
        window.setTimeout(() => {
          justDraggedRef.current = false;
        }, 100);
      }
      if (clearHover || cur.pointerType !== 'mouse') {
        setHoveredSheetId(null);
      }
      dragElRef.current = null;
      pointerDragRef.current = null;
      setPointerDrag(null);
    };

    const onWindowPointerMove = (e: PointerEvent) => {
      const cur = pointerDragRef.current;
      if (!cur || e.pointerId !== cur.pointerId) return;
      const dx = e.clientX - cur.startX;
      const dy = e.clientY - cur.startY;
      const justCommitted = !cur.committed && Math.hypot(dx, dy) > 8;
      const committed = cur.committed || justCommitted;
      if (!committed) return;

      if (justCommitted) {
        try {
          dragElRef.current?.setPointerCapture(cur.pointerId);
        } catch {
          // ignore if capture unavailable
        }
      }

      const now = performance.now();
      const canSwapNow = now - lastSwapAtRef.current >= 215;

      const curSheets = sheetsRef.current;
      const curIdx = curSheets.findIndex((s) => s.id === cur.sheetId);
      if (canSwapNow && curIdx !== -1) {
        for (let otherIdx = 0; otherIdx < curSheets.length; otherIdx++) {
          if (otherIdx === curIdx) continue;
          const otherId = curSheets[otherIdx]!.id;
          const otherEl = cardRefs.current[otherId];
          if (!otherEl) continue;
          const rect = otherEl.getBoundingClientRect();
          const padX = Math.max(10, rect.width * 0.14);
          const padY = cur.isMultiRow ? Math.max(6, rect.height * 0.12) : -18;
          const insideX = e.clientX >= rect.left + padX && e.clientX <= rect.right - padX;
          const insideY = e.clientY >= rect.top + padY && e.clientY <= rect.bottom - padY;
          if (insideX && insideY) {
            lastSwapAtRef.current = now;
            const isFirstSwapInDrag = !cur.hasSwapped;
            handleMoveSheetRef.current(curIdx, otherIdx, isFirstSwapInDrag, cur.sheetId);
            const resetDrag = {
              ...cur,
              startX: e.clientX,
              startY: e.clientY,
              dx: 0,
              dy: 0,
              committed: true,
              hasSwapped: true,
            };
            pointerDragRef.current = resetDrag;
            setPointerDrag(resetDrag);
            return;
          }
        }
      }

      const movedDrag = { ...cur, dx, dy, committed: true };
      pointerDragRef.current = movedDrag;
      setPointerDrag(movedDrag);
    };

    const onWindowPointerUp = (e: PointerEvent) => {
      const cur = pointerDragRef.current;
      if (!cur || e.pointerId !== cur.pointerId) return;
      endDrag(e.pointerType !== 'mouse');
    };

    const onWindowBlur = () => {
      endDrag(true);
    };

    window.addEventListener('pointermove', onWindowPointerMove, { passive: true });
    window.addEventListener('pointerup', onWindowPointerUp);
    window.addEventListener('pointercancel', onWindowPointerUp);
    window.addEventListener('blur', onWindowBlur);
    return () => {
      window.removeEventListener('pointermove', onWindowPointerMove);
      window.removeEventListener('pointerup', onWindowPointerUp);
      window.removeEventListener('pointercancel', onWindowPointerUp);
      window.removeEventListener('blur', onWindowBlur);
    };
  }, [isPointerTracking]);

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
      const srcSheet = sheets.find((s) => s.id === srcId);
      const dstSheet = sheets.find((s) => s.id === sheetId);
      if (!srcSheet || !dstSheet) return;
      if (srcSheet.pigment === dstSheet.pigment && srcSheet.material === dstSheet.material) {
        setStatusToast('Those two sheets already share the same paper material.');
        window.setTimeout(() => setStatusToast(null), 2200);
        return;
      }
      applySheetChange(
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
    [currentLevel.allowColorSwap, solved, swapColorSourceId, sheets, applySheetChange]
  );

  const handleHintClick = () => {
    if (solved) return;
    const hint = computeSingleHint(currentLevel.targetSheets, sheets);
    if (!hint) return;

    if (highlightedSheetId === hint.sheetId && hintBanner === hint.message) {
      if (hint.action === 'color') {
        applySheetChange(
          (prev) => {
            const isUnsolvedColor = (s: PaperSheet) => {
              const t = currentLevel.targetSheets.find((ts) => ts.id === s.id);
              return !t || t.pigment !== s.pigment || t.material !== s.material;
            };
            const donor =
              prev.find(
                (s) =>
                  s.id !== hint.sheetId &&
                  s.pigment === hint.targetPigment &&
                  s.material === hint.targetMaterial &&
                  isUnsolvedColor(s)
              ) ??
              prev.find(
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
          (prev) =>
            prev.map((s) => (s.id === hint.sheetId ? { ...s, inverted: hint.targetInverted } : s)),
          'invert'
        );
      } else if (hint.action === 'flip') {
        applySheetChange(
          (prev) =>
            prev.map((s) => (s.id === hint.sheetId ? { ...s, flipped: hint.targetFlipped } : s)),
          'flip'
        );
      } else if (hint.action === 'rotate') {
        setCumulativeAngles((prev) => {
          const curA = prev[hint.sheetId] ?? 0;
          const targetMod = hint.targetRotation * 90;
          const deltaCw = (((targetMod - curA) % 360) + 360) % 360 || 90;
          return { ...prev, [hint.sheetId]: curA + deltaCw };
        });
        applySheetChange(
          (prev) =>
            prev.map((s) => (s.id === hint.sheetId ? { ...s, rotation: hint.targetRotation } : s)),
          'rotate'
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

  const handlePublishCommunity = async (
    title: string,
    targetSheets: PaperSheet[]
  ): Promise<{ ok: boolean; error?: string }> => {
    const res = await publishCommunityPuzzle({ title, targetSheets, postComment: true });
    if (res.ok) {
      setCommunityList((prev) => [res.puzzle, ...prev]);
      setPlayMode('community');
      setCommunityIdx(0);
      celebratedLevelRef.current = null;
      const fresh = res.puzzle.initialSheets.map((s) => ({ ...s }));
      setSheets(fresh);
      setCumulativeAngles(initCumulativeAngles(fresh));
      setUndoStack([]);
      setMovesUsed(0);
      setShowCompare(false);
      setView3D(false);
      setHintBanner(null);
      setHighlightedSheetId(null);
      setSwapColorSourceId(null);
      setMatchDeltaPulse(null);
      setFreshVictoryKey(null);
      setPointerDrag(null);
      setResetNonce((n) => n + 1);
      setStatusToast(res.message);
      window.setTimeout(() => setStatusToast(null), 3200);
      return { ok: true };
    }
    return { ok: false, error: res.error || res.message || 'Could not publish community shadowbox.' };
  };

  const handleCopyCommunityLink = async (item: CommunityPuzzleItem) => {
    const url = new URL(`${window.location.origin}${window.location.pathname}`);
    url.searchParams.set('box', item.shareCode);
    url.searchParams.set('title', item.title);
    url.searchParams.set('by', item.author);
    const shareUrl = url.toString();
    let copied = false;
    try {
      await navigator.clipboard.writeText(shareUrl);
      copied = true;
    } catch {
      try {
        const ta = document.createElement('textarea');
        ta.value = shareUrl;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        copied = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        // clipboard fallback unavailable in sandboxed webview
      }
    }
    playSheetTurn(740);
    setStatusToast(
      copied
        ? `Copied playable link for «${item.title}»!`
        : `Share code: ?box=${item.shareCode}`
    );
    window.setTimeout(() => setStatusToast(null), 3000);
  };

  const handleUpvoteActiveCommunity = () => {
    if (!activeCommunityItem) return;
    if (communityProgress.upvotedIds.includes(activeCommunityItem.id)) return;
    setCommunityList((prev) =>
      prev.map((item) =>
        item.id === activeCommunityItem.id ? { ...item, upvotes: item.upvotes + 1 } : item
      )
    );
    setCommunityProgress((prev) => {
      const next = { ...prev, upvotedIds: [...prev.upvotedIds, activeCommunityItem.id] };
      saveCommunityPlayerProgress(next);
      return next;
    });
    void upvoteCommunityPuzzle(activeCommunityItem.id);
    playSheetTurn(760);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showGuide) {
          setShowGuide(false);
          return;
        }
        if (showComposer) {
          setShowComposer(false);
          return;
        }
        if (showGallery) {
          setShowGallery(false);
          return;
        }
        if (showReport) {
          setShowReport(false);
          return;
        }
      }
      if (showReport || showGallery || showComposer || showGuide) return;
      const targetTag = (e.target as HTMLElement | null)?.tagName;
      if (targetTag === 'INPUT' || targetTag === 'TEXTAREA' || targetTag === 'SELECT') return;
      if ((e.ctrlKey || e.metaKey || !e.altKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
        return;
      }
      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        if (solved) {
          if (activeStageIndex < activeStages.length - 1) {
            loadLevel(playMode, activeStageIndex + 1);
          } else {
            setShowReport(true);
          }
        } else {
          setView3D(false);
          setShowCompare(true);
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !solved) {
        setShowCompare(false);
      }
    };
    const onBlur = () => {
      setShowCompare(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [
    showReport,
    showGallery,
    showComposer,
    showGuide,
    solved,
    playMode,
    activeStages.length,
    activeStageIndex,
    loadLevel,
    handleUndo,
  ]);

  const handleShareDaily = async () => {
    if (sharingDaily) return;
    setSharingDaily(true);
    try {
      const res = await shareShadowboxFolio({
        dayKey,
        dayNumber,
        stageMoves: dailyProgress.stageMoves,
        stagePars: dailyStages.map((s) => s.parMoves),
        streak: player.currentStreak,
      });
      setShareToast(res.message);
      window.setTimeout(() => setShareToast(null), 2600);
    } finally {
      setSharingDaily(false);
    }
  };

  const currentStudioChapter = Math.floor(studioIdx / 6);
  const displayedStudioSheets =
    replayVisibleCount !== null ? sheets.slice(0, replayVisibleCount) : sheets;

  const showOnboardingTip =
    playMode === 'daily' && dailyIdx === 0 && movesUsed === 0 && !solved && !hintBanner;

  const progressColor =
    solved || diff.matchPercent >= 88
      ? '#148052'
      : diff.matchPercent >= 62
        ? '#d49a1a'
        : '#8b8173';

  const isPrevDayDisabled = dayKey <= EPOCH_DAY_KEY;
  const isNextDayDisabled = dayKey >= todayUtc;
  const boxMaxWidthClass =
    sheets.length >= 4
      ? 'max-w-[min(43vw,max(118px,calc(100dvh-404px)),336px)] sm:max-w-[min(44vw,calc(100dvh-328px),336px)]'
      : 'max-w-[min(44vw,max(124px,calc(100dvh-332px)),336px)]';

  return (
    <div className="atelier-desk flex h-dvh w-full flex-col items-center justify-between overflow-hidden px-2.5 py-1.5 sm:px-6 sm:py-3">
      <div className="flex h-full w-full max-w-[840px] flex-col justify-between gap-1 sm:gap-2">
        {/* 1. Museum Editorial Header (2 compact rows on mobile/modal, 1 clean row on desktop) */}
        <header className="flex shrink-0 flex-wrap items-center justify-between gap-x-1.5 gap-y-1 min-[800px]:flex-nowrap">
          <div className="order-1 flex shrink-0 items-center gap-1.5 sm:gap-2.5">
            <h1 className="font-editorial text-base leading-none font-semibold tracking-[0.06em] text-[#1e1b18] uppercase sm:text-[24px]">
              VELLUM
            </h1>

            <div className="num-tabular flex shrink-0 items-center rounded-full border border-[#3a2e1e]/20 bg-[#e6dfd1]/85 p-0.5 text-[10px] font-bold sm:text-[11px]">
              <button
                type="button"
                onClick={() => loadLevel('daily', dailyIdx)}
                className={`icon-press rounded-full px-1.5 py-0.5 sm:px-2 ${
                  playMode === 'daily'
                    ? 'bg-[#1e1b18] text-[#f6f1e6]'
                    : 'text-[#5b5349] hover:text-[#1e1b18]'
                }`}
              >
                <span className="sm:hidden">Daily</span>
                <span className="hidden sm:inline">Daily #{String(dayNumber).padStart(3, '0')}</span>
              </button>
              <button
                type="button"
                onClick={() => loadLevel('studio', studioIdx)}
                className={`icon-press rounded-full px-1.5 py-0.5 sm:px-2 ${
                  playMode === 'studio'
                    ? 'bg-[#1e1b18] text-[#f6f1e6]'
                    : 'text-[#5b5349] hover:text-[#1e1b18]'
                }`}
              >
                <span className="sm:hidden">Studio</span>
                <span className="hidden sm:inline">Studio 18</span>
              </button>
              <button
                type="button"
                onClick={() => loadLevel('community', communityIdx)}
                className={`icon-press rounded-full px-1.5 py-0.5 sm:px-2 ${
                  playMode === 'community'
                    ? 'bg-[#1e1b18] text-[#f6f1e6]'
                    : 'text-[#5b5349] hover:text-[#1e1b18]'
                }`}
              >
                Community
              </button>
            </div>
          </div>

          <nav className="num-tabular order-3 flex shrink-0 items-center gap-0.5 min-[800px]:order-2 sm:gap-1">
            {playMode === 'daily' ? (
              <>
                <button
                  type="button"
                  disabled={isPrevDayDisabled}
                  onClick={() => handleChangeDay(-1)}
                  className="icon-press flex h-6 w-6 items-center justify-center rounded-full text-[#4d463c] hover:bg-[#1e1b18]/8 disabled:cursor-not-allowed disabled:opacity-25"
                  title={isPrevDayDisabled ? 'Daily #001 is the first exhibition' : 'Previous day'}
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
                      className={`icon-press relative flex h-6 w-6 items-center justify-center rounded-full border text-[10.5px] font-semibold sm:h-7 sm:w-7 sm:text-xs ${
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
                  disabled={isNextDayDisabled}
                  onClick={() => handleChangeDay(1)}
                  className="icon-press flex h-6 w-6 items-center justify-center rounded-full text-[#4d463c] hover:bg-[#1e1b18]/8 disabled:cursor-not-allowed disabled:opacity-25"
                  title={isNextDayDisabled ? 'Today is the latest daily exhibition' : 'Next day'}
                  aria-label="Next day"
                >
                  <CaretRight size={12} weight="bold" />
                </button>
              </>
            ) : playMode === 'studio' ? (
              <>
                <button
                  type="button"
                  onClick={() => loadLevel('studio', ((currentStudioChapter + 2) % 3) * 6)}
                  className="icon-press flex h-6 w-6 items-center justify-center rounded-full text-[#4d463c] hover:bg-[#1e1b18]/8"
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
                      className={`icon-press relative flex h-6 w-6 items-center justify-center rounded-full border text-[10px] font-semibold sm:h-7 sm:w-7 sm:text-xs ${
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
                  onClick={() => loadLevel('studio', ((currentStudioChapter + 1) % 3) * 6)}
                  className="icon-press flex h-6 w-6 items-center justify-center rounded-full text-[#4d463c] hover:bg-[#1e1b18]/8"
                  title="Next chapter"
                  aria-label="Next chapter"
                >
                  <CaretRight size={12} weight="bold" />
                </button>
              </>
            ) : (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    loadLevel(
                      'community',
                      (communityIdx - 1 + communityLevels.length) % communityLevels.length
                    )
                  }
                  className="craft-btn flex h-6 w-6 items-center justify-center rounded-full sm:h-7 sm:w-7"
                  aria-label="Previous community shadowbox"
                >
                  <CaretLeft size={12} weight="bold" />
                </button>
                <span className="rounded-full border border-[#3a2e1e]/15 bg-[#f7f3ea] px-2 py-0.5 text-[10.5px] font-bold text-[#1e1b18] sm:px-2.5 sm:text-[11px]">
                  {communityIdx + 1}/{communityLevels.length}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    loadLevel('community', (communityIdx + 1) % communityLevels.length)
                  }
                  className="craft-btn flex h-6 w-6 items-center justify-center rounded-full sm:h-7 sm:w-7"
                  aria-label="Next community shadowbox"
                >
                  <CaretRight size={12} weight="bold" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowComposer(true)}
                  className="craft-btn-ink flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10.5px] font-bold sm:px-3 sm:py-1 sm:text-[11px]"
                >
                  <Plus size={11} weight="bold" />
                  <span>Compose</span>
                </button>
              </div>
            )}
          </nav>

          {/* Play Tools (Row 2 right on mobile/modal, right cluster on desktop) */}
          <div className="order-4 flex shrink-0 items-center gap-1 min-[800px]:order-3">
            <button
              type="button"
              onClick={() => {
                setView3D((v) => {
                  const next = !v;
                  if (next) setShowCompare(false);
                  return next;
                });
                playVellumSlide(1.05);
              }}
              className={`icon-press flex h-6 w-6 items-center justify-center rounded-full border sm:h-7.5 sm:w-7.5 ${
                view3D
                  ? 'border-[#1e1b18] bg-[#1e1b18] text-[#f6f1e6]'
                  : 'border-[#1e1b18]/45 text-[#1e1b18] hover:bg-[#1e1b18]/8'
              }`}
              title="Toggle 3D Exploded Layer Stack"
              aria-label="Toggle 3D Layer Stack"
            >
              <Stack size={13} weight="bold" />
            </button>

            <button
              type="button"
              onClick={() => {
                setView3D(false);
                setShowCompare((v) => !v);
              }}
              disabled={solved}
              className={`icon-press flex h-6 w-6 items-center justify-center rounded-full border sm:h-7.5 sm:w-7.5 ${
                showCompare
                  ? 'border-[#1e1b18] bg-[#1e1b18] text-[#f6f1e6]'
                  : 'border-[#1e1b18]/45 text-[#1e1b18] hover:bg-[#1e1b18]/8 disabled:opacity-35'
              }`}
              title="Toggle Diff Highlight Compare (or hold Space)"
              aria-label="Compare Diff Highlight"
            >
              <Columns size={13} weight="bold" />
            </button>

            <button
              type="button"
              onClick={handleUndo}
              disabled={solved || undoStack.length === 0}
              className="icon-press flex h-6 w-6 items-center justify-center rounded-full border border-[#1e1b18]/45 text-[#1e1b18] hover:bg-[#1e1b18]/8 disabled:opacity-30 sm:h-7.5 sm:w-7.5"
              title="Undo last move (Z)"
              aria-label="Undo last move"
            >
              <ArrowUUpLeft size={13} weight="bold" />
            </button>
          </div>

          {/* Global Atelier Tools (Row 1 right on mobile/modal, right end on desktop) */}
          <div className="order-2 flex shrink-0 items-center gap-1 min-[800px]:order-4">
            <button
              type="button"
              onClick={() => setShowGallery(true)}
              className="icon-press flex h-6 w-6 items-center justify-center rounded-full border border-[#1e1b18]/45 text-[#1e1b18] hover:bg-[#1e1b18]/8 sm:h-7.5 sm:w-7.5"
              title="Browse All Shadowboxes & Create"
              aria-label="Shadowbox Catalog"
            >
              <SquaresFour size={13} weight="bold" />
            </button>

            <button
              type="button"
              onClick={() => setShowReport(true)}
              className="icon-press flex h-6 w-6 items-center justify-center rounded-full border border-[#1e1b18]/45 text-[#1e1b18] hover:bg-[#1e1b18]/8 sm:h-7.5 sm:w-7.5"
              title="Atelier Folio Report"
              aria-label="Atelier Folio Report"
            >
              <Trophy size={13} weight="regular" />
            </button>

            <button
              type="button"
              onClick={() => setShowGuide((v) => !v)}
              className={`icon-press flex h-6 w-6 items-center justify-center rounded-full border sm:h-7.5 sm:w-7.5 ${
                showGuide
                  ? 'border-[#1e1b18] bg-[#1e1b18] text-[#f6f1e6]'
                  : 'border-[#1e1b18]/45 text-[#1e1b18] hover:bg-[#1e1b18]/8'
              }`}
              title="Quick Guide · Materials & Controls"
              aria-label="Quick Guide"
            >
              <Question size={13} weight="bold" />
            </button>

            <button
              type="button"
              onClick={() => {
                const next = !muted;
                setMuted(next);
                setSoundMuted(next);
              }}
              className="icon-press flex h-6 w-6 items-center justify-center rounded-full border border-[#1e1b18]/45 text-[#1e1b18] hover:bg-[#1e1b18]/8 sm:h-7.5 sm:w-7.5"
              title={muted ? 'Unmute paper acoustics' : 'Mute paper acoustics'}
              aria-label={muted ? 'Unmute paper acoustics' : 'Mute paper acoustics'}
            >
              {muted ? <SpeakerSlash size={12} weight="bold" /> : <SpeakerHigh size={12} weight="bold" />}
            </button>
          </div>
        </header>

        {/* 2. Twin Pale-Ash Museum Shadowboxes */}
        <main className="flex min-h-0 flex-1 flex-col items-center justify-center gap-1 sm:gap-2">
          <div className="flex w-full max-w-[740px] items-center justify-between gap-2 px-0.5">
            <div className="min-w-0">
              <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 text-xs">
                <span className="num-tabular text-[9.5px] font-bold tracking-[0.11em] text-[#6e665b] uppercase sm:text-[10px]">
                  {playMode === 'community'
                    ? 'Community'
                    : currentLevel.chapterLabel
                      ? `${currentLevel.chapterLabel} · ${currentLevel.catalogCode}`
                      : `Plate ${currentLevel.catalogCode}`}
                </span>
                <span className="text-[#b6ad9f]">·</span>
                <span className="font-editorial text-[14px] leading-tight font-semibold text-[#1e1b18] italic sm:text-[17px]">
                  «{currentLevel.stageName}»
                </span>
                {currentLevel.allowInvert && (
                  <span className="rounded-full bg-[#1e1b18]/10 px-1.5 py-0.5 text-[9.5px] font-bold text-[#1e1b18] sm:px-2 sm:text-[10px]">
                    ◩ Window Mat
                  </span>
                )}
                {currentLevel.allowFlip && (
                  <span className="rounded-full bg-[#5e2e87]/12 px-1.5 py-0.5 text-[9.5px] font-bold text-[#5e2e87] sm:px-2 sm:text-[10px]">
                    ⇄ Flip
                  </span>
                )}
                {currentLevel.allowColorSwap && (
                  <span className="rounded-full bg-[#1d55ca]/12 px-1.5 py-0.5 text-[9.5px] font-bold text-[#1d55ca] sm:px-2 sm:text-[10px]">
                    ⇄ Pigment Swap
                  </span>
                )}
              </div>
              <p className="truncate text-[10.5px] text-[#645c52] sm:text-[11px]">
                {statusToast
                  ? statusToast
                  : hintBanner
                    ? `Hint: ${hintBanner} (tap Apply Hint)`
                    : swapColorSourceId
                      ? 'Tap a second pigment pill below to swap their paper materials'
                      : currentLevel.artMovement
                        ? `${currentLevel.artMovement} — ${currentLevel.subtitle}`
                        : currentLevel.subtitle}
              </p>
            </div>

            <div className="num-tabular flex shrink-0 items-center gap-1.5 text-[10.5px] font-semibold text-[#5a5349] sm:gap-2 sm:text-[11px]">
              {activeCommunityItem && (
                <>
                  <button
                    type="button"
                    onClick={() => void handleCopyCommunityLink(activeCommunityItem)}
                    className="icon-press flex items-center gap-1 rounded-full border border-[#3a2e1e]/18 bg-[#f7f3ea] px-2 py-0.5 text-[10.5px] font-bold text-[#3a342c] hover:border-[#1e1b18]/45"
                    title="Copy playable ?box= challenge link"
                  >
                    <LinkSimple size={12} weight="bold" />
                    <span className="hidden sm:inline">Copy Link</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleUpvoteActiveCommunity}
                    className={`icon-press flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-bold ${
                      communityProgress.upvotedIds.includes(activeCommunityItem.id)
                        ? 'border-[#e04231]/40 bg-[#e04231]/12 text-[#c23323]'
                        : 'border-[#3a2e1e]/18 bg-[#f7f3ea] text-[#3a342c] hover:border-[#e04231]/45'
                    }`}
                    title="Upvote this Redditor's shadowbox"
                  >
                    <Heart
                      size={12}
                      weight={
                        communityProgress.upvotedIds.includes(activeCommunityItem.id)
                          ? 'fill'
                          : 'regular'
                      }
                    />
                    <span>{activeCommunityItem.upvotes}</span>
                  </button>
                </>
              )}
              <span>
                Moves {movesUsed}/{currentLevel.parMoves}
              </span>
            </div>
          </div>

          <div className="grid w-full max-w-[740px] grid-cols-2 gap-2.5 sm:gap-7">
            <div className="flex flex-col items-center gap-1 sm:gap-1.5">
              <div className={`flex w-full ${boxMaxWidthClass} flex-col items-center gap-1`}>
                <div className="flex h-3.5 items-center text-[9.5px] font-bold tracking-[0.15em] text-[#3a342c] uppercase sm:h-4 sm:text-[11px]">
                  TARGET BOX
                </div>
                <div className="h-[2.5px] w-full rounded-full bg-[#3a2e1e]/10" aria-hidden="true" />
              </div>
              <div className={`w-full ${boxMaxWidthClass}`}>
                <ShadowboxCanvas
                  sheets={currentLevel.targetSheets}
                  ariaLabel={`Target Shadowbox: ${currentLevel.stageName}`}
                />
              </div>
            </div>

            <div className="flex flex-col items-center gap-1 sm:gap-1.5">
              {/* Living Alignment Caption + Smooth Progress Hairline + Floating +Delta% Pulse */}
              <div className={`relative flex w-full ${boxMaxWidthClass} flex-col items-center gap-1`}>
                <div
                  className={`num-tabular flex h-3.5 items-center gap-1 text-[9.5px] font-bold tracking-[0.14em] uppercase transition-colors sm:h-4 sm:gap-1.5 sm:text-[11px] ${
                    solved ? 'text-[#148052]' : 'text-[#3a342c]'
                  }`}
                >
                  <span className="truncate">
                    {replayVisibleCount !== null
                      ? `ASSEMBLING 0${replayVisibleCount}/0${sheets.length}`
                      : view3D
                        ? `3D LAYERS · ${diff.matchPercent}%`
                        : solved
                          ? 'STUDIO BOX · 100% EXACT'
                          : `STUDIO BOX · ${diff.matchPercent}% MATCH`}
                  </span>
                  {matchDeltaPulse && !solved && (
                    <span
                      key={matchDeltaPulse.key}
                      className="delta-badge-anim shrink-0 rounded-full bg-[#148052]/14 px-1.5 py-0.2 text-[9px] font-bold tracking-normal text-[#148052]"
                    >
                      +{matchDeltaPulse.delta}%
                    </span>
                  )}
                </div>

                {/* Living Hairline Progress Meter */}
                <div className="h-[2.5px] w-full overflow-hidden rounded-full bg-[#3a2e1e]/12">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${diff.matchPercent}%`,
                      backgroundColor: progressColor,
                      transition: 'width 260ms cubic-bezier(0.23, 1, 0.32, 1), background-color 240ms ease',
                    }}
                  />
                </div>
              </div>

              <div className={`w-full ${boxMaxWidthClass}`}>
                <ShadowboxCanvas
                  sheets={displayedStudioSheets}
                  compareSheets={currentLevel.targetSheets}
                  showCompare={showCompare}
                  view3D={view3D}
                  hoveredSheetId={hoveredSheetId}
                  cumulativeAngles={cumulativeAngles}
                  animatedSprings
                  levelKey={`${currentLevel.id}:${resetNonce}`}
                  solved={solved}
                  victoryStamp={
                    solved && replayVisibleCount === null
                      ? {
                          key: freshVictoryKey ?? 0,
                          code: currentLevel.catalogCode,
                          isPar: movesUsed <= currentLevel.parMoves,
                          fresh: freshVictoryKey !== null,
                        }
                      : null
                  }
                  interactive
                  onClickSheet={handleRotateSheet}
                  onHoverSheet={setHoveredSheetId}
                  ariaLabel={`Studio Shadowbox ${diff.matchPercent}% Match`}
                />
              </div>
            </div>
          </div>
        </main>

        {/* 3. Bottom Framed "PAPER SHEETS · BACK → FRONT" Direct-Manipulation Tray */}
        <footer className="relative mx-auto w-full max-w-[740px] shrink-0 pt-1 sm:pt-2">
          {solved ? (
            <div className="atelier-card flex flex-col items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 sm:flex-row sm:px-5 sm:py-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#148052] text-[#f6f1e6]">
                  <Check size={16} weight="bold" />
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-editorial truncate text-base leading-tight font-semibold text-[#1e1b18] italic">
                      «{currentLevel.stageName}»
                    </span>
                    <span className="num-tabular shrink-0 rounded-full bg-[#148052]/12 px-2 py-0.5 text-[10px] font-bold text-[#106641]">
                      {movesUsed <= currentLevel.parMoves
                        ? `★ Par (${movesUsed}/${currentLevel.parMoves})`
                        : `${movesUsed} Moves`}
                    </span>
                  </div>
                  <div className="truncate text-[11px] text-[#645c52]">
                    {currentLevel.catalogCode}
                    {currentLevel.artMovement ? ` · ${currentLevel.artMovement}` : ' · Archived'}
                  </div>
                </div>
              </div>

              <div className="flex w-full min-w-0 shrink-0 items-center gap-1.5 sm:w-auto">
                <button
                  type="button"
                  onClick={() => {
                    unlockAudio();
                    setView3D(false);
                    setReplayVisibleCount(1);
                    playVellumSlide(0.95);
                  }}
                  className="craft-btn flex shrink-0 items-center justify-center gap-1 rounded-xl px-2.5 py-2 text-xs font-semibold"
                  title="Watch layer-by-layer assembly"
                >
                  <Play size={12} weight="fill" />
                  <span className="hidden min-[420px]:inline">Watch Stack</span>
                  <span className="min-[420px]:hidden">Replay</span>
                </button>
                {activeCommunityItem && (
                  <button
                    type="button"
                    onClick={() => void handleCopyCommunityLink(activeCommunityItem)}
                    className="craft-btn flex shrink-0 items-center justify-center gap-1 rounded-xl px-2.5 py-2 text-xs font-semibold"
                    title="Copy playable ?box= challenge link"
                  >
                    <LinkSimple size={12} weight="bold" />
                    <span className="hidden sm:inline">Copy Link</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => loadLevel(playMode, activeStageIndex, true)}
                  className="craft-btn flex shrink-0 items-center justify-center gap-1 rounded-xl px-2.5 py-2 text-xs font-semibold"
                >
                  <ArrowCounterClockwise size={12} weight="bold" />
                  <span>Retry</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (activeStageIndex < activeStages.length - 1) {
                      loadLevel(playMode, activeStageIndex + 1);
                    } else {
                      setShowReport(true);
                    }
                  }}
                  className="craft-btn-ink flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold sm:flex-initial sm:px-4"
                >
                  <span className="truncate">
                    {activeStageIndex < activeStages.length - 1
                      ? `Next: ${activeStages[activeStageIndex + 1]!.stageName}`
                      : 'View Folio'}
                  </span>
                  <ArrowRight size={14} weight="bold" className="shrink-0" />
                </button>
              </div>
            </div>
          ) : (
            <div className="relative rounded-xl border border-[#1e1b18]/26 bg-[#ece7dc]/50 px-1.5 pt-2.5 pb-1.5 sm:px-3 sm:pt-3.5 sm:pb-2.5">
              <div className="pointer-events-none absolute -top-2.5 right-0 left-0 flex items-center justify-center">
                <span className="bg-[#ece7dc] px-2 text-[9.5px] font-bold tracking-[0.15em] text-[#2e2923] uppercase sm:px-2.5 sm:text-[10px]">
                  PAPER SHEETS · BACK → FRONT
                </span>
              </div>

              <div
                className={`grid gap-1 sm:gap-2 ${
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
                  const isHoveredOnBox = hoveredSheetId === sheet.id;
                  const isSwapSelected = swapColorSourceId === sheet.id;
                  const isDraggingThis =
                    pointerDrag?.sheetId === sheet.id && pointerDrag.committed;
                  const fillHex = getPigmentHex(sheet.pigment, sheet.material);
                  const visualDeg = cumulativeAngles[sheet.id] ?? sheet.rotation * 90;
                  const useCompactPill = sheets.length === 5;
                  const fullMaterial = getMaterialLabel(sheet.pigment, sheet.material);
                  const compactMaterial = getCompactMaterialLabel(sheet.pigment, sheet.material);
                  const thumbMaskId = `${thumbMaskPrefix}-card-${idx}`;
                  const sheetName = getSheetDisplayName(sheet);

                  return (
                    <div
                      key={`${currentLevel.id}-${resetNonce}-${sheet.id}`}
                      ref={(el) => {
                        cardRefs.current[sheet.id] = el;
                      }}
                      onPointerDown={(e) => handleCardPointerDown(e, sheet.id)}
                      onMouseEnter={() => {
                        if (!pointerDrag) setHoveredSheetId(sheet.id);
                      }}
                      onMouseLeave={() => {
                        if (!pointerDrag) {
                          setHoveredSheetId((cur) => (cur === sheet.id ? null : cur));
                        }
                      }}
                      style={
                        isDraggingThis
                          ? {
                              transform: `translate3d(${pointerDrag.dx}px, ${
                                pointerDrag.isMultiRow
                                  ? pointerDrag.dy - 4
                                  : pointerDrag.dy * 0.35 - 4
                              }px, 0) scale(1.04)`,
                              zIndex: 30,
                            }
                          : undefined
                      }
                      title={sheetName}
                      className={`group relative flex touch-none flex-col justify-between rounded-lg border p-1 select-none sm:p-2 ${
                        isDraggingThis
                          ? 'sheet-card-dragging cursor-grabbing'
                          : 'sheet-card-spring cursor-grab shadow-[0_2px_6px_rgba(32,24,14,0.06)]'
                      } ${
                        isCutout
                          ? 'border-[#544a3e]/45 bg-[#cbc2b2]'
                          : 'border-[#3a2e1e]/20 bg-[#f7f3ea]'
                      } ${
                        isHighlighted
                          ? 'ring-2 ring-[#1d55ca] ring-offset-1 ring-offset-[#ece7dc]'
                          : isSwapSelected
                            ? 'ring-2 ring-[#e04231] ring-offset-1 ring-offset-[#ece7dc]'
                            : isHoveredOnBox
                              ? 'border-[#1e1b18]/65 ring-1 ring-[#1e1b18]/35'
                              : 'hover:border-[#1e1b18]/50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-0.5">
                        <div className="flex min-w-0 items-baseline gap-1">
                          <span className="num-tabular shrink-0 text-[9.5px] font-bold text-[#2b2620] sm:text-xs">
                            0{idx + 1}
                          </span>
                          {sheet.layerLabel && (
                            <span
                              className="truncate text-[8.5px] font-medium text-[#5c5449] sm:text-[9.5px]"
                              title={sheet.layerLabel}
                            >
                              {sheet.layerLabel}
                            </span>
                          )}
                        </div>

                        <div className="flex shrink-0 items-center gap-0.5">
                          <button
                            type="button"
                            data-no-drag="true"
                            onClick={() => handleMoveSheet(idx, idx - 1)}
                            disabled={idx === 0}
                            className="icon-press flex h-5 w-5 items-center justify-center rounded text-[#2b2620] hover:bg-[#1e1b18]/10 disabled:opacity-25 sm:h-5.5 sm:w-5"
                            title="Move deeper (behind)"
                            aria-label={`Move sheet ${idx + 1} back`}
                          >
                            <CaretLeft size={10.5} weight="bold" />
                          </button>

                          <button
                            type="button"
                            data-no-drag="true"
                            onClick={() => handleMoveSheet(idx, idx + 1)}
                            disabled={idx === sheets.length - 1}
                            className="icon-press flex h-5 w-5 items-center justify-center rounded text-[#2b2620] hover:bg-[#1e1b18]/10 disabled:opacity-25 sm:h-5.5 sm:w-5"
                            title="Move closer (in front)"
                            aria-label={`Move sheet ${idx + 1} forward`}
                          >
                            <CaretRight size={10.5} weight="bold" />
                          </button>
                        </div>
                      </div>

                      {/* Middle Row: Spring-Animated Colored Cut-Paper Thumbnail + Right-Edge Vertical Micro-Toolbar */}
                      <div className="my-0.5 flex items-center justify-between gap-0.5 sm:my-1 sm:gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            if (justDraggedRef.current) return;
                            handleRotateSheet(sheet.id);
                          }}
                          className="icon-press mx-auto flex h-9 w-9 items-center justify-center rounded-md sm:h-14 sm:w-14"
                          title={`Tap to rotate ${sheetName} · Drag card to reorder`}
                        >
                          <div
                            className="sheet-thumb-spring h-full w-full"
                            style={{
                              transform: `perspective(360px) rotate(${visualDeg}deg) rotateY(${
                                sheet.flipped ? 180 : 0
                              }deg)`,
                            }}
                          >
                            <svg
                              viewBox="0 0 240 240"
                              className={`h-full w-full overflow-visible ${
                                isCutout
                                  ? 'drop-shadow-[1px_2px_2px_rgba(30,22,12,0.34)]'
                                  : 'drop-shadow-[1px_2px_2px_rgba(30,22,12,0.22)]'
                              }`}
                            >
                              {sheet.inverted ? (
                                <>
                                  <defs>
                                    <mask id={thumbMaskId}>
                                      <path d={INVERT_FRAME_SVG} fill="white" />
                                      <path d={getSheetSvgPath(sheet)} fill="black" fillRule="nonzero" />
                                    </mask>
                                  </defs>
                                  <path
                                    d={INVERT_FRAME_SVG}
                                    mask={`url(#${thumbMaskId})`}
                                    fill={isCutout ? '#FFFDF8' : fillHex}
                                    fillOpacity={sheet.material === 'vellum' ? 0.84 : 1}
                                    stroke={isCutout ? '#2e261c' : 'rgba(30,22,12,0.16)'}
                                    strokeWidth={isCutout ? 4.5 : 3}
                                  />
                                </>
                              ) : (
                                <path
                                  d={getSheetSvgPath(sheet)}
                                  fillRule="nonzero"
                                  fill={isCutout ? '#FFFDF8' : fillHex}
                                  fillOpacity={sheet.material === 'vellum' ? 0.84 : 1}
                                  stroke={isCutout ? '#2e261c' : 'rgba(30,22,12,0.12)'}
                                  strokeWidth={isCutout ? 4.5 : 3}
                                />
                              )}
                            </svg>
                          </div>
                        </button>

                        <div className="flex shrink-0 flex-col items-center gap-0.5">
                          <button
                            type="button"
                            data-no-drag="true"
                            onClick={() => handleRotateSheet(sheet.id)}
                            className="icon-press flex h-5 w-5 items-center justify-center rounded text-[#1e1b18] hover:bg-[#1e1b18]/12 sm:h-5.5 sm:w-5.5"
                            title={`Rotate ${sheetName} 90° clockwise`}
                            aria-label={`Rotate ${sheetName} 90 degrees`}
                          >
                            <ArrowClockwise size={11} weight="bold" />
                          </button>

                          {currentLevel.allowFlip && isSheetStrictlyChiral(sheet) && (
                            <button
                              type="button"
                              data-no-drag="true"
                              onClick={() => handleFlipSheet(sheet.id)}
                              className={`icon-press flex h-5 w-5 items-center justify-center rounded sm:h-5.5 sm:w-5.5 ${
                                sheet.flipped
                                  ? 'bg-[#5e2e87] text-[#f6f1e6]'
                                  : 'text-[#1e1b18] hover:bg-[#1e1b18]/12'
                              }`}
                              title="Flip asymmetric silhouette horizontally (⇄)"
                              aria-label={`Flip ${sheetName} horizontally`}
                            >
                              <ArrowsLeftRight size={10.5} weight="bold" />
                            </button>
                          )}

                          {currentLevel.allowInvert && (
                            <button
                              type="button"
                              data-no-drag="true"
                              onClick={() => handleInvertSheet(sheet.id)}
                              className={`icon-press flex h-5 w-5 items-center justify-center rounded sm:h-5.5 sm:w-5.5 ${
                                sheet.inverted
                                  ? 'bg-[#1e1b18] text-[#f6f1e6]'
                                  : 'text-[#1e1b18] hover:bg-[#1e1b18]/12'
                              }`}
                              title="Toggle Window Mat Invert (◩)"
                              aria-label={`Invert ${sheetName} window mat`}
                            >
                              <SquareHalf size={11} weight="fill" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Bottom Material & Pigment Pill */}
                      <button
                        type="button"
                        data-no-drag={currentLevel.allowColorSwap ? 'true' : undefined}
                        onClick={() => {
                          if (justDraggedRef.current) return;
                          if (currentLevel.allowColorSwap) {
                            handleColorSwapTap(sheet.id);
                          } else {
                            handleRotateSheet(sheet.id);
                          }
                        }}
                        className={`icon-press flex w-full items-center justify-center gap-0.5 rounded-full border px-1 py-0.5 text-[8.5px] leading-tight font-semibold tracking-tight sm:gap-1 sm:text-[9.5px] ${
                          currentLevel.allowColorSwap
                            ? isSwapSelected
                              ? 'border-[#e04231] bg-[#e04231] text-[#fffaf2]'
                              : 'border-[#1e1b18]/25 bg-[#1e1b18]/6 text-[#1e1b18] hover:bg-[#1e1b18]/14'
                            : 'border-[#1e1b18]/18 bg-[#faf6ee]/88 text-[#2b2620]'
                        }`}
                        title={
                          `${fullMaterial} — ` +
                          (sheet.material === 'vellum'
                            ? 'Translucent Vellum blends colors with sheets below'
                            : sheet.material === 'card'
                              ? 'Opaque Cardstock covers sheets below & casts shadow'
                              : 'Cream Cutout carves negative space back to cream matboard')
                        }
                        aria-label={`${sheetName}: ${fullMaterial}`}
                      >
                        <span
                          className={`h-2 w-2 shrink-0 border border-[#1e1b18]/35 sm:h-2.5 sm:w-2.5 ${
                            sheet.material === 'card' ? 'rounded-[2px]' : 'rounded-full'
                          }`}
                          style={{
                            background:
                              sheet.material === 'vellum'
                                ? `linear-gradient(135deg, ${fillHex} 52%, rgba(255,255,255,0.65) 100%)`
                                : fillHex,
                          }}
                        />
                        {useCompactPill ? (
                          <span className="whitespace-nowrap">{compactMaterial}</span>
                        ) : (
                          <>
                            <span className="whitespace-nowrap sm:hidden">{compactMaterial}</span>
                            <span className="hidden whitespace-nowrap sm:inline">{fullMaterial}</span>
                          </>
                        )}
                        {currentLevel.allowColorSwap && (
                          <Swap size={9.5} weight="bold" className="shrink-0 opacity-75" />
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="mt-1.5 flex items-center justify-between gap-2 px-0.5 text-[10.5px] text-[#6e665b] sm:mt-2 sm:text-[11px]">
                <span className="truncate">
                  <span className="sm:hidden">Drag cards to reorder · Tap box to turn</span>
                  <span className="hidden sm:inline">
                    {showOnboardingTip
                      ? 'Vellum blends · Card covers · Drag cards to reorder · Click box to turn'
                      : 'Drag cards to reorder depth · Click Studio Box to turn · Space to Compare'}
                  </span>
                </span>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleHintClick}
                    className={`craft-btn flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10.5px] font-semibold sm:text-[11px] ${
                      hintBanner ? 'border-[#1d55ca]/45 text-[#1d55ca]' : 'text-[#3a342c]'
                    }`}
                  >
                    <Lightbulb size={12} weight="fill" className="text-[#d49a1a]" />
                    <span>{hintBanner ? 'Apply Hint' : 'Hint'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => loadLevel(playMode, activeStageIndex, true)}
                    className="craft-btn flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10.5px] font-semibold text-[#3a342c] sm:text-[11px]"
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

      {/* Exhibition Catalog Modal */}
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

            <div className="flex flex-wrap items-center justify-between gap-2 pr-10">
              <div>
                <div className="text-[11px] font-bold tracking-[0.14em] text-[#6e665b] uppercase">
                  Atelier Catalog · Daily, Community &amp; 18 Curated Works
                </div>
                <h2 className="font-editorial mt-0.5 text-2xl font-semibold text-[#1e1b18]">
                  Exhibition Archive
                </h2>
              </div>

              <button
                type="button"
                onClick={() => {
                  setShowGallery(false);
                  setShowComposer(true);
                }}
                className="craft-btn-ink flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold"
              >
                <Plus size={13} weight="bold" />
                <span>Compose Shadowbox</span>
              </button>
            </div>

            <div className="mt-4">
              <div className="mb-2 flex items-center justify-between border-b border-[#3a2e1e]/12 pb-1 text-xs font-bold tracking-wider text-[#5a5349] uppercase">
                <span>Community Exhibition ({communityList.length})</span>
                <span className="text-[11px] font-medium">Crafted by Redditors</span>
              </div>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {communityList.map((item, idx) => {
                  const done = communityProgress.solvedIds.includes(item.id);
                  const rate = Math.round((item.solves / Math.max(1, item.attempts)) * 100);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setShowGallery(false);
                        loadLevel('community', idx);
                      }}
                      className="flex items-center gap-2.5 rounded-xl border border-[#3a2e1e]/12 bg-[#faf6ee] p-2 text-left transition-all hover:border-[#1e1b18]/45"
                    >
                      <div className="w-14 shrink-0">
                        <ShadowboxCanvas
                          sheets={item.targetSheets}
                          resolution="thumb"
                          ariaLabel={`Community work ${item.title}`}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1 text-xs font-bold text-[#1e1b18]">
                          <span className="truncate">{item.title}</span>
                          {done && <Check size={12} weight="bold" className="shrink-0 text-[#148052]" />}
                        </div>
                        <div className="truncate text-[10.5px] text-[#6e665b]">u/{item.author}</div>
                        <div className="num-tabular mt-1 flex items-center gap-2 text-[10px] font-semibold text-[#5a5349]">
                          <span>{rate}% solved</span>
                          <span>♥ {item.upvotes}</span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-4">
              <div className="mb-2 flex items-center justify-between border-b border-[#3a2e1e]/12 pb-1 text-xs font-bold tracking-wider text-[#5a5349] uppercase">
                <span>Daily #{String(dayNumber).padStart(3, '0')} Suite</span>
                <span className="num-tabular text-[11px] font-medium">
                  {dailyProgress.completedStages.filter(Boolean).length}/6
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
                          resolution="thumb"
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

            {STUDIO_CHAPTERS.map((chap) => (
              <div key={chap.label} className="mt-4">
                <div className="mb-2 flex items-center justify-between border-b border-[#3a2e1e]/12 pb-1 text-xs font-bold tracking-wider text-[#5a5349] uppercase">
                  <span>Studio · {chap.label}</span>
                  <span className="num-tabular text-[11px] font-medium">
                    {studioProgress.completed
                      .slice(chap.start, chap.start + chap.count)
                      .filter(Boolean).length}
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
                            resolution="thumb"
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
          </div>
        </div>
      )}

      {/* Quick Guide Popover Modal */}
      {showGuide && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-[#181511]/45 p-3 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Vellum Quick Guide"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="atelier-card relative max-h-[86dvh] w-full max-w-md overflow-y-auto rounded-2xl p-4 text-[#1e1b18] sm:p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="craft-btn absolute top-3.5 right-3.5 flex h-8 w-8 items-center justify-center rounded-full"
              aria-label="Close guide"
            >
              <X size={15} weight="bold" />
            </button>

            <div className="pr-10 text-[10.5px] font-bold tracking-[0.14em] text-[#6e665b] uppercase">
              Paper Atelier · Quick Guide
            </div>
            <h2 className="font-editorial mt-0.5 pr-10 text-xl font-semibold text-[#1e1b18] sm:text-2xl">
              How Cut-Paper Layers Work
            </h2>

            <div className="mt-3 space-y-2 text-xs text-[#3a342c]">
              <div className="rounded-xl border border-[#3a2e1e]/12 bg-[#faf6ee] p-2.5">
                <div className="font-bold text-[#1e1b18]">Paper Materials</div>
                <ul className="mt-1 space-y-1 text-[11.5px] leading-snug text-[#564f45]">
                  <li>
                    <strong className="text-[#1e1b18]">Vellum (Vel):</strong> Translucent — overlaps
                    blend pigments (Amber + Cobalt → Emerald, Amber + Vermilion → Persimmon, Cobalt
                    + Vermilion → Plum, all 3 → Obsidian).
                  </li>
                  <li>
                    <strong className="text-[#1e1b18]">Cardstock (Card):</strong> Opaque matte paper
                    — completely covers layers underneath and casts a deep shadow.
                  </li>
                  <li>
                    <strong className="text-[#1e1b18]">Cream Cutout (Cut):</strong> Carves crisp
                    negative space back to the archival cream matboard.
                  </li>
                </ul>
              </div>

              <div className="rounded-xl border border-[#3a2e1e]/12 bg-[#faf6ee] p-2.5">
                <div className="font-bold text-[#1e1b18]">Special Atelier Tools</div>
                <ul className="mt-1 space-y-1 text-[11.5px] leading-snug text-[#564f45]">
                  <li>
                    <strong className="text-[#1e1b18]">◩ Window Mat:</strong> Inverts a cutout into
                    a negative paper frame with an aperture opening.
                  </li>
                  <li>
                    <strong className="text-[#5e2e87]">⇄ Flip:</strong> Mirrors asymmetric paper
                    silhouettes horizontally.
                  </li>
                  <li>
                    <strong className="text-[#1d55ca]">⇄ Pigment Swap:</strong> Tap two bottom
                    material pills to trade their pigment &amp; finish.
                  </li>
                </ul>
              </div>

              <div className="rounded-xl border border-[#3a2e1e]/12 bg-[#efe9dc]/80 px-2.5 py-2 text-[11px] text-[#4d463c]">
                <strong>Controls:</strong> Drag cards left/right to weave depth (Back → Front) ·
                Click Studio Box or ↻ to turn 90° · Hold <strong>Space</strong> to Compare · Press{' '}
                <strong>Z</strong> to Undo.
              </div>
            </div>
          </div>
        </div>
      )}

      <ComposerModal
        open={showComposer}
        onPublish={handlePublishCommunity}
        onClose={() => setShowComposer(false)}
      />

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
        sharing={sharingDaily}
        onSelectDailyStage={(idx) => {
          setShowReport(false);
          loadLevel('daily', idx);
        }}
        onShareDaily={handleShareDaily}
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
