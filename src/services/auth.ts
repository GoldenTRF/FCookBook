import { supabase } from '../lib/supabase';
import { MIN_PASSWORD_LENGTH, normalizeUsername, USERNAME_PATTERN } from '../lib/auth-rules';

import type {
    AuthCredentials,
    UserProfile,
    UserStatus
} from '../types/auth';

const AUTH_DOMAIN = 'fcookbook.invalid';

function usernameToEmail(username: string): string {
    const normalized = normalizeUsername(username);

    if (!USERNAME_PATTERN.test(normalized)) {
        throw new Error('Invalid username format');
    }

    return `${normalized}@${AUTH_DOMAIN}`;
}

async function signUp(credentials: AuthCredentials) {
    if (credentials.password.length < MIN_PASSWORD_LENGTH) {
        throw new Error(
            `Password must contain at least ${MIN_PASSWORD_LENGTH} characters`
        );
    }

    const { data, error } = await supabase.auth.signUp({
        email: usernameToEmail(credentials.username),
        password: credentials.password
    });

    if (error) {
        throw error;
    }

    return data;
}

async function signIn(credentials: AuthCredentials) {
    const { data, error } =
        await supabase.auth.signInWithPassword({
            email: usernameToEmail(credentials.username),
            password: credentials.password
        });

    if (error) {
        throw error;
    }

    return data;
}

async function signOut(): Promise<void> {
    const { error } = await supabase.auth.signOut();

    if (error) {
        throw error;
    }
}

async function getSession() {
    const { data, error } =
        await supabase.auth.getSession();

    if (error) {
        throw error;
    }

    return data.session;
}

async function getProfile(): Promise<UserProfile> {
    const { data: { user }, error: authError } =
        await supabase.auth.getUser();

    if (authError) {
        throw authError;
    }

    if (!user) {
        throw new Error('User is not authenticated');
    }

    const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .single();

    if (error) {
        throw error;
    }

    return data;
}

async function getUsers(): Promise<UserProfile[]> {
    const users: UserProfile[] = [];
    for (;;) {
        const { data, error, count } = await supabase
            .from('profiles')
            .select('*', { count: 'exact' })
            .order('created_at', { ascending: false })
            .order('id', { ascending: true })
            .range(users.length, users.length + 99);

        if (error) throw error;
        if (!data || count === null || (data.length === 0 && users.length < count)) {
            throw new Error('User listing could not be completed');
        }
        users.push(...data);
        if (users.length >= count) return users;
    }
}

async function reviewUser(
    userId: string,
    status: UserStatus
): Promise<void> {
    const { error } = await supabase.rpc('review_user', {
        p_user_id: userId,
        p_status: status
    });

    if (error) {
        throw error;
    }
}

export const authService = {
    signUp,
    signIn,
    signOut,
    getSession,
    getProfile,
    getUsers,
    reviewUser
};
