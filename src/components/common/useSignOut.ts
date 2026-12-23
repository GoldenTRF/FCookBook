import { useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { authErrorMessage } from '@/lib/auth-errors';

/**
 * The existing sign-out flow for a control: `pending` while `signOut` runs; `signOut()` resolves to `null` on success or
 * to the safe user-facing message on failure. On success the shell unmounts; React 19 ignores the late state reset.
 */
export function useSignOut() {
    const { signOut } = useAuth();
    const [pending, setPending] = useState(false);
    async function run(): Promise<string | null> {
        setPending(true);
        try { await signOut(); return null; }
        catch (cause) { return authErrorMessage(cause); }
        finally { setPending(false); }
    }
    return { pending, signOut: run };
}
