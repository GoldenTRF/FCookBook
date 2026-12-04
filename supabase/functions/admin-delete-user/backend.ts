import type { SupabaseClient } from '@supabase/supabase-js';
import type { DeleteUserDependencies } from './handler.ts';

export function createDeleteUserDependencies(
    userClient: Pick<SupabaseClient, 'auth' | 'from'>,
    adminClient: Pick<SupabaseClient, 'auth'>
): DeleteUserDependencies {
    return {
        async verifyUser(token) {
            const { data, error } = await userClient.auth.getUser(token);
            return !error && data.user ? { id: data.user.id } : null;
        },
        async getProfile(id) {
            const { data, error } = await userClient.from('profiles').select('id, role, status').eq('id', id).maybeSingle();
            if (error) throw error;
            return data;
        },
        async deleteUser(id) {
            const { error } = await adminClient.auth.admin.deleteUser(id, false);
            if (error) throw error;
        }
    };
}
