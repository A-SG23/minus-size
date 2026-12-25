export type RememberStatus = 'idle' | 'saving' | 'saved' | 'error'

/**
 * The opt-in for being remembered. Off by default: nothing is stored, and no
 * anonymous account is created, until it is ticked (see api/profileStore.ts).
 */
export default function RememberMe({
  checked,
  status,
  onChange,
}: {
  checked: boolean
  status: RememberStatus
  onChange: (checked: boolean) => void
}) {
  return (
    <fieldset className="remember">
      <label className="remember-toggle">
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        Remember my measurements on this device
      </label>
      <p className="hint">No email or password. Untick to delete them.</p>
      {status === 'error' && (
        <p className="hint remember-error" role="status">
          Couldn&apos;t save just now. Try again in a moment.
        </p>
      )}
    </fieldset>
  )
}
