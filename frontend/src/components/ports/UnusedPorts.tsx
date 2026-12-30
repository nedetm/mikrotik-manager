import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { devicesApi } from '../../services/api';
import { useDateTimeFormat } from '../../hooks/useDateTimeFormat';
import { UNUSED_DAYS, moduleText, unusedDays, unusedPorts, unusedPortsCsv } from '../../utils/unusedPorts';
import type { Device } from '../../types';

function saveCsv(csv: string): void {
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'unused-ports.csv';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/**
 * The Devices page's Unused ports view: the ports without a link on the
 * devices the list's filters leave, and when each was last up.
 */
export default function UnusedPorts({ devices }: { devices: Device[] }) {
  const { formatDateTime } = useDateTimeFormat();
  const [days, setDays] = useState<number>(0);
  const { data: ports, isLoading, isError } = useQuery({
    queryKey: ['devices', 'ports-down'],
    queryFn: () => devicesApi.portsDown().then((r) => r.data),
    refetchInterval: 60_000,
  });
  const ids = useMemo(() => new Set(devices.map((d) => d.id)), [devices]);
  const rows = useMemo(() => unusedPorts(ports ?? [], ids, days), [ports, ids, days]);
  const modules = rows.filter((p) => p.sfp_present).length;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <span className="mono text-[11px] flex items-center gap-2" style={{ color: 'var(--ink-3)' }}>
          Unused for
          <span role="radiogroup" aria-label="Unused for" style={{ display: 'flex', border: '1px solid var(--line)', borderRadius: 6, padding: 1 }}>
            {UNUSED_DAYS.map((d) => (
              <button key={d} type="button" role="radio" aria-checked={days === d} onClick={() => setDays(d)}
                title={d ? `Ports without a link for ${d} days or more` : 'Every port without a link now'}
                className="mono text-[11px]"
                style={{ padding: '1px 7px', borderRadius: 4, border: 0, cursor: 'pointer',
                  background: days === d ? 'var(--accent)' : 'transparent', color: days === d ? '#fff' : 'var(--ink-3)' }}>
                {d ? `${d} days` : 'Any time'}
              </button>
            ))}
          </span>
        </span>
        <span className="mono text-[11px]" style={{ color: 'var(--ink-4)' }}>
          {plural(rows.length, 'port')} on {plural(new Set(rows.map((p) => p.device_id)).size, 'device')}
          {modules > 0 && ` · ${modules} with an SFP module`}
        </span>
        <button type="button" className="btn-secondary text-xs flex items-center gap-1.5 ml-auto" disabled={!rows.length}
          onClick={() => saveCsv(unusedPortsCsv(rows))}>
          <Download className="w-3.5 h-3.5" /> Export CSV
        </button>
      </div>
      {isLoading ? (
        <div className="flex items-center justify-center h-48" style={{ color: 'var(--ink-4)' }}>Loading…</div>
      ) : isError ? (
        <div className="card p-8 text-center text-sm" style={{ color: 'var(--ink-3)' }}>Couldn’t load the ports. Try again in a moment.</div>
      ) : rows.length === 0 ? (
        <div className="card p-8 text-center text-sm" style={{ color: 'var(--ink-3)' }}>
          {days ? `No port on these devices is known to have been unused for ${days} days.` : 'Every port on these devices has a link.'}
        </div>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr>
                {['Device', 'Port', 'Comment', 'Last up', 'Days unused', 'SFP module'].map((h) => (
                  <th key={h} className="table-header px-4 py-2 text-left">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={`${p.device_id}/${p.name}`} style={{ borderTop: '1px solid var(--line)' }}>
                  <td className="px-4 py-2">
                    <Link to={`/devices/${p.device_id}?tab=ports`} className="hover:underline" style={{ color: 'var(--accent)' }}>{p.device_name}</Link>
                  </td>
                  <td className="px-4 py-2 mono whitespace-nowrap">
                    {p.name}
                    {p.default_name !== p.name && <span className="block text-[11px]" style={{ color: 'var(--ink-4)' }}>{p.default_name}</span>}
                    {p.disabled && <span className="ml-2 text-[11px]" style={{ color: 'var(--ink-4)' }}>disabled</span>}
                  </td>
                  <td className="px-4 py-2" style={{ color: 'var(--ink-3)' }}>{p.comment || '—'}</td>
                  <td className="px-4 py-2 whitespace-nowrap">
                    {p.last_up_at ? formatDateTime(p.last_up_at)
                      : p.watched_since ? <span style={{ color: 'var(--ink-3)' }}>Not since {formatDateTime(p.watched_since)}</span> : '—'}
                  </td>
                  <td className="px-4 py-2 mono">{unusedDays(p)}</td>
                  <td className="px-4 py-2 mono" style={{ color: p.sfp_present ? undefined : 'var(--ink-4)' }}>{moduleText(p) || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
