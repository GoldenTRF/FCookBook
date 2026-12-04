export type UserRole = 'admin' | 'member';

export type UserStatus =
    | 'pending'
    | 'approved'
    | 'rejected'
    | 'blocked';

export interface UserProfile {
    id: string;
    username: string;
    role: UserRole;
    status: UserStatus;
    created_at: string;
    reviewed_at: string | null;
    reviewed_by: string | null;
}

export interface AuthCredentials {
    username: string;
    password: string;
}