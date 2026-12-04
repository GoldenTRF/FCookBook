export const USERNAME_PATTERN = /^[a-z0-9_]{3,24}$/;
export const MIN_PASSWORD_LENGTH = 8;

export function normalizeUsername(username: string): string {
    return username.trim().toLowerCase();
}
