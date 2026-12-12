import { execFileSync } from 'child_process';
import { join } from 'path';
import { tmpdir } from 'os';

/**
 * main.ts requires JWT_SECRET before the Nest application is created, so a
 * missing secret must prevent the server from starting entirely. This test
 * spawns the real bootstrap entry point in a fresh process without
 * JWT_SECRET and asserts it refuses to start.
 *
 * (We cannot import main.ts directly here: its module-level bootstrap() call
 * would start the server inside this test process.)
 */
describe('main bootstrap fail-fast (JWT_SECRET)', () => {
  it('refuses to start when JWT_SECRET is missing', () => {
    const env = { ...process.env };
    delete env.JWT_SECRET;

    let startedOk = false;
    let output = '';
    try {
      execFileSync(process.execPath, [
        require.resolve('ts-node/dist/bin.js'),
        '--transpile-only',
        '--project',
        join(__dirname, '..', 'tsconfig.json'),
        join(__dirname, 'main.ts'),
      ], {
        // Spawn from a directory that has no .env: dotenv (loaded by
        // ConfigModule when AppModule is imported, before requireEnv runs)
        // must not be able to restore JWT_SECRET from backend/.env.
        cwd: tmpdir(),
        env,
        timeout: 25000,
        maxBuffer: 50 * 1024 * 1024,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      startedOk = true;
    } catch (err: any) {
      output = Buffer.concat([
        Buffer.from(err.stdout ?? ''),
        Buffer.from(err.stderr ?? ''),
      ]).toString();
    }

    expect(startedOk).toBe(false);
    expect(output).toContain('JWT_SECRET');
  });
});