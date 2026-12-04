import { defineConfig } from 'vitest/config';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig({
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    oxc: { jsx: { runtime: 'automatic' } },
    test: {
        environment: 'jsdom',
        setupFiles: ['./tests/setup.ts'],
        clearMocks: true
    }
});
