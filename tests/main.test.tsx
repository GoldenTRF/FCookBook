import { act, screen, waitFor } from '@testing-library/react';
import * as client from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { useAuth } from '../src/hooks/useAuth';
import { useTheme } from '../src/hooks/useTheme';

vi.mock('react-dom/client', async importOriginal => {
    const original = await importOriginal<typeof import('react-dom/client')>();
    return { ...original, createRoot: vi.fn(original.createRoot) };
});

const mocks = vi.hoisted(() => ({
    getSession: vi.fn().mockResolvedValue(null),
    unsubscribe: vi.fn(),
    subscribe: vi.fn()
}));

vi.mock('../src/services/auth', () => ({ authService: { getSession: mocks.getSession } }));
vi.mock('../src/lib/supabase', () => ({ supabase: { auth: {
    onAuthStateChange: mocks.subscribe.mockImplementation(() => ({
        data: { subscription: { unsubscribe: mocks.unsubscribe } }
    }))
} } }));
vi.mock('../src/App.tsx', () => ({
    default: function AuthConsumer() {
        const { isLoading, isAuthenticated } = useAuth();
        const { theme } = useTheme();
        return <><p>{isLoading ? 'Starting' : isAuthenticated ? 'Signed in' : 'Signed out'}</p><span>{theme}</span></>;
    }
}));

it('provides auth to the application root and preserves StrictMode', async () => {
    const container = document.createElement('div');
    container.id = 'root';
    document.body.append(container);
    const createRoot = vi.mocked(client.createRoot);
    try {
        await act(async () => { await import('../src/main'); });
        await waitFor(() => expect(screen.getByText('Signed out')).toBeTruthy());
        expect(mocks.subscribe).toHaveBeenCalledTimes(2);
        expect(mocks.unsubscribe).toHaveBeenCalledTimes(1);
    } finally {
        const root = createRoot.mock.results[0]?.value as client.Root | undefined;
        if (root) await act(async () => root.unmount());
        createRoot.mockRestore();
        container.remove();
    }
});
