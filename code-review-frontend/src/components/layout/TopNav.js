import { useRef, useState } from 'react';

export default function TopNav({
  page,
  onHome,
  onReview,
  onHistory,
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuToggleRef = useRef(null);

  const navigate = (action) => {
    if (menuOpen) menuToggleRef.current?.focus();
    setMenuOpen(false);
    action();
  };

  return (
    <header className="top-nav">
      <button className="brand" type="button" onClick={() => navigate(onHome)} aria-label="Code Review Agent home">
        <span className="brand-mark" aria-hidden="true">&lt;/&gt;</span>
        <span>Code <span className="brand-muted">Review Agent</span></span>
      </button>
      <button
        ref={menuToggleRef}
        className="mobile-menu-toggle"
        type="button"
        aria-expanded={menuOpen}
        aria-controls="primary-navigation"
        onClick={() => setMenuOpen((open) => !open)}
      >
        {menuOpen ? 'Close' : 'Menu'}
      </button>
      <nav
        className={`nav-links${menuOpen ? ' is-open' : ''}`}
        id="primary-navigation"
        aria-label="Main navigation"
      >
        {page === 'landing' ? (
          <a href="#features" onClick={() => { if (menuOpen) menuToggleRef.current?.focus(); setMenuOpen(false); }}>Features</a>
        ) : (
          <button type="button" onClick={() => navigate(onHome)}>Overview</button>
        )}
        <button type="button" onClick={() => navigate(onHistory)}>History</button>
        <a
          href="https://github.com/abhikumar31305-prog/code-review-agent"
          target="_blank"
          rel="noreferrer"
        >
          GitHub
        </a>
        <button className="nav-cta" type="button" onClick={() => navigate(onReview)}>
          Open workspace <span aria-hidden="true">↗</span>
        </button>
      </nav>
    </header>
  );
}
