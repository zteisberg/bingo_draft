# Discord OAuth

Discord sign-in has two distinct callback hops. Configuring only one of them causes redirects or code exchange to fail.

## Callback layering

### 1. Discord to Supabase Auth

Register the Supabase Auth callback in the Discord Developer Portal for the OAuth application:

- Local Supabase: `http://127.0.0.1:54321/auth/v1/callback`
- Hosted Supabase: `https://PROJECT_REF.supabase.co/auth/v1/callback`

Discord sends its authorization response to Supabase. Do not register the Next.js `/auth/callback` route as the Discord provider callback.

### 2. Supabase Auth to Next.js

Configure Supabase Auth URL settings:

- Site URL: the frontend origin, such as `http://localhost:3000` or `https://draft.example.com`
- Redirect URLs: each exact application callback that may initiate login, such as:
  - `http://localhost:3000/auth/callback`
  - `http://127.0.0.1:3000/auth/callback` if that origin is used
  - `https://draft.example.com/auth/callback`
  - the Vercel production callback, if different from the custom domain

The login button calls `signInWithOAuth` with `${window.location.origin}/auth/callback`. Supabase redirects there with an authorization code. The Next.js route exchanges that code for the Supabase session, calls `sync_my_profile`, and redirects to a safe same-origin path.

## Provider setup

In a hosted Supabase project:

1. Create or select a Discord application in the Discord Developer Portal.
2. Add the hosted Supabase Auth callback URI to Discord OAuth2 redirects.
3. In Supabase Dashboard, enable the Discord provider and enter the Discord client ID and client secret.
4. Configure the Site URL and Redirect URLs in Supabase Auth.
5. Set the matching frontend URL and Supabase public variables in Vercel.

For local Supabase, `supabase/config.toml` references `SUPABASE_AUTH_EXTERNAL_DISCORD_CLIENT_ID` and `SUPABASE_AUTH_EXTERNAL_DISCORD_SECRET`. Supply them to the Supabase CLI process and enable the local provider. These are local Auth provider secrets, not browser variables and not part of `.env.example`.

## Identity and administrator IDs

The administrator allowlist uses Discord's provider ID, not the Supabase user UUID, display name, email, or username. It is the stable Discord user ID stored in `auth.identities.provider_id` for provider `discord`.

After a user signs in, a privileged operator can inspect identities in the Supabase SQL Editor:

```sql
select
  i.user_id,
  i.provider_id as discord_provider_id,
  i.identity_data ->> 'user_name' as discord_username
from auth.identities as i
where i.provider = 'discord'
order by i.created_at;
```

You can also obtain a Discord user ID by enabling Developer Mode in Discord and using **Copy User ID**. Verify it against `auth.identities` before granting access.

## Troubleshooting by layer

1. **Discord reports an invalid redirect URI:** the Discord application is missing the exact Supabase `/auth/v1/callback` URI.
2. **Supabase rejects the redirect target:** the frontend `/auth/callback` URI is absent from Supabase Auth Redirect URLs, or the login began on an unexpected origin.
3. **The app returns `missing_code`:** the Next.js callback was reached without the Supabase authorization code.
4. **The app returns `oauth_callback`:** code exchange failed; check project URL/key, cookies, callback origin consistency, and provider configuration.
5. **Login succeeds but admin controls are absent:** verify `auth.identities.provider_id`, the enabled private allowlist row, and that the callback successfully synchronized the profile.

Use one canonical production hostname where possible. Starting login on a Vercel preview URL produces a preview-origin callback; do not use wildcard callback settings unless their security implications are understood.
