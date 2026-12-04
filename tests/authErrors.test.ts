import { describe, expect, it } from 'vitest';
import { authErrorMessage } from '@/lib/auth-errors';

describe('safe Russian authentication messages', () => {
    it.each([
        [{ code: 'invalid_credentials', message: 'Raw internal details' }, 'Неверное имя пользователя или пароль.'],
        [{ code: 'user_already_exists' }, 'Не удалось создать аккаунт с этим именем. Попробуйте другое.'],
        [{ code: 'email_exists' }, 'Не удалось создать аккаунт с этим именем. Попробуйте другое.'],
        [{ code: 'weak_password' }, 'Пароль не соответствует требованиям безопасности.'],
        [{ code: 'over_request_rate_limit' }, 'Слишком много попыток. Подождите и повторите позже.'],
        [{ status: 429 }, 'Слишком много попыток. Подождите и повторите позже.'],
        [{ name: 'AuthRetryableFetchError' }, 'Нет соединения с сервером. Проверьте интернет и повторите попытку.'],
        [new TypeError('Failed to fetch'), 'Нет соединения с сервером. Проверьте интернет и повторите попытку.'],
        [new Error('Invalid username format'), 'Имя должно содержать от 3 до 24 латинских букв, цифр или знаков подчёркивания.'],
        [new Error('Password must contain at least 8 characters'), 'Пароль должен содержать не менее 8 символов.']
    ])('translates a known failure %s', (error, message) => expect(authErrorMessage(error)).toBe(message));
    it.each([null, undefined, { message: 'secret-backend-token' }, new Error('secret-backend-token'),
        { code: 'unknown_backend_code' }, { code: 'toString' }, { code: '__proto__' }])(
        'uses a safe fallback for unknown errors', error => expect(authErrorMessage(error)).toBe('Не удалось выполнить действие. Попробуйте позже.')
    );
});
