/** Stores when each port was last up; see utils/portUse for the rules. */
import { query } from '../config/database';
import type { PortUse } from '../utils/portUse';

/**
 * Called from the slow poll once the interface rows are written, and before
 * rows for interfaces that are gone are removed: a renamed port gets a new
 * row, which takes over what the old one knew. watched_since is how far back a
 * port that was never up is known to have been down: the device's boot, or when
 * we first saw it.
 */
export async function recordPortUse(deviceId: number, ports: PortUse[], bootAt: Date | null): Promise<void> {
  if (!ports.length) return;
  await query(
    `UPDATE interfaces i SET
       last_up_at = GREATEST(i.last_up_at, old.last_up_at, u.up_at),
       watched_since = LEAST(i.watched_since, old.watched_since, NOW(),
         CASE WHEN u.up_at IS NULL THEN $5::timestamptz END)
       FROM unnest($2::text[], $3::text[], $4::timestamptz[]) AS u(name, default_name, up_at)
       LEFT JOIN LATERAL (
         SELECT MAX(o.last_up_at) AS last_up_at, MIN(o.watched_since) AS watched_since
           FROM interfaces o
          WHERE o.device_id = $1 AND o.default_name = u.default_name AND o.name <> u.name
            AND NOT (o.name = ANY($2::text[]))
       ) old ON TRUE
      WHERE i.device_id = $1 AND i.name = u.name`,
    [deviceId, ports.map((p) => p.name), ports.map((p) => p.defaultName),
      ports.map((p) => p.upAt?.toISOString() ?? null), bootAt?.toISOString() ?? null],
  );
}
