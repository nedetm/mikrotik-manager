/**
 * When each physical port was last up, so ports nobody uses can be found.
 *
 * RouterOS knows when a port's link last came up and went down, but forgets
 * both when it reboots. Each slow poll copies them into the database, where
 * they stay. A port with no link time at all hasn't been up since the device
 * booted, so it has been unused at least that long.
 */
import { parseDeviceLogTime, type DeviceClock } from './deviceTime';

/** A device clock slightly ahead of ours is no reason to drop a reading. */
const CLOCK_SLACK_MS = 5 * 60_000;

export interface PortUse {
  name: string;
  /** The port's factory name. */
  defaultName: string;
  /** When its link was last known to be up; null when it hasn't been since boot. */
  upAt: Date | null;
}

/** The physical Ethernet and SFP ports in /interface/print detail, and when each was last up. */
export function readPortUse(ifaces: Record<string, string>[], clock: DeviceClock, bootAt: Date | null = null, now = new Date()): PortUse[] {
  const out: PortUse[] = [];
  for (const i of ifaces) {
    if (!i['name'] || !i['default-name'] || i['type'] !== 'ether') continue;
    out.push({ name: i['name'], defaultName: i['default-name'], upAt: lastUp(i, clock, bootAt, now) });
  }
  return out;
}

function lastUp(i: Record<string, string>, clock: DeviceClock, bootAt: Date | null, now: Date): Date | null {
  if (i['running'] === 'true') return now;
  // It was up until it went down. The up time covers a release that leaves the other out.
  // Without a time zone, UTC is hours out at most, which is close enough here.
  const zone = clock.timeZoneName || clock.gmtOffset ? clock : { gmtOffset: '+00:00' };
  const times = [i['last-link-down-time'], i['last-link-up-time']]
    .map((t) => (t ? parseDeviceLogTime(t, zone, now) : null))
    .filter((t): t is Date => t != null && t.getTime() <= now.getTime() + CLOCK_SLACK_MS)
    // Both are since boot: an earlier one was written before the clock was set.
    .map((t) => Math.min(Math.max(t.getTime(), bootAt?.getTime() ?? 0), now.getTime()));
  if (times.length) return new Date(Math.max(...times));
  // A link time we can't read still says the port was up since boot: don't call it unused.
  return i['last-link-down-time'] || i['last-link-up-time'] ? now : null;
}

export interface PortRow {
  device_id: number;
  default_name: string;
  running: boolean;
}

/** A port as GET /api/devices/ports-down reads it. */
export interface PortDownRow extends PortRow {
  device_name: string;
  name: string;
  disabled: boolean;
  comment: string | null;
  sfp_present: boolean | null;
  sfp_type: string | null;
  sfp_vendor: string | null;
  last_up_at: string | null;
  watched_since: string | null;
}

/** A QSFP cage's lanes are ports of their own to RouterOS: qsfpplus1-1 to qsfpplus1-4. */
const LANE = /^(qsfp.*)-(\d+)$/;

/**
 * The ports with no link now. A QSFP cage counts as one port: its first lane
 * stands for it, and it's left out while any of its lanes is up.
 */
export function portsDown<T extends PortRow>(rows: T[]): T[] {
  const cageOf = (r: T) => {
    const m = LANE.exec(r.default_name);
    return m ? { cage: `${r.device_id}/${m[1]}`, lane: Number(m[2]) } : null;
  };
  const busy = new Set(rows.filter((r) => r.running).map((r) => cageOf(r)?.cage).filter(Boolean));
  return rows.filter((r) => {
    if (r.running) return false;
    const c = cageOf(r);
    return !c || (c.lane === 1 && !busy.has(c.cage));
  });
}
