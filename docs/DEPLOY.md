# Putting Miss Minus on the real site

Three pieces, two hosts:

| Piece | Where | Deploys when |
|---|---|---|
| The React site | Vercel, `https://minus-size.vercel.app` | a push to `main` (a push to any other branch builds a login-protected preview) |
| The sizing engine, `api/engine.ts` | Vercel, the same deployment, at `/api/engine` | with the site |
| The Miss Minus agent, `agent/` | Render, `https://miss-minus-agent.onrender.com` | a push to the branch its Blueprint was created from |

The browser calls the agent; the agent calls the engine. So the agent needs the
engine to be on production, and the site needs to know the agent's address.
That address is in `.env.production`, which `vite build` reads.

## 1. Get the engine onto production

Merge `miss-minus` into `main`. Until then `https://minus-size.vercel.app/api/engine`
is a 404 and every question fails at the engine step.

## 2. Create the agent on Render

1. Sign in at [render.com](https://render.com) with GitHub.
2. **New → Blueprint**, pick the `minus-size` repo and the `main` branch. Render
   reads `render.yaml` and shows one service, `miss-minus-agent`, on the free plan.
3. It asks for four values. Paste each from your `.env`:

   | Key | Note |
   |---|---|
   | `GOOGLE_API_KEY` | |
   | `SUPABASE_URL` | |
   | `SUPABASE_SERVICE_ROLE_KEY` | bypasses Row Level Security; it only ever lives here and in `.env` |
   | `DATABASE_URL` | the session pooler one, `pooler.supabase.com:5432`, which is what yours already is |

   Everything else (the engine URL, the allowed origins, the rate limit) is
   already in `render.yaml`.
4. **Apply.** The first build takes a few minutes.
5. Open `https://miss-minus-agent.onrender.com/health`. It should say
   `"ok":true,"graph":true`. If Render gave the service a different address
   because the name was taken, put that address in `.env.production` and push.

Render asks for those four values only when the Blueprint is created. To change
one later: the service's **Environment** tab in the Render dashboard.

## 3. Try it

Open `https://minus-size.vercel.app`, go to **Ask Miss Minus**, ask a question.

The free plan stops the agent after 15 minutes without traffic, and it takes
about a minute to start again. The panel starts waking it as soon as it
opens, and if a question arrives while it is still asleep the panel says
so, waits up to a minute and a half, and sends the question once it is up.

## 4. Turn on "Remember my measurements"

The checkbox at the foot of the measurements form stays hidden until the site
has the two public Supabase values below, so the site works the same without
them. Ticking it signs that browser in anonymously (no email or password) and
saves one row to `user_profiles`, which RLS limits to its owner. Unticking
deletes the row and signs out. Nothing is saved, and no account is created,
until someone ticks it.

1. **Supabase → Authentication → Sign In / Providers → Allow anonymous
   sign-ins**: on. Until this is on, ticking the box shows "Couldn't save just
   now" and unticks itself.
2. **Vercel → the project → Settings → Environment Variables**, for Production
   and Preview:
   - `VITE_SUPABASE_URL`: the same value as `SUPABASE_URL` in your `.env`.
   - `VITE_SUPABASE_PUBLISHABLE_KEY`: the **publishable** key (starts with
     `sb_publishable_`), from Project Settings → API Keys. Never the secret or
     service-role key: anything named `VITE_` is published in the page.
3. Redeploy on Vercel (Deployments → the latest → Redeploy) so the build picks
   them up. Render needs nothing new.
4. Try it: tick the box on the live site, reload, and the form should come back
   with the same numbers. Untick, reload, and it should not.

How Miss Minus uses it: an opted-in browser sends its Supabase access token with
each question. The agent asks Supabase Auth to verify it and uses only that
verified id; a user id in the request body is refused with a 422, so nobody can
name someone else's profile.

**Cost.** Anonymous sign-ins are included on Supabase's Free plan, and each
opted-in browser counts as one monthly active user against the plan's 50,000.
Supabase rate-limits anonymous sign-ins per IP address (Authentication → Rate
Limits). If bots ever start creating them, turn on CAPTCHA under Authentication
→ Bot and Abuse Protection.

**Housekeeping.** Unticking deletes the measurements but leaves the empty
anonymous user in `auth.users`. To clear the empty ones older than 30 days, run
this in the SQL editor now and then. It skips anyone who still has saved
measurements:

```sql
delete from auth.users u
where u.is_anonymous
  and u.created_at < now() - interval '30 days'
  and not exists (select 1 from public.user_profiles p where p.user_id = u.id);
```

## When something is wrong

| What you see | Where to look |
|---|---|
| "She didn't wake within a minute and a half" | Render → the service → **Logs**. A failed boot names the missing or malformed setting. |
| An answer that fails at the engine | `https://minus-size.vercel.app/api/engine` should return JSON. A 404 means step 1 has not happened. |
| The panel says it can't reach the service, but `/health` works in a tab | The page's origin is not in `CORS_ORIGINS` in `render.yaml`. |
| "Answered a lot of questions in the last hour" | The hourly cap, `RATE_LIMIT_PER_HOUR` in `render.yaml`. It is shared by every caller. |
| No "Remember my measurements" checkbox | `VITE_SUPABASE_URL` or `VITE_SUPABASE_PUBLISHABLE_KEY` is missing from Vercel, or the deploy predates them. |
| Ticking it says "Couldn't save just now" | Anonymous sign-ins are off in Supabase (step 4.1). |

## What is public and what is not

- Public: the site, the engine's answers, the agent's address, and the
  Supabase URL and publishable key (RLS decides what that key can reach). Anyone can
  call the agent from a script; CORS only stops other web pages from reading
  its answers. That is why the hourly cap exists.
- Never public: the four values from step 2. They are in Render's store and in
  your local `.env`, and nowhere in the repo. `.dockerignore` keeps `.env` and
  the private eval cases out of the image's build context too.
