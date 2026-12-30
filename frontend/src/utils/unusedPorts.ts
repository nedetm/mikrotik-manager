import type { PortDown } from '../services/api';

const DAY_MS = 86_400_000;

/** The choices of how long a port has been without a link; 0 is any time. */
export const UNUSED_DAYS = [0, 30, 90, 180] as const;

/** Since when a port is known to have had no link, or null before its first poll. */
export function unusedSince(p: PortDown): string | null {
  return p.last_up_at ?? p.watched_since;
}

/** Whole days without a link. */
export function unusedDays(p: PortDown, now = Date.now()): number {
  const since = unusedSince(p);
  return since ? Math.max(0, Math.floor((now - new Date(since).getTime()) / DAY_MS)) : 0;
}

/**
 * The ports of these devices unused for at least `days`, longest first.
 * At the same time, one never seen up comes first.
 */
export function unusedPorts(ports: PortDown[], deviceIds: Set<number>, days: number, now = Date.now()): PortDown[] {
  const at = (p: PortDown) => { const s = unusedSince(p); return s ? new Date(s).getTime() : now; };
  return ports
    .filter((p) => deviceIds.has(p.device_id) && unusedDays(p, now) >= days)
    .map((p, i) => ({ p, i }))
    .sort((a, b) => at(a.p) - at(b.p) || Number(!!a.p.last_up_at) - Number(!!b.p.last_up_at) || a.i - b.i)
    .map(({ p }) => p);
}

/** The module in a port's cage: its part number or type, or that there is one. */
export function moduleText(p: PortDown): string {
  if (p.sfp_present == null) return '';
  return p.sfp_present ? p.sfp_vendor || p.sfp_type || 'yes' : 'empty';
}

/** A CSV cell; one a spreadsheet would run as a formula is made text. */
function cell(v: string | number): string {
  const s = String(v);
  return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
}

export function unusedPortsCsv(ports: PortDown[], now = Date.now()): string {
  const rows = ports.map((p) => [
    p.device_name, p.name, p.comment ?? '', p.last_up_at ?? '', p.last_up_at ? '' : p.watched_since ?? '',
    unusedDays(p, now), moduleText(p), p.disabled ? 'yes' : 'no',
  ]);
  return [['Device', 'Port', 'Comment', 'Last up', 'Never up since', 'Days unused', 'SFP module', 'Disabled'], ...rows]
    .map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}
