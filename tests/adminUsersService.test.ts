import { beforeEach, describe, expect, it, vi } from 'vitest';

const functions = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock('../src/lib/supabase', () => ({ supabase: { functions } }));

import { adminUsersService } from '../src/services/admin-users';

beforeEach(() => vi.resetAllMocks());

describe('administrative account deletion service', () => {
    it('requests hard account deletion through the server function', async () => {
        functions.invoke.mockResolvedValue({ data: { deleted: true }, error: null });

        await expect(adminUsersService.deleteUser('2bd83cf8-4706-4b37-83be-1b55d49e13a2')).resolves.toBeUndefined();

        expect(functions.invoke).toHaveBeenCalledExactlyOnceWith('admin-delete-user', {
            body: { userId: '2bd83cf8-4706-4b37-83be-1b55d49e13a2' }
        });
    });

    it('propagates server denial instead of reporting deletion success', async () => {
        const error = new Error('Forbidden');
        functions.invoke.mockResolvedValue({ data: null, error });
        await expect(adminUsersService.deleteUser('target')).rejects.toBe(error);
    });

    it.each([null, {}, { deleted: false }])('rejects an unconfirmed deletion response: %j', async data => {
        functions.invoke.mockResolvedValue({ data, error: null });
        await expect(adminUsersService.deleteUser('target')).rejects.toThrow('Account deletion was not confirmed');
    });
});
