# Supabase and R2 setup

Supabase handles login and the database. Cloudflare R2 stores videos, images, previews and voice notes. The browser talks to Supabase only to sign in; all data goes through `/api/v1` with the service role key.

## 1. Database

Run the files in `supabase/migrations` in order, `001` to `006`, in **Supabase > SQL Editor**. Run `005` again if it was applied before December 2026 (it is safe to repeat).

## 2. Login

In **Authentication > URL Configuration**:

- **Site URL:** `https://www.movbe.com.co`
- **Redirect URLs:** `https://www.movbe.com.co/auth/login`, `https://www.movbe.com.co/auth/reset`, and the same two with `http://localhost:3000` for development

In **Authentication > Sign In / Providers**:

- **Email:** on, with **Confirm email** on.
- **Google:** on. Create an OAuth client (type "Web application") in Google Cloud Console, add the callback URL Supabase shows as an authorized redirect URI, and paste the client ID and secret.

In **Authentication > Multi-Factor**, keep **TOTP (app authenticator)** enabled.

In **Authentication > Emails**, set up your own SMTP server. The built-in sender is only for testing and allows very few emails per hour.

## 3. File uploads (R2)

Browsers upload directly to the bucket. In **Cloudflare > R2 > your bucket > Settings > CORS policy**:

```json
[
  {
    "AllowedOrigins": ["https://www.movbe.com.co", "http://localhost:3000"],
    "AllowedMethods": ["PUT"],
    "AllowedHeaders": ["content-type"],
    "MaxAgeSeconds": 3600
  }
]
```

`R2_PUBLIC_URL` must be the bucket's public address, and the API token needs read, write and delete access to objects.

## 4. Environment variables

See `env.example`. `SUPABASE_SERVICE_ROLE_KEY` and the R2 keys are secrets: never prefix them with `NEXT_PUBLIC_`. The `NEXT_PUBLIC_FIREBASE_*` variables are no longer used.

## Giving someone access to analytics

`/analytics` is limited to the `creator`, `business` and `admin` roles. In the SQL Editor:

```sql
update public.profiles set role = 'creator' where email = 'someone@example.com';
```
