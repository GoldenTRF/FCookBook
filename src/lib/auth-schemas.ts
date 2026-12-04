import { z } from 'zod';
import { MIN_PASSWORD_LENGTH, normalizeUsername, USERNAME_PATTERN } from './auth-rules';
import { PASSWORD_MESSAGE, USERNAME_MESSAGE } from './auth-errors';

const username = z.string().transform(normalizeUsername).pipe(z.string().regex(USERNAME_PATTERN, USERNAME_MESSAGE));
export const loginSchema = z.object({ username, password: z.string().min(1, 'Введите пароль.') });
export const registrationSchema = loginSchema.extend({
    password: z.string().min(MIN_PASSWORD_LENGTH, PASSWORD_MESSAGE),
    confirmPassword: z.string().min(1, 'Повторите пароль.')
}).refine(values => values.password === values.confirmPassword, {
    message: 'Пароли не совпадают.', path: ['confirmPassword']
});
