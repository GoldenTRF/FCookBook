import { describe, expect, it } from 'vitest';
import { loginSchema, registrationSchema } from '@/lib/auth-schemas';

describe('authentication form contracts', () => {
    it('normalizes usernames using the existing service rules', () => {
        expect(loginSchema.parse({ username: '  Member_1 ', password: 'password' }))
            .toEqual({ username: 'member_1', password: 'password' });
    });
    it.each(['ab', 'abcdefghijklmnopqrstuvwxy', 'имя', 'bad-name', ''])('rejects invalid username %s', username => {
        expect(loginSchema.safeParse({ username, password: 'password' }).success).toBe(false);
    });
    it('requires a password for login without changing the service password contract', () => {
        expect(loginSchema.safeParse({ username: 'member_1', password: '' }).success).toBe(false);
        expect(loginSchema.safeParse({ username: 'member_1', password: 'short' }).success).toBe(true);
    });
    it('requires eight characters when registering', () => {
        expect(registrationSchema.safeParse({ username: 'abc', password: '1234567', confirmPassword: '1234567' }).success).toBe(false);
        expect(registrationSchema.safeParse({ username: 'abc', password: '12345678', confirmPassword: '12345678' }).success).toBe(true);
    });
    it('associates a mismatch with password confirmation', () => {
        const result = registrationSchema.safeParse({ username: 'abc', password: 'password', confirmPassword: 'different' });
        expect(result.success).toBe(false);
        if (!result.success) expect(result.error.issues).toContainEqual(expect.objectContaining({ path: ['confirmPassword'], message: 'Пароли не совпадают.' }));
    });
});
