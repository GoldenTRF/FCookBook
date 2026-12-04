import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createDeleteUserHandler } from '../supabase/functions/admin-delete-user/handler';
import { deferred } from './authFixtures';

const actorId = '10000000-0000-4000-8000-000000000001';
const targetId = '20000000-0000-4000-8000-000000000002';
const verifyUser = vi.fn();
const getProfile = vi.fn();
const deleteUser = vi.fn();

function handler() {
    return createDeleteUserHandler({ verifyUser, getProfile, deleteUser });
}

function request(options: { method?: string; authorization?: string | null; body?: string } = {}) {
    const headers = new Headers({ 'Content-Type': 'application/json' });
    if (options.authorization !== null) {
        headers.set('Authorization', options.authorization ?? 'Bearer verified-access-token');
    }
    return new Request('https://example.test/admin-delete-user', {
        method: options.method ?? 'POST',
        headers,
        body: options.method === 'GET' || options.method === 'OPTIONS'
            ? undefined : options.body ?? JSON.stringify({ userId: targetId })
    });
}

beforeEach(() => {
    vi.resetAllMocks();
    verifyUser.mockResolvedValue({ id: actorId });
    getProfile.mockImplementation(async (id: string) => ({
        id, role: id === actorId ? 'admin' : 'member', status: 'approved'
    }));
    deleteUser.mockResolvedValue(undefined);
});

describe('admin user deletion HTTP boundary', () => {
    it('denies requests without a bearer token before reading or deleting accounts', async () => {
        const response = await handler()(request({ authorization: null }));
        expect(response.status).toBe(401);
        expect(await response.json()).toEqual({ error: 'Authentication required.' });
        expect(verifyUser).not.toHaveBeenCalled();
        expect(getProfile).not.toHaveBeenCalled();
        expect(deleteUser).not.toHaveBeenCalled();
    });

    it.each(['Basic credentials', 'Bearer', 'Bearer token extra'])('denies malformed authorization: %s', async authorization => {
        const response = await handler()(request({ authorization }));
        expect(response.status).toBe(401);
        expect(verifyUser).not.toHaveBeenCalled();
        expect(deleteUser).not.toHaveBeenCalled();
    });

    it('verifies the bearer token and denies an invalid session before profile access', async () => {
        verifyUser.mockResolvedValue(null);
        const response = await handler()(request());
        expect(response.status).toBe(401);
        expect(verifyUser).toHaveBeenCalledWith('verified-access-token');
        expect(getProfile).not.toHaveBeenCalled();
        expect(deleteUser).not.toHaveBeenCalled();
    });

    it.each([
        null,
        { id: actorId, role: 'member', status: 'approved' },
        { id: actorId, role: 'admin', status: 'pending' },
        { id: actorId, role: 'admin', status: 'rejected' },
        { id: actorId, role: 'admin', status: 'blocked' },
        { id: targetId, role: 'admin', status: 'approved' }
    ])('denies a missing, unapproved, non-admin or identity-mismatched actor profile: %j', async profile => {
        getProfile.mockResolvedValue(profile);
        const response = await handler()(request({ body: JSON.stringify({
            userId: targetId, role: 'admin', status: 'approved'
        }) }));
        expect(response.status).toBe(403);
        expect(await response.json()).toEqual({ error: 'Administrator access required.' });
        expect(getProfile).toHaveBeenCalledExactlyOnceWith(actorId);
        expect(deleteUser).not.toHaveBeenCalled();
    });

    it.each(['{', 'null', '[]', '{}', '{"userId":null}', '{"userId":4}', '{"userId":"not-a-uuid"}'])('rejects invalid JSON target input: %s', async body => {
        const response = await handler()(request({ body }));
        expect(response.status).toBe(400);
        expect(await response.json()).toEqual({ error: 'A valid userId is required.' });
        expect(getProfile).toHaveBeenCalledExactlyOnceWith(actorId);
        expect(deleteUser).not.toHaveBeenCalled();
    });

    it('reports a missing target without deleting an Auth identity', async () => {
        getProfile.mockResolvedValueOnce({ id: actorId, role: 'admin', status: 'approved' })
            .mockResolvedValueOnce(null);
        const response = await handler()(request());
        expect(response.status).toBe(404);
        expect(await response.json()).toEqual({ error: 'User not found.' });
        expect(getProfile).toHaveBeenNthCalledWith(2, targetId);
        expect(deleteUser).not.toHaveBeenCalled();
    });

    it.each([
        { id: targetId, role: 'admin', status: 'approved' },
        { id: targetId, role: 'admin', status: 'blocked' },
        { id: targetId, role: 'member', status: 'pending' },
        { id: targetId, role: 'unknown', status: 'approved' },
        { id: targetId, role: 'member', status: 'unknown' },
        { id: actorId, role: 'member', status: 'approved' }
    ])('protects an admin, pending, invalid or identity-mismatched target: %j', async profile => {
        getProfile.mockResolvedValueOnce({ id: actorId, role: 'admin', status: 'approved' })
            .mockResolvedValueOnce(profile);
        const response = await handler()(request());
        expect(response.status).toBe(403);
        expect(await response.json()).toEqual({ error: 'This account cannot be deleted.' });
        expect(deleteUser).not.toHaveBeenCalled();
    });

    it('protects the verified administrator from self-deletion', async () => {
        const response = await handler()(request({ body: JSON.stringify({ userId: actorId }) }));
        expect(response.status).toBe(403);
        expect(getProfile).toHaveBeenCalledExactlyOnceWith(actorId);
        expect(deleteUser).not.toHaveBeenCalled();
    });

    it.each(['approved', 'rejected', 'blocked'])('deletes the Auth identity for an eligible %s member', async status => {
        getProfile.mockResolvedValueOnce({ id: actorId, role: 'admin', status: 'approved' })
            .mockResolvedValueOnce({ id: targetId, role: 'member', status });
        const response = await handler()(request());
        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({ deleted: true });
        expect(deleteUser).toHaveBeenCalledExactlyOnceWith(targetId);
    });

    it('waits for Auth deletion acknowledgement before reporting success', async () => {
        const deletion = deferred<void>();
        deleteUser.mockReturnValue(deletion.promise);
        let settled = false;
        const pendingResponse = handler()(request()).then(response => {
            settled = true;
            return response;
        });
        await vi.waitFor(() => expect(deleteUser).toHaveBeenCalledOnce(), { timeout: 100 });
        expect(settled).toBe(false);
        deletion.resolve(undefined);
        const response = await pendingResponse;
        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({ deleted: true });
    });

    it.each(['verification', 'actor profile', 'target profile', 'deletion'])('returns a safe error when %s fails', async stage => {
        const failure = new Error('private backend detail and credential');
        if (stage === 'verification') verifyUser.mockRejectedValue(failure);
        if (stage === 'actor profile') getProfile.mockRejectedValue(failure);
        if (stage === 'target profile') {
            getProfile.mockResolvedValueOnce({ id: actorId, role: 'admin', status: 'approved' })
                .mockRejectedValueOnce(failure);
        }
        if (stage === 'deletion') deleteUser.mockRejectedValue(failure);
        const response = await handler()(request());
        expect(response.status).toBe(500);
        expect(await response.json()).toEqual({ error: 'User deletion failed.' });
        if (stage !== 'deletion') expect(deleteUser).not.toHaveBeenCalled();
    });

    it('answers browser CORS preflight without requiring authentication', async () => {
        const response = await handler()(request({ method: 'OPTIONS', authorization: null }));
        expect(response.status).toBe(204);
        expect(await response.text()).toBe('');
        expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*');
        expect(response.headers.get('Access-Control-Allow-Methods')).toBe('POST, OPTIONS');
        expect(response.headers.get('Access-Control-Allow-Headers')).toBe('authorization, content-type, apikey, x-client-info');
        expect(verifyUser).not.toHaveBeenCalled();
        expect(deleteUser).not.toHaveBeenCalled();
    });

    it('rejects a non-POST method before touching any accounts', async () => {
        const response = await handler()(request({ method: 'GET' }));
        expect(response.status).toBe(405);
        expect(response.headers.get('Allow')).toBe('POST, OPTIONS');
        expect(verifyUser).not.toHaveBeenCalled();
        expect(deleteUser).not.toHaveBeenCalled();
    });

    it('requires JSON content type for deletion input', async () => {
        const input = request();
        input.headers.set('Content-Type', 'text/plain');
        const response = await handler()(input);
        expect(response.status).toBe(400);
        expect(await response.json()).toEqual({ error: 'JSON content type required.' });
        expect(deleteUser).not.toHaveBeenCalled();
    });

    it.each([true, false])('includes CORS headers on authenticated and denied responses: %s', async authenticated => {
        const response = await handler()(request({ authorization: authenticated ? 'Bearer token' : null }));
        expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*');
        expect(response.headers.get('Content-Type')).toContain('application/json');
    });
});
