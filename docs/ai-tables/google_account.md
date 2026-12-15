# google_account

| **Table** | `public.google_account` |
| **Purpose** | Server-only OAuth account metadata and Google Drive refresh token. |
| **SQL** | `supabase-google-account.sql` |
| **Setup / migration** | `scripts/migrate-google-account.mjs` moves an existing verified Drive refresh token from local `.env` into Supabase, then removes it from `.env`. |
| **Runtime** | `scripts/connect-hr-drive.mjs` stores verified OAuth credentials; `server.ts` reads the token with the Supabase service role only. |
| **Access** | RLS enabled; no `anon` or `authenticated` grants. Never expose the refresh token through client API responses or logs. |
