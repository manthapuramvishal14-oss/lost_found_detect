# Lost & Found Detective

AI-powered Lost & Found recovery platform built with Next.js App Router, TypeScript, Tailwind CSS, Supabase, and Google Gemini.

## Quick Start (Demo Mode — Zero Keys Required)

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. The application automatically runs in **Demo Mode** with pre-seeded sample cases (Lost/Found Black Wallet, Cobalt Water Bottle, Northbridge Student ID Card) and deterministic AI fallback whenever Supabase or Gemini credentials are omitted.

## Environment Variables

Copy `.env.example` to `.env.local` and configure:

- `NEXT_PUBLIC_SUPABASE_URL` — Supabase project URL
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` — Supabase anon/public key
- `SUPABASE_SERVICE_ROLE_KEY` — Server-side service role key (never expose to client)
- `GEMINI_API_KEY` — Server-side Google Gemini API key (never prefix with `NEXT_PUBLIC_`)
- `GEMINI_MODEL` — Optional model override (default: `gemini-2.5-flash`)

## Supabase Database Setup

1. Create a new Supabase project.
2. Open the SQL Editor and execute [`supabase/schema.sql`](./supabase/schema.sql).
3. Verify the `item-images` storage bucket and RLS policies are created.
4. Add your Supabase keys to `.env.local` and restart the server.
