-- Issue #19: per-account highest app version seen on the News page (unread-news indicator across devices).
BEGIN;

CREATE TABLE public.update_acknowledgements (
    user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    version text NOT NULL CHECK (
        version ~ '^(0|[1-9][0-9]*)[.](0|[1-9][0-9]*)[.](0|[1-9][0-9]*)$'
        AND version !~ '[^0-9.]'
    )
);

-- The browser accesses this preference only through the own-account RPCs.
-- No table policies or direct grants are needed, including for admins and service_role.
ALTER TABLE public.update_acknowledgements ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.update_acknowledgements FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.get_update_acknowledgement() RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE result text;
BEGIN
    -- One statement reads approval and preference from the same snapshot.
    SELECT acknowledgement.version INTO result
    FROM public.profiles profile
    LEFT JOIN public.update_acknowledgements acknowledgement ON acknowledgement.user_id = profile.id
    WHERE profile.id = auth.uid() AND profile.status = 'approved';
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Update acknowledgement access denied' USING ERRCODE = '42501';
    END IF;
    RETURN result;
END;
$$;

CREATE FUNCTION public.acknowledge_update(p_version text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE caller uuid := auth.uid(); result text;
BEGIN
    IF NOT EXISTS (SELECT FROM public.profiles WHERE id = caller AND status = 'approved') THEN
        RAISE EXCEPTION 'Update acknowledgement access denied' USING ERRCODE = '42501';
    END IF;
    IF p_version IS NULL
        OR p_version !~ '^(0|[1-9][0-9]*)[.](0|[1-9][0-9]*)[.](0|[1-9][0-9]*)$'
        OR p_version ~ '[^0-9.]' THEN
        RAISE EXCEPTION 'Invalid update version' USING ERRCODE = '22023';
    END IF;

    -- ON CONFLICT serializes initial inserts and updates for this account.
    -- Decimal digit length followed by C-collated digits compares each numeric
    -- component without integer overflow or an artificial version-number limit.
    -- Always return the stored maximum, including for same/older requests.
    INSERT INTO public.update_acknowledgements AS previous (user_id, version)
    VALUES (caller, p_version)
    ON CONFLICT (user_id) DO UPDATE SET version = CASE WHEN
        ROW(
            length(split_part(EXCLUDED.version, '.', 1)), split_part(EXCLUDED.version, '.', 1) COLLATE pg_catalog."C",
            length(split_part(EXCLUDED.version, '.', 2)), split_part(EXCLUDED.version, '.', 2) COLLATE pg_catalog."C",
            length(split_part(EXCLUDED.version, '.', 3)), split_part(EXCLUDED.version, '.', 3) COLLATE pg_catalog."C"
        ) > ROW(
            length(split_part(previous.version, '.', 1)), split_part(previous.version, '.', 1) COLLATE pg_catalog."C",
            length(split_part(previous.version, '.', 2)), split_part(previous.version, '.', 2) COLLATE pg_catalog."C",
            length(split_part(previous.version, '.', 3)), split_part(previous.version, '.', 3) COLLATE pg_catalog."C"
        ) THEN EXCLUDED.version ELSE previous.version END
    RETURNING previous.version INTO result;
    RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.get_update_acknowledgement(), public.acknowledge_update(text)
    FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_update_acknowledgement(), public.acknowledge_update(text)
    TO authenticated;

-- Owner decision: accounts approved when this ships have already seen the 0.3.0 News, so only later
-- releases show the unread indicator. No lock: an account approved concurrently simply starts with no
-- acknowledgement (all News unread), which is the normal state for new accounts.
INSERT INTO public.update_acknowledgements (user_id, version)
SELECT profile.id, '0.3.0'
FROM public.profiles profile
WHERE profile.status = 'approved'
ON CONFLICT (user_id) DO NOTHING;

COMMIT;
