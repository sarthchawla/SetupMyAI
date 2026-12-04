import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs-extra';
import path from 'path';
import os from 'os';
import { installPackage } from './installer.js';

describe('installPackage', () => {
  let tmpDir;
  let originalHome;

  before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'setupmyai-test-'));
    originalHome = process.env.HOME;
    process.env.HOME = path.join(tmpDir, 'home');
    await fs.ensureDir(process.env.HOME);
  });

  after(async () => {
    if (originalHome === undefined) {
      delete process.env.HOME;
    } else {
      process.env.HOME = originalHome;
    }
    await fs.remove(tmpDir);
  });

  it('throws error for nonexistent package', async () => {
    await assert.rejects(
      () => installPackage('this-package-does-not-exist-xyz', tmpDir),
      (err) => {
        assert.ok(err instanceof Error);
        assert.ok(err.message.includes('not found'));
        return true;
      }
    );
  });

  // ── tool filtering ──────────────────────────────────────────────────────

  it('installs rules to .claude/rules/ when tool=claude', async () => {
    const targetDir = path.join(tmpDir, 'claude-only');
    await fs.ensureDir(targetDir);

    await installPackage('kotlin-backend', targetDir, { tool: 'claude' });

    const claudeRules = path.join(targetDir, '.claude', 'rules');
    assert.ok(await fs.pathExists(path.join(claudeRules, 'kotlin-backend.md')));
    assert.ok(await fs.pathExists(path.join(claudeRules, 'kotlin-backend.mdc')));
  });

  it('installs rules to .cursor/rules/ when tool=cursor', async () => {
    const targetDir = path.join(tmpDir, 'cursor-only');
    await fs.ensureDir(targetDir);

    await installPackage('kotlin-backend', targetDir, { tool: 'cursor' });

    const cursorRules = path.join(targetDir, '.cursor', 'rules');
    assert.ok(await fs.pathExists(path.join(cursorRules, 'kotlin-backend.mdc')));
  });

  it('installs to both .claude/ and .cursor/ when tool=all', async () => {
    const targetDir = path.join(tmpDir, 'all-tools');
    await fs.ensureDir(targetDir);

    await installPackage('kotlin-backend', targetDir, { tool: 'all' });

    assert.ok(await fs.pathExists(path.join(targetDir, '.claude', 'rules', 'kotlin-backend.md')));
    assert.ok(await fs.pathExists(path.join(targetDir, '.cursor', 'rules', 'kotlin-backend.mdc')));
  });

  it('auto-converts .md rules to .mdc for Cursor', async () => {
    const targetDir = path.join(tmpDir, 'md-to-mdc');
    await fs.ensureDir(targetDir);

    await installPackage('bdd-testing', targetDir, { tool: 'cursor' });

    const mdcPath = path.join(targetDir, '.cursor', 'rules', 'feature-test-bdd.mdc');
    assert.ok(await fs.pathExists(mdcPath));

    const content = await fs.readFile(mdcPath, 'utf-8');
    assert.ok(content.startsWith('---\n'));
    assert.ok(content.includes('alwaysApply:'));
  });

  it('does NOT install to .cursor/ dirs when tool=claude', async () => {
    const targetDir = path.join(tmpDir, 'no-cursor');
    await fs.ensureDir(targetDir);

    await installPackage('kotlin-backend', targetDir, { tool: 'claude' });

    assert.ok(!(await fs.pathExists(path.join(targetDir, '.cursor'))));
  });

  it('does NOT install to .claude/ dirs when tool=cursor', async () => {
    const targetDir = path.join(tmpDir, 'no-claude');
    await fs.ensureDir(targetDir);

    await installPackage('kotlin-backend', targetDir, { tool: 'cursor' });

    assert.ok(!(await fs.pathExists(path.join(targetDir, '.claude'))));
  });

  it('does not install Claude-only scripts when Claude is not selected', async () => {
    const targetDir = path.join(tmpDir, 'codex-no-claude-scripts');
    await fs.ensureDir(targetDir);

    await installPackage('universal', targetDir, {
      tool: 'codex',
      level: 'project',
    });

    assert.ok(!(await fs.pathExists(path.join(targetDir, '.claude', 'scripts'))));
    assert.ok(!(await fs.pathExists(path.join(os.homedir(), '.claude', 'scripts'))));
  });

  it('installs plugin primitives only for Codex', async () => {
    const packagesRoot = path.join(tmpDir, 'fixture-packages');
    const pluginSource = path.join(
      packagesRoot,
      'plugin-fixture',
      'plugins',
      'example',
      'plugin.json'
    );
    await fs.ensureDir(path.dirname(pluginSource));
    await fs.writeJson(pluginSource, { name: 'example' });

    const codexTarget = path.join(tmpDir, 'plugin-codex');
    const cursorTarget = path.join(tmpDir, 'plugin-cursor');
    const codexCount = await installPackage('plugin-fixture', codexTarget, {
      tool: 'codex',
      level: 'project',
      packagesRoot,
    });
    const cursorCount = await installPackage('plugin-fixture', cursorTarget, {
      tool: 'cursor',
      level: 'project',
      packagesRoot,
    });

    assert.equal(codexCount, 1);
    assert.equal(cursorCount, 0);
    assert.ok(
      await fs.pathExists(
        path.join(codexTarget, '.codex', 'plugins', 'example', 'plugin.json')
      )
    );
    assert.ok(!(await fs.pathExists(path.join(cursorTarget, '.cursor', 'plugins'))));
  });

  // ── new tools: codex, opencode, gemini ──────────────────────────────────

  it('installs rules to .codex/rules/ when tool=codex', async () => {
    const targetDir = path.join(tmpDir, 'codex-only');
    await fs.ensureDir(targetDir);

    await installPackage('kotlin-backend', targetDir, { tool: 'codex' });

    const codexRules = path.join(targetDir, '.codex', 'rules');
    assert.ok(await fs.pathExists(path.join(codexRules, 'kotlin-backend.md')));
    assert.ok(!(await fs.pathExists(path.join(targetDir, '.claude'))));
    assert.ok(!(await fs.pathExists(path.join(targetDir, '.cursor'))));
  });

  it('installs rules to .opencode/rules/ when tool=opencode', async () => {
    const targetDir = path.join(tmpDir, 'opencode-only');
    await fs.ensureDir(targetDir);

    await installPackage('kotlin-backend', targetDir, { tool: 'opencode' });

    const opencodeRules = path.join(targetDir, '.opencode', 'rules');
    assert.ok(await fs.pathExists(path.join(opencodeRules, 'kotlin-backend.md')));
    assert.ok(!(await fs.pathExists(path.join(targetDir, '.claude'))));
    assert.ok(!(await fs.pathExists(path.join(targetDir, '.cursor'))));
  });

  it('installs rules to .gemini/rules/ when tool=gemini', async () => {
    const targetDir = path.join(tmpDir, 'gemini-only');
    await fs.ensureDir(targetDir);

    await installPackage('kotlin-backend', targetDir, { tool: 'gemini' });

    const geminiRules = path.join(targetDir, '.gemini', 'rules');
    assert.ok(await fs.pathExists(path.join(geminiRules, 'kotlin-backend.md')));
    assert.ok(!(await fs.pathExists(path.join(targetDir, '.claude'))));
    assert.ok(!(await fs.pathExists(path.join(targetDir, '.cursor'))));
  });

  // ── multi-tool selection ────────────────────────────────────────────────

  it('installs to multiple selected tools via array', async () => {
    const targetDir = path.join(tmpDir, 'multi-tool-array');
    await fs.ensureDir(targetDir);

    await installPackage('kotlin-backend', targetDir, { tool: ['claude', 'codex', 'gemini'] });

    assert.ok(await fs.pathExists(path.join(targetDir, '.claude', 'rules', 'kotlin-backend.md')));
    assert.ok(await fs.pathExists(path.join(targetDir, '.codex', 'rules', 'kotlin-backend.md')));
    assert.ok(await fs.pathExists(path.join(targetDir, '.gemini', 'rules', 'kotlin-backend.md')));
    assert.ok(!(await fs.pathExists(path.join(targetDir, '.cursor'))));
    assert.ok(!(await fs.pathExists(path.join(targetDir, '.opencode'))));
  });

  it('installs to multiple selected tools via comma-separated string', async () => {
    const targetDir = path.join(tmpDir, 'multi-tool-string');
    await fs.ensureDir(targetDir);

    await installPackage('kotlin-backend', targetDir, { tool: 'claude,opencode' });

    assert.ok(await fs.pathExists(path.join(targetDir, '.claude', 'rules', 'kotlin-backend.md')));
    assert.ok(await fs.pathExists(path.join(targetDir, '.opencode', 'rules', 'kotlin-backend.md')));
    assert.ok(!(await fs.pathExists(path.join(targetDir, '.cursor'))));
    assert.ok(!(await fs.pathExists(path.join(targetDir, '.codex'))));
  });

  it('only cursor gets .mdc conversion in multi-tool install', async () => {
    const targetDir = path.join(tmpDir, 'mdc-only-cursor');
    await fs.ensureDir(targetDir);

    await installPackage('kotlin-backend', targetDir, { tool: ['cursor', 'codex'] });

    assert.ok(await fs.pathExists(path.join(targetDir, '.cursor', 'rules', 'kotlin-backend.mdc')));
    assert.ok(await fs.pathExists(path.join(targetDir, '.codex', 'rules', 'kotlin-backend.md')));
  });

  it('installs complete skill directories recursively', async () => {
    const targetDir = path.join(tmpDir, 'nested-skills');
    await fs.ensureDir(targetDir);

    await installPackage('react-frontend', targetDir, { tool: 'codex' });

    const skillDir = path.join(
      targetDir,
      '.agents',
      'skills',
      'vercel-react-best-practices'
    );
    assert.ok(await fs.pathExists(path.join(skillDir, 'SKILL.md')));
    assert.ok(
      await fs.pathExists(path.join(skillDir, 'rules', 'async-parallel.md'))
    );
  });

  it('installs nested scripts and references inside a skill', async () => {
    const targetDir = path.join(tmpDir, 'skill-support-files');
    const homeDir = path.join(tmpDir, 'skill-support-home');
    await fs.ensureDir(targetDir);

    await installPackage('universal', targetDir, {
      tool: 'codex',
      homeDir,
    });

    const skillDir = path.join(
      targetDir,
      '.agents',
      'skills',
      'migrate-to-codex'
    );
    assert.ok(await fs.pathExists(path.join(skillDir, 'SKILL.md')));
    assert.ok(
      await fs.pathExists(
        path.join(skillDir, 'scripts', 'migrate-to-codex.py')
      )
    );
    assert.ok(
      await fs.pathExists(path.join(skillDir, 'references', 'differences.md'))
    );
  });

  it('uses the native Codex skill root for both package spellings at each install level', async () => {
    const packagesRoot = path.join(tmpDir, 'codex-layout-packages');
    const targetDir = path.join(tmpDir, 'codex-layout-project');
    const sources = [
      ['skills', 'plain/SKILL.md', '.agents/skills'],
      ['{skills}', 'braced/SKILL.md', '.agents/skills'],
      ['rules', 'example.md', '.codex/rules'],
      ['plugins', 'example/plugin.json', '.codex/plugins'],
    ];
    for (const [sourceDir, file] of sources) {
      await fs.outputFile(path.join(packagesRoot, 'codex-layout', sourceDir, file), sourceDir);
    }

    for (const [level, root] of [['project', targetDir], ['user', os.homedir()]]) {
      await installPackage('codex-layout', targetDir, { tool: 'codex', level, packagesRoot });

      for (const [sourceDir, file, destinationDir] of sources) {
        assert.equal(await fs.readFile(path.join(root, destinationDir, file), 'utf-8'), sourceDir);
      }
      assert.equal(await fs.pathExists(path.join(root, '.codex', 'skills')), false);
    }
  });

  // ── user-level installation ─────────────────────────────────────────────

  it('installs to user home directory when level=user', async () => {
    const targetDir = path.join(tmpDir, 'user-level');
    const homeDir = path.join(tmpDir, 'user-level-home');
    await fs.ensureDir(targetDir);

    await installPackage('kotlin-backend', targetDir, {
      tool: 'claude',
      level: 'user',
      homeDir,
    });

    const installedPath = path.join(
      homeDir,
      '.claude',
      'rules',
      'kotlin-backend.md'
    );
    assert.ok(await fs.pathExists(installedPath));
  });

  it('does NOT install to project dir when level=user', async () => {
    const targetDir = path.join(tmpDir, 'user-no-project');
    const homeDir = path.join(tmpDir, 'user-no-project-home');
    await fs.ensureDir(targetDir);

    await installPackage('kotlin-backend', targetDir, {
      tool: 'codex',
      level: 'user',
      homeDir,
    });

    assert.ok(!(await fs.pathExists(path.join(targetDir, '.codex'))));

    const userPath = path.join(
      homeDir,
      '.codex',
      'rules',
      'kotlin-backend.md'
    );
    assert.ok(await fs.pathExists(userPath));
  });

  it('installs to user home for multiple tools when level=user', async () => {
    const targetDir = path.join(tmpDir, 'user-multi');
    const homeDir = path.join(tmpDir, 'user-multi-home');
    await fs.ensureDir(targetDir);

    await installPackage('kotlin-backend', targetDir, {
      tool: ['opencode', 'gemini'],
      level: 'user',
      homeDir,
    });

    const opencodePath = path.join(
      homeDir,
      '.opencode',
      'rules',
      'kotlin-backend.md'
    );
    const geminiPath = path.join(
      homeDir,
      '.gemini',
      'rules',
      'kotlin-backend.md'
    );
    assert.ok(await fs.pathExists(opencodePath));
    assert.ok(await fs.pathExists(geminiPath));
  });

  // ── file count ──────────────────────────────────────────────────────────

  it('returns correct file count for single tool', async () => {
    const targetDir = path.join(tmpDir, 'count-single');
    await fs.ensureDir(targetDir);

    const count = await installPackage('kotlin-backend', targetDir, { tool: 'claude' });

    assert.equal(count, 2);
  });

  it('returns higher count for multiple tools', async () => {
    const targetDir = path.join(tmpDir, 'count-multi');
    await fs.ensureDir(targetDir);

    const countSingle = await installPackage('kotlin-backend', path.join(tmpDir, 'count-s'), { tool: 'claude' });
    await fs.ensureDir(path.join(tmpDir, 'count-s'));

    const countTriple = await installPackage('kotlin-backend', targetDir, { tool: ['claude', 'codex', 'gemini'] });

    assert.equal(countTriple, countSingle * 3);
  });

  // ── default behavior ────────────────────────────────────────────────────

  it('defaults to project level when no level specified', async () => {
    const targetDir = path.join(tmpDir, 'default-level');
    await fs.ensureDir(targetDir);

    await installPackage('kotlin-backend', targetDir, { tool: 'codex' });

    assert.ok(await fs.pathExists(path.join(targetDir, '.codex', 'rules', 'kotlin-backend.md')));
  });

  it('defaults to all tools when no tool specified', async () => {
    const targetDir = path.join(tmpDir, 'default-tool');
    await fs.ensureDir(targetDir);

    await installPackage('kotlin-backend', targetDir);

    assert.ok(await fs.pathExists(path.join(targetDir, '.claude', 'rules')));
    assert.ok(await fs.pathExists(path.join(targetDir, '.cursor', 'rules')));
    assert.ok(await fs.pathExists(path.join(targetDir, '.codex', 'rules')));
    assert.ok(await fs.pathExists(path.join(targetDir, '.opencode', 'rules')));
    assert.ok(await fs.pathExists(path.join(targetDir, '.gemini', 'rules')));
  });
});
