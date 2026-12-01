import type { PaperSheet, StageTier } from './types.ts';

export type CommunityPuzzleItem = {
  id: string;
  title: string;
  author: string;
  targetSheets: PaperSheet[];
  initialSheets: PaperSheet[];
  allowFlip: boolean;
  allowInvert: boolean;
  parMoves: number;
  attempts: number;
  solves: number;
  upvotes: number;
  createdAt: number;
  /** Optional compact share token for ?box= links & Reddit comments */
  shareCode: string;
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

export type CommunityPlayerProgress = {
  solvedIds: string[];
  upvotedIds: string[];
};

export type SplashSummaryResponse = {
  dayKey: string;
  dayNumber: number;
  postId: string;
  subredditName: string;
  craftersToday: number;
  streak: number;
  authenticated: boolean;
};

export type GameStateResponse = {
  dayKey: string;
  dayNumber: number;
  postId: string;
  subredditName: string;
  player: PlayerStats;
  progress: PlayerDailyProgress;
  communityPuzzles: CommunityPuzzleItem[];
  leaderboard: LeaderboardRow[];
  totalCraftersToday: number;
  authenticated?: boolean | undefined;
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
  error?: string | undefined;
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
  error?: string | undefined;
};

export type PublishCommunityPuzzleRequest = {
  title: string;
  targetSheets: PaperSheet[];
  postComment?: boolean | undefined;
};

export type PublishCommunityPuzzleResponse =
  | {
      ok: true;
      puzzle: CommunityPuzzleItem;
      postedToReddit: boolean;
      message: string;
    }
  | {
      ok: false;
      error: string;
      message: string;
    };

export type RecordCommunitySolveRequest = {
  puzzleId: string;
  solved: boolean;
};

export type UpvoteCommunityPuzzleRequest = {
  puzzleId: string;
};

export type CommunityActionResponse = {
  ok: boolean;
  alreadyRecorded?: boolean | undefined;
  error?: string | undefined;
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
  error?: string | undefined;
};
