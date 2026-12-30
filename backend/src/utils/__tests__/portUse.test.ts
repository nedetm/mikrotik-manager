import { portsDown, readPortUse } from '../portUse';

const NOW = new Date('2026-12-30T12:00:00Z');
const BOOT = new Date('2026-12-01T00:00:00Z');
const read = (i: Record<string, string>, clock = { timeZoneName: 'Europe/Bucharest' } as object) =>
  readPortUse([{ name: 'uplink', 'default-name': 'ether1', type: 'ether', running: 'false', ...i }], clock, BOOT, NOW)[0]?.upAt;

describe('when a port was last up', () => {
  it('is now while it has a link', () => {
    expect(read({ running: 'true', 'last-link-up-time': '2026-12-02 08:00:00' })).toEqual(NOW);
  });

  it('is when its link went down, in the device’s time zone', () => {
    expect(read({ 'last-link-up-time': '2026-12-28 09:00:00', 'last-link-down-time': '2026-12-28 12:22:07' }))
      .toEqual(new Date('2026-12-28T10:22:07Z'));
  });

  it('reads the older date format, and takes UTC without a time zone', () => {
    expect(read({ 'last-link-down-time': 'dec/28/2026 12:22:07' }, {})).toEqual(new Date('2026-12-28T12:22:07Z'));
  });

  it('is unknown when it has had no link since boot', () => {
    expect(read({})).toBeNull();
  });

  it('is never before the boot or after now', () => {
    expect(read({ 'last-link-down-time': '1970-01-02 00:00:10' })).toEqual(BOOT);
    expect(read({ 'last-link-down-time': '2026-12-30 14:02:00' })).toEqual(NOW);
  });

  it('is kept for physical ports only', () => {
    expect(read({ type: 'bridge' })).toBeUndefined();
    expect(read({ 'default-name': '' })).toBeUndefined();
  });
});

describe('ports down', () => {
  const p = (default_name: string, running = false, device_id = 1) => ({ device_id, default_name, running });
  const names = (rows: ReturnType<typeof p>[]) => portsDown(rows).map((r) => `${r.device_id}:${r.default_name}`);

  it('leaves out ports with a link', () => {
    expect(names([p('ether1', true), p('ether2'), p('sfp-sfpplus1')])).toEqual(['1:ether2', '1:sfp-sfpplus1']);
  });

  it('counts a QSFP cage once, and not at all while a lane is up', () => {
    const cage = (n: number, up = 0, dev = 1) => [1, 2, 3, 4].map((l) => p(`qsfpplus${n}-${l}`, l === up, dev));
    expect(names([...cage(1), ...cage(2, 3), ...cage(2, 0, 2)])).toEqual(['1:qsfpplus1-1', '2:qsfpplus2-1']);
  });
});
