import { describe, expect, it } from 'vitest'
import {
  AgentError,
  answer,
  ask,
  engineMeasurements,
  isLocalAgent,
  newThreadId,
  recordFeedback,
  waitUntilAwake,
  wake,
} from '../missMinus'
import type { Measurements } from '../../engine/types'

/*
 * The browser's half of the contract.
 *
 * There is no DOM renderer in this project's devDependencies, so these test the
 * part that can break silently: what goes out on the wire, and what a failure
 * turns into. A wrong request body is the failure mode that would reach the
 * service and be rejected several layers from where it came from.
 */

/** body_1: the measured wearer the golden tests are built on. */
const BODY_1: Measurements = {
  heightIn: 64.5,
  underbustIn: 28,
  bustIn: 30,
  waistIn: 22,
  hipIn: 30,
  inseamIn: 31,
  breastFootprint: 'large',
  bandFit: 'relaxed',
}

/** Captures one call and replies with whatever the test hands it. */
function stubFetch(reply: unknown, status = 200) {
  const calls: { url: string; body: Record<string, unknown> }[] = []
  const impl = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), body: JSON.parse(String(init?.body)) })
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => reply,
    } as Response
  }) as unknown as typeof fetch
  return { impl, calls }
}

const ANSWERED = {
  thread_id: 't1',
  recommendation: { size: '32A', confidence: 'medium', reasons: ['because'], sources: [] },
  recommendation_id: 'r1',
  questions_asked: 1,
  questions_remaining: 1,
  latency_ms: 3556,
}

describe('what the browser sends', () => {
  it('sends the engine-named measurements, and omits what is unfilled', () => {
    const body = engineMeasurements(BODY_1)

    expect(body.waistIn).toBe(22)
    expect(body.bandFit).toBe('relaxed')
    // The service's Measurements model sets extra="forbid", so a key the wearer
    // left blank must not be sent at all rather than sent as null.
    expect('waistToFloorIn' in body).toBe(false)
    expect('breastShape' in body).toBe(false)
  })

  it('opens a conversation with the message and the body it is about', async () => {
    const { impl, calls } = stubFetch(ANSWERED)
    await ask({ threadId: 't1', message: 'will art class work?', measurements: BODY_1 }, impl)

    expect(calls).toHaveLength(1)
    expect(calls[0].url.endsWith('/chat')).toBe(true)
    expect(calls[0].body.thread_id).toBe('t1')
    expect(calls[0].body.message).toBe('will art class work?')
    expect((calls[0].body.measurements as Record<string, unknown>).underbustIn).toBe(28)
  })

  it('answers a question without resending the measurements', async () => {
    const { impl, calls } = stubFetch(ANSWERED)
    await answer('t1', { bandFit: 'relaxed', breastFootprint: 'large' }, impl)

    // The suspended run already holds them. A second copy could disagree with
    // the first, and the graph would have no way to tell which was meant.
    expect('measurements' in calls[0].body).toBe(false)
    expect(calls[0].body.answers).toEqual({ bandFit: 'relaxed', breastFootprint: 'large' })
  })

  it('sends a blank feedback note as null rather than an empty string', async () => {
    const { impl, calls } = stubFetch({ saved: true })
    await recordFeedback('r1', 'fit', '   ', impl)

    expect(calls[0].url.endsWith('/feedback')).toBe(true)
    expect(calls[0].body.outcome).toBe('fit')
    expect(calls[0].body.note).toBeNull()
  })

  it('trims a feedback note it does keep', async () => {
    const { impl, calls } = stubFetch({ saved: true })
    await recordFeedback('r1', 'too_big', '  band rode up  ', impl)

    expect(calls[0].body.note).toBe('band rode up')
  })
})

describe('what a failure turns into', () => {
  it('calls an unreachable service offline, and names it', async () => {
    const impl = (async () => {
      throw new TypeError('Failed to fetch')
    }) as unknown as typeof fetch

    const caught = await ask(
      { threadId: 't1', message: 'hello', measurements: BODY_1 },
      impl,
    ).catch((e: unknown) => e)

    expect(caught).toBeInstanceOf(AgentError)
    expect((caught as AgentError).kind).toBe('offline')
    // The panel offers the start command on this kind, so the URL has to be in
    // the message for that advice to be actionable.
    expect((caught as AgentError).message).toContain('http')
  })

  it("passes through FastAPI's own detail on a rejection", async () => {
    const { impl } = stubFetch({ detail: 'send either a message or answers to a question' }, 422)

    const caught = await answer('t1', {}, impl).catch((e: unknown) => e)

    expect((caught as AgentError).kind).toBe('rejected')
    expect((caught as AgentError).status).toBe(422)
    expect((caught as AgentError).message).toContain('send either a message')
  })

  it('reads the first message out of a validation error list', async () => {
    const { impl } = stubFetch({ detail: [{ msg: 'string too long' }] }, 422)

    const caught = await answer('t1', {}, impl).catch((e: unknown) => e)

    expect((caught as AgentError).message).toBe('string too long')
  })

  it('separates a 502 on feedback from a client mistake', async () => {
    // The service answers 502 rather than 200-with-false so the button can offer
    // a retry. That distinction only survives if it is kept here too.
    const { impl } = stubFetch({ detail: 'could not record the feedback; please retry' }, 502)

    const caught = await recordFeedback('r1', 'fit', undefined, impl).catch((e: unknown) => e)

    expect((caught as AgentError).kind).toBe('server')
    expect((caught as AgentError).message).toContain('retry')
  })

  it('still fails usefully when the error body is not JSON', async () => {
    const impl = (async () =>
      ({
        ok: false,
        status: 500,
        json: async () => {
          throw new SyntaxError('Unexpected token')
        },
      }) as unknown as Response) as unknown as typeof fetch

    const caught = await answer('t1', {}, impl).catch((e: unknown) => e)

    expect((caught as AgentError).kind).toBe('server')
    expect((caught as AgentError).message).toContain('500')
  })
})

describe('thread ids', () => {
  it('gives a different id every time', () => {
    // One per question, not one per shopper: the thread is the checkpointer's
    // key, so a reused id would carry the previous brand into the next answer.
    const ids = new Set(Array.from({ length: 50 }, newThreadId))
    expect(ids.size).toBe(50)
  })
})

/** Replies to /health in turn from `replies`; a thrown Error stands for "unreachable". */
function healthSequence(replies: (Error | { status: number; body: unknown })[]) {
  const urls: string[] = []
  const impl = (async (url: string | URL | Request) => {
    urls.push(String(url))
    const next = replies.shift() ?? new Error('no more replies')
    if (next instanceof Error) throw new TypeError('Failed to fetch')
    return {
      ok: next.status >= 200 && next.status < 300,
      status: next.status,
      json: async () => next.body,
    } as Response
  }) as unknown as typeof fetch
  return { impl, urls }
}

const UP = { status: 200, body: { ok: true, graph: true } }

describe('waking a hosted service', () => {
  it('only treats this machine as local', () => {
    expect(isLocalAgent('http://127.0.0.1:8000')).toBe(true)
    expect(isLocalAgent('http://localhost:8000')).toBe(true)
    expect(isLocalAgent('https://miss-minus-agent.onrender.com')).toBe(false)
    expect(isLocalAgent('not a url')).toBe(false)
  })

  it('calls the service up only when its graph is compiled', async () => {
    expect(await wake(healthSequence([UP]).impl)).toBe(true)
    // Up, but still starting: the lifespan has not compiled the graph yet.
    expect(await wake(healthSequence([{ status: 200, body: { ok: true, graph: false } }]).impl)).toBe(false)
    // Render's loading page, or a deploy in progress.
    expect(await wake(healthSequence([{ status: 503, body: null }]).impl)).toBe(false)
    expect(await wake(healthSequence([new Error()]).impl)).toBe(false)
  })

  it('asks /health, which is what starts a sleeping service', async () => {
    const { impl, urls } = healthSequence([UP])
    await wake(impl)
    expect(urls).toHaveLength(1)
    expect(urls[0]).toMatch(/\/health$/)
  })

  it('keeps asking until the service is up', async () => {
    let t = 0
    const slept: number[] = []
    const { impl, urls } = healthSequence([new Error(), new Error(), UP])
    const awake = await waitUntilAwake({
      fetchImpl: impl,
      intervalMs: 5000,
      timeoutMs: 90_000,
      now: () => t,
      sleep: async (ms) => {
        slept.push(ms)
        t += ms
      },
    })
    expect(awake).toBe(true)
    expect(urls).toHaveLength(3)
    expect(slept).toEqual([5000, 5000])
  })

  it('gives up at the deadline rather than waiting forever', async () => {
    let t = 0
    const { impl, urls } = healthSequence(Array.from({ length: 100 }, () => new Error()))
    const awake = await waitUntilAwake({
      fetchImpl: impl,
      intervalMs: 5000,
      timeoutMs: 20_000,
      now: () => t,
      sleep: async (ms) => {
        t += ms
      },
    })
    expect(awake).toBe(false)
    // Asked at 0, 5, 10, 15 and 20 seconds, then stopped.
    expect(urls).toHaveLength(5)
  })
})
