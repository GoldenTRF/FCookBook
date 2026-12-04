import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// jsdom has no layout engine; these tests exercise interactions, not resize geometry.
class TestResizeObserver implements ResizeObserver {
    observe() { /* No layout changes are emitted in jsdom. */ }
    unobserve() { /* No observed targets are retained. */ }
    disconnect() { /* No resources are allocated. */ }
}

if (typeof window !== 'undefined') {
    globalThis.ResizeObserver = TestResizeObserver;
    window.ResizeObserver = TestResizeObserver;
}

afterEach(cleanup);
