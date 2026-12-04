-- Destructive fixture: runner admits only the labelled disposable recipes_test container.
-- Captured Auth/profile prerequisites only. No recipe capability is supplied here.
DROP SCHEMA IF EXISTS public CASCADE;
DROP SCHEMA IF EXISTS auth CASCADE;
CREATE SCHEMA public;
CREATE SCHEMA auth;
DO $$ BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
END $$;
GRANT USAGE ON SCHEMA public, auth TO authenticated, anon;
CREATE TABLE auth.users (id uuid PRIMARY KEY);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
CREATE TYPE public.user_role AS ENUM ('admin', 'member');
CREATE TYPE public.user_status AS ENUM ('pending', 'approved', 'rejected', 'blocked');
CREATE TABLE public.profiles (
    id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    username text UNIQUE NOT NULL CHECK (username ~ '^[a-z0-9_]{3,24}$'), role public.user_role NOT NULL DEFAULT 'member',
    status public.user_status NOT NULL DEFAULT 'pending', created_at timestamptz NOT NULL DEFAULT now(),
    reviewed_at timestamptz, reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL
);
CREATE FUNCTION public.is_approved() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT EXISTS (SELECT FROM public.profiles WHERE id = auth.uid() AND status = 'approved')
$$;
CREATE FUNCTION public.is_admin() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT EXISTS (SELECT FROM public.profiles WHERE id = auth.uid() AND role = 'admin' AND status = 'approved')
$$;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.profiles TO authenticated;
CREATE POLICY profiles_select_own ON public.profiles FOR SELECT TO authenticated USING (id = auth.uid());
CREATE POLICY profiles_select_admin ON public.profiles FOR SELECT TO authenticated USING (public.is_admin());
REVOKE ALL ON FUNCTION public.is_approved(), public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_approved(), public.is_admin() TO authenticated;
INSERT INTO auth.users SELECT ('00000000-0000-4000-8000-' || lpad(n::text,12,'0'))::uuid FROM generate_series(1,7) n;
INSERT INTO public.profiles(id,username,role,status)
SELECT id, 'test_' || right(id::text,1),
    CASE WHEN right(id::text,1) IN ('3','7') THEN 'admin'::public.user_role ELSE 'member'::public.user_role END,
    CASE right(id::text,1) WHEN '4' THEN 'pending'::public.user_status WHEN '5' THEN 'rejected'::public.user_status
        WHEN '6' THEN 'blocked'::public.user_status WHEN '7' THEN 'blocked'::public.user_status ELSE 'approved'::public.user_status END
FROM auth.users;
