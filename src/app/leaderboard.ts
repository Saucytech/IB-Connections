export type LeaderboardEntry = {
  name: string;
  totalMs: number;
  roundMs: number[];
  mistakes: number;
  date: string;
};

const KEY = "ib-connections-leaderboard";

export function getLeaderboard(): LeaderboardEntry[] {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]");
  } catch {
    return [];
  }
}

export function addLeaderboardEntry(entry: LeaderboardEntry) {
  const board = getLeaderboard();
  board.push(entry);
  board.sort((a, b) => a.totalMs - b.totalMs);
  localStorage.setItem(KEY, JSON.stringify(board.slice(0, 50)));
}

export function formatTime(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return min > 0 ? `${min}m ${sec}s` : `${sec}s`;
}
