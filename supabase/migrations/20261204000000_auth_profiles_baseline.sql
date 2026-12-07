-- Replay the application-owned Auth integration before the recipe migrations.
BEGIN;

SET LOCAL ROLE postgres;

CREATE TYPE public.user_role AS ENUM ('admin', 'member');
CREATE TYPE public.user_status AS ENUM ('pending', 'approved', 'rejected', 'blocked');

CREATE TABLE public.profiles (
    id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    username text NOT NULL UNIQUE CHECK (username ~ '^[a-z0-9_]{3,24}$'),
    role public.user_role NOT NULL DEFAULT 'member',
    status public.user_status NOT NULL DEFAULT 'pending',
    created_at timestamptz NOT NULL DEFAULT now(),
    reviewed_at timestamptz,
    reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL
);
CREATE INDEX profiles_status_idx ON public.profiles (status);

CREATE FUNCTION public.handle_new_user() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $function$
declare
    v_username text;
begin
    v_username := split_part(new.email, '@', 1);

    if new.email is null
       or new.email <> v_username || '@fcookbook.invalid'
       or v_username !~ '^[a-z0-9_]{3,24}$'
    then
        raise exception 'Invalid username identifier';
    end if;

    insert into public.profiles (
        id,
        username,
        role,
        status
    )
    values (
        new.id,
        v_username,
        'member',
        'pending'
    );

    return new;
end;
$function$;

CREATE FUNCTION public.is_admin() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $function$
    select exists (
        select 1
        from public.profiles
        where id = auth.uid()
          and role = 'admin'
          and status = 'approved'
    );
$function$;

CREATE FUNCTION public.is_approved() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $function$
    select exists (
        select 1
        from public.profiles
        where id = auth.uid()
          and status = 'approved'
    );
$function$;

CREATE FUNCTION public.review_user(p_user_id uuid, p_status public.user_status) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $function$
begin
    -- Check administrator permissions
    if not public.is_admin() then
        raise exception 'Access denied'
            using errcode = '42501';
    end if;

    -- Prevent invalid arguments
    if p_user_id is null or p_status is null then
        raise exception 'Invalid arguments'
            using errcode = '22023';
    end if;

    -- Update regular members only
    update public.profiles
    set
        status = p_status,
        reviewed_at = now(),
        reviewed_by = auth.uid()
    where id = p_user_id
      and role = 'member';

    if not found then
        raise exception
            'User not found or administrator is protected';
    end if;
end;
$function$;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY profiles_select_own ON public.profiles FOR SELECT TO authenticated
    USING (id = (SELECT auth.uid()));
CREATE POLICY profiles_select_admin ON public.profiles FOR SELECT TO authenticated
    USING ((SELECT public.is_admin()));

REVOKE ALL ON TABLE public.profiles FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.profiles TO authenticated;
GRANT TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.profiles TO service_role;

REVOKE ALL ON FUNCTION public.handle_new_user(), public.is_admin(), public.is_approved(),
    public.review_user(uuid, public.user_status) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_admin(), public.is_approved(),
    public.review_user(uuid, public.user_status) TO authenticated;

CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

COMMIT;
