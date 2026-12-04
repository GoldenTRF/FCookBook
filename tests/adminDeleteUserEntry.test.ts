import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const sdk = vi.hoisted(() => ({ createClient: vi.fn() }));
vi.mock('@supabase/supabase-js', () => sdk);

const serve = vi.fn();
const env: Record<string, string> = {
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_ANON_KEY: 'test-anon-key',
    SUPABASE_SERVICE_ROLE_KEY: 'test-server-only-key'
};

beforeEach(() => {
    vi.resetModules();
    vi.resetAllMocks();
    vi.stubGlobal('Deno', { env: { get: (key: string) => env[key] }, serve });
});
afterEach(() => vi.unstubAllGlobals());

describe('deletion Edge Function entry', () => {
    it('uses separate caller-scoped profile reads and server-only Auth deletion credentials', async () => {
        const getUser = vi.fn().mockResolvedValue({ data: { user: null }, error: null });
        sdk.createClient.mockReturnValue({ auth: { getUser } });

        await import('../supabase/functions/admin-delete-user/index');
        expect(serve).toHaveBeenCalledTimes(1);
        const handle = serve.mock.calls[0][0] as (request: Request) => Promise<Response>;
        const response = await handle(new Request('https://example.test', {
            method: 'POST', headers: { Authorization: 'Bearer user-jwt' }
        }));

        expect(response.status).toBe(401);
        expect(sdk.createClient).toHaveBeenCalledWith(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
            auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
            global: { headers: { Authorization: 'Bearer user-jwt' } }
        });
        expect(sdk.createClient).toHaveBeenCalledWith(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
            auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
        });
        expect(getUser).toHaveBeenCalledExactlyOnceWith('user-jwt');
        expect(await response.text()).not.toContain('test-server-only-key');
    });

    it('fails closed before serving when server credentials are missing', async () => {
        vi.stubGlobal('Deno', { env: { get: () => undefined }, serve });
        await expect(import('../supabase/functions/admin-delete-user/index')).rejects.toThrow('Missing Supabase server configuration');
        expect(serve).not.toHaveBeenCalled();
        expect(sdk.createClient).not.toHaveBeenCalled();
    });

    it('isolates bearer credentials between requests', async () => {
        sdk.createClient.mockReturnValue({ auth: { getUser: vi.fn().mockResolvedValue({ data: { user: null }, error: null }) } });
        await import('../supabase/functions/admin-delete-user/index');
        const handle = serve.mock.calls[0][0] as (request: Request) => Promise<Response>;
        for (const token of ['first-user', 'second-user']) {
            await handle(new Request('https://example.test', { method: 'POST', headers: { Authorization: `Bearer ${token}` } }));
        }
        const callers = sdk.createClient.mock.calls.filter(call => call[1] === env.SUPABASE_ANON_KEY);
        expect(callers.map(call => call[2].global.headers.Authorization)).toEqual(['Bearer first-user', 'Bearer second-user']);
        expect(callers[0][2]).not.toBe(callers[1][2]);
    });

    it('passes a permitted deletion through the real handler and adapter to the Auth admin API', async () => {
        const actorId = '11111111-1111-4111-8111-111111111111';
        const targetId = '22222222-2222-4222-8222-222222222222';
        const getUser = vi.fn().mockResolvedValue({ data: { user: { id: actorId } }, error: null });
        const maybeSingle = vi.fn()
            .mockResolvedValueOnce({ data: { id: actorId, role: 'admin', status: 'approved' }, error: null })
            .mockResolvedValueOnce({ data: { id: targetId, role: 'member', status: 'approved' }, error: null });
        const from = vi.fn(() => ({ select: () => ({ eq: () => ({ maybeSingle }) }) }));
        const deleteUser = vi.fn().mockResolvedValue({ data: { user: { id: targetId } }, error: null });
        sdk.createClient.mockReturnValueOnce({ auth: { getUser }, from })
            .mockReturnValueOnce({ auth: { admin: { deleteUser } } });
        await import('../supabase/functions/admin-delete-user/index');
        const handle = serve.mock.calls[0][0] as (request: Request) => Promise<Response>;
        const response = await handle(new Request('https://example.test', {
            method: 'POST', headers: { Authorization: 'Bearer admin-jwt', 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId: targetId })
        }));
        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({ deleted: true });
        expect(deleteUser).toHaveBeenCalledExactlyOnceWith(targetId, false);
        expect(from).toHaveBeenCalledTimes(2);
    });

    it('pins the Edge SDK import to the same SDK version exercised by local tests', () => {
        const config = JSON.parse(readFileSync(resolve('supabase/functions/admin-delete-user/deno.json'), 'utf8'));
        const require = createRequire(resolve('package.json'));
        const sdkPackage = require('@supabase/supabase-js/package.json') as { version: string };
        expect(config.imports?.['@supabase/supabase-js']).toBe(`npm:@supabase/supabase-js@${sdkPackage.version}`);
    });
});
