import { useEffect, useState } from 'react'
import ClarifyingQuestion from './ClarifyingQuestion'
import RecommendationCard from './RecommendationCard'
import {
  AGENT_URL,
  AgentError,
  answer,
  ask,
  isLocalAgent,
  newThreadId,
  waitUntilAwake,
  wake,
} from '../api/missMinus'
import type { ChatResponse, PendingQuestion, Recommendation } from '../api/missMinus'
import type { Measurements } from '../engine/types'

/*
 * Ask Miss Minus: the conversational front door to the same engine the other
 * pages use directly.
 *
 * The panel owns the turn-taking and nothing else. It never decides a size,
 * never rewrites a reason, and never fills in a measurement the wearer left
 * blank — the service does all three, and a second opinion here would be a
 * second source of truth.
 */

const EXAMPLES = [
  'Will art class bras work for me?',
  'What size are the PacSun Kaia low rise jeans?',
  'Do Aeropostale jorts come small enough?',
]

type Phase = 'idle' | 'working' | 'waking' | 'question' | 'answered' | 'said' | 'error'

/**
 * A warm answer on the hosted service takes 9 to 13 seconds, and waking it adds
 * about a minute. Twenty seconds clears the first and still catches the second.
 */
const SLOW_AFTER_MS = 20_000

interface Conversation {
  threadId: string
  /** The measurements the question was asked with, so a later edit shows as stale. */
  askedWith: string
  question: PendingQuestion | null
  asked: number
  remaining: number
  recommendation: Recommendation | null
  recommendationId: string | null
  message: string | null
  latencyMs: number
}

const EMPTY: Conversation = {
  threadId: '',
  askedWith: '',
  question: null,
  asked: 0,
  remaining: 0,
  recommendation: null,
  recommendationId: null,
  message: null,
  latencyMs: 0,
}

/** One line the wearer can check before trusting an answer about her body. */
function summarize(m: Measurements): string {
  const parts = [
    `${m.waistIn}" waist`,
    `${m.underbustIn}" rib cage`,
    `${m.bustIn}" bust`,
    `${m.hipIn}" hip`,
    `${m.inseamIn}" inseam`,
  ]
  return parts.join(' · ')
}

export default function MissMinusPanel({ measurements }: { measurements: Measurements }) {
  const [text, setText] = useState('')
  const [phase, setPhase] = useState<Phase>('idle')
  const [convo, setConvo] = useState<Conversation>(EMPTY)
  const [error, setError] = useState<AgentError | null>(null)

  // A hosted service may be asleep. Start waking it the moment the panel opens,
  // so it is usually up by the time a question has been typed.
  useEffect(() => {
    if (!isLocalAgent()) void wake()
  }, [])

  const busy = phase === 'working' || phase === 'waking'

  // A hosted service that has been asleep does not always fail the first
  // question: Render can hold it open while the service starts, so it just
  // looks slow. Past SLOW_AFTER_MS, say why.
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    setSlow(false)
    if (phase !== 'working' || isLocalAgent()) return
    const timer = setTimeout(() => setSlow(true), SLOW_AFTER_MS)
    return () => clearTimeout(timer)
  }, [phase])

  const measurementKey = JSON.stringify(measurements)
  const stale = convo.askedWith !== '' && convo.askedWith !== measurementKey

  /** Fold whatever came back into the one shape the render reads. */
  const absorb = (response: ChatResponse, askedWith: string) => {
    setConvo({
      threadId: response.thread_id,
      askedWith,
      question: response.question ?? null,
      asked: response.questions_asked,
      remaining: response.questions_remaining,
      recommendation: response.recommendation ?? null,
      recommendationId: response.recommendation_id ?? null,
      message: response.message ?? null,
      latencyMs: response.latency_ms,
    })
    if (response.question) setPhase('question')
    else if (response.recommendation) setPhase('answered')
    else setPhase('said')
  }

  const fail = (caught: unknown) => {
    setError(
      caught instanceof AgentError
        ? caught
        : new AgentError('server', 'Something went wrong. Please try again.'),
    )
    setPhase('error')
  }

  /**
   * One call to the service, retried once if a hosted service turns out to be
   * asleep. Only an `offline` failure is retried: a 4xx or 5xx came from a
   * service that was awake enough to answer, and asking again would not help.
   */
  const callAwake = async (call: () => Promise<ChatResponse>): Promise<ChatResponse> => {
    try {
      return await call()
    } catch (caught) {
      if (!(caught instanceof AgentError) || caught.kind !== 'offline' || isLocalAgent()) {
        throw caught
      }
      setPhase('waking')
      if (!(await waitUntilAwake())) throw caught
      setPhase('working')
      return call()
    }
  }

  const submitQuestion = async (event: React.FormEvent) => {
    event.preventDefault()
    const message = text.trim()
    if (!message || busy) return

    // A fresh thread per question. The thread is the checkpointer's key, so
    // reusing it would carry the previous brand into this answer.
    const threadId = newThreadId()
    const askedWith = measurementKey
    setPhase('working')
    setError(null)
    setConvo({ ...EMPTY, threadId, askedWith })

    try {
      absorb(await callAwake(() => ask({ threadId, message, measurements })), askedWith)
    } catch (caught) {
      fail(caught)
    }
  }

  const submitAnswer = async (answers: Record<string, string>) => {
    setPhase('working')
    setError(null)
    try {
      absorb(await callAwake(() => answer(convo.threadId, answers)), convo.askedWith)
    } catch (caught) {
      fail(caught)
    }
  }

  return (
    <div className="panel ask-panel">
      <form className="ask-form" onSubmit={submitQuestion}>
        <label htmlFor="ask-input">
          <strong>Name a brand and an item, and say what you want to know.</strong>
        </label>
        <textarea
          id="ask-input"
          rows={3}
          maxLength={2000}
          value={text}
          placeholder="Will art class bras work for me?"
          onChange={(event) => setText(event.target.value)}
        />

        <div className="ask-examples">
          {EXAMPLES.map((example) => (
            <button key={example} type="button" className="brand-chip" onClick={() => setText(example)}>
              {example}
            </button>
          ))}
        </div>

        <div className="ask-actions">
          <button type="submit" disabled={!text.trim() || busy}>
            {phase === 'waking' ? 'Waking…' : phase === 'working' ? 'Thinking…' : 'Ask'}
          </button>
          <span className="hint">Asking with {summarize(measurements)}</span>
        </div>
      </form>

      {phase === 'working' && (
        <p className="ask-working" aria-live="polite">
          {slow
            ? "Taking a little longer than usual. Miss Minus naps after 15 quiet minutes and takes about a minute to wake up, so your answer is on its way."
            : "Reading the brand's chart, then the fit notes…"}
        </p>
      )}

      {phase === 'waking' && (
        <p className="ask-working" aria-live="polite">
          Miss Minus was asleep. She sleeps after 15 quiet minutes and takes about a minute to
          wake; your question is sent as soon as she&apos;s up.
        </p>
      )}

      {phase === 'error' && error && (
        <div className="answer-error" role="alert">
          <p>{error.message}</p>
          {error.kind === 'offline' && !isLocalAgent() && (
            <p className="hint">
              She didn&apos;t wake within a minute and a half. She may be mid-deploy; try again in a
              minute or two.
            </p>
          )}
          {error.kind === 'offline' && isLocalAgent() && (
            <p className="hint">
              The agent service answers at <code>{AGENT_URL}</code>. Start it with{' '}
              <code>uvicorn agent.main:app --reload</code>, and the engine it calls with{' '}
              <code>npm run engine:dev</code>.
            </p>
          )}
        </div>
      )}

      {phase === 'question' && convo.question && !stale && (
        <ClarifyingQuestion
          question={convo.question}
          asked={convo.asked}
          remaining={convo.remaining}
          busy={false}
          onAnswer={(answers) => void submitAnswer(answers)}
        />
      )}

      {phase === 'question' && convo.question && stale && (
        <p className="answer-stale">
          Your measurements changed while that question was open. Answering now would size the old
          numbers — ask again to start over.
        </p>
      )}

      {phase === 'answered' && convo.recommendation && (
        <RecommendationCard
          recommendation={convo.recommendation}
          recommendationId={convo.recommendationId}
          latencyMs={convo.latencyMs}
          stale={stale}
        />
      )}

      {phase === 'said' && (
        <div className="answer answer-plain">
          <p>
            {convo.message ??
              'No size chart for that one yet, so there is nothing honest to recommend.'}
          </p>
          <p className="hint">
            A brand with no chart gets a straight answer rather than a guess from a similar brand.
            That is deliberate.
          </p>
        </div>
      )}
    </div>
  )
}
