import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeProfile } from './authFixtures';

const database = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock('../src/lib/supabase', () => ({ supabase: database }));
import { authService } from '../src/services/auth';

beforeEach(() => vi.resetAllMocks());

describe('complete administrator profile listing', () => {
    it('continues after a server-limited page instead of silently hiding remaining users', async () => {
        const first = makeProfile({ id: 'first' });
        const second = makeProfile({ id: 'second' });
        const firstPage = { data: [first], error: null, count: 2 };
        const range = vi.fn().mockResolvedValueOnce(firstPage)
            .mockResolvedValueOnce({ data: [second], error: null, count: 2 });
        const query = {
            order: vi.fn().mockReturnThis(), range,
            then: (resolve: (value: typeof firstPage) => unknown) => Promise.resolve(firstPage).then(resolve)
        };
        const select = vi.fn().mockReturnValue(query);
        database.from.mockReturnValue({ select });

        await expect(authService.getUsers()).resolves.toEqual([first, second]);
        expect(range).toHaveBeenNthCalledWith(1, 0, 99);
        expect(range).toHaveBeenNthCalledWith(2, 1, 100);
        expect(select).toHaveBeenCalledWith('*', { count: 'exact' });
        expect(query.order).toHaveBeenCalledWith('created_at', { ascending: false });
        expect(query.order).toHaveBeenCalledWith('id', { ascending: true });
    });

    it.each([
        { data: [], error: null, count: 2 },
        { data: [makeProfile()], error: null, count: null }
    ])('refuses an incomplete response instead of presenting it as the full directory: %j', async page => {
        const range = vi.fn().mockResolvedValue(page);
        const query = {
            order: vi.fn().mockReturnThis(), range,
            then: (resolve: (value: typeof page) => unknown) => Promise.resolve(page).then(resolve)
        };
        database.from.mockReturnValue({ select: () => query });
        await expect(authService.getUsers()).rejects.toThrow('User listing could not be completed');
    });

    it('returns an empty directory when the backend confirms there are no profiles', async () => {
        const range = vi.fn().mockResolvedValue({ data: [], error: null, count: 0 });
        const query = { order: vi.fn().mockReturnThis(), range };
        database.from.mockReturnValue({ select: () => query });
        await expect(authService.getUsers()).resolves.toEqual([]);
        expect(range).toHaveBeenCalledTimes(1);
    });

    it('rejects the whole directory if a later page fails rather than exposing a partial result', async () => {
        const error = new Error('Page read denied');
        const range = vi.fn().mockResolvedValueOnce({ data: [makeProfile()], error: null, count: 2 })
            .mockResolvedValueOnce({ data: null, error, count: null });
        const query = { order: vi.fn().mockReturnThis(), range };
        database.from.mockReturnValue({ select: () => query });
        await expect(authService.getUsers()).rejects.toBe(error);
        expect(range).toHaveBeenCalledTimes(2);
    });
});
