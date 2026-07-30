# Supabase migrations

This FastAPI application uses the Supabase Python client, not Drizzle ORM.

Run database migrations before a Vercel deployment:

```powershell
npx supabase login
npx supabase link --project-ref gairhxnarmmmakpjodqh
npx supabase db push
```

Do not put service-role keys or database passwords in this folder. Configure
`SUPABASE_URL` and `SUPABASE_KEY` as server-side Vercel environment variables.
