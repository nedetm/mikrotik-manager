/**
 * When each port was last up, against a real database: what a poll stores must
 * outlast the device's reboots and a port's renaming.
 *
 * Runs when PG_E2E_URL names a test database; skipped otherwise.
 */
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { Client } from 'pg';

const PG = process.env.PG_E2E_URL;
const suite = PG ? describe : describe.skip;
jest.setTimeout(120_000);

suite('when a port was last up', () => {
  /* eslint-disable @typescript-eslint/no-require-imports */
  let db: typeof import('../../config/database');
  let recordPortUse: typeof import('../portUse').recordPortUse;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mtm-e2e-portuse-'));

  beforeAll(async () => {
    const base = new URL(PG!);
    if (!/e2e|test/i.test(base.pathname)) throw new Error('PG_E2E_URL must name a test database');
    const name = 'mtm_e2e_portuse';
    const admin = new Client({ connectionString: PG });
    await admin.connect();
    await admin.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
    await admin.query(`CREATE DATABASE ${name}`);
    await admin.end();
    base.pathname = `/${name}`;
    process.env.DATABASE_URL = base.toString();
    process.env.SECRETS_DIR = dir;
    process.env.ENCRYPTION_KEY = 'e2e-portuse-key-0123456789abcdef012345';
    delete process.env.ENCRYPTION_KEY_PREVIOUS;
    jest.resetModules();
    require('../../utils/secrets').initSecrets();
    db = require('../../config/database');
    await require('../../db/migrate').runMigrations();
    ({ recordPortUse } = require('../portUse'));
  });

  afterAll(async () => {
    jest.restoreAllMocks();
    await db?.pool.end();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('survives a reboot and a rename, and dates a port never seen up', async () => {
    const [d] = await db.query<{ id: number }>(
      `INSERT INTO devices (name, ip_address, api_username, api_password_encrypted)
       VALUES ('sw', '192.0.2.1', 'admin', 'x') RETURNING id`);
    const add = (name: string, factory: string) => db.query(
      `INSERT INTO interfaces (device_id, name, type, default_name) VALUES ($1, $2, 'ether', $3)`, [d.id, name, factory]);
    const row = async (name: string) => (await db.query<{ last_up_at: Date | null; watched_since: Date | null }>(
      'SELECT last_up_at, watched_since FROM interfaces WHERE device_id = $1 AND name = $2', [d.id, name]))[0];
    const port = (name: string, defaultName: string, upAt: Date | null) => ({ name, defaultName, upAt });
    const boot = new Date('2026-06-01T00:00:00Z');
    const up = new Date('2026-06-20T10:00:00Z');

    await add('ether1', 'ether1');
    await add('ether2', 'ether2');
    await recordPortUse(d.id, [port('ether1', 'ether1', up), port('ether2', 'ether2', null)], boot);
    expect((await row('ether1')).last_up_at).toEqual(up);
    expect(await row('ether2')).toEqual({ last_up_at: null, watched_since: boot });

    // Rebooted: RouterOS has forgotten both, and the boot is later.
    const reboot = new Date('2026-07-01T00:00:00Z');
    await add('printer', 'ether1');
    await recordPortUse(d.id, [port('printer', 'ether1', null), port('ether2', 'ether2', null)], reboot);
    expect((await row('printer')).last_up_at).toEqual(up);
    expect((await row('ether2')).watched_since).toEqual(boot);

    // An earlier reading never takes the place of a later one.
    await recordPortUse(d.id, [port('printer', 'ether1', boot)], reboot);
    expect((await row('printer')).last_up_at).toEqual(up);
  });
});
