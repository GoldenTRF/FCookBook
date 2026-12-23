import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Input } from '../src/components/ui/input';

// Issue #128 (owner decision 2026-12-22, Figma 0.5.0 form components): the shared Input follows the field border
// scheme: --input at rest, --muted-foreground on hover, --ring on focus, --destructive on error in both themes.
// jsdom computes neither :hover nor CSS variables, so the state mapping is asserted as the rendered class contract.
describe('issue #128 shared Input border states', () => {
    it('uses the input, hover, ring and destructive borders', () => {
        render(<Input aria-label="Почта" />);
        const classes = screen.getByRole('textbox', { name: 'Почта' }).className.split(/\s+/);
        expect(classes).toEqual(expect.arrayContaining(['border-input', 'hover:border-muted-foreground', 'focus-visible:border-ring',
            'aria-invalid:border-destructive', 'disabled:opacity-50']));
        // The error border stays full destructive in the dark theme as well.
        expect(classes).not.toContain('dark:aria-invalid:border-destructive/50');
    });
});
