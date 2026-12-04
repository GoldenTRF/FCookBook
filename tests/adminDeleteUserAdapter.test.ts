import type { SupabaseClient } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createDeleteUserDependencies } from '../supabase/functions/admin-delete-user/backend';

const getUser = vi.fn();
const from = vi.fn();
const deleteUser = vi.fn();
const userClient = { auth: { getUser }, from } as unknown as SupabaseClient;
const adminClient = { auth: { admin: { deleteUser } } } as unknown as SupabaseClient;

beforeEach(() => vi.resetAllMocks());

describe('deletion SDK boundaries', () => {
    it('verifies the supplied token with Auth instead of decoding client claims', async () => {
        getUser.mockResolvedValue({ data: { user: { id: 'verified-admin' } }, error: null });
        const dependencies = createDeleteUserDependencies(userClient, adminClient);
        await expect(dependencies.verifyUser('user-jwt')).resolves.toEqual({ id: 'verified-admin' });
        expect(getUser).toHaveBeenCalledExactlyOnceWith('user-jwt');
    });

    it('rejects an Auth response carrying an error even if user data is present', async () => {
        getUser.mockResolvedValue({ data: { user: { id: 'untrusted' } }, error: new Error('Denied') });
        await expect(createDeleteUserDependencies(userClient, adminClient).verifyUser('bad')).resolves.toBeNull();
    });

    it('reads profile authorization through the caller RLS client, not the privileged client', async () => {
        const profile = { id: 'target', role: 'member', status: 'approved' };
        const maybeSingle = vi.fn().mockResolvedValue({ data: profile, error: null });
        const eq = vi.fn().mockReturnValue({ maybeSingle });
        const select = vi.fn().mockReturnValue({ eq });
        from.mockReturnValue({ select });
        await expect(createDeleteUserDependencies(userClient, adminClient).getProfile('target')).resolves.toEqual(profile);
        expect(from).toHaveBeenCalledExactlyOnceWith('profiles');
        expect(select).toHaveBeenCalledExactlyOnceWith('id, role, status');
        expect(eq).toHaveBeenCalledExactlyOnceWith('id', 'target');
        expect(maybeSingle).toHaveBeenCalledTimes(1);
    });

    it('hard deletes the Auth identity without separately deleting its profile', async () => {
        deleteUser.mockResolvedValue({ data: { user: { id: 'target' } }, error: null });
        await expect(createDeleteUserDependencies(userClient, adminClient).deleteUser('target')).resolves.toBeUndefined();
        expect(deleteUser).toHaveBeenCalledExactlyOnceWith('target', false);
        expect(from).not.toHaveBeenCalled();
    });

    it('propagates a failed Auth deletion instead of confirming success', async () => {
        const error = new Error('Delete failed');
        deleteUser.mockResolvedValue({ data: { user: null }, error });
        await expect(createDeleteUserDependencies(userClient, adminClient).deleteUser('target')).rejects.toBe(error);
    });

    it('propagates a failed profile read instead of accepting returned data', async () => {
        const error = new Error('RLS failure');
        const maybeSingle = vi.fn().mockResolvedValue({ data: { id: 'untrusted' }, error });
        from.mockReturnValue({ select: () => ({ eq: () => ({ maybeSingle }) }) });
        await expect(createDeleteUserDependencies(userClient, adminClient).getProfile('target')).rejects.toBe(error);
    });
});
