import { createClient } from '@supabase/supabase-js';
import { createDeleteUserDependencies } from './backend.ts';
import { createDeleteUserHandler } from './handler.ts';

declare const Deno: {
    env: { get(name: string): string | undefined };
    serve(handler: (request: Request) => Promise<Response>): void;
};

const url = Deno.env.get('SUPABASE_URL');
const publicKey = Deno.env.get('SUPABASE_ANON_KEY');
const secretKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
if (!url || !publicKey || !secretKey) throw new Error('Missing Supabase server configuration');
const auth = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };

Deno.serve(request => {
    const userClient = createClient(url, publicKey, {
        auth,
        global: { headers: { Authorization: request.headers.get('Authorization') ?? '' } }
    });
    const adminClient = createClient(url, secretKey, { auth });
    return createDeleteUserHandler(createDeleteUserDependencies(userClient, adminClient))(request);
});
