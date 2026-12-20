import { useEffect, useMemo, useRef, useState } from 'react';
import { LANGUAGES } from '../../data/languages';
import { fetchHistory } from '../../services/reviewApi';

function formatTimestamp(value) {
  if (!value) return 'Date unavailable';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Date unavailable' : date.toLocaleString();
}

export default function HistoryDialog({
  onClose,
  onOpenReport,
  openingReportId,
  reportError,
  onClearReportError,
}) {
  const [reports, setReports] = useState([]);
  const [language, setLanguage] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const dialogRef = useRef(null);
  const closeButtonRef = useRef(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    fetchHistory({ language, startDate, endDate })
      .then(({ data }) => {
        if (active) setReports(data.reports || []);
      })
      .catch((requestError) => {
        if (active) {
          setReports([]);
          setError(requestError.response?.data?.detail || 'Could not load reports. Try refreshing.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [language, startDate, endDate, refreshVersion]);

  useEffect(() => {
    const previouslyFocused = document.activeElement;
    closeButtonRef.current?.focus();
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onClose();
        return;
      }
      if (event.key === 'Tab' && dialogRef.current) {
        const focusable = dialogRef.current.querySelectorAll(
          'button:not(:disabled), input:not(:disabled), select:not(:disabled), [href], [tabindex]:not([tabindex="-1"])',
        );
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      previouslyFocused?.focus?.();
    };
  }, [onClose]);

  const visibleReports = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return reports;
    return reports.filter((report) => [
      report.filename,
      report.language,
      report.id,
      report.quality_grade,
      report.timestamp,
    ].some((value) => String(value || '').toLowerCase().includes(query)));
  }, [reports, search]);

  const refresh = () => setRefreshVersion((version) => version + 1);

  return (
    <div
      className="dialog-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        ref={dialogRef}
        className="history-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="history-title"
        aria-describedby="history-description"
      >
        <header className="dialog-heading">
          <div>
            <span className="section-kicker">Your workspace</span>
            <h2 id="history-title">Review history</h2>
            <p id="history-description">Search the latest 100 reports. Saved analysis may contain finding snippets, not full source files.</p>
          </div>
          <button ref={closeButtonRef} className="icon-button" type="button" onClick={onClose} aria-label="Close review history">
            ×
          </button>
        </header>

        <div className="history-filters">
          <label className="field-control">
            <span>Search reports</span>
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Language, filename, or report ID"
            />
          </label>
          <label className="field-control">
            <span>Language</span>
            <select value={language} onChange={(event) => setLanguage(event.target.value)}>
              <option value="all">All languages</option>
              {LANGUAGES.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}
            </select>
          </label>
          <label className="field-control">
            <span>From</span>
            <input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} />
          </label>
          <label className="field-control">
            <span>To</span>
            <input type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} />
          </label>
          <button className="button button-secondary refresh-button" type="button" onClick={refresh} disabled={loading}>
            {loading ? 'Loading…' : 'Refresh'}
          </button>
        </div>

        {(error || reportError) && (
          <div className="inline-error" role="alert">
            {error || reportError}
            {reportError && <button type="button" onClick={onClearReportError}>Dismiss</button>}
          </div>
        )}

        <div className="history-results" aria-live="polite">
          {loading ? (
            <div className="history-skeletons" role="status" aria-label="Loading saved reviews">
              {[0, 1, 2, 3].map((item) => <div className="skeleton-row" key={item}><i /><span /><b /></div>)}
            </div>
          ) : error ? (
            <div className="empty-state" role="status">
              <span className="empty-icon" aria-hidden="true">!</span>
              <strong>History is temporarily unavailable</strong>
              <p>Check your backend connection, then refresh to try again.</p>
            </div>
          ) : visibleReports.length ? (
            visibleReports.map((report) => {
              const languageName = LANGUAGES.find((item) => item.id === report.language)?.name || report.language || 'Code';
              const score = report.quality_score;
              return (
                <button
                  type="button"
                  className="history-row"
                  key={report.id}
                  onClick={() => onOpenReport(report.id)}
                  disabled={openingReportId === report.id}
                >
                  <span className="history-language-mark" aria-hidden="true">{languageName.slice(0, 2).toUpperCase()}</span>
                  <span className="history-row-main">
                    <strong>{report.filename || `${languageName} review`}</strong>
                    <span>{languageName} <span aria-hidden="true">·</span> {formatTimestamp(report.timestamp)}</span>
                    <small>Report {report.id}</small>
                  </span>
                  <span className={`history-row-score${report.quality_grade ? ` grade-${report.quality_grade}` : ''}`}>
                    {score == null ? '—' : score}
                    {report.quality_grade && <small>{report.quality_grade}</small>}
                  </span>
                  {openingReportId === report.id && <span className="opening-label">Opening…</span>}
                </button>
              );
            })
          ) : (
            <div className="empty-state">
              <span className="empty-icon" aria-hidden="true">⌕</span>
              <strong>{reports.length ? 'No reports match your search' : 'No saved reports found'}</strong>
              <p>{reports.length ? 'Try another term or clear a filter.' : 'Completed reviews will appear here when the backend saves them.'}</p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
