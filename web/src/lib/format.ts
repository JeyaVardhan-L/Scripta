import { localDateString } from '@core/dates';
import type { ItemType } from '@core/types';

export interface TypeMeta {
  label: string;
  plural: string;
  cssVar: string;
  short: string;
}

export const TYPE_META: Record<ItemType, TypeMeta> = {
  task: { label: 'Task', plural: 'Tasks', cssVar: '--t-task', short: 'TASK' },
  call: { label: 'Call', plural: 'Calls', cssVar: '--t-call', short: 'CALL' },
  delegate: { label: 'Delegate', plural: 'Delegate', cssVar: '--t-delegate', short: 'DELEGATE' },
  idea: { label: 'Idea', plural: 'Ideas', cssVar: '--t-idea', short: 'IDEA' },
  learn: { label: 'Learn', plural: 'Learn', cssVar: '--t-learn', short: 'LEARN' },
  remember: { label: 'Remember', plural: 'Remember', cssVar: '--t-remember', short: 'REMEMBER' },
};

const pad = (n: number) => String(n).padStart(2, '0');
const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

export function formatMastheadDate(ts: number): string {
  const d = new Date(ts);
  const wd = WEEKDAYS_SHORT[d.getDay()] ?? 'Day';
  const mo = MONTHS_SHORT[d.getMonth()] ?? 'Mon';
  return `${wd} ${d.getDate()} ${mo} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatCaptureTime(ts: number, nowMs: number): string {
  const d = new Date(ts);
  const now = new Date(nowMs);
  const today = localDateString(now);
  const yesterday = localDateString(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  const day = localDateString(d);
  const hhmm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  if (day === today) return `Today ${hhmm}`;
  if (day === yesterday) return `Yesterday ${hhmm}`;
  const mo = MONTHS_SHORT[d.getMonth()] ?? 'Mon';
  if (d.getFullYear() === now.getFullYear()) return `${d.getDate()} ${mo} ${hhmm}`;
  return `${d.getDate()} ${mo} ${d.getFullYear()} ${hhmm}`;
}

export function formatDuration(ms: number | null): string | null {
  if (!ms || ms <= 0) return null;
  const totalSec = Math.round(ms / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${pad(s)}`;
}

export function formatRelativeSync(ts: number | null, nowMs: number): string {
  if (!ts) return 'Never synced';
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 45) return 'Synced just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `Synced ${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `Synced ${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `Synced ${days}d ago`;
}

export function formatRelativePast(ts: number, nowMs: number): string {
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 60) return 'just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export function isOverdue(dueDate: string | null, status: 'open' | 'done', now: Date): boolean {
  if (!dueDate || status === 'done') return false;
  return dueDate < localDateString(now);
}

export function endOfLocalWeekMs(startOfWeekMs: number): number {
  const d = new Date(startOfWeekMs);
  d.setDate(d.getDate() + 7);
  return d.getTime() - 1;
}
