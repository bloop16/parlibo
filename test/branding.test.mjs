import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

test('Bestehende App-Namen werden einmalig und ohne Datenverlust übernommen', () => {
  for (const [oldName, expected] of [['Sprachhelfer', 'Parlibo'], ['Mein Helfer', 'Mein Helfer']]) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'parlibo-brand-'));
    const env = { ...process.env, DATA_DIR: dir, MASTER_KEY: 'test-only-master-key', OLD_NAME: oldName };
    const run = script => {
      const p = spawnSync(process.execPath, ['--input-type=module', '-e', script], { env, encoding: 'utf8' });
      assert.equal(p.status, 0, p.stderr);
      return p.stdout.trim();
    };
    try {
      run("import { cfg, saveCfg } from './lib/store.js'; delete cfg.brandingVersion; cfg.appName = process.env.OLD_NAME; cfg.userName = 'Testperson'; saveCfg();");
      const inspect = "import { cfg } from './lib/store.js'; console.log(JSON.stringify({name: cfg.appName, user: cfg.userName, version: cfg.brandingVersion}));";
      assert.deepEqual(JSON.parse(run(inspect)), { name: expected, user: 'Testperson', version: 1 });
      assert.deepEqual(JSON.parse(run(inspect)), { name: expected, user: 'Testperson', version: 1 });
      run("import { cfg, saveCfg } from './lib/store.js'; cfg.appName = 'Sprachhelfer'; saveCfg();");
      assert.equal(JSON.parse(run(inspect)).name, 'Sprachhelfer');
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  }
});
