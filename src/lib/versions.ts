// Plain X.Y.Z only: no prefix, pre-release, build metadata, leading zeros or whitespace.
// JavaScript `$` without the `m` flag matches only at the end of input, so a trailing newline is rejected.
const PLAIN_SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

export function parseVersion(version: string): [number, number, number] | null {
    const match = PLAIN_SEMVER.exec(version);
    return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null;
}

/** Negative, zero or positive like a sort comparator; compares numerically component by component. */
function compareParsedVersions(left: readonly number[], right: readonly number[]): number {
    for (let index = 0; index < left.length; index += 1) {
        if (left[index] !== right[index]) return left[index] - right[index];
    }
    return 0;
}

/** True only when both versions are plain X.Y.Z and `candidate` is strictly newer than `baseline`. */
export function isNewerVersion(candidate: string, baseline: string): boolean {
    const next = parseVersion(candidate);
    const current = parseVersion(baseline);
    return next !== null && current !== null && compareParsedVersions(next, current) > 0;
}
