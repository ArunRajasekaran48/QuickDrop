import { Link } from 'react-router-dom'
import SessionCreator from '../components/Sender/SessionCreator'
import '../App.css'

function Sender() {
  return (
    <main className="session-page">
      <Link className="brand auth-brand" to="/" aria-label="QuickDrop home">
        <span className="brand-mark" aria-hidden="true">Q</span>
        <span>QuickDrop</span>
      </Link>
      <SessionCreator />
    </main>
  )
}

export default Sender
