/**
 * Clearing a port's errors takes its marker away, and nothing else.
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

suite("clearing a port's errors", () => {
  /* eslint-disable @typescript-eslint/no-require-imports */
  let db: typeof import('../../config/database');
  let id: number;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mtm-e2e-clearerrors-'));

  beforeAll(async () => {
    const base = new URL(PG!);
    if (!/e2e|test/i.test(base.pathname)) throw new Error('PG_E2E_URL must name a test database');
    const name = 'mtm_e2e_clearerrors';
    const admin = new Client({ connectionString: PG });
    await admin.connect();
    await admin.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
    await admin.query(`CREATE DATABASE ${name}`);
    await admin.end();
    base.pathname = `/${name}`;
    process.env.DATABASE_URL = base.toString();
    process.env.SECRETS_DIR = dir;
    process.env.ENCRYPTION_KEY = 'e2e-clearerrors-key-0123456789abcdef012345';
    delete process.env.ENCRYPTION_KEY_PREVIOUS;
    jest.resetModules();
    require('../../utils/secrets').initSecrets();
    db = require('../../config/database');
    await require('../../db/migrate').runMigrations();
    [{ id }] = await db.query<{ id: number }>(
      `INSERT INTO devices (name, ip_address, api_username, api_password_encrypted) VALUES ('errors-test', '192.0.2.1', 'admin', 'x') RETURNING id`);
  });

  afterAll(async () => {
    await db?.pool.end();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  const add = (port: string, downs: number, ago = '10 minutes') => db.query(
    `INSERT INTO interface_error_events (device_id, interface, at, interval_sec, link_downs) VALUES ($1, $2, NOW() - $3::interval, 30, $4)`,
    [id, port, ago, downs]);

  it('clears the one port, keeps the history, and counts new errors', async () => {
    const { clearPortErrors, portErrorSummaries } = require('../interfaceErrors');
    const marked = async () => ((await portErrorSummaries([id])).get(id) ?? [])
      .map((p: { interface: string; flapping: boolean; hour: { link_downs: number } }) => [p.interface, p.hour.link_downs, p.flapping]);
    await add('sfp1', 4);
    await add('sfp2', 3);
    expect(await marked()).toEqual([['sfp1', 4, true], ['sfp2', 3, true]]);

    await clearPortErrors(id, 'sfp1');
    expect(await marked()).toEqual([['sfp2', 3, true]]);
    const [{ n }] = await db.query<{ n: number }>(`SELECT COUNT(*)::int AS n FROM interface_error_events WHERE interface = 'sfp1'`);
    expect(n).toBe(1);

    await add('sfp1', 1, '0 minutes');
    expect(await marked()).toEqual([['sfp1', 1, false], ['sfp2', 3, true]]);
  });
});
