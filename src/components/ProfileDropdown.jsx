import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Settings, ChevronDown, LogOut, UserRound } from 'lucide-react'

export default function ProfileDropdown({ onSignOut, name = 'Super Admin', role = 'Platform team' }) {
  const [open, setOpen] = useState(false)
  const root = useRef(null)
  const trigger = useRef(null)

  useEffect(() => {
    if (!open) return

    function closeOutside(event) {
      if (!root.current?.contains(event.target)) setOpen(false)
    }

    document.addEventListener('pointerdown', closeOutside)
    return () => document.removeEventListener('pointerdown', closeOutside)
  }, [open])

  return (
    <div
      className="profile"
      ref={root}
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false) }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          setOpen(false)
          trigger.current?.focus()
        }
      }}
    >
      <button ref={trigger} type="button" className="profile-trigger" aria-label={name + ' account'} aria-expanded={open} aria-controls="profile-dropdown" onClick={() => setOpen(!open)}>
        <span className="profile-avatar"><UserRound size={18} aria-hidden="true" /></span>
        <span className="profile-name">{name}</span>
        <ChevronDown size={15} aria-hidden="true" />
      </button>
      <div className="profile-dropdown" id="profile-dropdown" hidden={!open}>
        <div className="profile-identity">
          <span className="profile-avatar"><UserRound size={19} aria-hidden="true" /></span>
          <div><strong>{name}</strong><span>{role}</span></div>
        </div>
        {/* <Link className="foundation-profile-link" to="/operations/settings?section=profile" onClick={() => setOpen(false)}><Settings size={17} aria-hidden="true" /> Profile settings</Link> */}
        <button type="button" onClick={onSignOut}><LogOut size={17} aria-hidden="true" />Sign out</button>
      </div>
    </div>
  )
}

