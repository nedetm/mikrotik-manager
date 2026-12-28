/**
 * Built-in faceplate layouts per device model, so the diagram matches the
 * physical front panel without the operator choosing anything.
 *
 * To add a model: add one entry to MODEL_LAYOUTS keyed by the model string as
 * RouterOS reports it (matched case-insensitively). Only list what has been
 * verified against the real panel; omitted fields keep the generic behaviour.
 * A localStorage choice (`faceplate.evenTop.<model>`) still overrides
 * `etherEvenOnTop`.
 */
import { chunkRows, staggerBlocks, type StaggerBlock } from './faceplateLayout';
import { portBasis } from './portClass';

export type SfpLayout =
  /** One unwrapped row, left to right. */
  | { rows: 1 }
  /** Two rows in banks of four: 2 4 over 1 3, then 6 8 over 5 7. */
  | { rows: 2; evenOnTop: true }
  /** Two rows in one evenly spaced block: 2 4 6 .. over 1 3 5 .. */
  | { rows: 2; evenOnTop: true; continuous: true };

export interface ModelLayout {
  /** Ethernet ports: 2 4 6.. on the top row. */
  etherEvenOnTop?: boolean;
  /** SFP / SFP+ / SFP28 cages. */
  sfp?: SfpLayout;
  /** QSFP cages stacked in pairs, 2 over 1. */
  qsfpStacked?: boolean;
  /**
   * Management ports, by factory name, shown in a group of their own rather
   * than as the last port of the ethernet rows (ether49 on a CRS354, #582).
   */
  mgmtEther?: string[];
  /** The whole front panel, socket by socket. Replaces the grouped layout. */
  panel?: PanelBlock[];
}

/** One socket on the front panel, by RouterOS factory name. */
export type PanelSocket =
  /** `label` is what the unit prints by the socket, where that isn't its number. */
  | { port: string; label?: string; combo?: { side: 'sfp' | 'copper'; label: string } }
  /** A QSFP cage, whichever way it's broken out: `qsfpplus1`. */
  | { cage: string }
  /** The serial console: not a network port, drawn so the panel is easy to recognize. */
  | { console: true }
  /** Room between two sets of sockets in the same block. */
  | { space: true };

/** Sockets that sit together on the panel, top row first. */
export interface PanelBlock {
  label: string;
  rows: PanelSocket[][];
  /** A line printed around the block, as around the combo sockets. */
  framed?: boolean;
  /** Right against the block before it, as in the same row of cages. */
  joined?: boolean;
}

/** `count` ports from `first` side by side: 1 2 3 4. */
function line(prefix: string, first: number, count: number): PanelSocket[] {
  return Array.from({ length: count }, (_, i) => ({ port: `${prefix}${first + i}` }));
}

/** `count` ports from `first` in two rows, even over odd: 2 4 6 8 over 1 3 5 7. */
function pairs(prefix: string, first: number, count: number): PanelSocket[][] {
  const row = (from: number) => Array.from({ length: count / 2 }, (_, i) => ({ port: `${prefix}${from + i * 2}` }));
  return [row(first + 1), row(first)];
}

/** combo1-4 as one side of their double sockets, labelled as printed: 2F 4F over 1F 3F. */
function comboSide(side: 'sfp' | 'copper'): PanelSocket[][] {
  const letter = side === 'sfp' ? 'F' : 'T';
  return [[2, 4], [1, 3]].map((row) => row.map((n) => ({ port: `combo${n}`, combo: { side, label: `${n}${letter}` } })));
}

/** The console socket over the management port, as MikroTik stacks them. */
function consoleOver(port: string, label: string): PanelSocket[][] {
  return [[{ console: true }], [{ port, label }]];
}

/** Two sets of sockets in one block, with room between them. */
function beside(a: PanelSocket[][], b: PanelSocket[][]): PanelSocket[][] {
  return a.map((row, i) => [...row, { space: true }, ...b[i]]);
}

export const MODEL_LAYOUTS: Record<string, ModelLayout> = {
  'CRS354-48P-4S+2Q+': { etherEvenOnTop: true, sfp: { rows: 2, evenOnTop: true }, qsfpStacked: true, mgmtEther: ['ether49'] },
  // The same front panel without PoE; Ron's screenshot on #582.
  'CRS354-48G-4S+2Q+': { etherEvenOnTop: true, sfp: { rows: 2, evenOnTop: true }, qsfpStacked: true, mgmtEther: ['ether49'] },
  'CRS510-8XS-2XQ': { sfp: { rows: 2, evenOnTop: true }, qsfpStacked: true },
  // One row in four blocks, the Ethernet port on the right. From MikroTik's
  // front-panel photo.
  'CRS317-1G-16S+': { sfp: { rows: 1 }, panel: [
    ...[1, 5, 9, 13].map((first) => ({ label: 'SFP+', rows: [line('sfp-sfpplus', first, 4)] })),
    { label: '', rows: consoleOver('ether1', 'ETH') },
  ] },
  // The Ethernet port on the left, then one row. From MikroTik's front-panel photo.
  'CRS310-1G-5S-4S+': { panel: [
    { label: '', rows: consoleOver('ether1', 'ETH') },
    { label: 'SFP', rows: [line('sfp', 1, 5)] },
    { label: 'SFP+', rows: [line('sfp-sfpplus', 1, 4)] },
  ] },
  // SFP28 in stacked pairs, evenly spaced; QSFP28 side by side. Checked
  // against front-panel photos.
  'CCR2216-1G-12XS-2XQ': { sfp: { rows: 2, evenOnTop: true, continuous: true } },
  'CRS518-16XS-2XQ': { sfp: { rows: 2, evenOnTop: true, continuous: true } },
  // Ethers verified on the physical unit; SFP+ layout not verified.
  'CRS328-24P-4S+': { etherEvenOnTop: true },
  // From MikroTik's front-panel photo. Each combo port has two sockets, F (SFP)
  // and T (copper), and only one of them works at a time.
  'CRS328-4C-20S-4S+': { panel: [
    { label: 'SFP', rows: pairs('sfp', 1, 8) },
    { label: 'SFP', rows: pairs('sfp', 9, 8) },
    { label: 'SFP', rows: pairs('sfp', 17, 4) },
    { label: 'COMBO', framed: true, joined: true, rows: beside(comboSide('sfp'), comboSide('copper')) },
    { label: 'SFP+', rows: pairs('sfp-sfpplus', 1, 4) },
    { label: '', rows: [[{ console: true }]] },
  ] },
  // From MikroTik's front-panel photo.
  'CRS326-24S+2Q+': { panel: [
    { label: 'SFP+', rows: pairs('sfp-sfpplus', 1, 8) },
    { label: 'SFP+', rows: pairs('sfp-sfpplus', 9, 8) },
    { label: 'SFP+', rows: pairs('sfp-sfpplus', 17, 8) },
    { label: 'QSFP+', rows: [[{ cage: 'qsfpplus2' }], [{ cage: 'qsfpplus1' }]] },
    { label: '', rows: consoleOver('ether1', 'MGMT') },
  ] },
};

const NORMALISED = new Map(
  Object.entries(MODEL_LAYOUTS).map(([k, v]) => [k.trim().toLowerCase(), v]),
);

/** Case-insensitive lookup on the device model string, with or without a `RB`-style suffix like `-RM`. */
export function lookupModelLayout(model: string | null | undefined): ModelLayout | undefined {
  const m = (model || '').trim().toLowerCase();
  if (!m) return undefined;
  const exact = NORMALISED.get(m);
  if (exact) return exact;
  // Rackmount / indoor / revision suffixes ("CRS317-1G-16S+RM") still match their base model.
  for (const [k, v] of NORMALISED) {
    if (m.startsWith(k) && /^(rm|-rm|in|r\d*)$/.test(m.slice(k.length))) return v;
  }
  return undefined;
}

/**
 * Stored choice wins; otherwise the model's; otherwise even on top. MikroTik
 * switches put 2 4 6 on the top row and port 1 bottom left (#582).
 */
export function resolveEvenOnTop(stored: string | null, layout: ModelLayout | undefined): boolean {
  if (stored === '1') return true;
  if (stored === '0') return false;
  return layout?.etherEvenOnTop ?? true;
}

/** A socket with the port or cage that's in it. */
export type PlacedSocket<P, C> =
  /** `inUse` is false for the side of a combo port that isn't the active one. */
  | { kind: 'port'; key: string; port: P; label?: string; glyph?: 'sfp' | 'rj45'; inUse: boolean }
  | { kind: 'cage'; key: string; cage: C }
  | { kind: 'console'; key: string }
  | { kind: 'space'; key: string };

/** A panel block with its ports in place. */
export interface PlacedBlock<P, C> extends Omit<PanelBlock, 'rows'> { rows: PlacedSocket<P, C>[][] }

interface PanelPort { name: string; default_name?: string | null; sfp_present?: boolean | null }

/**
 * Put a device's ports in their places on the panel. Null when they don't match
 * it one for one: the grouped layout then draws them, so that no port is ever
 * left out because of a layout.
 */
export function placeOnPanel<P extends PanelPort, C extends { key: string }>(
  panel: PanelBlock[] | undefined, ports: P[], cages: C[],
): PlacedBlock<P, C>[] | null {
  if (!panel) return null;
  const byName = new Map(ports.map((p) => [portBasis(p), p]));
  const byCage = new Map(cages.map((c) => [c.key, c]));
  const used = new Set<string>();
  let missing = false;
  const blocks = panel.map(({ rows, ...block }) => ({
    ...block,
    rows: rows.map((row) => row.flatMap((s): PlacedSocket<P, C>[] => {
      if ('console' in s) return [{ kind: 'console', key: 'console' }];
      if ('space' in s) return [{ kind: 'space', key: 'space' }];
      const name = 'cage' in s ? s.cage : s.port;
      used.add(name);
      if ('cage' in s) {
        const cage = byCage.get(name);
        if (cage) return [{ kind: 'cage', key: name, cage }];
      } else {
        const port = byName.get(name);
        if (port && !s.combo) return [{ kind: 'port', key: name, port, label: s.label, inUse: true }];
        if (port && s.combo) {
          // With a module in, the SFP side takes over from the copper one.
          const active = port.sfp_present ? 'sfp' : 'copper';
          return [{
            kind: 'port', key: `${name}-${s.combo.side}`, port, label: s.combo.label,
            glyph: s.combo.side === 'sfp' ? 'sfp' : 'rj45', inUse: s.combo.side === active,
          }];
        }
      }
      missing = true;
      return [];
    })),
  }));
  const extra = [...byName.keys(), ...byCage.keys()].some((n) => !used.has(n));
  return missing || extra ? null : blocks;
}

/** Blocks in the sets that stay together: a joined block goes with the one before it. */
export function joinBlocks<B extends { joined?: boolean }>(blocks: B[]): B[][] {
  const sets: B[][] = [];
  for (const b of blocks) {
    if (b.joined && sets.length > 0) sets[sets.length - 1].push(b);
    else sets.push([b]);
  }
  return sets;
}

export type SfpArrangement<T> =
  | { kind: 'rows'; rows: T[][] }
  | { kind: 'banks'; banks: StaggerBlock<T>[] };

/** Arrange individual SFP ports. Unknown models: plain wrapped rows, as before. */
export function arrangeSfp<T>(ports: T[], layout: ModelLayout | undefined, columns: number): SfpArrangement<T> {
  const sfp = layout?.sfp;
  if (!sfp) return { kind: 'rows', rows: chunkRows(ports, columns) };
  if (sfp.rows === 1) return { kind: 'rows', rows: ports.length ? [ports] : [] };
  const perBank = 'continuous' in sfp ? Math.ceil(ports.length / 2) : 2;
  return { kind: 'banks', banks: staggerBlocks(ports, perBank, true) };
}

/** Cages stacked in pairs: even-numbered cage above its odd neighbour. */
export function stackCages<T>(cages: T[]): StaggerBlock<T>[] {
  const out: StaggerBlock<T>[] = [];
  for (let i = 0; i < cages.length; i += 2) {
    const pair = cages.slice(i, i + 2);
    out.push(pair.length === 2 ? { top: [pair[1]], bottom: [pair[0]] } : { top: pair, bottom: [] });
  }
  return out;
}

/** A rate like "100Gbps" or "25G" in Gbit/s; null when it isn't known. */
function gbps(rate: string | null | undefined): number | null {
  const m = /^([\d.]+)\s*([GM])/i.exec(rate ?? '');
  if (!m) return null;
  const n = parseFloat(m[1]);
  return m[2].toUpperCase() === 'G' ? n : n / 1000;
}

interface LaneState { name?: string; running?: boolean; disabled?: boolean; link_rate?: string | null; speed?: string }

/**
 * The boxes a cage draws: its one real port, or its breakout lanes.
 *
 * A 40G or 100G module in a breakout-capable cage still shows in RouterOS as
 * four lanes, with only the first running and the rest unusable. That's one
 * port in use, so it's drawn as that one port, and so is an empty cage. Otherwise every lane is drawn
 * with its own state: the faceplate used to paint all four green whenever one
 * lane ran, including a breakout cable with three of its ends unplugged
 * (discussion #85).
 */
export function cageTiles<T extends LaneState>(cage: { lanes: T[]; singlePort?: T }): T[] {
  if (cage.singlePort) return [cage.singlePort];
  const running = cage.lanes.filter((l) => l.running && !l.disabled);
  // Nothing linked: an empty cage is one hole in the panel, so one port, the
  // first lane, which a 40G or 100G module uses (#582). Lanes show once a
  // breakout links.
  if (running.length === 0 && cage.lanes.length > 0) return [cage.lanes[0]];
  if (running.length === 1 && (gbps(running[0].link_rate ?? running[0].speed) ?? 0) >= 40) return [running[0]];
  return cage.lanes;
}
