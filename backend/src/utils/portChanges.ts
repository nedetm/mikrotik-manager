type Row = Record<string, string>;

/** What the last read stored for a port. */
export interface StoredPort {
  name: string; type: string | null; running: boolean | null; disabled: boolean | null;
  link_downs: string | null;
}

export interface PortChange { name: string; ether: boolean; running: boolean; disabled: boolean; linkDowns: string | null }

/**
 * The stored ports whose link has changed, going by an `/interface/print stats`
 * read: up, down, disabled, or down and up again since, which can leave the
 * port at another speed. Ports not stored yet are left to the full read.
 */
export function portChanges(stored: StoredPort[], stats: Row[]): PortChange[] {
  const now = new Map(stats.filter((s) => s['name']).map((s) => [s['name'], s]));
  return stored.flatMap((p) => {
    const s = now.get(p.name);
    // A row that doesn't say whether it's running says nothing about the link.
    if (!s || s['running'] === undefined) return [];
    const running = s['running'] === 'true', disabled = s['disabled'] === 'true';
    const linkDowns = s['link-downs'] ?? null;
    const relinked = linkDowns !== null && p.link_downs !== null && linkDowns !== p.link_downs;
    if (running === p.running && disabled === p.disabled && !relinked) return [];
    return [{ name: p.name, ether: p.type === 'ether', running, disabled, linkDowns }];
  });
}
