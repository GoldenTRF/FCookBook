export interface DeleteUserProfile {
    id: string;
    role: string;
    status: string;
}

export interface DeleteUserDependencies {
    verifyUser(token: string): Promise<{ id: string } | null>;
    getProfile(id: string): Promise<DeleteUserProfile | null>;
    deleteUser(id: string): Promise<void>;
}

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, content-type, apikey, x-client-info'
};

function json(body: object, status = 200): Response {
    return Response.json(body, { status, headers: corsHeaders });
}

export function createDeleteUserHandler(dependencies: DeleteUserDependencies) {
    return async (request: Request): Promise<Response> => {
        if (request.method === 'OPTIONS') {
            return new Response(null, { status: 204, headers: corsHeaders });
        }
        if (request.method !== 'POST') {
            return Response.json({ error: 'Method not allowed.' }, {
                status: 405, headers: { ...corsHeaders, Allow: 'POST, OPTIONS' }
            });
        }
        try {
            const authorization = request.headers.get('Authorization') ?? '';
            const bearer = /^Bearer ([^\s]+)$/i.exec(authorization);
            if (!bearer) {
                return json({ error: 'Authentication required.' }, 401);
            }
            const user = await dependencies.verifyUser(bearer[1]);
            if (!user) {
                return json({ error: 'Authentication required.' }, 401);
            }
            const actor = await dependencies.getProfile(user.id);
            if (!actor || actor.id !== user.id || actor.role !== 'admin' || actor.status !== 'approved') {
                return json({ error: 'Administrator access required.' }, 403);
            }
            if (request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
                return json({ error: 'JSON content type required.' }, 400);
            }
            let body: unknown;
            try {
                body = await request.json();
            } catch {
                return json({ error: 'A valid userId is required.' }, 400);
            }
            if (!body || typeof body !== 'object' || !('userId' in body) ||
                typeof body.userId !== 'string' ||
                !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.userId)) {
                return json({ error: 'A valid userId is required.' }, 400);
            }
            if (body.userId === user.id) {
                return json({ error: 'This account cannot be deleted.' }, 403);
            }
            const target = await dependencies.getProfile(body.userId);
            if (!target) {
                return json({ error: 'User not found.' }, 404);
            }
            if (target.id !== body.userId || target.role !== 'member' ||
                !['approved', 'rejected', 'blocked'].includes(target.status)) {
                return json({ error: 'This account cannot be deleted.' }, 403);
            }
            await dependencies.deleteUser(target.id);
            return json({ deleted: true });
        } catch {
            return json({ error: 'User deletion failed.' }, 500);
        }
    };
}
