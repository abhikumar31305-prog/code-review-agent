import { useState } from 'react';
import CodeEditor from '../components/editor/CodeEditor';
import ReviewResults from '../components/results/ReviewResults';
import TopNav from '../components/layout/TopNav';
import { LANGUAGES } from '../data/languages';

const LANGUAGE_OPTIONS = [{ id: 'auto', name: 'Auto-detect', extension: '' }, ...LANGUAGES];

function BatchFileEditor({ file, index, canRemove, onChange, onRemove }) {
  const lineCount = file.code.split('\n').length;
  return (
    <article className="batch-file-card">
      <header className="batch-file-heading">
        <div className="batch-file-title"><span>{String(index + 1).padStart(2, '0')}</span><strong>File {index + 1}</strong></div>
        <label className="file-name-control">
          <span className="sr-only">Filename for file {index + 1}</span>
          <input
            type="text"
            value={file.filename}
            maxLength={255}
            onChange={(event) => onChange(index, 'filename', event.target.value)}
            placeholder="src/module.py"
          />
        </label>
        <label className="language-control">
          <span className="sr-only">Language for file {index + 1}</span>
          <select value={file.language} onChange={(event) => onChange(index, 'language', event.target.value)}>
            {LANGUAGE_OPTIONS.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}
          </select>
        </label>
        {canRemove && (
          <button className="text-button remove-file-button" type="button" onClick={() => onRemove(index)}>
            Remove
          </button>
        )}
      </header>
      <CodeEditor
        value={file.code}
        onChange={(value) => onChange(index, 'code', value)}
        language={file.language}
        height="230px"
        label={`Code editor for ${file.filename || `file ${index + 1}`}`}
      />
      <footer className="editor-status"><span>{lineCount} lines</span><span>{file.code.length.toLocaleString()} characters</span></footer>
    </article>
  );
}

function BatchResults({ result }) {
  const summary = result?.batch_summary;
  if (!summary) return null;
  return (
    <section className="batch-results">
      <div className="panel batch-overview">
        <div className="panel-heading">
          <div><span className="section-kicker">Batch report</span><h2>Review summary</h2></div>
        </div>
        <div className="batch-summary-grid">
          <div><strong>{summary.total_files}</strong><span>Files submitted</span></div>
          <div><strong>{summary.successful}</strong><span>Reviewed</span></div>
          <div><strong>{summary.failed}</strong><span>Failed</span></div>
          {summary.successful > 0 && <>
            <div><strong>{summary.average_quality_score}</strong><span>Average score</span></div>
            <div><strong>{summary.overall_grade}</strong><span>Overall grade</span></div>
            <div><strong>{summary.total_issues}</strong><span>Static findings</span></div>
            <div><strong>{summary.total_vulnerabilities}</strong><span>Security findings</span></div>
          </>}
        </div>
        {summary.languages?.length > 0 && <p className="batch-languages">Languages reviewed: {summary.languages.join(', ')}</p>}
      </div>
      <div className="batch-file-results">
        <div className="panel-heading"><div><span className="section-kicker">File-by-file</span><h2>Individual reviews</h2></div></div>
        {result.files?.map((file, index) => (
          <details className={`batch-result-item${file.error ? ' has-error' : ''}`} key={`${file.report_id || file.filename}-${index}`}>
            <summary>
              <span className={`file-result-indicator${file.error ? ' is-error' : ''}`} aria-hidden="true" />
              <span className="batch-result-main"><strong>{file.filename || `File ${index + 1}`}</strong><small>{file.language || 'Language unavailable'}</small></span>
              {file.error
                ? <span className="batch-error-label">Review failed</span>
                : <span className="batch-result-score">{file.quality_score?.score ?? '—'}{file.quality_score?.grade ? ` · ${file.quality_score.grade}` : ''}</span>}
              <span className="disclosure-mark" aria-hidden="true">⌄</span>
            </summary>
            <div className="batch-result-body">
              {file.error
                ? <p className="inline-error" role="alert">{file.error}</p>
                : <ReviewResults result={file} title={file.filename || `File ${index + 1}`} />}
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}

export default function ReviewPage({
  status,
  statusError,
  page,
  onHome,
  onReview,
  onHistory,
  selectedLanguage,
  onLanguageChange,
  fileName,
  onFileNameChange,
  savedReportMode,
  code,
  onCodeChange,
  batchMode,
  onBatchModeChange,
  batchFiles,
  onBatchFilesChange,
  result,
  batchResult,
  loading,
  elapsedSeconds,
  error,
  onDismissError,
  onReviewSingle,
  onReviewBatch,
  useLocalLLM,
  onUseLocalLLMChange,
}) {
  const [copyState, setCopyState] = useState('idle');
  const [notice, setNotice] = useState('');
  const selected = LANGUAGE_OPTIONS.find((item) => item.id === selectedLanguage) || LANGUAGE_OPTIONS[0];
  const lines = code.split('\n').length;
  const batchReady = batchFiles.length > 0 && batchFiles.every((file) => file.filename.trim() && file.code.trim());

  const copyCode = async (value) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopyState('copied');
      setNotice('Code copied to clipboard.');
    } catch {
      setCopyState('failed');
      setNotice('Clipboard access was denied by this browser.');
    }
    window.setTimeout(() => setCopyState('idle'), 1800);
  };

  const updateBatchFile = (index, field, value) => {
    onBatchFilesChange((files) => files.map((file, fileIndex) => (
      fileIndex === index ? { ...file, [field]: value } : file
    )));
  };

  const addBatchFile = () => {
    if (batchFiles.length >= 20) return;
    const number = batchFiles.length + 1;
    const extension = selected.extension || 'py';
    onBatchFilesChange((files) => [...files, {
      filename: `file${number}.${extension}`,
      code: '',
      language: selectedLanguage === 'auto' ? 'auto' : selectedLanguage,
    }]);
  };

  const removeBatchFile = (index) => {
    onBatchFilesChange((files) => files.filter((_, fileIndex) => fileIndex !== index));
  };

  return (
    <div className="site-shell workspace-shell">
      <TopNav page={page} onHome={onHome} onReview={onReview} onHistory={onHistory} />
      <main className="workspace-main">
        <div className="workspace-breadcrumb"><button type="button" onClick={onHome}>Workspace</button><span aria-hidden="true">/</span><span>Code review</span></div>
        <section className="workspace-heading">
          <div>
            <span className="section-kicker">Code review workspace</span>
            <h1>Review with context.</h1>
            <p>Inspect what the available analyzers report, then decide what belongs in your codebase.</p>
          </div>
          <span className={`workspace-provider${status?.current_provider === 'none' ? ' provider-static' : ''}${statusError ? ' provider-error' : ''}`}>
            <i aria-hidden="true" />
            {statusError ? 'Backend status unavailable'
              : status?.current_provider === 'openai' ? 'AI configured · OpenAI'
              : status?.current_provider === 'ollama' ? 'AI configured · Ollama'
                : status ? 'Static analysis available' : 'Checking backend status'}
          </span>
        </section>

        <div className="mode-row">
          <div className="segmented-control" role="group" aria-label="Review mode">
            <button type="button" className={!batchMode ? 'selected' : ''} aria-pressed={!batchMode} onClick={() => onBatchModeChange(false)}>
              Single file
            </button>
            <button type="button" className={batchMode ? 'selected' : ''} aria-pressed={batchMode} onClick={() => onBatchModeChange(true)}>
              Batch review
            </button>
          </div>
          <span className="mode-caption">{batchMode ? 'Review up to 20 files in one request' : 'One source file per review'}</span>
        </div>

        {savedReportMode && !batchMode && (
          <div className="saved-source-note" role="status">
            This saved report contains analysis output, not the original source. Add code below to run a new review.
          </div>
        )}

        {!batchMode ? (
          <section className="panel editor-panel" aria-labelledby="editor-heading">
            <div className="editor-panel-heading">
              <div>
                <span className="section-kicker">Source input</span>
                <h2 id="editor-heading">Your code</h2>
              </div>
              <div className="editor-toolbar">
                <label className="file-name-control single-file-name">
                  <span className="sr-only">Filename</span>
                  <input
                    type="text"
                    value={fileName}
                    maxLength={255}
                    onChange={(event) => onFileNameChange(event.target.value)}
                    placeholder="main.py"
                    aria-label="Filename"
                  />
                </label>
                <label className="language-control">
                  <span className="sr-only">Programming language</span>
                  <select value={selectedLanguage} onChange={(event) => onLanguageChange(event.target.value)}>
                    {LANGUAGE_OPTIONS.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}
                  </select>
                </label>
                <button className="button button-quiet" type="button" onClick={() => copyCode(code)} disabled={!code}>
                  {copyState === 'copied' ? 'Copied' : 'Copy'}
                </button>
                <button className="button button-quiet" type="button" onClick={() => { onCodeChange(''); setNotice('Editor cleared.'); }} disabled={!code}>
                  Clear
                </button>
              </div>
            </div>
            <CodeEditor value={code} onChange={onCodeChange} language={selectedLanguage} height="380px" />
            <div className="editor-status">
              <span>{selected.name} {selectedLanguage === 'auto' ? '· determined from source' : ''}</span>
              <span>{lines} lines <i aria-hidden="true">·</i> {code.length.toLocaleString()} characters</span>
            </div>
            <div className="editor-actions">
              <p>Source is sent to the configured backend. Cloud AI providers may receive it for analysis.</p>
              <button className="button button-primary" type="button" onClick={onReviewSingle} disabled={loading || !code.trim()}>
                {loading ? <><span className="button-spinner" /> Reviewing…</> : <>Run code review <span aria-hidden="true">→</span></>}
              </button>
            </div>
          </section>
        ) : (
          <section className="batch-editor" aria-labelledby="batch-heading">
            <div className="panel batch-intro">
              <div>
                <span className="section-kicker">Batch input</span>
                <h2 id="batch-heading">Review multiple files</h2>
                <p>Add file names and source code. Every file needs both before the request can run.</p>
              </div>
              <button className="button button-secondary" type="button" onClick={addBatchFile} disabled={batchFiles.length >= 20}>
                + Add file <span className="file-limit">{batchFiles.length}/20</span>
              </button>
            </div>
            <div className="batch-files">
              {batchFiles.map((file, index) => (
                <BatchFileEditor
                  key={index}
                  file={file}
                  index={index}
                  canRemove={batchFiles.length > 1}
                  onChange={updateBatchFile}
                  onRemove={removeBatchFile}
                />
              ))}
            </div>
            <div className="batch-submit-row">
              <p>Source is sent to the configured backend; an external AI provider may receive it when enabled.</p>
              <button className="button button-primary" type="button" onClick={onReviewBatch} disabled={loading || !batchReady || batchFiles.length > 20}>
                {loading ? <><span className="button-spinner" /> Reviewing {batchFiles.length} files…</> : <>Review {batchFiles.length} file{batchFiles.length === 1 ? '' : 's'} <span aria-hidden="true">→</span></>}
              </button>
            </div>
            {status?.ollama?.available && (
              <label className="local-model-option">
                <input type="checkbox" checked={useLocalLLM} onChange={(event) => onUseLocalLLMChange(event.target.checked)} />
                <span>Use the configured local model for this batch</span>
              </label>
            )}
          </section>
        )}

        {notice && <div className="toast-message" role="status">{notice}<button type="button" aria-label="Dismiss message" onClick={() => setNotice('')}>×</button></div>}

        {loading && (
          <div className="loading-panel" role="status" aria-live="polite">
            <span className="loading-orbit" aria-hidden="true" />
            <div><strong>{batchMode ? `Reviewing ${batchFiles.length} files` : 'Reviewing your code'}</strong>
              <p>Waiting for the configured analyzers to return their results.</p>
              <small>{elapsedSeconds ? `Elapsed ${elapsedSeconds}s` : 'This can take a little while for larger files.'}</small>
            </div>
          </div>
        )}
        {error && <div className="inline-error request-error" role="alert"><span>{error}</span><button type="button" onClick={onDismissError}>Dismiss</button></div>}

        {!batchMode && result && <ReviewResults result={result} />}
        {batchMode && batchResult && <BatchResults result={batchResult} />}
      </main>
      <footer className="site-footer workspace-footer">
        <span>Code Review Agent</span>
        <span>Review output reflects only the checks returned by this backend.</span>
      </footer>
    </div>
  );
}
