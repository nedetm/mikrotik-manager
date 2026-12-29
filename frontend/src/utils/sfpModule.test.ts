import { describe, it, expect } from 'vitest';
import type { SwitchPort } from '../types';
import { isCopperModule, moduleMedia, modulesToCheck } from './sfpModule';

describe('moduleMedia', () => {
  it('tells fibre from RJ45 by the connector, and leaves the rest open', () => {
    expect(moduleMedia('LC')).toBe('fibre');
    expect(moduleMedia('RJ45')).toBe('rj45');
    expect(moduleMedia('copper-pigtail')).toBeNull();
    expect(moduleMedia('no-separable-connector')).toBeNull();
    expect(moduleMedia(null)).toBeNull();
  });
});

describe('isCopperModule', () => {
  it('goes by the rates, whatever the connector says', () => {
    expect(isCopperModule({ 'sfp-supported': '100M-baseT-full,1G-baseT-half,1G-baseT-full' })).toBe(true);
    expect(isCopperModule({ 'sfp-supported': '1G-baseT-full', 'sfp-connector-type': 'LC' })).toBe(true);
  });

  it('ignores the rates of the port itself, and fibre and DAC modules', () => {
    expect(isCopperModule({ supported: '1G-baseT-full,1G-baseX', 'sfp-supported': '1G-baseX', 'sfp-connector-type': 'LC' })).toBe(false);
    expect(isCopperModule({ 'sfp-supported': '10G-baseSR-LR,10G-baseCR' })).toBe(false);
    expect(isCopperModule({})).toBe(false);
  });
});

describe('modulesToCheck', () => {
  it('skips empty cages, optics with light levels and modules already known as RJ45', () => {
    const port = (name: string, more: object) => ({ name, sfp_present: true, ...more }) as SwitchPort;
    const ports = [port('sfp1', {}), port('sfp2', { sfp_present: false }), port('sfp3', { sfp_connector: 'LC' }),
      port('sfp4', { sfp_connector: 'LC' }), port('sfp5', { sfp_connector: 'RJ45' }), port('qsfp28-1-1', {})];
    expect(modulesToCheck(ports, new Set(['sfp3'])).map((p) => p.name)).toEqual(['sfp1', 'sfp4']);
  });
});
