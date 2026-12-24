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

## When something is wrong

| What you see | Where to look |
|---|---|
| "She didn't wake within a minute and a half" | Render → the service → **Logs**. A failed boot names the missing or malformed setting. |
| An answer that fails at the engine | `https://minus-size.vercel.app/api/engine` should return JSON. A 404 means step 1 has not happened. |
| The panel says it can't reach the service, but `/health` works in a tab | The page's origin is not in `CORS_ORIGINS` in `render.yaml`. |
| "Answered a lot of questions in the last hour" | The hourly cap, `RATE_LIMIT_PER_HOUR` in `render.yaml`. It is shared by every caller. |

## What is public and what is not

- Public: the site, the engine's answers, and the agent's address. Anyone can
  call the agent from a script; CORS only stops other web pages from reading
  its answers. That is why the hourly cap exists.
- Never public: the four values from step 2. They are in Render's store and in
  your local `.env`, and nowhere in the repo. `.dockerignore` keeps `.env` and
  the private eval cases out of the image's build context too.
