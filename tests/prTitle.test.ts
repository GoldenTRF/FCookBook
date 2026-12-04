// @vitest-environment node
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

function validateTitle(title?: string) {
    const env = { ...process.env };
    delete env.PR_TITLE;
    if (title !== undefined) env.PR_TITLE = title;
    return spawnSync(process.execPath, ['scripts/validate-pr-title.mjs'], { env, encoding: 'utf8' });
}

describe('Conventional PR title CLI', () => {
    it.each([
        'feat: add recipes', 'fix(auth): preserve approval', 'perf: reduce requests',
        'refactor(ui/theme): simplify tokens', 'test: cover form errors', 'docs: document setup',
        'chore(deps-dev): update tooling', 'ci: verify revision', 'build: package assets',
        'revert: restore behavior', 'feat(auth)!: change contract', 'fix!: remove behavior',
        'chore(master): release 1.0.0', 'feat: Добавить блюдо', `docs: ${'x'.repeat(300)}`
    ])('accepts valid title %s', title => {
        const result = validateTitle(title);
        expect(result.error).toBeUndefined();
        expect(result.status, result.stderr).toBe(0);
    });

    it.each([
        undefined, '', ' ', 'Feat: add recipes', 'feature: add recipes', 'feat:add recipes',
        'feat: ', 'feat:  add recipes', 'feat(): add recipes', 'feat(auth: add recipes',
        'feat(auth)!!: add recipes', 'feat(ui//theme): add recipes', 'feat(-auth): add recipes',
        ' feat: add recipes', 'feat(scope) : add recipes'
    ])('rejects malformed title %s', title => {
        const result = validateTitle(title);
        expect(result.error).toBeUndefined();
        expect(result.status).toBe(1);
        expect(result.stderr).toContain('Invalid PR title');
    });
});


describe('untrusted PR title handling', () => {
    it.each(['\n', '\r', '\t', '\u001b', '\u007f', '\u0085', '\u2028', '\u2029'])(
        'rejects control or line separator %j without logging title data', control => {
            const result = validateTitle(`feat: unsafe${control}::error::untrusted`);
            expect(result.error).toBeUndefined();
            expect(result.status).toBe(1);
            expect(result.stdout + result.stderr).not.toContain('untrusted');
            expect(result.stdout + result.stderr).not.toContain('::error::');
        }
    );

    it('rejects a final newline instead of accepting a partial match', () => {
        expect(validateTitle('feat: subject\n').status).toBe(1);
    });

    it('treats shell substitutions and workflow commands as literal subject text', () => {
        const directory = mkdtempSync(join(tmpdir(), 'pr-title-'));
        try {
            const marker = join(directory, 'executed');
            const title = `docs: $(touch ${marker}) \`touch ${marker}\` ; ::error::literal`;
            const result = validateTitle(title);
            expect(result.error).toBeUndefined();
            expect(result.status, result.stderr).toBe(0);
            expect(existsSync(marker)).toBe(false);
            expect(result.stdout + result.stderr).not.toContain('::error::');
            expect(result.stdout + result.stderr).not.toContain(marker);
        } finally {
            rmSync(directory, { recursive: true, force: true });
        }
    });
});

describe('PR validation script lint coverage', () => {
    it('checks Node ESM scripts for undefined identifiers without rejecting Node globals', () => {
        const lint = (input: string) => spawnSync(process.execPath, [
            'node_modules/eslint/bin/eslint.js', '--stdin', '--stdin-filename', 'scripts/lint-fixture.mjs'
        ], { input, encoding: 'utf8' });
        const invalid = lint('process.exitCode = 1;\ndefinitelyMissing();\n');
        expect(invalid.error).toBeUndefined();
        expect(invalid.status).toBe(1);
        expect(invalid.stdout).toContain('no-undef');
        const valid = lint('console.log(process.env.PR_TITLE);\n');
        expect(valid.status, valid.stdout + valid.stderr).toBe(0);
        expect(valid.stdout + valid.stderr).not.toContain('ignored');
    });
});
