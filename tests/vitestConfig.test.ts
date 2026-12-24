// @vitest-environment node
import { describe, expect, it } from 'vitest';
import config from '../vitest.config';

// Tests that spawn processes (ciWorkflows, prTitle) take about 1.4 s alone and more than 5 s under full-suite load
// (issue #161, F3). One suite-wide timeout replaces per-test raises, which kept moving the flake to the next test.
describe('vitest configuration', () => {
    it('gives every test a suite-wide timeout of at least 20 s', () => {
        expect(config.test?.testTimeout).toBeGreaterThanOrEqual(20_000);
    });
});
