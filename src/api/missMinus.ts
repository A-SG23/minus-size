/*
 * The browser's half of the Miss Minus contract.
 *
 * These types mirror `agent/schemas.py` and the request/response models in
 * `agent/routes/*.py`. They are kept in step by hand; `agent/tests/test_routes.py`
 * guards the server side and `src/api/__tests__/missMinus.test.ts` guards the
 * shapes this file builds.
 *
 * Nothing secret is read here. The service holds the Supabase service-role key
 * and the Google key; the browser only learns the service's URL. A shopper who
 * opted in to being remembered also sends their own Supabase access token, which
 * the service verifies before treating the request as theirs.
 */

import type { Measurements } from '../engine/types'
import { accessToken } from './profileStore'

/**
 * Where the agent service lives. Vite inlines this at build time, so it is
 * configuration rather than a secret — see the header of `.env.example`.
 */
export const AGENT_URL: string = (
  // `?? default` is not enough: a VITE_AGENT_URL left blank in .env arrives as
  // an empty string, not undefined, and would resolve every call against the
  // page's own origin.
  import.meta.env?.VITE_AGENT_URL?.trim() || 'http://127.0.0.1:8000'
).replace(/\/+$/, '')

/**
 * True when the service runs on this machine, where "unreachable" means "not
 * started" rather than "asleep".
 */
export function isLocalAgent(url: string = AGENT_URL): boolean {
  try {
    const host = new URL(url).hostname
    return host === 'localhost' || host === '127.0.0.1' || host === '[::1]'
  } catch {
    return false
  }
}

export type AnswerConfidence = 'low' | 'medium' | 'high'
export type SourceKind = 'size_chart' | 'fit_note' | 'fit_record' | 'engine'

export interface Source {
  label: string
  url?: string | null
  kind: SourceKind
}

export type LengthName = 'short' | 'regular' | 'long'

export interface Recommendation {
  size: string
  confidence: AnswerConfidence
  /** `null` means nothing needs altering. Always the engine's number. */
  alteration?: string | null
  reasons: string[]
  sources: Source[]
  /**
   * Set when she named a size and it is not the one recommended. Computed by
   * the service from the brand's own label list, never written by the model.
   */
  size_note?: string | null
  /**
   * Bottoms only: the inseam the engine picked from the style's own lengths,
   * and that length's name where the brand names them (S/R/L). Both are the
   * engine's figures, relayed, never the model's.
   */
  inseam_in?: number | null
  length_name?: LengthName | null
  /** The style the answer is about, from the engine's match. Bottoms only. */
  style_name?: string | null
  /** The engine's own size row. Its shape differs by category. */
  chart_row?: Record<string, unknown> | null
}

export interface PendingQuestion {
  question: string
  /** What an answer would fill in. The graph routes on these. */
  fields: string[]
  options: string[]
  why: string
}

export interface ChatResponse {
  thread_id: string
  /** Exactly one of these three is set. */
  question?: PendingQuestion | null
  recommendation?: Recommendation | null
  message?: string | null
  recommendation_id?: string | null
  questions_asked: number
  questions_remaining: number
  latency_ms: number
}

export type FitOutcome = 'too_small' | 'fit' | 'too_big'

/**
 * Why a call failed, in terms the panel can write a sentence about.
 *
 *  - `offline`  the service never answered: wrong URL, not started, or CORS
 *  - `rejected` the service answered and said no (4xx) — a client bug
 *  - `server`   the service answered and something broke behind it (5xx)
 */
export type FailureKind = 'offline' | 'rejected' | 'server'

export class AgentError extends Error {
  readonly kind: FailureKind
  readonly status?: number

  constructor(kind: FailureKind, message: string, status?: number) {
    super(message)
    this.name = 'AgentError'
    this.kind = kind
    this.status = status
  }
}

/** Injectable so the tests never touch the network. */
export type Fetcher = typeof fetch

/**
 * One id per question asked, not one per shopper.
 *
 * The thread is the checkpointer's key, so reusing it across two unrelated
 * questions would carry the first brand into the second answer. A fresh id is
 * the cheapest way to guarantee a clean slate.
 */
export function newThreadId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID()
    }
  } catch {
    /* fall through */
  }
  return `t-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

/**
 * Drop the keys the wearer has not filled in.
 *
 * The service's `Measurements` model sets `extra="forbid"`, and an explicit
 * `undefined` is dropped by JSON.stringify anyway — but being explicit here
 * means the request body is exactly what the tests assert it is.
 */
export function engineMeasurements(m: Measurements): Record<string, unknown> {
  const body: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(m)) {
    if (value !== undefined && value !== null && value !== '') body[key] = value
  }
  return body
}

async function post<T>(path: string, body: unknown, fetchImpl: Fetcher): Promise<T> {
  // Only opted-in shoppers have one; everyone else is answered anonymously.
  const token = await accessToken()
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (token) headers.authorization = `Bearer ${token}`

  let response: Response
  try {
    response = await fetchImpl(`${AGENT_URL}${path}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    })
  } catch (cause) {
    // A network-level failure, which in practice means the service is not
    // running. Worth saying plainly rather than "failed to fetch".
    throw new AgentError('offline', `Could not reach the Miss Minus service at ${AGENT_URL}.`)
  }

  if (!response.ok) {
    const detail = await readDetail(response)
    throw new AgentError(
      response.status >= 500 ? 'server' : 'rejected',
      detail || `The service answered ${response.status}.`,
      response.status,
    )
  }

  return (await response.json()) as T
}

/** FastAPI puts the useful part in `detail`, which may be a string or a list. */
async function readDetail(response: Response): Promise<string> {
  try {
    const payload = await response.json()
    const detail = (payload as { detail?: unknown }).detail
    if (typeof detail === 'string') return detail
    if (Array.isArray(detail)) {
      const first = detail[0] as { msg?: string } | undefined
      if (first?.msg) return first.msg
    }
  } catch {
    /* a non-JSON body tells us nothing useful */
  }
  return ''
}

export interface AskInput {
  threadId: string
  message: string
  measurements: Measurements
}

/** Open a conversation: the shopper's question plus the body it is about. */
export async function ask(input: AskInput, fetchImpl: Fetcher = fetch): Promise<ChatResponse> {
  return post<ChatResponse>(
    '/chat',
    {
      thread_id: input.threadId,
      message: input.message,
      measurements: engineMeasurements(input.measurements),
    },
    fetchImpl,
  )
}

/**
 * Answer a clarifying question.
 *
 * No measurements: the suspended run already holds them, and sending a second
 * copy would let the two disagree.
 */
export async function answer(
  threadId: string,
  answers: Record<string, string>,
  fetchImpl: Fetcher = fetch,
): Promise<ChatResponse> {
  return post<ChatResponse>('/chat', { thread_id: threadId, answers }, fetchImpl)
}

/** R9. The only call in the app that records something observed, not predicted. */
export async function recordFeedback(
  recommendationId: string,
  outcome: FitOutcome,
  note: string | undefined,
  fetchImpl: Fetcher = fetch,
): Promise<void> {
  await post<{ saved: boolean }>(
    '/feedback',
    {
      recommendation_id: recommendationId,
      outcome,
      note: note?.trim() ? note.trim() : null,
    },
    fetchImpl,
  )
}

/**
 * Is the service up and its graph compiled? A GET to `/health`, which is also
 * what wakes a hosted service that has gone to sleep.
 *
 * The hosted service runs on Render's free plan, which stops it after 15
 * minutes without traffic and takes about a minute to start it again. Render
 * shows browsers a loading page meanwhile, so a question asked in that minute
 * can fail exactly like a service that is down. Never throws: a failure here
 * only ever means "not yet".
 */
export async function wake(fetchImpl: Fetcher = fetch): Promise<boolean> {
  try {
    const response = await fetchImpl(`${AGENT_URL}/health`, { method: 'GET', cache: 'no-store' })
    if (!response.ok) return false
    const health = (await response.json()) as { ok?: unknown; graph?: unknown }
    return health.ok === true && health.graph === true
  } catch {
    return false
  }
}

export interface WaitOptions {
  fetchImpl?: Fetcher
  /** Long enough for a cold start, which Render puts at about a minute. */
  timeoutMs?: number
  intervalMs?: number
  /** Injectable so the tests do not wait in real time. */
  sleep?: (ms: number) => Promise<void>
  now?: () => number
}

/** Poll `/health` until the service answers, or give up at the deadline. */
export async function waitUntilAwake(options: WaitOptions = {}): Promise<boolean> {
  const {
    fetchImpl = fetch,
    timeoutMs = 90_000,
    intervalMs = 5_000,
    sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
    now = Date.now,
  } = options
  const deadline = now() + timeoutMs
  for (;;) {
    if (await wake(fetchImpl)) return true
    if (now() + intervalMs > deadline) return false
    await sleep(intervalMs)
  }
}
