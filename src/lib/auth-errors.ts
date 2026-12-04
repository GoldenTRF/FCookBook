import { MIN_PASSWORD_LENGTH } from './auth-rules';

export const USERNAME_MESSAGE = 'Имя должно содержать от 3 до 24 латинских букв, цифр или знаков подчёркивания.';
export const PASSWORD_MESSAGE = `Пароль должен содержать не менее ${MIN_PASSWORD_LENGTH} символов.`;

const messages: Record<string, string> = {
    invalid_credentials: 'Неверное имя пользователя или пароль.',
    user_already_exists: 'Не удалось создать аккаунт с этим именем. Попробуйте другое.',
    email_exists: 'Не удалось создать аккаунт с этим именем. Попробуйте другое.',
    weak_password: 'Пароль не соответствует требованиям безопасности.',
    over_request_rate_limit: 'Слишком много попыток. Подождите и повторите позже.'
};

export function authErrorMessage(error: unknown): string {
    if (error && typeof error === 'object') {
        if ('code' in error && typeof error.code === 'string' && Object.hasOwn(messages, error.code)) return messages[error.code];
        if ('status' in error && error.status === 429) return messages.over_request_rate_limit;
        if (('name' in error && error.name === 'AuthRetryableFetchError') ||
            (error instanceof TypeError && /fetch|network/i.test(error.message))) {
            return 'Нет соединения с сервером. Проверьте интернет и повторите попытку.';
        }
    }
    // These messages are owned by our service, not English backend responses.
    if (error instanceof Error && error.message === 'Invalid username format') {
        return USERNAME_MESSAGE;
    }
    if (error instanceof Error && error.message === `Password must contain at least ${MIN_PASSWORD_LENGTH} characters`) {
        return PASSWORD_MESSAGE;
    }
    return 'Не удалось выполнить действие. Попробуйте позже.';
}
