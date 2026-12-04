import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeProfile } from './authFixtures';

const auth = vi.hoisted(() => ({
    signInWithPassword: vi.fn(),
    signUp: vi.fn(),
    signOut: vi.fn(),
    getSession: vi.fn()
}));
const database = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn() }));

vi.mock('../src/lib/supabase', () => ({ supabase: { auth, ...database } }));

import { authService } from '../src/services/auth';

beforeEach(() => vi.resetAllMocks());

describe('existing authentication service contracts', () => {
    it('preserves the authorized user listing contract after removing the debug UI', async () => {
        const users = [makeProfile()];
        const range = vi.fn().mockResolvedValue({ data: users, error: null, count: users.length });
        const query = { order: vi.fn().mockReturnThis(), range };
        const select = vi.fn().mockReturnValue(query);
        database.from.mockReturnValue({ select });
        await expect(authService.getUsers()).resolves.toEqual(users);
        expect(database.from).toHaveBeenCalledWith('profiles');
        expect(select).toHaveBeenCalledWith('*', { count: 'exact' });
        expect(query.order).toHaveBeenCalledWith('created_at', { ascending: false });
        expect(query.order).toHaveBeenCalledWith('id', { ascending: true });
        expect(range).toHaveBeenCalledWith(0, 99);
    });
    it.each(['pending', 'approved', 'rejected', 'blocked'] as const)('preserves the authorized review RPC for %s', async status => {
        database.rpc.mockResolvedValue({ error: null });
        await expect(authService.reviewUser('review-target', status)).resolves.toBeUndefined();
        expect(database.rpc).toHaveBeenCalledWith('review_user', { p_user_id: 'review-target', p_status: status });
    });
    it('propagates backend denial of an unauthorized review', async () => {
        database.rpc.mockResolvedValue({ error: new Error('Permission denied') });
        await expect(authService.reviewUser('review-target', 'approved')).rejects.toThrow('Permission denied');
    });
    it.each([
        ['abc', 'abc@fcookbook.invalid'],
        ['  ABCDEFGHIJKLMNOPQRSTUVWX ', 'abcdefghijklmnopqrstuvwx@fcookbook.invalid']
    ])('accepts boundary usernames and preserves normalization: %s', async (username, email) => {
        auth.signInWithPassword.mockResolvedValue({ data: {}, error: null });
        await authService.signIn({ username, password: 'password' });
        expect(auth.signInWithPassword).toHaveBeenCalledWith({ email, password: 'password' });
    });
    it.each(['ab', 'abcdefghijklmnopqrstuvwxy', 'имя', 'bad-name', ''])('rejects invalid username %s', async username => {
        await expect(authService.signIn({ username, password: 'password' })).rejects.toThrow('Invalid username format');
        expect(auth.signInWithPassword).not.toHaveBeenCalled();
    });
    it('accepts the current eight-character registration password minimum', async () => {
        auth.signUp.mockResolvedValue({ data: { session: null }, error: null });
        await authService.signUp({ username: 'member_1', password: 'password' });
        expect(auth.signUp).toHaveBeenCalledWith({ email: 'member_1@fcookbook.invalid', password: 'password' });
    });
    it('normalizes usernames and delegates password login', async () => {
        const data = { session: null, user: null };
        auth.signInWithPassword.mockResolvedValue({ data, error: null });

        await expect(authService.signIn({
            username: '  Member_1 ', password: 'password123'
        })).resolves.toEqual(data);
        expect(auth.signInWithPassword).toHaveBeenCalledWith({
            email: 'member_1@fcookbook.invalid', password: 'password123'
        });
    });

    it('rejects invalid usernames without contacting Supabase', async () => {
        await expect(authService.signIn({
            username: 'a!', password: 'password123'
        })).rejects.toThrow('Invalid username format');
        expect(auth.signInWithPassword).not.toHaveBeenCalled();
    });

    it('rejects short registration passwords before contacting Supabase', async () => {
        await expect(authService.signUp({
            username: 'member_1', password: 'short'
        })).rejects.toThrow('Password must contain at least 8 characters');
        expect(auth.signUp).not.toHaveBeenCalled();
    });

    it('propagates invalid session errors', async () => {
        auth.getSession.mockResolvedValue({
            data: { session: null }, error: new Error('Invalid refresh token')
        });
        await expect(authService.getSession()).rejects.toThrow('Invalid refresh token');
    });
});
