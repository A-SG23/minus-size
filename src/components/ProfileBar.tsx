import { useState } from 'react'
import type { Profile } from '../profile'

interface Props {
  active: Profile | null
  profiles: Profile[]
  dirty: boolean
  onSignIn: (name: string) => void
  onSignOut: () => void
  onSave: () => void
}

export default function ProfileBar({ active, profiles, dirty, onSignIn, onSignOut, onSave }: Props) {
  const [name, setName] = useState('')
  const trimmed = name.trim()

  if (active) {
    return (
      <div className="profile-bar">
        <span className="profile-who">
          Signed in as <strong>{active.name}</strong>
        </span>
        <button type="button" className="primary" onClick={onSave} disabled={!dirty}>
          {dirty ? 'Save profile' : 'Saved'}
        </button>
        <button type="button" onClick={onSignOut}>
          Sign out
        </button>
        <span className="profile-note">Saved in this browser only</span>
      </div>
    )
  }

  return (
    <div className="profile-bar">
      <form
        className="profile-form"
        onSubmit={(e) => {
          e.preventDefault()
          if (trimmed) onSignIn(trimmed)
        }}
      >
        <label htmlFor="profileName">Profile name</label>
        <input
          id="profileName"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Your name"
          autoComplete="off"
        />
        <button type="submit" className="primary" disabled={!trimmed}>
          Sign in
        </button>
      </form>

      {profiles.length > 0 && (
        <div className="profile-recent">
          <span>Recent:</span>
          {profiles.slice(0, 4).map((p) => (
            <button key={p.name} type="button" onClick={() => onSignIn(p.name)}>
              {p.name}
            </button>
          ))}
        </div>
      )}

      <span className="profile-note">
        No password and no account. Profiles are saved in this browser only, and anyone using it can read them.
      </span>
    </div>
  )
}
