# Staging Auth and recipe smoke check

Target: staging project `ysncsphnwaizkeilvcvp`. The owner confirmed a matching staging catalog fingerprint after applying the four migrations and reported that this browser check passed. Use dedicated synthetic accounts and recipes when repeating it against the staging API.

In [staging Authentication → Sign In / Providers](https://supabase.com/dashboard/project/ysncsphnwaizkeilvcvp/auth/providers), ensure new signups and the Email provider are enabled. Set **Confirm email** to off for this test project because FCookBook translates usernames to synthetic addresses under `fcookbook.invalid`. The separate FCookBook approval step still controls access. See the [Supabase Auth configuration guide](https://supabase.com/docs/guides/auth/general-configuration).

Open the staging Connect panel and copy its publishable key. Launch a separate loopback frontend from the repository root in zsh using the staging settings:

```zsh
read -r 'FCOOKBOOK_STAGE_PUBLISHABLE_KEY?Staging publishable key: '
VITE_SUPABASE_URL=https://ysncsphnwaizkeilvcvp.supabase.co \
VITE_SUPABASE_PUBLISHABLE_KEY="${FCOOKBOOK_STAGE_PUBLISHABLE_KEY:?Use the staging publishable key}" \
npm run dev -- --host 127.0.0.1 --port 5174 --strictPort
```

In a fresh browser window open the printed loopback URL. Register `stage_smoke_admin` and `stage_smoke_member` as separate synthetic accounts. Each should see the waiting-for-approval screen after signup and remain unable to open recipes.

In [staging SQL Editor](https://supabase.com/dashboard/project/ysncsphnwaizkeilvcvp/sql/new) run this narrow bootstrap for the synthetic administrator you just created. Expect one returned row named `stage_smoke_admin`.

```sql
UPDATE public.profiles
SET role = 'admin', status = 'approved'
WHERE username = 'stage_smoke_admin'
  AND role = 'member'
  AND status = 'pending'
RETURNING username, role, status;
```

1. Sign back in as `stage_smoke_admin`. Open user administration and approve `stage_smoke_member` through the application.
2. Sign back in as `stage_smoke_member`. Confirm access to the recipe list. Create a test recipe, reload, and check the saved fields. Confirm the administrator route stays unavailable to this member.
3. Report whether signup, approval, recipe persistence and the member's administrator-route denial worked. The account-deletion Edge Function has its own deployment and acceptance check.

The owner runs the frontend and staging operations. Stop the frontend after the check.
