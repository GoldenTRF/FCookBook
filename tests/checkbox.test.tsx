import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Checkbox } from '@/components/ui/checkbox';

// docs/ui-specs/recipe-groups-dialog.md UI-010, UI-011 (Figma Checkbox 365:22814): a native checkbox drawn as a 20px box.
// jsdom has no layout or :checked styling, so the look is a class contract; pixels and the dark theme need a browser check.
const classes = (element: Element | null | undefined) => element?.getAttribute('class')?.split(/\s+/) ?? [];

describe('Checkbox (recipe-groups-dialog)', () => {
    it('UI-011 is a native checkbox that keeps its props, ref and Space toggling', async () => {
        const onChange = vi.fn();
        const ref = createRef<HTMLInputElement>();
        render(<Checkbox ref={ref} aria-label="Дачное 12/50" defaultChecked={false} onChange={onChange} />);
        const box = screen.getByRole<HTMLInputElement>('checkbox', { name: 'Дачное 12/50' });
        expect(box.type).toBe('checkbox');
        expect(ref.current).toBe(box);
        box.focus();
        await userEvent.setup().keyboard(' ');
        expect(box.checked).toBe(true);
        expect(onChange).toHaveBeenCalledTimes(1);
    });
    it('UI-010 draws a 20px box with radius 5, --card fill and a 1.5px --input border; checked --primary with a 14px check', () => {
        render(<Checkbox aria-label="Дачное" className="extra" />);
        const box = screen.getByRole('checkbox', { name: 'Дачное' });
        expect(classes(box)).toEqual(expect.arrayContaining([
            'appearance-none', 'size-5', 'rounded-(--radius-control)', 'border-[1.5px]', 'border-input', 'bg-card',
            'checked:border-primary', 'checked:bg-primary', 'hover:border-primary', 'checked:hover:bg-primary-hover', 'checked:hover:border-primary-hover', 'extra'
        ]));
        const check = box.parentElement?.querySelector('svg');
        expect(check?.getAttribute('aria-hidden')).toBe('true');
        expect(classes(check)).toEqual(expect.arrayContaining(['lucide-check', 'size-3.5', 'text-primary-foreground', 'peer-checked:block', 'hidden']));
    });
    it('UI-010 shows the --ring focus ring for keyboard focus only', () => {
        render(<Checkbox aria-label="Дачное" />);
        expect(classes(screen.getByRole('checkbox'))).toEqual(expect.arrayContaining(['focus-visible:outline-2', 'focus-visible:outline-solid',
            'focus-visible:outline-offset-2', 'focus-visible:outline-ring', 'outline-none']));
    });
});
