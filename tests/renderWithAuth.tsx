import type { ReactElement } from 'react';
import { render } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { vi } from 'vitest';
import { AuthContext } from '@/contexts/AuthContext';
import type { AuthContextValue } from '@/contexts/AuthContext';
import { ThemeProvider } from '@/contexts/ThemeProvider';
import { makeProfile, makeSession } from './authFixtures';

export function makeAuth(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
    return {
        session: null, profile: null, isLoading: false,
        isAuthenticated: false, isApproved: false, isAdmin: false, error: null,
        signIn: vi.fn().mockResolvedValue(undefined), signUp: vi.fn().mockResolvedValue(undefined),
        signOut: vi.fn().mockResolvedValue(undefined), refreshProfile: vi.fn().mockResolvedValue(undefined),
        ...overrides
    };
}

export function memberAuth(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
    return makeAuth({ session: makeSession(), profile: makeProfile(), isAuthenticated: true, isApproved: true, ...overrides });
}

function LocationProbe() {
    const location = useLocation();
    return <div data-testid="location">{location.pathname + location.search + location.hash}</div>;
}

export function renderWithAuth(ui: ReactElement, auth = makeAuth(), entry: string | { pathname: string; state: unknown } = '/') {
    const tree = (value: AuthContextValue) => <ThemeProvider><AuthContext.Provider value={value}>
        <MemoryRouter initialEntries={[entry]}>{ui}<LocationProbe /></MemoryRouter>
    </AuthContext.Provider></ThemeProvider>;
    const rendered = render(tree(auth));
    return { ...rendered, rerenderAuth: (next: AuthContextValue) => rendered.rerender(tree(next)) };
}
