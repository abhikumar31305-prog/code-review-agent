import CodeEditor from '../components/editor/CodeEditor';
import TopNav from '../components/layout/TopNav';
import { LANGUAGES, SAMPLE_CODE } from '../data/languages';

function ProviderStatus({ status, error }) {
  if (error) {
    return <span className="provider-status status-unknown">Backend status unavailable</span>;
  }
  if (!status) {
    return <span className="provider-status status-pending"><span className="status-indicator" /> Checking backend</span>;
  }
  if (status.current_provider === 'openai') {
    return <span className="provider-status"><span className="status-indicator" /> AI provider configured · OpenAI</span>;
  }
  if (status.current_provider === 'ollama') {
    return <span className="provider-status"><span className="status-indicator" /> AI provider configured · Ollama</span>;
  }
  return <span className="provider-status status-static"><span className="status-indicator" /> Static analysis available · AI not configured</span>;
}

function ProductPreview() {
  return (
    <div className="product-preview" aria-label="Code review workspace interface preview">
      <div className="preview-window-bar">
        <div className="window-dots" aria-hidden="true"><i /><i /><i /></div>
        <span>Workspace preview</span>
        <span className="preview-language">Python</span>
      </div>
      <div className="preview-workspace">
        <div className="preview-code">
          <CodeEditor value={SAMPLE_CODE} language="python" readOnly height="190px" label="Example code preview" />
        </div>
        <div className="preview-result">
          <div className="preview-result-icon" aria-hidden="true">⌁</div>
          <strong>Review output</strong>
          <p>Findings, metrics, and analysis appear here after a review.</p>
          <span className="preview-placeholder"><i /> Ready when you are</span>
        </div>
      </div>
    </div>
  );
}

const FEATURES = [
  {
    number: '01',
    title: 'Static analysis',
    description: 'Run the linters and deterministic checks available for the selected language.',
    mark: '</>',
  },
  {
    number: '02',
    title: 'AI feedback, when configured',
    description: 'Add a second perspective from the provider configured on your backend.',
    mark: '✳',
  },
  {
    number: '03',
    title: 'Single or batch review',
    description: 'Review one snippet at a time or send a group of files through the batch endpoint.',
    mark: '▤',
  },
  {
    number: '04',
    title: 'Reports that reopen',
    description: 'Browse saved analysis and return to a report without resubmitting its source.',
    mark: '↗',
  },
];

export default function LandingPage({
  status,
  statusError,
  onHome,
  onReview,
  onHistory,
}) {
  return (
    <div className="site-shell">
      <TopNav page="landing" onHome={onHome} onReview={onReview} onHistory={onHistory} />
      <main>
        <section className="hero-section">
          <div className="hero-copy">
            <div className="eyebrow"><span className="eyebrow-mark" /> A calmer way to review</div>
            <h1>Ship better code with a second set of eyes.</h1>
            <p className="hero-description">
              Catch useful issues, understand the trade-offs, and make your next change with confidence.
              Static analysis stays available; AI feedback depends on your backend configuration.
            </p>
            <div className="hero-actions">
              <button className="button button-primary" type="button" onClick={onReview}>
                Start a code review <span aria-hidden="true">→</span>
              </button>
              <a className="button button-secondary" href="#features">
                Explore features
              </a>
            </div>
            <ProviderStatus status={status} error={statusError} />
          </div>
          <ProductPreview />
        </section>

        <section className="trust-strip" aria-label="Supported languages">
          <span className="trust-label">Built for the languages you use</span>
          <div className="language-pills">
            {LANGUAGES.map((language) => <span className="language-pill" key={language.id}>{language.name}</span>)}
          </div>
        </section>

        <section className="content-section how-section" id="how-it-works">
          <div className="section-intro">
            <span className="section-kicker">A straightforward workflow</span>
            <h2>From snippet to next step.</h2>
            <p>Keep the process small: bring code, inspect what the tools report, decide what to change.</p>
          </div>
          <div className="steps-grid">
            <article className="step-card">
              <span className="step-number">01</span>
              <h3>Choose your scope</h3>
              <p>Paste a single file or add multiple files for a batch review.</p>
            </article>
            <article className="step-card">
              <span className="step-number">02</span>
              <h3>Run the available checks</h3>
              <p>Static analysis runs first; an AI provider contributes only when configured.</p>
            </article>
            <article className="step-card">
              <span className="step-number">03</span>
              <h3>Review the evidence</h3>
              <p>Filter findings, inspect line references, and use suggested fixes only when supplied.</p>
            </article>
          </div>
        </section>

        <section className="content-section features-section" id="features">
          <div className="section-intro">
            <span className="section-kicker">Made for focused reviews</span>
            <h2>Useful signal, without the noise.</h2>
          </div>
          <div className="feature-grid">
            {FEATURES.map((feature) => (
              <article className="feature-card" key={feature.number}>
                <span className="feature-mark" aria-hidden="true">{feature.mark}</span>
                <span className="feature-number">{feature.number}</span>
                <h3>{feature.title}</h3>
                <p>{feature.description}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="privacy-section" id="privacy">
          <div className="privacy-symbol" aria-hidden="true">↗</div>
          <div>
            <span className="section-kicker">Know where code goes</span>
            <h2>Clear about data, by design.</h2>
            <p>
              Code is submitted to your configured backend. If that backend uses a cloud AI provider,
              the code may also be sent to that provider; a local Ollama provider keeps that model
              request on your configured local service. Saved reports contain analysis output and may
              include finding snippets, but the backend does not save the full source file.
            </p>
          </div>
          <button className="button button-secondary privacy-cta" type="button" onClick={onReview}>
            Review your code <span aria-hidden="true">→</span>
          </button>
        </section>
      </main>
      <footer className="site-footer">
        <a className="brand footer-brand" href="#top" onClick={(event) => { event.preventDefault(); onHome(); }}>
          <span className="brand-mark" aria-hidden="true">&lt;/&gt;</span>
          <span>Code <span className="brand-muted">Review Agent</span></span>
        </a>
        <span>Practical code review for Python, JavaScript, TypeScript, Java, and C++.</span>
        <a href="https://github.com/abhikumar31305-prog/code-review-agent" target="_blank" rel="noreferrer">Source on GitHub ↗</a>
      </footer>
    </div>
  );
}
