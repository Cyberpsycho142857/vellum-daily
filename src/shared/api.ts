import type { PaperSheet, StageTier } from './types.ts';

export type SharedShadowboxWork = {
  id: string;
  dayKey: string;
  stageIndex: StageTier;
  username: string;
  movesUsed: number;
  parMoves: number;
  title: string;
  sheets: PaperSheet[];
  createdAt: number;
};

export type LeaderboardRow = {
  username: string;
  totalMoves: number;
  totalPar: number;
  parStages: number;
  rank: number;
};

export type PlayerStats = {
  username: string;
  currentStreak: number;
  bestStreak: number;
  totalDaysSolved: number;
  lastSolvedDayKey: string | null;
};

export type PlayerDailyProgress = {
  dayKey: string;
  completedStages: boolean[];
  stageMoves: number[];
  stageSolvedSheets: Array<PaperSheet[] | null>;
  completedAll: boolean;
};

export type StudioSeriesProgress = {
  completed: boolean[];
  bestMoves: number[];
  solvedSheets: Array<PaperSheet[] | null>;
};

export type GameStateResponse = {
  dayKey: string;
  dayNumber: number;
  postId: string;
  subredditName: string;
  player: PlayerStats;
  progress: PlayerDailyProgress;
  communityWorks: SharedShadowboxWork[];
  leaderboard: LeaderboardRow[];
  totalCraftersToday: number;
};

export type SaveStageRequest = {
  dayKey: string;
  stageIndex: StageTier;
  movesUsed: number;
  parMoves: number;
  sheets: PaperSheet[];
};

export type SaveStageResponse = {
  ok: boolean;
  work: SharedShadowboxWork;
};

export type CompleteDailyRequest = {
  dayKey: string;
  stageMoves: number[];
  stagePars: number[];
};

export type CompleteDailyResponse = {
  ok: boolean;
  percentile: number;
  player: PlayerStats;
  leaderboard: LeaderboardRow[];
  totalCraftersToday: number;
};

export type ShareBoxRequest = {
  dayKey: string;
  dayNumber: number;
  stageMoves: number[];
  stagePars: number[];
  streak: number;
};

export type ShareBoxResponse = {
  ok: boolean;
  postedToReddit: boolean;
  commentText: string;
  message: string;
};
