import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sdk = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('../src/lib/supabase', () => ({ supabase: sdk }));
import { acknowledgeVersion, fetchDeployedVersion, getAcknowledgedVersion } from '../src/services/update-notifications';

const fetchMock = vi.fn<typeof fetch>();
beforeEach(() => {
    vi.resetAllMocks();
    vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const privateDetail = 'permission denied for function get_update_acknowledgement';

describe('getAcknowledgedVersion (#19)', () => {
    it.each([null, '0.0.0', '0.3.0', '0.2.10', '12.34.56'])('returns the current account acknowledgement %j', async (version) => {
        sdk.rpc.mockResolvedValueOnce({ data: version, error: null });
        await expect(getAcknowledgedVersion()).resolves.toBe(version);
        expect(sdk.rpc).toHaveBeenCalledExactlyOnceWith('get_update_acknowledgement');
    });

    it('throws a safe error that hides the backend message when the RPC fails', async () => {
        sdk.rpc.mockResolvedValueOnce({ data: null, error: { code: '42501', message: privateDetail } });
        const failure = getAcknowledgedVersion();
        await expect(failure).rejects.toBeInstanceOf(Error);
        await expect(failure).rejects.not.toThrow(privateDetail);
    });

    it('throws when the transport rejects', async () => {
        sdk.rpc.mockRejectedValueOnce(new Error('offline'));
        await expect(getAcknowledgedVersion()).rejects.toThrow();
    });

    it.each([undefined, false, 42, [], {}, '', '0.3', 'v0.3.0', '0.3.0-beta'])('rejects an invalid read result %j', async (data) => {
        sdk.rpc.mockResolvedValueOnce({ data, error: null });
        await expect(getAcknowledgedVersion()).rejects.toThrow();
    });
});

describe('acknowledgeVersion (#19)', () => {
    it.each(['0.4.0', '1.0.0'])('sends only the version and returns the stored maximum %s', async (stored) => {
        sdk.rpc.mockResolvedValueOnce({ data: stored, error: null });
        await expect(acknowledgeVersion('0.4.0')).resolves.toBe(stored);
        expect(sdk.rpc).toHaveBeenCalledExactlyOnceWith('acknowledge_update', { p_version: '0.4.0' });
    });

    it('throws a safe error that hides the backend message when the RPC fails', async () => {
        sdk.rpc.mockResolvedValueOnce({ data: null, error: { code: '42501', message: privateDetail } });
        const failure = acknowledgeVersion('0.4.0');
        await expect(failure).rejects.toBeInstanceOf(Error);
        await expect(failure).rejects.not.toThrow(privateDetail);
    });

    it('throws when the transport rejects rather than fabricating confirmation', async () => {
        sdk.rpc.mockRejectedValueOnce(new Error('offline'));
        await expect(acknowledgeVersion('0.4.0')).rejects.toThrow();
    });

    it.each([null, undefined, false, 42, [], {}, '', '0.4', '0.4.0-beta', '0.3.9'])('rejects an unconfirmed or lower stored result %j', async (data) => {
        sdk.rpc.mockResolvedValueOnce({ data, error: null });
        await expect(acknowledgeVersion('0.4.0')).rejects.toThrow();
    });

    it.each(['', '0.4', 'v0.4.0', '0.4.0-beta', '0.4.0+build', '-1.2.3', '01.2.3', '1.2.3.4', ' 1.2.3 ', '1.2.3\n'])(
        'rejects unsupported input %j before calling the backend', async (version) => {
            await expect(acknowledgeVersion(version)).rejects.toThrow();
            expect(sdk.rpc).not.toHaveBeenCalled();
        });
});

function jsonResponse(body: unknown, init: ResponseInit = {}) {
    return new Response(typeof body === 'string' ? body : JSON.stringify(body), {
        status: 200, headers: { 'Content-Type': 'application/json' }, ...init
    });
}

describe('fetchDeployedVersion (#19)', () => {
    it('reads the deployed version without the HTTP cache and forwards the abort signal', async () => {
        const controller = new AbortController();
        fetchMock.mockResolvedValueOnce(jsonResponse({ version: '0.4.0', commit: 'a'.repeat(40), builtAt: '2026-12-09T00:00:00Z' }));
        await expect(fetchDeployedVersion(controller.signal)).resolves.toBe('0.4.0');
        expect(fetchMock).toHaveBeenCalledExactlyOnceWith('/version.json', { cache: 'no-store', signal: controller.signal });
    });

    it('works without an abort signal', async () => {
        fetchMock.mockResolvedValueOnce(jsonResponse({ version: '0.3.0' }));
        await expect(fetchDeployedVersion()).resolves.toBe('0.3.0');
    });

    it.each([404, 500])('returns null for a non-OK response %i', async (status) => {
        fetchMock.mockResolvedValueOnce(jsonResponse({ version: '0.4.0' }, { status }));
        await expect(fetchDeployedVersion()).resolves.toBeNull();
    });

    it('returns null for an HTML fallback page (local development has no version file)', async () => {
        fetchMock.mockResolvedValueOnce(new Response('<!doctype html><html></html>', { status: 200, headers: { 'Content-Type': 'text/html' } }));
        await expect(fetchDeployedVersion()).resolves.toBeNull();
    });

    it.each([null, [], 'text', {}, { version: 42 }, { version: '' }, { version: 'v0.4.0' }, { version: '0.4.0-beta' }, { version: '0.4' }])(
        'returns null for an invalid body %j', async (body) => {
            fetchMock.mockResolvedValueOnce(jsonResponse(body));
            await expect(fetchDeployedVersion()).resolves.toBeNull();
        });

    it('returns null on a network error', async () => {
        fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
        await expect(fetchDeployedVersion()).resolves.toBeNull();
    });

    it('returns null when the request is aborted', async () => {
        fetchMock.mockRejectedValueOnce(new DOMException('Aborted', 'AbortError'));
        await expect(fetchDeployedVersion(new AbortController().signal)).resolves.toBeNull();
    });
});
