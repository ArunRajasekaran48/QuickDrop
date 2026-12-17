import { Link } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import '../App.css'

function Home() {
  const { user, isAuthenticated, logout } = useAuth()

  return (
    <main className="landing">
      <header className="site-header">
        <Link className="brand" to="/" aria-label="QuickDrop home">
          <span className="brand-mark" aria-hidden="true">Q</span>
          <span>QuickDrop</span>
        </Link>
        <nav className="header-actions" aria-label="Account">
          {isAuthenticated ? (
            <>
              <span className="welcome-note">Hi, {user.displayName}</span>
              <button className="nav-button" type="button" onClick={logout}>
                Sign out
              </button>
            </>
          ) : (
            <>
              <Link className="nav-link" to="/login">Sign in</Link>
              <Link className="nav-button" to="/register">Create account</Link>
            </>
          )}
        </nav>
      </header>

      <section className="hero" aria-labelledby="hero-title">
        <p className="eyebrow">FILE SHARING, WITHOUT THE DETOUR</p>
        <h1 id="hero-title">Your files go straight to their destination.</h1>
        <p className="hero-copy">
          QuickDrop is a peer-to-peer file sharing app. Connect two devices and
          send files directly, without storing them on a central server.
        </p>
        {isAuthenticated ? (
          <div className="hero-actions">
            <Link className="primary-link" to="/sender">Create a room</Link>
            <Link className="secondary-link" to="/receiver">Join a room</Link>
          </div>
        ) : (
          <Link className="text-link" to="/register">
            Create an account to start sharing <span aria-hidden="true">→</span>
          </Link>
        )}
        <a className="text-link how-link" href="#how-it-works">
          See how it works <span aria-hidden="true">↓</span>
        </a>
        <div className="hero-art" aria-hidden="true">
          <div className="device device-sender">
            <span className="device-label">YOUR DEVICE</span>
            <span className="file-icon">↗</span>
            <span className="file-name">your-file.pdf</span>
          </div>
          <div className="transfer-path">
            <span className="path-line" />
            <span className="path-dot path-dot-one" />
            <span className="path-dot path-dot-two" />
            <span className="path-dot path-dot-three" />
            <span className="path-label">DIRECT TRANSFER</span>
          </div>
          <div className="device device-receiver">
            <span className="device-label">THEIR DEVICE</span>
            <span className="receiver-icon">↓</span>
            <span className="file-name">your-file.pdf</span>
          </div>
        </div>
      </section>

      <section className="steps" id="how-it-works" aria-labelledby="steps-title">
        <div className="section-heading">
          <p className="eyebrow">THREE SIMPLE STEPS</p>
          <h2 id="steps-title">Sharing should feel easy.</h2>
        </div>
        <div className="step-grid">
          <article className="step-card">
            <span className="step-number">01</span>
            <h3>Create a room</h3>
            <p>Start a sharing session and get a short room code.</p>
          </article>
          <article className="step-card">
            <span className="step-number">02</span>
            <h3>Connect devices</h3>
            <p>Share the code or QR so the other device can join.</p>
          </article>
          <article className="step-card">
            <span className="step-number">03</span>
            <h3>Send directly</h3>
            <p>Transfer files peer to peer, with progress shown as you go.</p>
          </article>
        </div>
      </section>

      <footer className="site-footer">
        <Link className="brand footer-brand" to="/" aria-label="QuickDrop home">
          <span className="brand-mark" aria-hidden="true">Q</span>
          <span>QuickDrop</span>
        </Link>
        <p>Made for moving files, not keeping them.</p>
      </footer>
    </main>
  )
}

export default Home
