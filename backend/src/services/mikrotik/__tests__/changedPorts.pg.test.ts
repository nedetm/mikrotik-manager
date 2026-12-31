/**
 * The fast poll stores a port that went up or down, with its new speed.
 *
 * Runs when PG_E2E_URL names a test database (CI and the preflight start one);
 * skipped otherwise. Works in a database of its own, made next to that one.
 */
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { Client } from 'pg';

const PG = process.env.PG_E2E_URL;
const suite = PG ? describe : describe.skip;
jest.setTimeout(120_000);

suite('port state from the fast poll', () => {
  /* eslint-disable @typescript-eslint/no-require-imports */
  let db: typeof import('../../../config/database');
  let id: number;
  const asked: string[] = [];
  let monitor: Record<string, string>[] = [];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mtm-e2e-changedports-'));

  beforeAll(async () => {
    const base = new URL(PG!);
    if (!/e2e|test/i.test(base.pathname)) throw new Error('PG_E2E_URL must name a test database');
    const name = 'mtm_e2e_changedports';
    const admin = new Client({ connectionString: PG });
    await admin.connect();
    await admin.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
    await admin.query(`CREATE DATABASE ${name}`);
    await admin.end();
    base.pathname = `/${name}`;
    process.env.DATABASE_URL = base.toString();
    process.env.SECRETS_DIR = dir;
    process.env.ENCRYPTION_KEY = 'e2e-changedports-key-0123456789abcdef012345';
    delete process.env.ENCRYPTION_KEY_PREVIOUS;
    jest.resetModules();
    require('../../../utils/secrets').initSecrets();
    db = require('../../../config/database');
    await require('../../../db/migrate').runMigrations();
    [{ id }] = await db.query<{ id: number }>(
      `INSERT INTO devices (name, ip_address, api_username, api_password_encrypted) VALUES ('ports-test', '192.0.2.1', 'admin', 'x') RETURNING id`);
  });

  beforeEach(async () => {
    asked.length = 0;
    monitor = [];
    await db.query(`DELETE FROM interfaces WHERE device_id = $1`, [id]);
    await db.query(
      `INSERT INTO interfaces (device_id, name, type, running, disabled, comment, config_json, link_rate, sfp_present, sfp_connector) VALUES
         ($1, 'sfp1', 'ether', true, false, 'uplink', '{"link-downs":"0","l2mtu":"1592"}', '10Gbps', true, 'LC'),
         ($1, 'sfp2', 'ether', false, false, null, '{"link-downs":"0"}', null, false, null),
         ($1, 'bridge', 'bridge', true, false, null, '{}', null, null, null)`, [id]);
  });

  afterAll(async () => {
    await db?.pool.end();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  const poll = async (stats: Record<string, string>[]) => {
    const { DeviceCollector } = require('../DeviceCollector');
    const { encrypt } = require('../../../utils/crypto');
    const collector = new DeviceCollector({ id, name: 'ports-test', ip_address: '192.0.2.1', api_port: 8728, jump_host_id: null, api_username: 'admin', api_password_encrypted: encrypt('x') });
    collector.client = { execute: async (_cmd: string, params: { numbers: string }) => { asked.push(params.numbers); return monitor; } };
    await collector.updateChangedPorts(stats);
    return Object.fromEntries((await db.query<{ name: string }>(
      `SELECT name, running, link_rate, sfp_present, sfp_connector, comment, config_json FROM interfaces WHERE device_id = $1`, [id])).map((r) => [r.name, r]));
  };
  const same = { name: 'sfp1', running: 'true', disabled: 'false', 'link-downs': '0' };
  const bridge = { name: 'bridge', running: 'true', disabled: 'false' };

  it('asks the device nothing when no link changed', async () => {
    await poll([same, { name: 'sfp2', running: 'false', disabled: 'false', 'link-downs': '0' }, bridge]);
    expect(asked).toEqual([]);
  });

  it('stores a link that came up with its speed and module, and only that port is asked', async () => {
    monitor = [{ name: 'sfp2', rate: '1Gbps', 'sfp-module-present': 'true', 'sfp-connector-type': 'LC' }];
    const rows = await poll([same, { name: 'sfp2', running: 'true', disabled: 'false', 'link-downs': '0' }, bridge]);
    expect(asked).toEqual(['sfp2']);
    expect(rows.sfp2).toMatchObject({ running: true, link_rate: '1Gbps', sfp_present: true, sfp_connector: 'LC' });
    expect(rows.sfp1).toMatchObject({ running: true, link_rate: '10Gbps' });
  });

  it('stores a link that came back at another speed, and keeps the rest of the row', async () => {
    monitor = [{ name: 'sfp1', rate: '1Gbps', 'sfp-module-present': 'true', 'sfp-connector-type': 'LC' }];
    const back = { ...same, 'link-downs': '1' };
    const rows = await poll([back]);
    expect(rows.sfp1).toMatchObject({ link_rate: '1Gbps', comment: 'uplink', config_json: { 'link-downs': '1', l2mtu: '1592', running: 'true' } });
    await poll([back]);
    expect(asked).toEqual(['sfp1']);
  });

  it('drops the speed of a link that went down, even when the port itself cannot be read', async () => {
    const rows = await poll([{ ...same, running: 'false', 'link-downs': '1' }]);
    expect(rows.sfp1).toMatchObject({ running: false, link_rate: null, sfp_present: true, sfp_connector: 'LC' });
  });

  it('stores a bridge going down without asking for a speed', async () => {
    const rows = await poll([{ ...bridge, running: 'false' }]);
    expect(rows.bridge).toMatchObject({ running: false });
    expect(asked).toEqual([]);
  });
});
