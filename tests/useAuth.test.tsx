import { renderHook } from '@testing-library/react';
import { expect, it } from 'vitest';
import { useAuth } from '../src/hooks/useAuth';

it('explains that useAuth must be used inside AuthProvider', () => {
    expect(() => renderHook(() => useAuth())).toThrow(
        'useAuth must be used within an AuthProvider'
    );
});
