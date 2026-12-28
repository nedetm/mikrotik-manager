import { describe, it, expect } from 'vitest';
import {
  lookupModelLayout, resolveEvenOnTop, arrangeSfp, stackCages, cageTiles, placeOnPanel, joinBlocks, MODEL_LAYOUTS,
} from './faceplateModels';

const nums = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

describe('lookupModelLayout', () => {
  it('matches case-insensitively', () => {
    expect(lookupModelLayout('crs354-48p-4s+2q+')).toBe(MODEL_LAYOUTS['CRS354-48P-4S+2Q+']);
    expect(lookupModelLayout(' CRS510-8XS-2XQ ')?.qsfpStacked).toBe(true);
  });
  it('returns undefined for unknown or empty models', () => {
    expect(lookupModelLayout('CRS305-1G-4S+')).toBeUndefined();
    expect(lookupModelLayout(null)).toBeUndefined();
    expect(lookupModelLayout('')).toBeUndefined();
  });
  it('seeds CRS328-24P-4S+ ethers even-on-top but leaves SFP+ unset', () => {
    const l = lookupModelLayout('CRS328-24P-4S+')!;
    expect(l.etherEvenOnTop).toBe(true);
    expect(l.sfp).toBeUndefined();
    expect(l.qsfpStacked).toBeUndefined();
  });
});

describe('resolveEvenOnTop', () => {
  const l = lookupModelLayout('CRS328-24P-4S+');
  it('uses the model default when nothing is stored', () => {
    expect(resolveEvenOnTop(null, l)).toBe(true);
    expect(resolveEvenOnTop(null, { etherEvenOnTop: false })).toBe(false);
  });
  it('puts 2 4 6 on top for any other model, as MikroTik builds them (#582)', () => {
    expect(resolveEvenOnTop(null, undefined)).toBe(true);
    expect(resolveEvenOnTop(null, lookupModelLayout('CRS326-24G-2S+'))).toBe(true);
  });
  it('lets a stored user choice override the default', () => {
    expect(resolveEvenOnTop('0', l)).toBe(false);
    expect(resolveEvenOnTop('1', undefined)).toBe(true);
  });
});

describe('arrangeSfp', () => {
  it('unknown models keep plain wrapped rows', () => {
    const a = arrangeSfp(nums(10), undefined, 4);
    expect(a).toEqual({ kind: 'rows', rows: [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10]] });
  });
  it('staggers 4 ports as 2 4 over 1 3', () => {
    const a = arrangeSfp(nums(4), lookupModelLayout('CRS354-48P-4S+2Q+'), 22);
    expect(a).toEqual({ kind: 'banks', banks: [{ top: [2, 4], bottom: [1, 3] }] });
  });
  it('staggers 8 ports in two banks of four', () => {
    const a = arrangeSfp(nums(8), lookupModelLayout('CRS510-8XS-2XQ'), 22);
    expect(a).toEqual({ kind: 'banks', banks: [
      { top: [2, 4], bottom: [1, 3] }, { top: [6, 8], bottom: [5, 7] },
    ] });
  });
  it('CCR2216 stacks its 12 SFP28 in one block, even over odd', () => {
    const a = arrangeSfp(nums(12), lookupModelLayout('CCR2216-1G-12XS-2XQ'), 22);
    expect(a).toEqual({ kind: 'banks', banks: [{ top: [2, 4, 6, 8, 10, 12], bottom: [1, 3, 5, 7, 9, 11] }] });
    expect(lookupModelLayout('CRS518-16XS-2XQ')?.qsfpStacked).toBeUndefined();
  });
  it('CRS317 keeps 16 ports in one row even at a narrow column count', () => {
    const a = arrangeSfp(nums(16), lookupModelLayout('CRS317-1G-16S+'), 4);
    expect(a).toEqual({ kind: 'rows', rows: [nums(16)] });
  });
});

describe('placeOnPanel', () => {
  const named = (prefix: string, n: number) => nums(n).map((i) => ({ name: `${prefix}${i}`, sfp_present: false as boolean | null }));
  const crs328 = () => [...named('combo', 4), ...named('sfp-sfpplus', 4), ...named('sfp', 20)];
  const panel328 = lookupModelLayout('CRS328-4C-20S-4S+RM')?.panel;
  const keys = (blocks: ReturnType<typeof placeOnPanel>) => blocks?.map((b) => b.rows.map((r) => r.map((s) => s.key)));

  it('draws the CRS328-4C-20S-4S+ as its front panel is printed', () => {
    const blocks = placeOnPanel(panel328, crs328(), []);
    expect(keys(blocks)).toEqual([
      [['sfp2', 'sfp4', 'sfp6', 'sfp8'], ['sfp1', 'sfp3', 'sfp5', 'sfp7']],
      [['sfp10', 'sfp12', 'sfp14', 'sfp16'], ['sfp9', 'sfp11', 'sfp13', 'sfp15']],
      [['sfp18', 'sfp20'], ['sfp17', 'sfp19']],
      [
        ['combo2-sfp', 'combo4-sfp', 'space', 'combo2-copper', 'combo4-copper'],
        ['combo1-sfp', 'combo3-sfp', 'space', 'combo1-copper', 'combo3-copper'],
      ],
      [['sfp-sfpplus2', 'sfp-sfpplus4'], ['sfp-sfpplus1', 'sfp-sfpplus3']],
      [['console']],
    ]);
  });
  it('frames the combo sockets, right against the SFP cages before them', () => {
    const blocks = placeOnPanel(panel328, crs328(), [])!;
    expect(blocks.filter((b) => b.framed).map((b) => b.label)).toEqual(['COMBO']);
    expect(joinBlocks(blocks).map((set) => set.map((b) => b.label))).toEqual([['SFP'], ['SFP'], ['SFP', 'COMBO'], ['SFP+'], ['']]);
  });
  it('shows a combo port on the socket in use', () => {
    const inUse = (present: boolean) => {
      const ports = crs328();
      ports[0].sfp_present = present;
      return placeOnPanel(panel328, ports, [])!.flatMap((b) => b.rows.flat())
        .filter((s) => s.key.startsWith('combo1-')).map((s) => s.kind === 'port' && [s.label, s.inUse]);
    };
    expect(inUse(false)).toEqual([['1F', false], ['1T', true]]);
    expect(inUse(true)).toEqual([['1F', true], ['1T', false]]);
  });
  it('draws the CRS326-24S+2Q+ with its cages 2 over 1 and the console over MGMT', () => {
    const ports = [...named('ether', 1), ...named('sfp-sfpplus', 24)];
    const blocks = placeOnPanel(lookupModelLayout('CRS326-24S+2Q+RM')?.panel, ports, [{ key: 'qsfpplus1' }, { key: 'qsfpplus2' }]);
    expect(keys(blocks)?.slice(2)).toEqual([
      [['sfp-sfpplus18', 'sfp-sfpplus20', 'sfp-sfpplus22', 'sfp-sfpplus24'], ['sfp-sfpplus17', 'sfp-sfpplus19', 'sfp-sfpplus21', 'sfp-sfpplus23']],
      [['qsfpplus2'], ['qsfpplus1']],
      [['console'], ['ether1']],
    ]);
    const mgmt = blocks![4].rows[1][0];
    expect(mgmt.kind === 'port' && mgmt.label).toBe('MGMT');
  });
  it('draws the CRS317-1G-16S+ as one row in blocks of four, Ethernet last', () => {
    const ports = [...named('ether', 1), ...named('sfp-sfpplus', 16)];
    const blocks = keys(placeOnPanel(lookupModelLayout('CRS317-1G-16S+RM')?.panel, ports, []));
    expect(blocks).toHaveLength(5);
    expect(blocks!.slice(0, 4).flat(2)).toEqual(nums(16).map((i) => `sfp-sfpplus${i}`));
    expect(blocks![4]).toEqual([['console'], ['ether1']]);
  });
  it('draws the CRS310-1G-5S-4S+ as one row, Ethernet first', () => {
    const ports = [...named('ether', 1), ...named('sfp', 5), ...named('sfp-sfpplus', 4)];
    for (const model of ['CRS310-1G-5S-4S+', 'CRS310-1G-5S-4S+IN']) {
      expect(keys(placeOnPanel(lookupModelLayout(model)?.panel, ports, []))).toEqual([
        [['console'], ['ether1']],
        [['sfp1', 'sfp2', 'sfp3', 'sfp4', 'sfp5']],
        [['sfp-sfpplus1', 'sfp-sfpplus2', 'sfp-sfpplus3', 'sfp-sfpplus4']],
      ]);
    }
  });
  it('places a renamed port by its factory name', () => {
    const ports = crs328().map((p) => (p.name === 'sfp1' ? { ...p, name: 'uplink', default_name: 'sfp1' } : p));
    const first = placeOnPanel(panel328, ports, [])![0].rows[1][0];
    expect(first.kind === 'port' && first.port.name).toBe('uplink');
  });
  it('leaves the ports to the grouped layout when they do not match the panel', () => {
    expect(placeOnPanel(undefined, crs328(), [])).toBeNull();
    expect(placeOnPanel(panel328, crs328().slice(1), [])).toBeNull();
    expect(placeOnPanel(panel328, [...crs328(), ...named('ether', 1)], [])).toBeNull();
  });
});

describe('QSFP cages', () => {
  it('stacks cages 2 over 1', () => {
    expect(stackCages(['q1', 'q2'])).toEqual([{ top: ['q2'], bottom: ['q1'] }]);
    expect(stackCages(['q1'])).toEqual([{ top: ['q1'], bottom: [] }]);
  });
  it('a single-mode cage is one box mapped to its real port', () => {
    const port = { name: 'qsfpplus1-1' };
    expect(cageTiles({ lanes: [], singlePort: port })).toEqual([port]);
  });
  it('a breakout cage keeps its real lanes', () => {
    const lanes = [1, 2, 3, 4].map((n) => ({ name: `qsfp28-1-${n}`, running: n !== 3, link_rate: '25Gbps' }));
    expect(cageTiles({ lanes })).toEqual(lanes);
  });
  it('an empty cage is one port, its first lane (#582)', () => {
    const lanes = [1, 2, 3, 4].map((n) => ({ name: `qsfpplus1-${n}`, running: false }));
    expect(cageTiles({ lanes }).map((l) => l.name)).toEqual(['qsfpplus1-1']);
    expect(cageTiles({ lanes: [1, 2, 3, 4].map((n) => ({ name: `q-${n}` })) })).toHaveLength(1);
  });
  it('a breakout with only a later lane linked shows every lane', () => {
    const lanes = [1, 2, 3, 4].map((n) => ({ name: `qsfpplus2-${n}`, running: n === 2, link_rate: n === 2 ? '10Gbps' : null }));
    expect(cageTiles({ lanes })).toHaveLength(4);
  });
  it('a 100G module in a breakout cage is one port, not four green ones (discussion #85)', () => {
    const lanes = [
      { name: 'qsfp28-4-1', running: true, disabled: false, link_rate: '100Gbps' },
      { name: 'qsfp28-4-2', running: false, disabled: true },
      { name: 'qsfp28-4-3', running: false, disabled: true },
      { name: 'qsfp28-4-4', running: false, disabled: true },
    ];
    expect(cageTiles({ lanes }).map((l) => l.name)).toEqual(['qsfp28-4-1']);
  });
  it('a breakout cable with one end plugged in shows every lane as it is', () => {
    const lanes = [
      { name: 'qsfp28-1-1', running: true, disabled: false, link_rate: '25Gbps' },
      { name: 'qsfp28-1-2', running: false, disabled: false },
      { name: 'qsfp28-1-3', running: false, disabled: false },
      { name: 'qsfp28-1-4', running: false, disabled: true },
    ];
    expect(cageTiles({ lanes })).toHaveLength(4);
  });
  it('an unknown rate keeps the lanes', () => {
    const lanes = [{ name: 'a', running: true }, { name: 'b', running: false }];
    expect(cageTiles({ lanes })).toHaveLength(2);
  });
});

describe('CRS354 management port (#582)', () => {
  it('keeps ether49 out of the ethernet rows on both CRS354 models', () => {
    expect(lookupModelLayout('CRS354-48G-4S+2Q+')?.mgmtEther).toEqual(['ether49']);
    expect(lookupModelLayout('CRS354-48P-4S+2Q+')?.mgmtEther).toEqual(['ether49']);
    expect(lookupModelLayout('CRS354-48G-4S+2Q+')?.etherEvenOnTop).toBe(true);
  });
});
