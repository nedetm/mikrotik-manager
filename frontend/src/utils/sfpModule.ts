import type { PortMonitorData, SwitchPort } from '../types';

/** Fibre, a copper module with an RJ45 jack, or null when the switch doesn't say (a DAC cable, say). */
export type ModuleMedia = 'fibre' | 'rj45';

export function moduleMedia(connector?: string | null): ModuleMedia | null {
  if (/^RJ-?45/i.test(connector ?? '')) return 'rj45';
  return /^(LC|SC|MPO|optical|multi-?fib)/i.test(connector ?? '') ? 'fibre' : null;
}

/**
 * True for a copper module with an RJ45 jack. The rates it takes are the
 * reliable sign: many leave the connector blank, and some even report LC.
 */
export function isCopperModule(monitor: PortMonitorData): boolean {
  return /baseT(-|,|$)/.test(monitor['sfp-supported'] ?? '') || moduleMedia(monitor['sfp-connector-type']) === 'rj45';
}

/** Identifies the module in a port, so a swapped one is looked at again. */
export const moduleKey = (port: SwitchPort): string => `${port.name}|${port.sfp_vendor ?? ''}`;

/** Modules whose media the port list can't settle: not RJ45 by connector, and no light levels. */
export function modulesToCheck(ports: SwitchPort[], withLight: Set<string>): SwitchPort[] {
  return ports.filter((p) => p.sfp_present && moduleMedia(p.sfp_connector) !== 'rj45' && !withLight.has(p.name)
    && !/^qsfp/i.test(p.default_name || p.name));
}
