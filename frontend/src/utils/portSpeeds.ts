import type { PortMonitorData } from '../types';

export interface SpeedOption { value: string; label: string }

/** What `speed` took before RouterOS 7.12, which named the link modes instead. */
const OLD_SPEEDS = ['10Mbps', '100Mbps', '1Gbps', '2.5Gbps', '5Gbps', '10Gbps', '25Gbps', '40Gbps', '100Gbps'];

const list = (v?: string) => (v ?? '').split(',').map((s) => s.trim()).filter(Boolean);

/** `1G-baseX` as "1 Gbps fiber (1G-baseX)". */
function modeLabel(mode: string): string {
  const m = /^([\d.]+)([MG])-base(\w+)/.exec(mode);
  if (!m) return mode;
  const medium = m[3].startsWith('T') ? 'copper' : m[3].startsWith('C') ? 'DAC' : 'fiber';
  return `${m[1]} ${m[2]}bps ${medium}${mode.endsWith('-half') ? ', half duplex' : ''} (${mode})`;
}

/**
 * The speeds a port can be set to, by the names its RouterOS takes. From 7.12
 * the port lists its own link modes, and the module in it lists the module's.
 */
export function speedOptions(monitor: PortMonitorData): SpeedOption[] {
  const port = list(monitor.supported);
  if (!port.length) return OLD_SPEEDS.map((s) => ({ value: s, label: s.replace(/(?=[MG]bps)/, ' ') }));
  const module = list(monitor['sfp-supported']);
  const both = port.filter((m) => module.includes(m));
  return (both.length ? both : port).map((m) => ({ value: m, label: modeLabel(m) }));
}
