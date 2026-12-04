import type { Session } from '@supabase/supabase-js';
import type { UserProfile } from '../src/types/auth';

export function makeSession(id = 'member-1'): Session {
    return {
        access_token: `test-access-${id}`,
        refresh_token: `test-refresh-${id}`,
        expires_in: 3600,
        token_type: 'bearer',
        user: {
            id,
            aud: 'authenticated',
            app_metadata: {},
            user_metadata: {},
            created_at: '2026-12-03T00:00:00Z'
        }
    };
}

export function makeProfile(overrides: Partial<UserProfile> = {}): UserProfile {
    return {
        id: 'member-1', username: 'member_1', role: 'member', status: 'approved',
        created_at: '2026-12-03T00:00:00Z', reviewed_at: null, reviewed_by: null,
        ...overrides
    };
}

export function deferred<T>() {
    let resolve!: (value: T) => void;
    let reject!: (reason: unknown) => void;
    const promise = new Promise<T>((resolvePromise, rejectPromise) => {
        resolve = resolvePromise;
        reject = rejectPromise;
    });
    return { promise, resolve, reject };
}
