// Dux Bowling videos on YouTube. One entry per video: the YouTube id, the title as published, and the
// chapter start times (seconds) from each video's script. Posters live in /public/video/posters as
// <key>-640.webp and <key>-1280.webp, so nothing loads from YouTube until a visitor presses play.
import type { GameKey } from './games';

export type VideoKey = 'promo' | 'games' | 'tenpin' | 'duckpin' | 'candlepin' | 'fivepin' | 'ninepin';

export type Chapter = { t: number; label: string };

export type Video = {
  key: VideoKey;
  id: string;
  title: string;
  name: string;
  line: string;
  secs: number;
  /** Accent token for lists: a --v-* game color, or the Dux orange. */
  color: string;
  /** Corner for the play button, clear of the poster's own lettering. */
  corner?: 'left' | 'right';
  chapters?: Chapter[];
};

export const VIDEOS: Record<VideoKey, Video> = {
  promo: {
    key: 'promo',
    id: 'owkqm9Fu4Uo',
    title: 'Dux Bowling: One Pinsetter, Every Way to Bowl',
    name: 'Dux Bowling',
    line: 'One pinsetter, every way to bowl',
    secs: 74,
    color: 'var(--orange)',
    corner: 'right',
  },
  games: {
    key: 'games',
    id: 'Dfdk3AmV7Z8',
    title: 'Dux Games Explained: New Ways to Play Every Form of Bowling',
    name: 'Dux Games',
    line: 'New ways to play every form of bowling',
    secs: 184,
    color: 'var(--orange)',
    chapters: [
      { t: 30, label: 'Practice mode' },
      { t: 52, label: 'Dux hunt' },
      { t: 70, label: 'S.P.A.R.E.' },
      { t: 86, label: 'Strike derby' },
      { t: 104, label: 'Golf' },
      { t: 126, label: 'Board games' },
      { t: 146, label: 'Saved games' },
      { t: 154, label: 'Bowler profile' },
    ],
  },
  tenpin: {
    key: 'tenpin',
    id: 'Q08u6uAGU28',
    title: 'Tenpin Bowling Explained: Rules, Scoring & the 900 Series',
    name: 'Tenpin',
    line: 'Rules, scoring and the 900 series',
    secs: 262,
    color: 'var(--v-tenpin)',
    chapters: [
      { t: 24, label: 'History' },
      { t: 78, label: "Where it's played" },
      { t: 112, label: 'The rules' },
      { t: 164, label: 'Keeping score' },
      { t: 204, label: 'The record' },
    ],
  },
  duckpin: {
    key: 'duckpin',
    id: 'IarS5taVrEs',
    title: 'Duckpin Bowling Explained: Rules, Scoring & Rubber Band Duckpins',
    name: 'Duckpin',
    line: 'Rules, scoring and rubber band duckpins',
    secs: 340,
    color: 'var(--v-duckpin)',
    chapters: [
      { t: 20, label: 'History' },
      { t: 90, label: "Where it's played" },
      { t: 136, label: 'The rules' },
      { t: 172, label: 'Rubber band duckpin' },
      { t: 204, label: 'Keeping score' },
      { t: 268, label: 'The record' },
    ],
  },
  candlepin: {
    key: 'candlepin',
    id: 'bmPfRhqPl0w',
    title: 'Candlepin Bowling Explained: Rules, Scoring & the Game With No 300',
    name: 'Candlepin',
    line: 'Rules, scoring and the game with no 300',
    secs: 250,
    color: 'var(--v-candlepin)',
    chapters: [
      { t: 20, label: 'History' },
      { t: 74, label: "Where it's played" },
      { t: 100, label: 'The rules' },
      { t: 154, label: 'Keeping score' },
      { t: 202, label: 'The record' },
    ],
  },
  fivepin: {
    key: 'fivepin',
    id: '11IB3BEynEA',
    title: "Five-Pin Bowling Explained: Rules, Scoring & Canada's Perfect 450",
    name: 'Five-pin',
    line: "Rules, scoring and Canada's perfect 450",
    secs: 258,
    color: 'var(--v-fivepin)',
    chapters: [
      { t: 20, label: 'History' },
      { t: 70, label: "Where it's played" },
      { t: 98, label: 'The rules' },
      { t: 152, label: 'Keeping score' },
      { t: 206, label: 'The record' },
    ],
  },
  ninepin: {
    key: 'ninepin',
    id: 'duEv0Ruhfn0',
    title: 'Nine-Pin Bowling Explained: Classic Kegeln & Texas Nine-Pin',
    name: 'Nine-pin',
    line: 'Classic Kegeln and Texas nine-pin',
    secs: 314,
    color: 'var(--v-ninepin)',
    chapters: [
      { t: 20, label: 'History' },
      { t: 70, label: "Where it's played" },
      { t: 104, label: 'The classic game' },
      { t: 156, label: 'Texas nine-pin' },
      { t: 206, label: 'Keeping score' },
      { t: 256, label: 'The record' },
    ],
  },
};

/** The game explainers, in the site's game order. */
export const EXPLAINERS: VideoKey[] = ['tenpin', 'duckpin', 'candlepin', 'fivepin', 'ninepin'];

/** Which video covers each game on the explorer. Games that share a video start at their own chapter. */
export const GAME_VIDEO: Record<GameKey, { video: VideoKey; start?: number; label: string }> = {
  tenpin: { video: 'tenpin', label: 'Watch the tenpin explainer' },
  duckpin: { video: 'duckpin', label: 'Watch the duckpin explainer' },
  rbduck: { video: 'duckpin', start: 172, label: 'Watch the rubber band chapter' },
  candlepin: { video: 'candlepin', label: 'Watch the candlepin explainer' },
  fivepin: { video: 'fivepin', label: 'Watch the five-pin explainer' },
  ninepin: { video: 'ninepin', label: 'Watch the nine-pin explainer' },
  texas9: { video: 'ninepin', start: 156, label: 'Watch the Texas nine-pin chapter' },
};

export const WATCH_EVENT = 'dux:watch';
export type WatchDetail = { video: VideoKey; start?: number };

export function clock(s: number) {
  return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
}

export function poster(key: VideoKey, w: 640 | 1280) {
  return `/video/posters/${key}-${w}.webp`;
}
