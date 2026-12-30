import { describe, expect, it } from 'vitest';
import { moduleText, unusedDays, unusedPorts, unusedPortsCsv } from './unusedPorts';
import type { PortDown } from '../services/api';

const NOW = Date.parse('2026-12-30T12:00:00Z');
const port = (p: Partial<PortDown>): PortDown => ({
  device_id: 1, device_name: 'sw1', name: 'ether1', default_name: 'ether1', disabled: false, comment: null,
  sfp_present: null, sfp_type: null, sfp_vendor: null, last_up_at: null, watched_since: null, ...p,
});

describe('unused ports', () => {
  const old = port({ name: 'ether2', last_up_at: '2026-09-01T00:00:00Z', watched_since: '2026-01-01T00:00:00Z' });
  const recent = port({ name: 'ether3', last_up_at: '2026-12-29T12:00:00Z' });
  const never = port({ name: 'ether4', watched_since: '2026-11-01T00:00:00Z' });

  it('counts from the last link, or from when we know it had none', () => {
    expect([old, recent, never, port({})].map((p) => unusedDays(p, NOW))).toEqual([120, 1, 59, 0]);
  });

  it('lists the chosen devices’ ports, longest unused first', () => {
    const other = port({ device_id: 2, last_up_at: '2025-01-01T00:00:00Z' });
    const names = (days: number) => unusedPorts([recent, never, old, other], new Set([1]), days, NOW).map((p) => p.name);
    expect(names(0)).toEqual(['ether2', 'ether4', 'ether3']);
    expect(names(30)).toEqual(['ether2', 'ether4']);
    expect(names(90)).toEqual(['ether2']);
    expect(names(180)).toEqual([]);
  });

  it('tells an empty cage from a module and from copper', () => {
    expect(moduleText(port({}))).toBe('');
    expect(moduleText(port({ sfp_present: false }))).toBe('empty');
    expect(moduleText(port({ sfp_present: true, sfp_vendor: 'S-85DLC05D' }))).toBe('S-85DLC05D');
    expect(moduleText(port({ sfp_present: true }))).toBe('yes');
  });

  it('exports text a spreadsheet won’t run', () => {
    const csv = unusedPortsCsv([port({ comment: '=1+1 "x"', watched_since: '2026-12-01T12:00:00Z' })], NOW);
    expect(csv.split('\r\n')[1]).toBe('"sw1","ether1","\'=1+1 ""x""","","2026-12-01T12:00:00Z","29","","no"');
  });
});
