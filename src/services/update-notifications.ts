import { supabase } from '../lib/supabase';
import { isNewerVersion, parseVersion } from '../lib/versions';

function isPlainVersion(value: unknown): value is string {
    return typeof value === 'string' && parseVersion(value) !== null;
}

/**
 * Highest app version the signed-in account has seen on the News page, or null when it has none yet.
 * The database authorizes the caller (approved own account only). Throws on denial, transport or shape failure.
 */
export async function getAcknowledgedVersion(): Promise<string | null> {
    const { data, error } = await supabase.rpc('get_update_acknowledgement');
    if (error) throw new Error('Update acknowledgement could not be read', { cause: error });
    if (data !== null && !isPlainVersion(data)) throw new Error('Update acknowledgement is malformed');
    return data;
}

/**
 * Records that the account has seen `version`. The database never lowers the stored value, so the result is the
 * stored maximum (equal to or newer than `version`). Throws on invalid input, denial, transport or shape failure.
 */
export async function acknowledgeVersion(version: string): Promise<string> {
    if (!isPlainVersion(version)) throw new Error('Invalid app version');
    const { data, error } = await supabase.rpc('acknowledge_update', { p_version: version });
    if (error) throw new Error('Update acknowledgement could not be saved', { cause: error });
    if (!isPlainVersion(data) || isNewerVersion(version, data)) {
        throw new Error('Update acknowledgement was not confirmed');
    }
    return data;
}

/**
 * Version of the currently deployed frontend from the release artifact's `/version.json`, bypassing the HTTP cache.
 * Returns null whenever it is unavailable (local development, non-OK response, non-JSON body such as an HTML
 * fallback, invalid version, network error or abort); never throws.
 */
export async function fetchDeployedVersion(signal?: AbortSignal): Promise<string | null> {
    try {
        const response = await fetch('/version.json', { cache: 'no-store', signal });
        if (!response.ok) return null;
        const body: unknown = await response.json();
        if (typeof body !== 'object' || body === null || !('version' in body)) return null;
        return isPlainVersion(body.version) ? body.version : null;
    } catch {
        return null;
    }
}

export const updateNotificationService = { getAcknowledgedVersion, acknowledgeVersion, fetchDeployedVersion };
