import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Button } from '@/components/ui/button';

// account-page UI-019: the shared button's `destructive-outline` variant. jsdom has no stylesheet, so the states are
// asserted as token classes.
const classes = (element: Element) => element.getAttribute('class')?.split(/\s+/) ?? [];

describe('shared button variants', () => {
    it('UI-019 offers a destructive outline variant with soft hover, darker pressed and an outer focus ring', () => {
        render(<Button variant="destructive-outline">Выйти</Button>);
        const button = screen.getByRole('button', { name: 'Выйти' });
        expect(button.getAttribute('data-variant')).toBe('destructive-outline');
        expect(classes(button)).toEqual(expect.arrayContaining(['border-destructive', 'bg-card', 'text-destructive', 'hover:bg-destructive-soft',
            'active:border-destructive-hover', 'active:bg-destructive-soft', 'active:text-destructive-hover', 'focus-visible:ring-0',
            'focus-visible:outline-2', 'focus-visible:outline-solid', 'focus-visible:outline-offset-2', 'focus-visible:outline-ring',
            'disabled:opacity-50']));
        expect(classes(button)).not.toContain('focus-visible:ring-3');
        expect(classes(button)).not.toContain('focus-visible:border-ring');
    });
    it('UI-019 keeps the existing variants unchanged', () => {
        render(<><Button>Основная</Button><Button variant="outline">Контур</Button></>);
        expect(classes(screen.getByRole('button', { name: 'Основная' }))).toEqual(expect.arrayContaining(['bg-primary', 'text-primary-foreground',
            'hover:bg-primary-hover', 'focus-visible:ring-3']));
        expect(classes(screen.getByRole('button', { name: 'Контур' }))).toEqual(expect.arrayContaining(['border-border', 'bg-background', 'hover:bg-muted']));
    });
});
