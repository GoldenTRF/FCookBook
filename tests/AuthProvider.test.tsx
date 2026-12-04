import { act, renderHook, waitFor } from '@testing-library/react';
import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../src/contexts/AuthProvider';
import { useAuth } from '../src/hooks/useAuth';
import type { UserProfile } from '../src/types/auth';
import { deferred, makeProfile, makeSession } from './authFixtures';

const mocks = vi.hoisted(() => ({
    service: {
        getSession: vi.fn(), getProfile: vi.fn(),
        signIn: vi.fn(), signUp: vi.fn(), signOut: vi.fn()
    },
    onAuthStateChange: vi.fn()
}));

vi.mock('../src/services/auth', () => ({ authService: mocks.service }));
vi.mock('../src/lib/supabase', () => ({
    supabase: { auth: { onAuthStateChange: mocks.onAuthStateChange } }
}));

let unsubscribe: ReturnType<typeof vi.fn>;
type Listener = (event: AuthChangeEvent, session: Session | null) => void;
let listener: Listener;

beforeEach(() => {
    vi.resetAllMocks();
    mocks.service.getSession.mockResolvedValue(null);
    unsubscribe = vi.fn();
    mocks.onAuthStateChange.mockImplementation((callback: Listener) => {
        listener = callback;
        return { data: { subscription: { unsubscribe } } };
    });
});

async function emit(event: AuthChangeEvent, session: Session | null) {
    expect(mocks.onAuthStateChange).toHaveBeenCalled();
    await act(async () => { listener(event, session); });
}

describe('AuthProvider', () => {
    it.each(['resolve', 'reject'] as const)(
        'ignores the previous user profile %s after the new profile has loaded', async completion => {
            const oldProfile = deferred<UserProfile>();
            mocks.service.getSession.mockResolvedValue(makeSession());
            mocks.service.getProfile.mockReturnValueOnce(oldProfile.promise)
                .mockResolvedValue(makeProfile({ id: 'member-2', status: 'blocked' }));
            const { result } = renderHook(useAuth, { wrapper: AuthProvider });
            await waitFor(() => expect(mocks.service.getProfile).toHaveBeenCalledTimes(1));
            await emit('SIGNED_IN', makeSession('member-2'));
            await waitFor(() => expect(result.current.isLoading).toBe(false));
            await act(async () => {
                if (completion === 'resolve') oldProfile.resolve(makeProfile({ role: 'admin' }));
                else oldProfile.reject(new Error('Previous profile error'));
            });
            expect(result.current.profile?.id).toBe('member-2');
            expect(result.current.profile?.status).toBe('blocked');
            expect(result.current.isApproved).toBe(false);
            expect(result.current.error).toBeNull();
        }
    );

    it('retains an in-flight profile request during same-user token refresh', async () => {
        const profile = deferred<UserProfile>();
        mocks.service.getSession.mockResolvedValue(makeSession());
        mocks.service.getProfile.mockReturnValue(profile.promise);
        const { result } = renderHook(useAuth, { wrapper: AuthProvider });
        await waitFor(() => expect(mocks.service.getProfile).toHaveBeenCalledTimes(1));
        const refreshed = { ...makeSession(), access_token: 'refreshed-while-profile-pending' };
        await emit('TOKEN_REFRESHED', refreshed);
        expect(result.current.isLoading).toBe(true);
        expect(mocks.service.getProfile).toHaveBeenCalledTimes(1);
        await act(async () => profile.resolve(makeProfile()));
        expect(result.current.isLoading).toBe(false);
        expect(result.current.session).toEqual(refreshed);
        expect(result.current.isApproved).toBe(true);
    });

    it.each(['resolve', 'reject'] as const)(
        'keeps logout authoritative when an earlier login will %s', async completion => {
            const login = deferred<{ session: Session }>();
            mocks.service.signIn.mockReturnValue(login.promise);
            mocks.service.signOut.mockResolvedValue(undefined);
            const { result } = renderHook(useAuth, { wrapper: AuthProvider });
            await waitFor(() => expect(result.current.isLoading).toBe(false));
            let request!: Promise<void>;
            act(() => { request = result.current.signIn({ username: 'member_1', password: 'password123' }); });
            await act(async () => { await result.current.signOut(); });
            await act(async () => {
                if (completion === 'resolve') {
                    login.resolve({ session: makeSession() });
                    await request;
                } else {
                    login.reject(new Error('Earlier login error'));
                    await expect(request).rejects.toThrow('Earlier login error');
                }
            });
            expect(result.current.session).toBeNull();
            expect(result.current.profile).toBeNull();
            expect(result.current.isLoading).toBe(false);
            expect(result.current.error).toBeNull();
        }
    );

    it('reloads the profile when logout and login to the same user are batched', async () => {
        mocks.service.getSession.mockResolvedValue(makeSession());
        mocks.service.getProfile.mockResolvedValueOnce(makeProfile({ role: 'admin' }))
            .mockResolvedValue(makeProfile({ status: 'blocked' }));
        const { result } = renderHook(useAuth, { wrapper: AuthProvider });
        await waitFor(() => expect(result.current.isAdmin).toBe(true));
        await act(async () => {
            listener('SIGNED_OUT', null);
            listener('SIGNED_IN', makeSession());
        });
        await waitFor(() => expect(result.current.isLoading).toBe(false));
        expect(mocks.service.getProfile).toHaveBeenCalledTimes(2);
        expect(result.current.profile?.status).toBe('blocked');
        expect(result.current.isApproved).toBe(false);
    });

    it('does not clear a new user when an old logout request completes', async () => {
        const logout = deferred<void>();
        mocks.service.getSession.mockResolvedValue(makeSession());
        mocks.service.getProfile.mockResolvedValueOnce(makeProfile())
            .mockResolvedValue(makeProfile({ id: 'member-2' }));
        mocks.service.signOut.mockReturnValue(logout.promise);
        const { result } = renderHook(useAuth, { wrapper: AuthProvider });
        await waitFor(() => expect(result.current.isApproved).toBe(true));
        let request!: Promise<void>;
        act(() => { request = result.current.signOut(); });
        await emit('SIGNED_IN', makeSession('member-2'));
        await act(async () => { logout.resolve(); await request; });
        await waitFor(() => expect(result.current.isLoading).toBe(false));
        expect(result.current.session?.user.id).toBe('member-2');
        expect(result.current.profile?.id).toBe('member-2');
    });

    it('does not finish loading when an older login resolves before the latest login', async () => {
        const first = deferred<{ session: Session }>();
        const second = deferred<{ session: Session }>();
        mocks.service.signIn.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
        mocks.service.getProfile.mockResolvedValue(makeProfile({ id: 'member-2' }));
        const { result } = renderHook(useAuth, { wrapper: AuthProvider });
        await waitFor(() => expect(result.current.isLoading).toBe(false));
        let older!: Promise<void>;
        let newer!: Promise<void>;
        act(() => {
            older = result.current.signIn({ username: 'member_1', password: 'password123' });
            newer = result.current.signIn({ username: 'member_2', password: 'password123' });
        });
        await act(async () => { first.resolve({ session: makeSession() }); await older; });
        expect(result.current.isLoading).toBe(true);
        expect(result.current.session).toBeNull();
        await act(async () => { second.resolve({ session: makeSession('member-2') }); await newer; });
        await waitFor(() => expect(result.current.isLoading).toBe(false));
        expect(result.current.profile?.id).toBe('member-2');
    });

    it('finishes successful logout despite an intervening token refresh', async () => {
        const logout = deferred<void>();
        mocks.service.getSession.mockResolvedValue(makeSession());
        mocks.service.getProfile.mockResolvedValue(makeProfile());
        mocks.service.signOut.mockReturnValue(logout.promise);
        const { result } = renderHook(useAuth, { wrapper: AuthProvider });
        await waitFor(() => expect(result.current.isApproved).toBe(true));
        let request!: Promise<void>;
        act(() => { request = result.current.signOut(); });
        await emit('TOKEN_REFRESHED', { ...makeSession(), access_token: 'refreshed-during-logout' });
        await act(async () => { logout.resolve(); await request; });
        expect(result.current.session).toBeNull();
        expect(result.current.profile).toBeNull();
        expect(result.current.isLoading).toBe(false);
    });

    it('resolves initialization when login fails during pending session restoration', async () => {
        const startup = deferred<Session | null>();
        mocks.service.getSession.mockReturnValue(startup.promise);
        mocks.service.signIn.mockRejectedValue(new Error('Invalid login credentials'));
        const { result } = renderHook(useAuth, { wrapper: AuthProvider });
        await act(async () => {
            await expect(result.current.signIn({ username: 'member_1', password: 'wrong' }))
                .rejects.toThrow('Invalid login credentials');
        });
        await act(async () => startup.resolve(null));
        expect(result.current.isLoading).toBe(false);
        expect(result.current.error).toBe('Invalid login credentials');
    });

    it('delegates logout and clears session, profile and access', async () => {
        mocks.service.getSession.mockResolvedValue(makeSession());
        mocks.service.getProfile.mockResolvedValue(makeProfile({ role: 'admin' }));
        mocks.service.signOut.mockResolvedValue(undefined);
        const { result } = renderHook(useAuth, { wrapper: AuthProvider });
        await waitFor(() => expect(result.current.isAdmin).toBe(true));
        await act(async () => { await result.current.signOut(); });
        expect(mocks.service.signOut).toHaveBeenCalledTimes(1);
        expect(result.current.session).toBeNull();
        expect(result.current.profile).toBeNull();
        expect(result.current.isAuthenticated).toBe(false);
        expect(result.current.isAdmin).toBe(false);
        expect(result.current.isLoading).toBe(false);
    });

    it('retains the current session and reports a failed logout', async () => {
        mocks.service.getSession.mockResolvedValue(makeSession());
        mocks.service.getProfile.mockResolvedValue(makeProfile());
        mocks.service.signOut.mockRejectedValue(new Error('Logout failed'));
        const { result } = renderHook(useAuth, { wrapper: AuthProvider });
        await waitFor(() => expect(result.current.isApproved).toBe(true));
        await act(async () => { await expect(result.current.signOut()).rejects.toThrow('Logout failed'); });
        expect(result.current.session).toEqual(makeSession());
        expect(result.current.profile).toEqual(makeProfile());
        expect(result.current.error).toBe('Logout failed');
        expect(result.current.isLoading).toBe(false);
    });

    it('does not restore an in-flight profile after the logout operation', async () => {
        const profile = deferred<UserProfile>();
        mocks.service.getSession.mockResolvedValue(makeSession());
        mocks.service.getProfile.mockReturnValue(profile.promise);
        mocks.service.signOut.mockResolvedValue(undefined);
        const { result } = renderHook(useAuth, { wrapper: AuthProvider });
        await waitFor(() => expect(mocks.service.getProfile).toHaveBeenCalledTimes(1));
        await act(async () => { await result.current.signOut(); });
        await act(async () => profile.resolve(makeProfile({ role: 'admin' })));
        expect(result.current.session).toBeNull();
        expect(result.current.profile).toBeNull();
        expect(result.current.isAdmin).toBe(false);
        expect(result.current.isLoading).toBe(false);
    });

    it.each([false, true])('delegates registration with a returned session: %s', async hasSession => {
        const credentials = { username: 'new_member', password: 'password123' };
        mocks.service.signUp.mockResolvedValue({ session: hasSession ? makeSession() : null });
        mocks.service.getProfile.mockResolvedValue(makeProfile({ status: 'pending' }));
        const { result } = renderHook(useAuth, { wrapper: AuthProvider });
        await waitFor(() => expect(result.current.isLoading).toBe(false));
        await act(async () => { await result.current.signUp(credentials); });
        await waitFor(() => expect(result.current.isLoading).toBe(false));
        expect(mocks.service.signUp).toHaveBeenCalledWith(credentials);
        expect(result.current.isAuthenticated).toBe(hasSession);
        expect(result.current.isApproved).toBe(false);
        expect(result.current.profile?.status ?? null).toBe(hasSession ? 'pending' : null);
        expect(mocks.service.getProfile).toHaveBeenCalledTimes(hasSession ? 1 : 0);
        expect(result.current.error).toBeNull();
    });

    it('exposes registration validation errors from the service', async () => {
        mocks.service.signUp.mockRejectedValue(new Error('Password must contain at least 8 characters'));
        const { result } = renderHook(useAuth, { wrapper: AuthProvider });
        await waitFor(() => expect(result.current.isLoading).toBe(false));
        await act(async () => {
            await expect(result.current.signUp({ username: 'new_member', password: 'short' }))
                .rejects.toThrow('Password must contain at least 8 characters');
        });
        expect(result.current.error).toBe('Password must contain at least 8 characters');
        expect(result.current.isLoading).toBe(false);
    });

    it('delegates sign-in credentials and keeps loading until the profile is ready', async () => {
        const login = deferred<{ session: Session }>();
        const profile = deferred<UserProfile>();
        mocks.service.signIn.mockReturnValue(login.promise);
        mocks.service.getProfile.mockReturnValue(profile.promise);
        const { result } = renderHook(useAuth, { wrapper: AuthProvider });
        await waitFor(() => expect(result.current.isLoading).toBe(false));
        const credentials = { username: '  Member_1 ', password: 'password123' };
        let request!: Promise<void>;
        act(() => { request = result.current.signIn(credentials); });
        expect(mocks.service.signIn).toHaveBeenCalledWith(credentials);
        expect(result.current.isLoading).toBe(true);
        await act(async () => { login.resolve({ session: makeSession() }); await request; });
        expect(result.current.session).toEqual(makeSession());
        expect(result.current.isLoading).toBe(true);
        await act(async () => profile.resolve(makeProfile()));
        await waitFor(() => expect(result.current.isLoading).toBe(false));
        expect(result.current.isApproved).toBe(true);
        expect(mocks.service.getProfile).toHaveBeenCalledTimes(1);
    });

    it('reports invalid credentials and rejects sign-in without getting stuck loading', async () => {
        mocks.service.signIn.mockRejectedValue(new Error('Invalid login credentials'));
        const { result } = renderHook(useAuth, { wrapper: AuthProvider });
        await waitFor(() => expect(result.current.isLoading).toBe(false));
        await act(async () => {
            await expect(result.current.signIn({ username: 'member_1', password: 'wrong' }))
                .rejects.toThrow('Invalid login credentials');
        });
        expect(result.current.error).toBe('Invalid login credentials');
        expect(result.current.session).toBeNull();
        expect(result.current.isLoading).toBe(false);
    });

    it('does not replace newer event tokens with the sign-in response', async () => {
        const login = deferred<{ session: Session }>();
        mocks.service.signIn.mockReturnValue(login.promise);
        mocks.service.getProfile.mockResolvedValue(makeProfile());
        const { result } = renderHook(useAuth, { wrapper: AuthProvider });
        await waitFor(() => expect(result.current.isLoading).toBe(false));
        let request!: Promise<void>;
        act(() => { request = result.current.signIn({ username: 'member_1', password: 'password123' }); });
        await emit('SIGNED_IN', makeSession());
        const newer = { ...makeSession(), access_token: 'newer-event-token' };
        await emit('TOKEN_REFRESHED', newer);
        await act(async () => { login.resolve({ session: makeSession() }); await request; });
        await waitFor(() => expect(result.current.isLoading).toBe(false));
        expect(result.current.session).toEqual(newer);
        expect(mocks.service.getProfile).toHaveBeenCalledTimes(1);
    });

    it('refreshes the profile and revokes access when refresh fails', async () => {
        mocks.service.getSession.mockResolvedValue(makeSession());
        mocks.service.getProfile.mockResolvedValue(makeProfile({ status: 'pending' }));
        const { result } = renderHook(useAuth, { wrapper: AuthProvider });
        await waitFor(() => expect(result.current.isLoading).toBe(false));
        mocks.service.getProfile.mockResolvedValue(makeProfile({ role: 'admin' }));
        await act(async () => { await result.current.refreshProfile(); });
        expect(result.current.isAdmin).toBe(true);
        mocks.service.getProfile.mockRejectedValue(new Error('Profile unavailable'));
        await act(async () => {
            await expect(result.current.refreshProfile()).rejects.toThrow('Profile unavailable');
        });
        expect(result.current.profile).toBeNull();
        expect(result.current.isApproved).toBe(false);
        expect(result.current.error).toBe('Profile unavailable');
        expect(result.current.isLoading).toBe(false);
        mocks.service.getProfile.mockResolvedValue(makeProfile());
        await act(async () => { await result.current.refreshProfile(); });
        expect(result.current.error).toBeNull();
        expect(result.current.isApproved).toBe(true);
    });

    it.each(['resolve', 'reject'] as const)(
        'keeps the newest concurrent profile request when an older request will %s', async completion => {
            mocks.service.getSession.mockResolvedValue(makeSession());
            mocks.service.getProfile.mockResolvedValue(makeProfile({ status: 'pending' }));
            const { result } = renderHook(useAuth, { wrapper: AuthProvider });
            await waitFor(() => expect(result.current.isLoading).toBe(false));
            const older = deferred<UserProfile>();
            const newer = deferred<UserProfile>();
            mocks.service.getProfile.mockReturnValueOnce(older.promise).mockReturnValueOnce(newer.promise);
            let first!: Promise<void>;
            let second!: Promise<void>;
            act(() => { first = result.current.refreshProfile(); });
            act(() => { second = result.current.refreshProfile(); });
            expect(result.current.isLoading).toBe(true);
            await act(async () => {
                if (completion === 'resolve') {
                    older.resolve(makeProfile({ role: 'admin' }));
                    await first;
                } else {
                    older.reject(new Error('Old request error'));
                    await expect(first).rejects.toThrow('Old request error');
                }
            });
            expect(result.current.isLoading).toBe(true);
            expect(result.current.isAdmin).toBe(false);
            expect(result.current.error).toBeNull();
            await act(async () => {
                newer.resolve(makeProfile({ status: 'blocked' }));
                await second;
            });
            expect(result.current.profile?.status).toBe('blocked');
            expect(result.current.isLoading).toBe(false);
            expect(result.current.isApproved).toBe(false);
        }
    );

    it('rejects manual profile refresh without a session', async () => {
        const { result } = renderHook(useAuth, { wrapper: AuthProvider });
        await waitFor(() => expect(result.current.isLoading).toBe(false));
        await act(async () => {
            await expect(result.current.refreshProfile()).rejects.toThrow('User is not authenticated');
        });
        expect(result.current.error).toBe('User is not authenticated');
        expect(mocks.service.getProfile).not.toHaveBeenCalled();
        expect(result.current.isLoading).toBe(false);
    });

    it('unsubscribes on unmount and ignores late startup work', async () => {
        const startup = deferred<Session | null>();
        mocks.service.getSession.mockReturnValue(startup.promise);
        const { unmount } = renderHook(useAuth, { wrapper: AuthProvider });
        unmount();
        expect(unsubscribe).toHaveBeenCalledTimes(1);
        await act(async () => startup.resolve(makeSession()));
        expect(mocks.service.getProfile).not.toHaveBeenCalled();
    });

    it('keeps one live subscription in StrictMode and ignores the first setup result', async () => {
        const stale = deferred<Session | null>();
        mocks.service.getSession.mockReturnValueOnce(stale.promise).mockResolvedValue(null);
        const subscriptions: ReturnType<typeof vi.fn>[] = [];
        mocks.onAuthStateChange.mockImplementation((callback: Listener) => {
            listener = callback;
            const unsubscribe = vi.fn();
            subscriptions.push(unsubscribe);
            return { data: { subscription: { unsubscribe } } };
        });
        const { result, unmount } = renderHook(useAuth, {
            wrapper: AuthProvider, reactStrictMode: true
        });
        await waitFor(() => expect(result.current.isLoading).toBe(false));
        expect(subscriptions).toHaveLength(2);
        expect(subscriptions[0]).toHaveBeenCalledTimes(1);
        expect(subscriptions[1]).not.toHaveBeenCalled();
        const previousListener = mocks.onAuthStateChange.mock.calls[0][0] as Listener;
        await act(async () => { previousListener('SIGNED_IN', makeSession()); });
        expect(result.current.session).toBeNull();
        await act(async () => stale.resolve(makeSession()));
        expect(result.current.session).toBeNull();
        expect(mocks.service.getProfile).not.toHaveBeenCalled();
        unmount();
        expect(subscriptions[1]).toHaveBeenCalledTimes(1);
    });

    it('handles sign-in events and starts profile calls outside the auth callback', async () => {
        mocks.service.getProfile.mockResolvedValue(makeProfile());
        const { result } = renderHook(useAuth, { wrapper: AuthProvider });
        await waitFor(() => expect(result.current.isLoading).toBe(false));
        act(() => {
            expect(mocks.onAuthStateChange).toHaveBeenCalled();
            expect(listener('SIGNED_IN', makeSession())).toBeUndefined();
            expect(mocks.service.getProfile).not.toHaveBeenCalled();
        });
        await waitFor(() => expect(result.current.isApproved).toBe(true));
        await emit('SIGNED_OUT', null);
        expect(result.current.session).toBeNull();
        expect(result.current.profile).toBeNull();
        expect(result.current.isAuthenticated).toBe(false);
        expect(result.current.isAdmin).toBe(false);
        expect(result.current.isLoading).toBe(false);
    });

    it.each(['TOKEN_REFRESHED', 'SIGNED_IN', 'INITIAL_SESSION'] as const)(
        'retains the verified profile on same-user %s without loading or refetching',
        async event => {
            mocks.service.getSession.mockResolvedValue(makeSession());
            mocks.service.getProfile.mockResolvedValue(makeProfile());
            const { result } = renderHook(useAuth, { wrapper: AuthProvider });
            await waitFor(() => expect(result.current.isApproved).toBe(true));
            const refreshed = { ...makeSession(), access_token: 'refreshed-test-token' };
            await emit(event, refreshed);
            expect(result.current.session).toEqual(refreshed);
            expect(result.current.profile).toEqual(makeProfile());
            expect(result.current.isApproved).toBe(true);
            expect(result.current.isLoading).toBe(false);
            expect(mocks.service.getProfile).toHaveBeenCalledTimes(1);
        }
    );

    it.each(['resolve', 'reject'] as const)(
        'ignores a stale profile %s after logout', async completion => {
            const pending = deferred<UserProfile>();
            mocks.service.getSession.mockResolvedValue(makeSession());
            mocks.service.getProfile.mockReturnValue(pending.promise);
            const { result } = renderHook(useAuth, { wrapper: AuthProvider });
            await waitFor(() => expect(mocks.service.getProfile).toHaveBeenCalledTimes(1));
            await emit('SIGNED_OUT', null);
            await act(async () => {
                if (completion === 'resolve') pending.resolve(makeProfile({ role: 'admin' }));
                else pending.reject(new Error('Old request failed'));
            });
            expect(result.current.session).toBeNull();
            expect(result.current.profile).toBeNull();
            expect(result.current.error).toBeNull();
            expect(result.current.isAdmin).toBe(false);
            expect(result.current.isLoading).toBe(false);
        }
    );

    it('clears the previous profile immediately when switching users', async () => {
        mocks.service.getSession.mockResolvedValue(makeSession());
        mocks.service.getProfile.mockResolvedValueOnce(makeProfile({ role: 'admin' }));
        const { result } = renderHook(useAuth, { wrapper: AuthProvider });
        await waitFor(() => expect(result.current.isAdmin).toBe(true));
        const next = deferred<UserProfile>();
        mocks.service.getProfile.mockReturnValue(next.promise);
        await emit('SIGNED_IN', makeSession('member-2'));
        expect(result.current.profile).toBeNull();
        expect(result.current.isAdmin).toBe(false);
        expect(result.current.isLoading).toBe(true);
        await act(async () => next.resolve(makeProfile({ id: 'member-2', status: 'pending' })));
        await waitFor(() => expect(result.current.isLoading).toBe(false));
        expect(result.current.profile?.id).toBe('member-2');
        expect(result.current.isApproved).toBe(false);
    });

    it.each(['resolve', 'reject'] as const)(
        'ignores stale session restoration %s after a newer auth event', async completion => {
            const startup = deferred<Session | null>();
            mocks.service.getSession.mockReturnValue(startup.promise);
            mocks.service.getProfile.mockResolvedValue(makeProfile({ id: 'member-2' }));
            const { result } = renderHook(useAuth, { wrapper: AuthProvider });
            await emit('SIGNED_IN', makeSession('member-2'));
            await waitFor(() => expect(result.current.isApproved).toBe(true));
            await act(async () => {
                if (completion === 'resolve') startup.resolve(makeSession());
                else startup.reject(new Error('Stale session restoration failed'));
            });
            expect(result.current.session?.user.id).toBe('member-2');
            expect(result.current.profile?.id).toBe('member-2');
            expect(result.current.error).toBeNull();
        }
    );

    it('resolves startup and reports an invalid or expired session', async () => {
        mocks.service.getSession.mockRejectedValue(new Error('Invalid refresh token'));
        const { result } = renderHook(useAuth, { wrapper: AuthProvider });
        await waitFor(() => expect(result.current.isLoading).toBe(false));
        expect(result.current.session).toBeNull();
        expect(result.current.error).toBe('Invalid refresh token');
        expect(result.current.isApproved).toBe(false);
    });

    it.each([
        [null, 'User profile was not found'],
        [makeProfile({ id: 'another-user' }), 'Profile does not match the authenticated user']
    ])('denies access to an unverifiable profile: %s', async (profile, message) => {
        mocks.service.getSession.mockResolvedValue(makeSession());
        mocks.service.getProfile.mockResolvedValue(profile);
        const { result } = renderHook(useAuth, { wrapper: AuthProvider });
        await waitFor(() => expect(result.current.isLoading).toBe(false));
        expect(result.current.profile).toBeNull();
        expect(result.current.isAuthenticated).toBe(true);
        expect(result.current.isApproved).toBe(false);
        expect(result.current.isAdmin).toBe(false);
        expect(result.current.error).toBe(message);
    });

    it.each([
        [new Error('Profile request failed'), 'Profile request failed'],
        [{ message: 'Permission denied for profiles' }, 'Permission denied for profiles'],
        [null, 'Authentication failed']
    ])('reports profile loading errors and finishes loading', async (error, message) => {
        mocks.service.getSession.mockResolvedValue(makeSession());
        mocks.service.getProfile.mockRejectedValue(error);
        const { result } = renderHook(useAuth, { wrapper: AuthProvider });
        await waitFor(() => expect(result.current.isLoading).toBe(false));
        expect(result.current.profile).toBeNull();
        expect(result.current.isApproved).toBe(false);
        expect(result.current.error).toBe(message);
    });

    it('restores a session and waits for its verified profile before granting access', async () => {
        const session = makeSession();
        const profile = deferred<UserProfile>();
        mocks.service.getSession.mockResolvedValue(session);
        mocks.service.getProfile.mockReturnValue(profile.promise);
        const { result } = renderHook(useAuth, { wrapper: AuthProvider });

        await waitFor(() => expect(result.current.session).toEqual(session));
        expect(result.current.isLoading).toBe(true);
        expect(result.current.isAuthenticated).toBe(true);
        expect(result.current.isApproved).toBe(false);
        await act(async () => profile.resolve(makeProfile()));
        await waitFor(() => expect(result.current.isLoading).toBe(false));
        expect(result.current.profile).toEqual(makeProfile());
        expect(result.current.isApproved).toBe(true);
        expect(result.current.isAdmin).toBe(false);
    });

    it.each([
        ['pending', 'member', false, false],
        ['rejected', 'member', false, false],
        ['blocked', 'member', false, false],
        ['approved', 'member', true, false],
        ['pending', 'admin', false, false],
        ['rejected', 'admin', false, false],
        ['blocked', 'admin', false, false],
        ['approved', 'admin', true, true]
    ] as const)('derives access for %s %s', async (status, role, approved, admin) => {
        mocks.service.getSession.mockResolvedValue(makeSession());
        mocks.service.getProfile.mockResolvedValue(makeProfile({ status, role }));
        const { result } = renderHook(useAuth, { wrapper: AuthProvider });
        await waitFor(() => expect(result.current.isLoading).toBe(false));
        expect(result.current.isAuthenticated).toBe(true);
        expect(result.current.profile?.status).toBe(status);
        expect(result.current.isApproved).toBe(approved);
        expect(result.current.isAdmin).toBe(admin);
    });

    it('distinguishes startup loading from an unauthenticated session', async () => {
        const startup = deferred<Session | null>();
        mocks.service.getSession.mockReturnValue(startup.promise);
        const { result } = renderHook(useAuth, { wrapper: AuthProvider });

        expect(result.current.isLoading).toBe(true);
        expect(result.current.isAuthenticated).toBe(false);
        await act(async () => startup.resolve(null));

        await waitFor(() => expect(result.current.isLoading).toBe(false));
        expect(result.current.session).toBeNull();
        expect(result.current.profile).toBeNull();
        expect(result.current.isApproved).toBe(false);
        expect(result.current.isAdmin).toBe(false);
        expect(result.current.error).toBeNull();
        expect(mocks.service.getProfile).not.toHaveBeenCalled();
    });
});
