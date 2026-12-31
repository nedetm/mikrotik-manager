import { portChanges, type StoredPort } from '../portChanges';

const port = (over: Partial<StoredPort> = {}): StoredPort =>
  ({ name: 'sfp1', type: 'ether', running: true, disabled: false, link_downs: '2', ...over });
const stat = (over: Record<string, string> = {}) => ({ name: 'sfp1', running: 'true', disabled: 'false', 'link-downs': '2', ...over });

describe('portChanges', () => {
  it('finds nothing when the link is as stored', () => {
    expect(portChanges([port()], [stat()])).toEqual([]);
  });

  it('finds a link that went down or came up, and a port switched off', () => {
    expect(portChanges([port()], [stat({ running: 'false', 'link-downs': '3' })]))
      .toEqual([{ name: 'sfp1', ether: true, running: false, disabled: false, linkDowns: '3' }]);
    expect(portChanges([port({ running: false })], [stat()])).toHaveLength(1);
    expect(portChanges([port({ running: false })], [stat({ running: 'false', disabled: 'true' })])).toMatchObject([{ disabled: true }]);
  });

  it('finds a link that dropped and came back between reads', () => {
    expect(portChanges([port()], [stat({ 'link-downs': '3' })])).toMatchObject([{ running: true, linkDowns: '3' }]);
  });

  it('goes by the state alone when the drops are not counted', () => {
    expect(portChanges([port({ type: 'bridge', link_downs: null })], [stat()])).toEqual([]);
    expect(portChanges([port()], [{ name: 'sfp1', running: 'true', disabled: 'false' }])).toEqual([]);
  });

  it('leaves alone a port that is new, gone, or answers without its state', () => {
    expect(portChanges([], [stat()])).toEqual([]);
    expect(portChanges([port()], [])).toEqual([]);
    expect(portChanges([port()], [{ name: 'sfp1' }])).toEqual([]);
  });
});
