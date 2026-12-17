import { Link } from 'react-router-dom'
import SessionJoiner from '../components/Receiver/SessionJoiner'
import '../App.css'

function Receiver() {
  return (
    <main className="session-page">
      <Link className="brand auth-brand" to="/" aria-label="QuickDrop home">
        <span className="brand-mark" aria-hidden="true">Q</span>
        <span>QuickDrop</span>
      </Link>
      <SessionJoiner />
    </main>
  )
}

export default Receiver
