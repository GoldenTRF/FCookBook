import { supabase } from '../lib/supabase';

async function deleteUser(userId: string): Promise<void> {
    const { data, error } = await supabase.functions.invoke('admin-delete-user', { body: { userId } });
    if (error) throw error;
    if (!data || data.deleted !== true) throw new Error('Account deletion was not confirmed');
}

export const adminUsersService = { deleteUser };
