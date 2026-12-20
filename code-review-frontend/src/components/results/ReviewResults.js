import { useMemo, useState } from 'react';

const SEVERITIES = ['critical', 'high', 'medium', 'low', 'info'];

function normalizeSeverity(value) {
  const severity = String(value || 'info').toLowerCase();
  return SEVERITIES.includes(severity) ? severity : 'info';
}

function createFinding(item, source, index, defaults = {}) {
  const title = item.name || item.message || item.issue || item.description || 'Review finding';
  return {
    id: `${source}-${index}`,
    title,
    description: item.description || item.message || item.issue || '',
    recommendation: item.suggestion || item.recommendation || '',
    code: item.code_snippet || '',
    line: item.line,
    severity: normalizeSeverity(item.severity),
    category: item.category || defaults.category || source,
    source: defaults.label || source,
    verification: item.verification_status || '',
    codeReference: item.code || '',
  };
}

function isAnalyzerNotice(message) {
  const text = String(message || '').trim();
  return /^(?:no\s+(?:obvious\s+)?issues?\s+(?:were\s+)?(?:found|detected)\b|your code has been rated\b|note:\s*install\b|(?:eslint|pylint)\s+(?:analysis timed out|not available|not found)\b|basic\s+\w+\s+analysis\s*:)/i.test(text);
}

function collectFindings(result) {
  const findings = [];
  (result.classified_issues || []).filter((item) => !isAnalyzerNotice(item.message)).forEach((item, index) => {
    findings.push(createFinding(item, 'static', index, { label: 'Static analysis', category: 'Static analysis' }));
  });
  (result.security_vulnerabilities || []).forEach((item, index) => {
    findings.push(createFinding(item, 'security', index, { label: 'Security check', category: 'Security' }));
  });
  (result.performance_issues || []).forEach((item, index) => {
    findings.push(createFinding(item, 'performance', index, { label: 'Performance check', category: item.category || 'Performance' }));
  });
  (result.ai_review?.issues || []).forEach((item, index) => {
    findings.push(createFinding(item, 'ai', index, { label: 'AI review', category: item.category || 'AI review' }));
  });
  return findings;
}

function getStaticStatus(output) {
  if (typeof output !== 'string' || !output.trim()) return 'No output returned';
  const normalized = output.toLowerCase();
  const basicFallback = normalized.includes('basic ');
  if (normalized.includes('timed out')) return basicFallback ? 'Timed out · basic fallback' : 'Timed out';
  if (normalized.includes('not found') || normalized.includes('not available')) {
    return basicFallback ? 'Tool unavailable · basic fallback' : 'Tool unavailable';
  }
  if (normalized.startsWith('basic ')) return 'Basic checks completed';
  return 'Completed';
}

function getAIStatus(aiReview) {
  if (!aiReview) return 'No AI result';
  if (typeof aiReview === 'string') return 'Response available';
  const labels = {
    completed: 'Completed',
    'plain-text': 'Response available',
    unavailable: 'Not configured',
    error: 'Request failed',
  };
  return labels[aiReview.status] || 'Status not provided';
}

function downloadReport(report) {
  const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `review-${report.report_id || 'report'}.json`;
  link.click();
  URL.revokeObjectURL(url);
}

function FindingCard({ finding }) {
  return (
    <details className={`finding-card severity-border-${finding.severity}`}>
      <summary>
        <span className={`severity-pill severity-${finding.severity}`}>{finding.severity}</span>
        <span className="finding-summary">
          <strong>{finding.title}</strong>
          <small>
            {finding.category}
            {typeof finding.line === 'number' && <> <span aria-hidden="true">·</span> Line {finding.line}</>}
          </small>
        </span>
        <span className="finding-source">{finding.source}</span>
        <span className="disclosure-mark" aria-hidden="true">⌄</span>
      </summary>
      <div className="finding-details">
        {finding.description && <p>{finding.description}</p>}
        {finding.codeReference && <p className="finding-code">{finding.codeReference}</p>}
        {finding.code && <pre className="snippet-block"><code>{finding.code}</code></pre>}
        {finding.recommendation && (
          <div className="recommendation">
            <strong>Recommendation</strong>
            <p>{finding.recommendation}</p>
          </div>
        )}
        {finding.verification && <small className="verification-note">Source status: {finding.verification}</small>}
      </div>
    </details>
  );
}

function FindingsPanel({ result }) {
  const findings = useMemo(() => collectFindings(result), [result]);
  const [search, setSearch] = useState('');
  const [severity, setSeverity] = useState('all');
  const [category, setCategory] = useState('all');
  const categories = useMemo(
    () => [...new Set(findings.map((finding) => finding.category))].sort(),
    [findings],
  );
  const filteredFindings = useMemo(() => {
    const query = search.trim().toLowerCase();
    return findings.filter((finding) => {
      const matchesSeverity = severity === 'all' || finding.severity === severity;
      const matchesCategory = category === 'all' || finding.category === category;
      const text = [
        finding.title,
        finding.description,
        finding.recommendation,
        finding.code,
        finding.codeReference,
        finding.line,
        finding.category,
        finding.source,
      ]
        .join(' ')
        .toLowerCase();
      return matchesSeverity && matchesCategory && (!query || text.includes(query));
    });
  }, [findings, search, severity, category]);
  const hasFilters = search || severity !== 'all' || category !== 'all';

  const clearFilters = () => {
    setSearch('');
    setSeverity('all');
    setCategory('all');
  };

  return (
    <section className="panel findings-panel" aria-labelledby="findings-title">
      <div className="panel-heading">
        <div>
          <span className="section-kicker">Review evidence</span>
          <h2 id="findings-title">Findings <span className="heading-count">{findings.length}</span></h2>
        </div>
        {hasFilters && <button className="text-button" type="button" onClick={clearFilters}>Clear filters</button>}
      </div>
      <div className="finding-filters">
        <label className="field-control search-control">
          <span className="sr-only">Search findings</span>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search findings…"
          />
        </label>
        <label className="field-control">
          <span className="sr-only">Filter by severity</span>
          <select value={severity} onChange={(event) => setSeverity(event.target.value)}>
            <option value="all">All severities</option>
            {SEVERITIES.map((item) => <option value={item} key={item}>{item[0].toUpperCase() + item.slice(1)}</option>)}
          </select>
        </label>
        <label className="field-control">
          <span className="sr-only">Filter by category</span>
          <select value={category} onChange={(event) => setCategory(event.target.value)}>
            <option value="all">All categories</option>
            {categories.map((item) => <option value={item} key={item}>{item}</option>)}
          </select>
        </label>
      </div>
      {filteredFindings.length ? (
        <div className="findings-list" aria-live="polite">
          {filteredFindings.map((finding) => <FindingCard finding={finding} key={finding.id} />)}
        </div>
      ) : (
        <div className="empty-inline" role="status">
          {findings.length
            ? 'No findings match these filters.'
            : 'No findings were returned by the available checks.'}
        </div>
      )}
    </section>
  );
}

function Metric({ label, value, note }) {
  if (value === undefined || value === null || value === '') return null;
  return (
    <div className="metric-tile">
      <span>{label}</span>
      <strong>{value}</strong>
      {note && <small>{note}</small>}
    </div>
  );
}

export default function ReviewResults({ result, title }) {
  if (!result) return null;
  const score = result.quality_score;
  const metrics = result.metrics;
  const breakdown = score?.breakdown || {};
  const aiReview = result.ai_review;
  const aiStatus = getAIStatus(aiReview);
  const aiText = typeof aiReview === 'string' ? aiReview : aiReview?.review;
  const reportId = result.report_id || result.id;
  const reportDate = result.timestamp ? new Date(result.timestamp) : null;
  const reportDateLabel = reportDate && !Number.isNaN(reportDate.getTime())
    ? reportDate.toLocaleString()
    : null;

  return (
    <div className="report-content">
      <div className="report-heading">
        <div>
          <span className="section-kicker">Analysis report</span>
          <h2>{title || result.filename || `${result.language || 'Code'} review`}</h2>
          <p>
            {result.language || 'Language unavailable'}
            {reportDateLabel && <> <span aria-hidden="true">·</span> Reviewed {reportDateLabel}</>}
            {reportId && <> <span aria-hidden="true">·</span> Report {reportId}</>}
          </p>
        </div>
        <button className="button button-secondary" type="button" onClick={() => downloadReport(result)}>
          Download JSON
        </button>
      </div>

      <section className="overview-panel panel" aria-label="Review overview">
        <div className="overview-score">
          {score ? (
            <>
              <span className="score-ring" style={{ '--score': `${Math.max(0, Math.min(100, Number(score.score) || 0))}%` }}>
                <strong>{score.score}</strong>
                <small>/100</small>
              </span>
              <div><strong>{score.grade || '—'} <span className="grade-label">{score.label || ''}</span></strong><small>Quality estimate</small></div>
            </>
          ) : (
            <div className="score-missing"><strong>Score unavailable</strong><small>No quality score was returned.</small></div>
          )}
        </div>
        <div className="overview-metrics">
          <Metric label="Complexity" value={metrics?.average_complexity} note={metrics?.complexity_rating?.label} />
          <Metric label="Maintainability" value={metrics?.maintainability?.score} note={metrics?.maintainability?.label} />
          <Metric label="Security component" value={breakdown.security == null ? null : `${breakdown.security}/40`} note="Backend score contribution" />
          <Metric label="Static analysis" value={getStaticStatus(result.static_analysis)} note="Actual analyzer output" />
        </div>
      </section>

      {score?.breakdown && (
        <section className="panel breakdown-panel" aria-labelledby="breakdown-title">
          <div className="panel-heading">
            <div>
              <span className="section-kicker">Backend-provided score</span>
              <h3 id="breakdown-title">Score components</h3>
            </div>
            <span className="muted-caption">Components are points remaining in the overall estimate.</span>
          </div>
          <div className="breakdown-grid">
            {[
              ['Security', breakdown.security, 40],
              ['Complexity', breakdown.complexity, 20],
              ['Maintainability', breakdown.maintainability, 20],
              ['Static analysis', breakdown.static_analysis, 20],
            ].filter(([, value]) => value != null).map(([label, value, max]) => (
              <div className="breakdown-item" key={label}>
                <div><span>{label}</span><strong>{value}<small> / {max}</small></strong></div>
                <div className="breakdown-track"><span style={{ width: `${Math.max(0, Math.min(100, (Number(value) / max) * 100))}%` }} /></div>
              </div>
            ))}
          </div>
        </section>
      )}

      <FindingsPanel result={result} />

      {metrics && (
        <section className="panel" aria-labelledby="metrics-title">
          <div className="panel-heading">
            <div><span className="section-kicker">Measured by the analyzer</span><h3 id="metrics-title">Code metrics</h3></div>
          </div>
          <div className="metrics-grid">
            <Metric label="Lines" value={metrics.loc} />
            <Metric label="Source lines" value={metrics.sloc} />
            <Metric label="Blank lines" value={metrics.blank_lines} />
            <Metric label="Comment ratio" value={metrics.comment_ratio == null ? null : `${metrics.comment_ratio}%`} />
            <Metric label="Average complexity" value={metrics.average_complexity} note={metrics.complexity_rating?.label} />
            <Metric label="Maintainability index" value={metrics.maintainability?.score} note={metrics.maintainability?.rating} />
          </div>
        </section>
      )}

      {result.summary && (
        <section className="panel" aria-labelledby="summary-title">
          <div className="panel-heading"><div><span className="section-kicker">Parsed from the source</span><h3 id="summary-title">Code summary</h3></div></div>
          {result.summary.error && <div className="inline-warning" role="status">{result.summary.error}</div>}
          <div className="summary-columns">
            {[
              ['Functions', result.summary.functions],
              ['Classes', result.summary.classes],
              ['Imports', result.summary.imports],
            ].filter(([, values]) => Array.isArray(values)).map(([label, values]) => (
              <div className="summary-column" key={label}>
                <strong>{label} <small>{values.length}</small></strong>
                {values.length
                  ? <ul>{values.map((value, index) => <li key={`${label}-${index}`}><code>{value}</code></li>)}</ul>
                  : <span className="muted-caption">None returned</span>}
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="panel analysis-panel" aria-labelledby="static-title">
        <div className="panel-heading">
          <div><span className="section-kicker">Tool output</span><h3 id="static-title">Static analysis</h3></div>
          <span className={`state-pill ${/timed out|unavailable/i.test(getStaticStatus(result.static_analysis)) ? 'state-warning' : ''}`}>
            {getStaticStatus(result.static_analysis)}
          </span>
        </div>
        <pre className="output-block">{result.static_analysis || 'No static analysis output was returned.'}</pre>
      </section>

      {aiReview && (
        <section className={`panel ai-panel${aiReview.status === 'error' ? ' ai-panel-error' : ''}`} aria-labelledby="ai-title">
          <div className="panel-heading">
            <div><span className="section-kicker">Optional provider feedback</span><h3 id="ai-title">AI review</h3></div>
            <span className={`state-pill ${aiReview.status === 'error' ? 'state-error' : ''}`}>{aiStatus}</span>
          </div>
          {aiReview.status === 'error' && <p className="inline-warning" role="status">AI review failed. Static-analysis findings above remain available.</p>}
          {aiText && <p className="ai-review-text">{aiText}</p>}
          {aiReview.positive_aspects?.length > 0 && (
            <div className="positive-list">
              <strong>Positive aspects reported</strong>
              <ul>{aiReview.positive_aspects.map((item, index) => <li key={index}>{item}</li>)}</ul>
            </div>
          )}
        </section>
      )}

      {aiReview?.fix_suggestions?.length > 0 && (
        <section className="panel" aria-labelledby="fixes-title">
          <div className="panel-heading">
            <div><span className="section-kicker">Provided by the review response</span><h3 id="fixes-title">Suggested fixes</h3></div>
          </div>
          <div className="fix-list">
            {aiReview.fix_suggestions.map((fix, index) => (
              <article className="fix-card" key={`${fix.line}-${index}`}>
                {fix.line != null && <span className="fix-line">Line {fix.line}</span>}
                <div className="fix-code-grid">
                  {fix.original != null && <div><span>Before</span><pre>{fix.original}</pre></div>}
                  {fix.fixed != null && <div><span>After</span><pre>{fix.fixed}</pre></div>}
                </div>
                {fix.explanation && <p>{fix.explanation}</p>}
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
