import { createContext } from 'react';
import type { Session } from '@supabase/supabase-js';
import type { AuthCredentials, UserProfile } from '../types/auth';

export interface AuthContextValue {
    session: Session | null;
    profile: UserProfile | null;
    isLoading: boolean;
    isAuthenticated: boolean;
    isApproved: boolean;
    isAdmin: boolean;
    error: string | null;
    signIn: (credentials: AuthCredentials) => Promise<void>;
    signUp: (credentials: AuthCredentials) => Promise<void>;
    signOut: () => Promise<void>;
    refreshProfile: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | undefined>(undefined);
