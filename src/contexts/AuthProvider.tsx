import { useCallback, useEffect, useRef, useState } from 'react';
import type { PropsWithChildren } from 'react';
import type { Session } from '@supabase/supabase-js';
import type { AuthCredentials, UserProfile } from '../types/auth';
import { authService } from '../services/auth';
import { supabase } from '../lib/supabase';
import { AuthContext } from './AuthContext';

type AuthOperation =
    | { type: 'signIn' | 'signUp'; credentials: AuthCredentials }
    | { type: 'signOut' };

function errorMessage(error: unknown): string {
    if (error && typeof error === 'object' && 'message' in error &&
        typeof error.message === 'string') {
        return error.message;
    }
    return 'Authentication failed';
}

export function AuthProvider({ children }: PropsWithChildren) {
    const [isInitializing, setInitializing] = useState(true);
    const [isProfileLoading, setProfileLoading] = useState(false);
    const [isOperationLoading, setOperationLoading] = useState(false);
    const [session, setSession] = useState<Session | null>(null);
    const [profile, setProfile] = useState<UserProfile | null>(null);
    const [error, setError] = useState<string | null>(null);
    // Also changes for a batched sign-out/sign-in back to the same user.
    const [profileIdentity, setProfileIdentity] = useState(0);
    const currentSession = useRef<Session | null>(null);
    // Requests capture these revisions to reject superseded results and errors.
    const profileRequest = useRef(0);
    const authRevision = useRef(0);
    const identityRevision = useRef(0);
    const operationRequest = useRef(0);

    const loadProfile = useCallback(async () => {
        const userId = currentSession.current?.user.id;
        if (!userId) {
            const cause = new Error('User is not authenticated');
            setError(cause.message);
            throw cause;
        }
        const request = ++profileRequest.current;
        setProfileLoading(true);
        setError(null);

        try {
            const loadedProfile = await authService.getProfile();
            if (request !== profileRequest.current) return;
            if (!loadedProfile) {
                throw new Error('User profile was not found');
            }
            if (loadedProfile.id !== userId) {
                throw new Error('Profile does not match the authenticated user');
            }
            setProfile(loadedProfile);
        } catch (cause) {
            if (request === profileRequest.current) {
                setProfile(null);
                setError(errorMessage(cause));
            }
            throw cause;
        } finally {
            if (request === profileRequest.current) setProfileLoading(false);
        }
    }, []);

    const acceptSession = useCallback((next: Session | null) => {
        if (currentSession.current?.user.id !== next?.user.id) {
            ++identityRevision.current;
            setProfileIdentity(identityRevision.current);
            ++profileRequest.current;
            setProfile(null);
            setError(null);
            setProfileLoading(next !== null);
        }
        currentSession.current = next;
        setSession(next);
        setInitializing(false);
    }, []);

    const runOperation = useCallback(async (operation: AuthOperation) => {
        const request = ++operationRequest.current;
        const revision = authRevision.current;
        const identity = identityRevision.current;
        setOperationLoading(true);
        setError(null);
        try {
            let next: Session | null;
            if (operation.type === 'signOut') {
                await authService.signOut();
                next = null;
            } else {
                next = (await authService[operation.type](operation.credentials)).session;
            }
            if (request === operationRequest.current &&
                (revision === authRevision.current ||
                    // Same-user token rotation must not cancel successful logout.
                    (operation.type === 'signOut' && identity === identityRevision.current))) {
                ++authRevision.current;
                acceptSession(next);
            }
        } catch (cause) {
            if (request === operationRequest.current &&
                (revision === authRevision.current || identity === identityRevision.current)) {
                setError(errorMessage(cause));
            }
            throw cause;
        } finally {
            if (request === operationRequest.current) setOperationLoading(false);
        }
    }, [acceptSession]);

    const signIn = useCallback((credentials: AuthCredentials) =>
        runOperation({ type: 'signIn', credentials }), [runOperation]);
    const signUp = useCallback((credentials: AuthCredentials) =>
        runOperation({ type: 'signUp', credentials }), [runOperation]);
    const signOut = useCallback(() => runOperation({ type: 'signOut' }), [runOperation]);

    useEffect(() => {
        let active = true;
        const revision = authRevision.current;
        const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, next) => {
            if (!active) return;
            ++authRevision.current;
            acceptSession(next);
        });

        void authService.getSession().then(restored => {
            if (active && revision === authRevision.current) acceptSession(restored);
        }).catch(cause => {
            if (active && revision === authRevision.current) {
                setError(errorMessage(cause));
                setInitializing(false);
            }
        });

        return () => {
            active = false;
            authRevision.current += 1;
            profileRequest.current += 1;
            operationRequest.current += 1;
            subscription.unsubscribe();
        };
    }, [acceptSession]);

    const userId = session?.user.id;
    useEffect(() => {
        if (userId) {
            // Run Supabase requests after the auth notification releases its lock.
            const timer = setTimeout(() => {
                if (profileIdentity !== identityRevision.current) return;
                void loadProfile().catch(() => {
                    // The request failure is exposed through context.error.
                });
            }, 0);
            return () => clearTimeout(timer);
        }
    }, [userId, profileIdentity, loadProfile]);

    const isAuthenticated = session !== null;
    const isApproved = isAuthenticated && profile?.id === session.user.id &&
        profile.status === 'approved';

    return (
        <AuthContext.Provider value={{
            session, profile, isLoading: isInitializing || isProfileLoading || isOperationLoading,
            isAuthenticated, isApproved, isAdmin: isApproved && profile?.role === 'admin', error,
            signIn, signUp,
            signOut, refreshProfile: loadProfile
        }}>
            {children}
        </AuthContext.Provider>
    );
}
