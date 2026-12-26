import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { AuthCard } from '@/components/common/AuthCard';
import { PasswordInput } from '@/components/common/PasswordInput';
import { ThemeSwitcher } from '@/components/common/ThemeSwitcher';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Input } from '@/components/ui/input';
import { AuthLayout } from '@/layouts/AuthLayout';
import { LoginPage } from '@/pages/auth/LoginPage';
import { RegisterPage } from '@/pages/auth/RegisterPage';
import { deferred } from './authFixtures';
import { makeAuth, renderWithAuth } from './renderWithAuth';

// docs/ui-specs/login-register.md (#181). jsdom has no stylesheet and no media queries, so the look is asserted as the
// rendered token-class contract (as in inputBorders/buttonVariants), and structure through roles and names.
const classes = (element: Element | null) => element?.getAttribute('class')?.split(/\s+/) ?? [];

const authFieldClasses = ['h-11', 'sm:h-10', 'w-full', 'rounded-(--radius-control)', 'border', 'border-input', 'bg-card', 'dark:bg-card', 'pl-3',
    'text-base', 'hover:border-muted-foreground', 'focus-visible:border-ring', 'aria-invalid:border-destructive', 'disabled:opacity-50', 'disabled:bg-card'];

function expectAuthField(control: HTMLElement) {
    expect(classes(control)).toEqual(expect.arrayContaining(authFieldClasses));
    expect(classes(control)).not.toContain('disabled:bg-input/50');
    expect(control.getAttribute('placeholder')).toBeNull();
}

function expectSubmitButton(button: HTMLElement) {
    expect(classes(button)).toEqual(expect.arrayContaining(['h-11', 'sm:h-10', 'w-full', 'rounded-(--radius-control)', 'text-sm', 'bg-primary',
        'text-primary-foreground', 'hover:bg-primary-hover', 'disabled:opacity-50']));
    expect(classes(button)).not.toContain('h-12');
    expect(classes(button)).not.toContain('text-base');
}

function expectSwitchRow(block: HTMLElement, lead: string, linkName: string) {
    const link = within(block).getByRole('link', { name: linkName });
    const row = link.parentElement!;
    // UI-005, UI-017: the switch row is its own block section, after the form.
    expect(row.parentElement).toBe(block);
    expect(row.previousElementSibling?.querySelector(':scope > form')).toBeTruthy();
    expect(row.textContent).toBe(`${lead} ${linkName}`);
    expect(classes(row)).toEqual(expect.arrayContaining(['text-center', 'text-sm', 'text-muted-foreground']));
    expect(classes(link)).toEqual(expect.arrayContaining(['font-medium', 'text-primary-hover', 'underline-offset-4', 'hover:underline']));
    expect(classes(link)).not.toContain('text-primary');
    return link;
}

// UI-030: Tab walks the whole page from the shell header through the block; nothing is skipped or reordered.
async function expectTabOrder(expected: HTMLElement[]) {
    const [logo, theme] = screen.getByRole('banner').querySelectorAll('a, button');
    expect(logo.tagName).toBe('A');
    expect(theme.tagName).toBe('BUTTON');
    const order: (Element | null)[] = [];
    for (let step = 0; step < expected.length + 2; step++) { await userEvent.tab(); order.push(document.activeElement); }
    expect(order).toEqual([logo, theme, ...expected]);
}

describe('login-register UI-001..UI-007 auth shell', () => {
    it('UI-001 UI-002 UI-004 UI-007 keeps the page frame, header, main and footer paddings and widths', () => {
        renderWithAuth(<AuthLayout><h1>Вход</h1></AuthLayout>);
        const header = screen.getByRole('banner');
        expect(classes(header)).toEqual(expect.arrayContaining(['max-w-7xl', 'mx-auto', 'justify-between', 'items-center', 'px-5', 'py-5', 'sm:px-8', 'sm:py-7']));
        expect(classes(header.parentElement)).toEqual(expect.arrayContaining(['flex', 'min-h-svh', 'flex-col']));
        const main = screen.getByRole('main');
        expect(classes(main)).toEqual(expect.arrayContaining(['flex-1', 'items-center', 'justify-center', 'px-4', 'py-6', 'sm:px-6', 'sm:py-10']));
        expect(classes(main.firstElementChild)).toEqual(expect.arrayContaining(['w-full', 'max-w-md']));
        const footer = screen.getByRole('contentinfo');
        expect(footer.textContent).toBe('Любимые рецепты. Близкие люди.');
        expect(classes(footer)).toEqual(expect.arrayContaining(['text-center', 'text-sm', 'text-muted-foreground', 'px-5', 'py-6']));
    });
    it('UI-005 renders a tonal block without border or shadow, sections 24 px apart, padding 32/24/32', () => {
        render(<AuthCard title="Вход" description="Описание" footer={<p>Переход</p>}><form aria-label="Форма" /></AuthCard>);
        const block = screen.getByRole('region', { name: 'Вход' });
        expect(classes(block)).toEqual(expect.arrayContaining(['bg-sidebar', 'rounded-md', 'flex', 'flex-col', 'gap-6', 'py-8', 'px-6', 'sm:px-8']));
        expect(classes(block).some(name => name === 'border' || name.startsWith('shadow') || name.startsWith('ring'))).toBe(false);
        const sections = [...block.children];
        expect(sections).toHaveLength(3);
        expect(within(sections[1] as HTMLElement).getByRole('form', { name: 'Форма' })).toBeTruthy();
        expect(sections[2].textContent).toBe('Переход');
    });
    it('UI-006 shows the only h1 in Lora SemiBold 30/37.5 at every breakpoint and a muted 14/22.75 description', () => {
        render(<AuthCard title="Создание аккаунта" description="После регистрации">{null}</AuthCard>);
        const heading = screen.getByRole('heading', { level: 1, name: 'Создание аккаунта' });
        expect(classes(heading)).toEqual(expect.arrayContaining(['font-serif', 'font-semibold', 'text-[30px]/[37.5px]', 'tracking-[-0.025em]',
            'text-foreground', 'wrap-anywhere']));
        expect(classes(heading).some(name => name.startsWith('sm:text-') || name === 'truncate')).toBe(false);
        const description = screen.getByText('После регистрации');
        expect(classes(description)).toEqual(expect.arrayContaining(['text-sm', 'leading-relaxed', 'text-muted-foreground']));
        expect(classes(heading.parentElement)).toEqual(expect.arrayContaining(['flex', 'flex-col', 'gap-3']));
        expect(description.previousElementSibling).toBe(heading);
    });
});

describe('login-register UI-003 theme switcher trigger', () => {
    it('is a 44 px ghost icon button with the control radius and a foreground icon', () => {
        renderWithAuth(<ThemeSwitcher />);
        const trigger = screen.getByRole('button', { name: 'Выбрать тему' });
        expect(classes(trigger)).toEqual(expect.arrayContaining(['size-11', 'rounded-(--radius-control)', 'text-foreground', 'hover:bg-muted']));
        expect(classes(trigger)).not.toContain('rounded-lg');
    });
});

describe('login-register UI-011 UI-012 UI-034 auth Input variant', () => {
    it('UI-011 UI-012 gives the auth field radius 5, card fill, 12 px insets, 44/40 px height and ADR 0020 borders', () => {
        render(<Input variant="auth" aria-label="Имя" />);
        const field = screen.getByRole('textbox', { name: 'Имя' });
        expectAuthField(field);
        expect(classes(field)).toContain('pr-3');
    });
    it('UI-034 leaves the default Input look unchanged', () => {
        render(<Input aria-label="Название" />);
        const field = screen.getByRole('textbox', { name: 'Название' });
        expect(classes(field)).toEqual(expect.arrayContaining(['h-11', 'rounded-lg', 'bg-transparent', 'px-2.5', 'disabled:bg-input/50', 'dark:bg-input/30']));
        expect(classes(field)).not.toContain('bg-card');
        expect(classes(field)).not.toContain('sm:h-10');
    });
});

describe('login-register UI-013 password visibility toggle', () => {
    it('uses the auth field and a field-height toggle with radius 5, ghost hover and the icon colour', () => {
        render(<PasswordInput aria-label="Пароль" />);
        const field = screen.getByLabelText('Пароль');
        expectAuthField(field);
        // The value ends at the toggle's left edge.
        expect(classes(field)).toEqual(expect.arrayContaining(['pr-11', 'sm:pr-10']));
        const toggle = screen.getByRole('button', { name: 'Показать пароль' });
        expect(classes(toggle)).toEqual(expect.arrayContaining(['absolute', 'top-0', 'right-0', 'size-11', 'sm:size-10', 'rounded-(--radius-control)',
            'text-icon', 'hover:bg-muted', 'focus-visible:ring-3']));
        expect(classes(toggle)).not.toContain('text-muted-foreground');
        expect(toggle.getAttribute('aria-pressed')).toBe('false');
    });
    it('disables the toggle together with its field', () => {
        render(<PasswordInput aria-label="Пароль" disabled />);
        expect((screen.getByRole('button', { name: 'Показать пароль' }) as HTMLButtonElement).disabled).toBe(true);
    });
});

describe('login-register UI-018..UI-020 tonal alerts', () => {
    it('UI-018 UI-019 offers a borderless soft destructive alert', () => {
        render(<Alert variant="destructive-soft"><AlertDescription>Ошибка входа</AlertDescription></Alert>);
        const alert = screen.getByRole('alert');
        expect(classes(alert)).toEqual(expect.arrayContaining(['w-full', 'rounded-[8px]', 'border-0', 'px-4', 'py-3', 'text-sm', 'bg-destructive-soft',
            'text-destructive', '*:data-[slot=alert-description]:text-destructive']));
        expect(classes(alert)).not.toContain('border');
    });
    it('UI-018 UI-020 offers a borderless success alert', () => {
        render(<Alert variant="success"><AlertDescription>Аккаунт создан</AlertDescription></Alert>);
        const alert = screen.getByRole('alert');
        expect(classes(alert)).toEqual(expect.arrayContaining(['rounded-[8px]', 'border-0', 'px-4', 'py-3', 'bg-sidebar-active-item', 'text-foreground',
            '*:data-[slot=alert-description]:text-foreground']));
    });
    it('UI-034 keeps the default and destructive alerts unchanged', () => {
        render(<><Alert><AlertDescription>Обычное</AlertDescription></Alert><Alert variant="destructive"><AlertDescription>Ошибка</AlertDescription></Alert></>);
        const [plain, destructive] = screen.getAllByRole('alert');
        expect(classes(plain)).toEqual(expect.arrayContaining(['border', 'rounded-lg', 'px-2.5', 'py-2', 'bg-card']));
        expect(classes(destructive)).toEqual(expect.arrayContaining(['border', 'rounded-lg', 'bg-card', 'text-destructive']));
    });
});

describe('login-register login page', () => {
    it('UI-005 UI-011 UI-015 UI-017 UI-022 lays out the login block, fields, button, version and switch row', () => {
        renderWithAuth(<LoginPage />, makeAuth(), { pathname: '/login', state: { from: '/recipes' } });
        const block = screen.getByRole('region', { name: 'Вход' });
        expect(within(block).getByText('Ваша семейная книга рецептов — всегда под рукой.')).toBeTruthy();
        expectAuthField(screen.getByLabelText('Имя пользователя'));
        expect(classes(screen.getByLabelText('Имя пользователя'))).toContain('pr-3');
        expectAuthField(screen.getByLabelText('Пароль', { exact: true }));
        const submit = screen.getByRole('button', { name: 'Войти' });
        expectSubmitButton(submit);
        expect(submit.nextElementSibling?.textContent).toMatch(/^v\d/);
        const link = expectSwitchRow(block, 'Нет аккаунта?', 'Зарегистрироваться');
        expect(link.getAttribute('href')).toBe('/register');
    });
    it('UI-019 shows the server error as a soft destructive alert', async () => {
        renderWithAuth(<LoginPage />, makeAuth({ signIn: vi.fn().mockRejectedValue({ code: 'invalid_credentials' }) }));
        fireEvent.change(screen.getByLabelText('Имя пользователя'), { target: { value: 'member_1' } });
        fireEvent.change(screen.getByLabelText('Пароль', { exact: true }), { target: { value: 'password123' } });
        await userEvent.click(screen.getByRole('button', { name: 'Войти' }));
        const alert = await screen.findByRole('alert');
        expect(alert.textContent).toBe('Неверное имя пользователя или пароль.');
        expect(classes(alert)).toEqual(expect.arrayContaining(['bg-destructive-soft', 'text-destructive']));
    });
    it('UI-020 UI-021 shows the registration alert, then the session status, as the first form items', () => {
        renderWithAuth(<LoginPage />, makeAuth({ isLoading: true }), { pathname: '/login', state: { registrationComplete: true } });
        const form = screen.getByRole('form', { name: 'Форма входа' });
        const alert = screen.getByRole('alert');
        expect(alert.textContent).toBe('Аккаунт создан. Войдите, чтобы проверить статус заявки.');
        expect(classes(alert)).toEqual(expect.arrayContaining(['bg-sidebar-active-item', 'text-foreground']));
        const status = screen.getByRole('status');
        expect(form.firstElementChild).toBe(alert);
        expect(alert.nextElementSibling).toBe(status);
        expect(classes(status)).toEqual(expect.arrayContaining(['text-sm', 'text-muted-foreground']));
        expect(classes(form)).toContain('space-y-5');
        expect(form.getAttribute('aria-busy')).toBe('true');
        for (const control of [screen.getByLabelText('Имя пользователя'), screen.getByLabelText('Пароль', { exact: true }),
            screen.getByRole('button', { name: 'Показать пароль' }), screen.getByRole('button', { name: 'Войти' })]) {
            expect((control as HTMLInputElement).disabled).toBe(true);
        }
    });
    it('UI-024 UI-017 keeps the switch link active while signing in', async () => {
        const pending = deferred<void>();
        renderWithAuth(<LoginPage />, makeAuth({ signIn: vi.fn().mockReturnValue(pending.promise) }));
        fireEvent.change(screen.getByLabelText('Имя пользователя'), { target: { value: 'member_1' } });
        fireEvent.change(screen.getByLabelText('Пароль', { exact: true }), { target: { value: 'password123' } });
        fireEvent.submit(screen.getByRole('form', { name: 'Форма входа' }));
        expect((await screen.findByRole('button', { name: 'Входим…' }) as HTMLButtonElement).disabled).toBe(true);
        expect((screen.getByRole('button', { name: 'Показать пароль' }) as HTMLButtonElement).disabled).toBe(true);
        expect(screen.getByRole('link', { name: 'Зарегистрироваться' }).getAttribute('aria-disabled')).toBeNull();
        await act(async () => pending.resolve());
    });
    it('UI-030 tabs through logo, theme switcher, username, password, its toggle, submit and the switch link', async () => {
        renderWithAuth(<AuthLayout><LoginPage /></AuthLayout>, makeAuth(), '/login');
        await expectTabOrder([screen.getByLabelText('Имя пользователя'), screen.getByLabelText('Пароль', { exact: true }),
            screen.getByRole('button', { name: 'Показать пароль' }), screen.getByRole('button', { name: 'Войти' }),
            screen.getByRole('link', { name: 'Зарегистрироваться' })]);
    });
});

describe('login-register registration page', () => {
    function show(auth = makeAuth()) {
        return renderWithAuth(<Routes><Route path="/register" element={<RegisterPage />} /></Routes>, auth, '/register');
    }
    it('UI-005 UI-011 UI-015 UI-016 UI-017 UI-025 lays out the registration block without a version line', () => {
        show();
        const block = screen.getByRole('region', { name: 'Создание аккаунта' });
        expectAuthField(screen.getByLabelText('Имя пользователя'));
        expectAuthField(screen.getByLabelText('Пароль', { exact: true }));
        expectAuthField(screen.getByLabelText('Повторите пароль'));
        expectSubmitButton(screen.getByRole('button', { name: 'Создать аккаунт' }));
        expect(within(block).queryByText(/^v\d/)).toBeNull();
        const link = expectSwitchRow(block, 'Уже есть аккаунт?', 'Войти');
        expect(link.getAttribute('href')).toBe('/login');
    });
    it('UI-019 UI-021 shows the session status first and the server error as a soft destructive alert', async () => {
        const { rerenderAuth } = show(makeAuth({ isLoading: true }));
        const form = screen.getByRole('form', { name: 'Форма регистрации' });
        expect(form.firstElementChild).toBe(screen.getByRole('status'));
        rerenderAuth(makeAuth({ signUp: vi.fn().mockRejectedValue({ code: 'user_already_exists' }) }));
        fireEvent.change(screen.getByLabelText('Имя пользователя'), { target: { value: 'member_1' } });
        fireEvent.change(screen.getByLabelText('Пароль', { exact: true }), { target: { value: 'password123' } });
        fireEvent.change(screen.getByLabelText('Повторите пароль'), { target: { value: 'password123' } });
        await userEvent.click(screen.getByRole('button', { name: 'Создать аккаунт' }));
        const alert = await screen.findByRole('alert');
        expect(alert.textContent).toBe('Не удалось создать аккаунт с этим именем. Попробуйте другое.');
        expect(classes(alert)).toEqual(expect.arrayContaining(['bg-destructive-soft', 'text-destructive']));
        expect(form.firstElementChild).toBe(alert);
    });
    it('UI-030 tabs through logo, theme switcher, both password fields with their toggles, submit and the switch link', async () => {
        renderWithAuth(<AuthLayout><Routes><Route path="/register" element={<RegisterPage />} /></Routes></AuthLayout>, makeAuth(), '/register');
        await expectTabOrder([screen.getByLabelText('Имя пользователя'), screen.getByLabelText('Пароль', { exact: true }),
            screen.getByRole('button', { name: 'Показать пароль' }), screen.getByLabelText('Повторите пароль'),
            screen.getByRole('button', { name: 'Показать подтверждение пароля' }), screen.getByRole('button', { name: 'Создать аккаунт' }),
            screen.getByRole('link', { name: 'Войти' })]);
    });
});
