export function safeReturnTo(value: unknown, isAdmin: boolean): string {
    if (typeof value !== 'string' || !value.startsWith('/') ||
        value.startsWith('//') || value.includes('\\') || [...value].some(char => char.charCodeAt(0) < 32)) return '/';
    const pathname = value.split(/[?#]/, 1)[0];
    const memberRoute = /^\/(?:recipes(?:\/[a-zA-Z0-9_-]+(?:\/edit)?)?|random)?$/;
    if (memberRoute.test(pathname) || (isAdmin && /^\/admin(?:\/(?:users|ingredients))?$/.test(pathname))) return value;
    return '/';
}

export function returnToFromState(state: unknown, isAdmin: boolean): string {
    const from = state && typeof state === 'object' && 'from' in state ? state.from : undefined;
    return safeReturnTo(from, isAdmin);
}
