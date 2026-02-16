import { useState, useEffect } from 'react';
import axios from 'axios';
import './App.css';

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:8000';

// Sample code for each language
const SAMPLE_CODES = {
  python: `def add(a, b):
    return a + b

def divide(a, b):
    return a / b

class Calculator:
    def multiply(self, x, y):
        return x * y
`,
  javascript: `const add = (a, b) => {
    return a + b;
};

function divide(a, b) {
    return a / b;
}

class Calculator {
    multiply(x, y) {
        return x * y;
    }
}

module.exports = { add, divide, Calculator };
`,
  typescript: `interface MathOperation {
    (a: number, b: number): number;
}

const add: MathOperation = (a, b) => {
    return a + b;
};

function divide(a: number, b: number): number {
    return a / b;
}

class Calculator {
    multiply(x: number, y: number): number {
        return x * y;
    }
}

export { add, divide, Calculator };
`,
  java: `public class Calculator {
    public static int add(int a, int b) {
        return a + b;
    }

    public static double divide(int a, int b) {
        return a / b;
    }

    public int multiply(int x, int y) {
        return x * y;
    }

    public static void main(String[] args) {
        System.out.println(add(5, 3));
    }
}
`,
  cpp: `#include <iostream>
using namespace std;

int add(int a, int b) {
    return a + b;
}

double divide(int a, int b) {
    return static_cast<double>(a) / b;
}

class Calculator {
public:
    int multiply(int x, int y) {
        return x * y;
    }
};

int main() {
    cout << add(5, 3) << endl;
    return 0;
}
`
};

const LANGUAGES = [
  { id: 'auto', name: 'Auto-detect', icon: '🔍' },
  { id: 'python', name: 'Python', icon: '🐍' },
  { id: 'javascript', name: 'JavaScript', icon: '🟨' },
  { id: 'typescript', name: 'TypeScript', icon: '🔷' },
  { id: 'java', name: 'Java', icon: '☕' },
  { id: 'cpp', name: 'C++', icon: '⚙️' },
];

function App() {
  const [currentPage, setCurrentPage] = useState('landing');
  const [selectedLanguage, setSelectedLanguage] = useState('auto');
  const [code, setCode] = useState(SAMPLE_CODES.python);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  
  // Batch processing state
  const [batchMode, setBatchMode] = useState(false);
  const [batchFiles, setBatchFiles] = useState([{ filename: 'file1.py', code: SAMPLE_CODES.python, language: 'auto' }]);
  const [batchResult, setBatchResult] = useState(null);
  
  // LLM status state
  const [llmStatus, setLlmStatus] = useState(null);
  const [useLocalLLM, setUseLocalLLM] = useState(false);

  // Fetch LLM status on mount
  useEffect(() => {
    fetchLLMStatus();
  }, []);

  const fetchLLMStatus = async () => {
    try {
      const { data } = await axios.get(`${API_URL}/llm/status`);
      setLlmStatus(data);
    } catch (err) {
      console.error('Failed to fetch LLM status:', err);
    }
  };

  // Batch file management
  const addBatchFile = () => {
    setBatchFiles([...batchFiles, { 
      filename: `file${batchFiles.length + 1}.py`, 
      code: '', 
      language: 'auto' 
    }]);
  };

  const removeBatchFile = (index) => {
    if (batchFiles.length > 1) {
      setBatchFiles(batchFiles.filter((_, i) => i !== index));
    }
  };

  const updateBatchFile = (index, field, value) => {
    const updated = [...batchFiles];
    updated[index][field] = value;
    setBatchFiles(updated);
  };

  const handleBatchReview = async () => {
    setLoading(true);
    setError(null);
    setBatchResult(null);

    try {
      const payload = { 
        files: batchFiles.map(f => ({
          filename: f.filename,
          code: f.code,
          language: f.language === 'auto' ? null : f.language
        })),
        use_local_llm: useLocalLLM
      };
      const { data } = await axios.post(`${API_URL}/review/batch`, payload);
      setBatchResult(data);
    } catch (err) {
      setError(
        err.response?.data?.detail
          ? JSON.stringify(err.response.data.detail)
          : err.message || 'Batch review failed'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleLanguageChange = (langId) => {
    setSelectedLanguage(langId);
    if (langId !== 'auto' && SAMPLE_CODES[langId]) {
      setCode(SAMPLE_CODES[langId]);
    }
    setResult(null);
    setError(null);
  };

  const handleReview = async () => {
    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const payload = { 
        code,
        language: selectedLanguage === 'auto' ? null : selectedLanguage
      };
      const { data } = await axios.post(`${API_URL}/review`, payload);
      setResult(data);
    } catch (err) {
      setError(
        err.response?.data?.detail
          ? JSON.stringify(err.response.data.detail)
          : err.message || 'Failed to connect to backend. Is it running on port 8000?'
      );
    } finally {
      setLoading(false);
    }
  };

  const goToReview = () => setCurrentPage('review');
  const goToLanding = () => setCurrentPage('landing');

  const lineCount = code.split('\n').length;

  // ─────────────────────────────────────────────────────────
  // Landing Page
  // ─────────────────────────────────────────────────────────
  if (currentPage === 'landing') {
    return (
      <div className="app landing-page">
        {/* Hero Section */}
        <section className="hero">
          <div className="hero-badge">Multi-Language &bull; AI-Powered &bull; Offline Ready</div>
          <h1 className="hero-title">
            AI <span className="hero-accent">Code Reviewer</span>
          </h1>
          <p className="hero-subtitle">
            Get instant, intelligent feedback on your code with static analysis and AI-powered insights.
            Now with batch processing and local LLM support!
          </p>
          
          {/* LLM Status Indicator */}
          {llmStatus && (
            <div className="llm-status-badge">
              <span className={`status-dot ${llmStatus.current_provider !== 'none' ? 'active' : 'inactive'}`}></span>
              {llmStatus.current_provider === 'openai' && '☁️ OpenAI Connected'}
              {llmStatus.current_provider === 'ollama' && '🏠 Ollama (Local)'}
              {llmStatus.current_provider === 'none' && '⚠️ No LLM Available'}
            </div>
          )}
          
          {/* Language icons */}
          <div className="hero-languages">
            {LANGUAGES.filter(l => l.id !== 'auto').map(lang => (
              <span key={lang.id} className="lang-chip" title={lang.name}>
                {lang.icon}
              </span>
            ))}
          </div>

          <div className="hero-buttons">
            <button className="btn-hero" onClick={goToReview}>
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="16 18 22 12 16 6" />
                <polyline points="8 6 2 12 8 18" />
              </svg>
              Single File Review
            </button>
            <button className="btn-hero btn-secondary" onClick={() => { setBatchMode(true); goToReview(); }}>
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                <polyline points="14 2 14 8 20 8"/>
                <line x1="12" y1="18" x2="12" y2="12"/>
                <line x1="9" y1="15" x2="15" y2="15"/>
              </svg>
              Batch Review
            </button>
          </div>
        </section>

        {/* ── How It Works ──────────────────────────────── */}
        <section className="how-it-works">
          <h2 className="hiw-title">
            How It <span className="hiw-accent">Works</span>
          </h2>
          <p className="hiw-subtitle">Three simple steps to better code reviews</p>

          <div className="hiw-steps">
            {/* Step 01 */}
            <div className="hiw-step">
              <span className="hiw-number">01</span>
              <div className="hiw-icon-box">
                <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                  <polyline points="17 8 12 3 7 8"/>
                  <line x1="12" y1="3" x2="12" y2="15"/>
                </svg>
              </div>
              <h3 className="hiw-step-title">Submit Your Code</h3>
              <p className="hiw-step-desc">
                Paste code in Python, JavaScript, TypeScript, Java, or C++. Language is auto-detected.
              </p>
            </div>

            <div className="hiw-connector" />

            {/* Step 02 */}
            <div className="hiw-step">
              <span className="hiw-number">02</span>
              <div className="hiw-icon-box">
                <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="4" y="4" width="16" height="16" rx="2"/>
                  <rect x="9" y="9" width="6" height="6"/>
                  <line x1="9" y1="1" x2="9" y2="4"/>
                  <line x1="15" y1="1" x2="15" y2="4"/>
                  <line x1="9" y1="20" x2="9" y2="23"/>
                  <line x1="15" y1="20" x2="15" y2="23"/>
                  <line x1="20" y1="9" x2="23" y2="9"/>
                  <line x1="20" y1="14" x2="23" y2="14"/>
                  <line x1="1" y1="9" x2="4" y2="9"/>
                  <line x1="1" y1="14" x2="4" y2="14"/>
                </svg>
              </div>
              <h3 className="hiw-step-title">AI Analysis</h3>
              <p className="hiw-step-desc">
                Our AI runs language-specific linters and generates comprehensive feedback.
              </p>
            </div>

            <div className="hiw-connector" />

            {/* Step 03 */}
            <div className="hiw-step">
              <span className="hiw-number">03</span>
              <div className="hiw-icon-box">
                <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/>
                  <polyline points="22 4 12 14.01 9 11.01"/>
                </svg>
              </div>
              <h3 className="hiw-step-title">Get Feedback</h3>
              <p className="hiw-step-desc">
                Receive detailed, actionable suggestions tailored to your language's best practices.
              </p>
            </div>
          </div>
        </section>

        <footer className="footer">
          <p>
            Backend: <code>{API_URL}</code> &nbsp;&bull;&nbsp; Supports Python, JS, TS, Java, C++
          </p>
        </footer>
      </div>
    );
  }

  // ─────────────────────────────────────────────────────────
  // Code Review Page
  // ─────────────────────────────────────────────────────────
  const currentLang = LANGUAGES.find(l => l.id === selectedLanguage) || LANGUAGES[0];
  const detectedLang = result?.language ? LANGUAGES.find(l => l.id === result.language) : null;

  return (
    <div className="app review-page">
      <header className="header">
        <button className="btn-back" onClick={() => { goToLanding(); setBatchMode(false); setBatchResult(null); }}>
          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="19" y1="12" x2="5" y2="12"/>
            <polyline points="12 19 5 12 12 5"/>
          </svg>
          Back
        </button>
        <h1>Code Review Agent</h1>
        <p>{batchMode ? 'Review multiple files at once' : 'Paste your code below and get static analysis + AI-powered review'}</p>
        <div className="header-controls">
          <span className="badge">Multi-Language &bull; AI-Powered</span>
          
          {/* Mode Toggle */}
          <div className="mode-toggle">
            <button 
              className={`mode-btn ${!batchMode ? 'active' : ''}`}
              onClick={() => { setBatchMode(false); setBatchResult(null); }}
            >
              Single File
            </button>
            <button 
              className={`mode-btn ${batchMode ? 'active' : ''}`}
              onClick={() => { setBatchMode(true); setResult(null); }}
            >
              Batch Mode
            </button>
          </div>

          {/* LLM Toggle */}
          {llmStatus && llmStatus.ollama?.available && (
            <div className="llm-toggle">
              <label className="toggle-label">
                <input 
                  type="checkbox" 
                  checked={useLocalLLM} 
                  onChange={(e) => setUseLocalLLM(e.target.checked)}
                />
                <span className="toggle-slider"></span>
                <span className="toggle-text">
                  {useLocalLLM ? '🏠 Local LLM' : '☁️ Cloud AI'}
                </span>
              </label>
            </div>
          )}
        </div>
      </header>

      <div className="content">
        {/* ─── Single File Mode ─── */}
        {!batchMode && (
          <>
            <section className="editor-section">
              <div className="section-header">
                <div className="section-header-left">
                  <h2>&#128221; Code</h2>
                  {/* Language Selector */}
                  <div className="language-selector">
                    {LANGUAGES.map(lang => (
                      <button
                        key={lang.id}
                        className={`lang-btn ${selectedLanguage === lang.id ? 'active' : ''}`}
                        onClick={() => handleLanguageChange(lang.id)}
                        title={lang.name}
                      >
                        <span className="lang-icon">{lang.icon}</span>
                        <span className="lang-name">{lang.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
                <button
                  className="btn-primary"
                  onClick={handleReview}
                  disabled={loading || !code.trim()}
                >
                  {loading ? (
                    <>
                      <span className="spinner" />
                      Analyzing&hellip;
                    </>
                  ) : (
                    'Review Code'
                  )}
                </button>
              </div>
              <textarea
                className="code-input"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder={`Paste your ${currentLang.id === 'auto' ? '' : currentLang.name + ' '}code here...`}
                spellCheck={false}
              />
              <span className="line-count">{lineCount} line{lineCount !== 1 ? 's' : ''}</span>
            </section>
          </>
        )}

        {/* ─── Batch Mode ─── */}
        {batchMode && (
          <>
            <section className="batch-section">
              <div className="batch-header">
                <h2>📁 Files ({batchFiles.length})</h2>
                <button className="btn-add-file" onClick={addBatchFile} disabled={batchFiles.length >= 20}>
                  + Add File
                </button>
              </div>
              
              <div className="batch-files">
                {batchFiles.map((file, index) => (
                  <div key={index} className="batch-file-card">
                    <div className="batch-file-header">
                      <input
                        type="text"
                        className="filename-input"
                        value={file.filename}
                        onChange={(e) => updateBatchFile(index, 'filename', e.target.value)}
                        placeholder="filename.py"
                      />
                      <select
                        className="lang-select"
                        value={file.language}
                        onChange={(e) => updateBatchFile(index, 'language', e.target.value)}
                      >
                        {LANGUAGES.map(lang => (
                          <option key={lang.id} value={lang.id}>{lang.icon} {lang.name}</option>
                        ))}
                      </select>
                      {batchFiles.length > 1 && (
                        <button className="btn-remove-file" onClick={() => removeBatchFile(index)}>
                          ✕
                        </button>
                      )}
                    </div>
                    <textarea
                      className="batch-code-input"
                      value={file.code}
                      onChange={(e) => updateBatchFile(index, 'code', e.target.value)}
                      placeholder={`Paste ${file.filename} code here...`}
                      spellCheck={false}
                    />
                    <span className="batch-line-count">
                      {file.code.split('\n').length} lines
                    </span>
                  </div>
                ))}
              </div>
              
              <button
                className="btn-primary btn-batch-review"
                onClick={handleBatchReview}
                disabled={loading || batchFiles.every(f => !f.code.trim())}
              >
                {loading ? (
                  <>
                    <span className="spinner" />
                    Analyzing {batchFiles.length} files&hellip;
                  </>
                ) : (
                  `Review ${batchFiles.length} File${batchFiles.length !== 1 ? 's' : ''}`
                )}
              </button>
            </section>

            {/* Batch Results */}
            {batchResult && (
              <>
                <section className="result-section batch-summary">
                  <h2>📊 Batch Summary</h2>
                  <div className="batch-stats">
                    <div className="stat-card">
                      <span className="stat-value">{batchResult.batch_summary.total_files}</span>
                      <span className="stat-label">Files</span>
                    </div>
                    <div className="stat-card success">
                      <span className="stat-value">{batchResult.batch_summary.successful}</span>
                      <span className="stat-label">Successful</span>
                    </div>
                    {batchResult.batch_summary.failed > 0 && (
                      <div className="stat-card error">
                        <span className="stat-value">{batchResult.batch_summary.failed}</span>
                        <span className="stat-label">Failed</span>
                      </div>
                    )}
                    <div className="stat-card score">
                      <span className="stat-value">{batchResult.batch_summary.average_quality_score}</span>
                      <span className="stat-label">Avg Score</span>
                    </div>
                    <div className="stat-card grade">
                      <span className="stat-value">{batchResult.batch_summary.overall_grade}</span>
                      <span className="stat-label">Grade</span>
                    </div>
                    <div className="stat-card issues">
                      <span className="stat-value">{batchResult.batch_summary.total_issues}</span>
                      <span className="stat-label">Issues</span>
                    </div>
                    <div className="stat-card vulnerabilities">
                      <span className="stat-value">{batchResult.batch_summary.total_vulnerabilities}</span>
                      <span className="stat-label">Vulnerabilities</span>
                    </div>
                  </div>
                  <div className="batch-languages">
                    Languages: {batchResult.batch_summary.languages.join(', ')}
                  </div>
                </section>

                {/* Individual File Results */}
                {batchResult.files.map((fileResult, index) => (
                  <section key={index} className={`result-section file-result ${fileResult.error ? 'error' : ''}`}>
                    <h2>
                      📄 {fileResult.filename}
                      {fileResult.quality_score && (
                        <span className={`file-score grade-${fileResult.quality_score.grade}`}>
                          {fileResult.quality_score.score} ({fileResult.quality_score.grade})
                        </span>
                      )}
                    </h2>
                    
                    {fileResult.error ? (
                      <div className="file-error">{fileResult.error}</div>
                    ) : (
                      <>
                        <div className="file-meta">
                          <span>Language: {fileResult.language}</span>
                          <span>LOC: {fileResult.metrics?.loc}</span>
                          <span>Complexity: {fileResult.metrics?.average_complexity}</span>
                        </div>
                        
                        {fileResult.security_vulnerabilities?.length > 0 && (
                          <div className="file-vulnerabilities">
                            <strong>🔒 Security ({fileResult.security_vulnerabilities.length}):</strong>
                            <ul>
                              {fileResult.security_vulnerabilities.slice(0, 3).map((v, i) => (
                                <li key={i} className={`severity-${v.severity}`}>
                                  <span className="severity-badge">{v.severity}</span>
                                  Line {v.line}: {v.name}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                        
                        {fileResult.ai_review?.review && (
                          <div className="file-ai-summary">
                            <strong>🤖 AI Summary:</strong>
                            <p>{fileResult.ai_review.review}</p>
                          </div>
                        )}
                      </>
                    )}
                  </section>
                ))}
              </>
            )}
          </>
        )}

        {loading && (
          <div className="loading-overlay">
            <div className="loading-spinner" />
            <p>{batchMode ? `Analyzing ${batchFiles.length} files...` : 'Running static analysis & AI review...'}</p>
          </div>
        )}

        {error && (
          <section className="result-section error">
            <h2><span className="icon">&#10060;</span> Error</h2>
            <pre className="output-pre">{error}</pre>
          </section>
        )}

        {/* Single File Results */}
        {!batchMode && result && (
          <>
            {/* Detected Language Badge */}
            {detectedLang && (
              <section className="result-section language-detected">
                <h2><span className="icon">{detectedLang.icon}</span> Detected: {detectedLang.name}</h2>
                {result.language_confidence && (
                  <span className="confidence-badge">
                    {Math.round(result.language_confidence * 100)}% confidence
                  </span>
                )}
              </section>
            )}

            {result.summary?.error && (
              <section className="result-section warning">
                <h2><span className="icon">&#9888;&#65039;</span> Syntax Error</h2>
                <p>{result.summary.error}</p>
                <p className="note">Review continues with static analysis and AI feedback.</p>
              </section>
            )}

            {/* Quality Score Dashboard */}
            {result.quality_score && (
              <section className="result-section quality-score-section">
                <h2><span className="icon">&#127942;</span> Code Quality Score</h2>
                <div className="quality-dashboard">
                  <div className="quality-gauge">
                    <div 
                      className="gauge-fill" 
                      style={{ 
                        '--score': result.quality_score.score,
                        '--color': result.quality_score.color 
                      }}
                    >
                      <span className="score-value">{result.quality_score.score}</span>
                      <span className="score-grade">{result.quality_score.grade}</span>
                    </div>
                    <span className="score-label">{result.quality_score.label}</span>
                  </div>
                  <div className="score-breakdown">
                    <h4>Score Breakdown</h4>
                    <div className="breakdown-item">
                      <span>🔒 Security</span>
                      <div className="breakdown-bar">
                        <div className="bar-fill" style={{ width: `${result.quality_score.breakdown?.security / 40 * 100}%` }}></div>
                      </div>
                      <span>{result.quality_score.breakdown?.security}/40</span>
                    </div>
                    <div className="breakdown-item">
                      <span>🔄 Complexity</span>
                      <div className="breakdown-bar">
                        <div className="bar-fill" style={{ width: `${result.quality_score.breakdown?.complexity / 20 * 100}%` }}></div>
                      </div>
                      <span>{result.quality_score.breakdown?.complexity}/20</span>
                    </div>
                    <div className="breakdown-item">
                      <span>🔧 Maintainability</span>
                      <div className="breakdown-bar">
                        <div className="bar-fill" style={{ width: `${result.quality_score.breakdown?.maintainability / 20 * 100}%` }}></div>
                      </div>
                      <span>{result.quality_score.breakdown?.maintainability}/20</span>
                    </div>
                    <div className="breakdown-item">
                      <span>📋 Static Analysis</span>
                      <div className="breakdown-bar">
                        <div className="bar-fill" style={{ width: `${result.quality_score.breakdown?.static_analysis / 20 * 100}%` }}></div>
                      </div>
                      <span>{result.quality_score.breakdown?.static_analysis}/20</span>
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* Code Metrics */}
            {result.metrics && (
              <section className="result-section metrics-section">
                <h2><span className="icon">&#128200;</span> Code Metrics</h2>
                <div className="metrics-grid">
                  <div className="metric-card">
                    <span className="metric-icon">📝</span>
                    <span className="metric-value">{result.metrics.loc}</span>
                    <span className="metric-label">Lines of Code</span>
                  </div>
                  <div className="metric-card">
                    <span className="metric-icon">📄</span>
                    <span className="metric-value">{result.metrics.sloc}</span>
                    <span className="metric-label">Source Lines</span>
                  </div>
                  <div className="metric-card">
                    <span className="metric-icon">🔄</span>
                    <span className="metric-value">{result.metrics.average_complexity}</span>
                    <span className="metric-label">Avg Complexity</span>
                    <span 
                      className="metric-badge" 
                      style={{ backgroundColor: result.metrics.complexity_rating?.color }}
                    >
                      {result.metrics.complexity_rating?.label}
                    </span>
                  </div>
                  <div className="metric-card">
                    <span className="metric-icon">🔧</span>
                    <span className="metric-value">{result.metrics.maintainability?.score}</span>
                    <span className="metric-label">Maintainability Index</span>
                    <span className="metric-badge maintainability">
                      {result.metrics.maintainability?.rating} - {result.metrics.maintainability?.label}
                    </span>
                  </div>
                </div>
              </section>
            )}

            {/* Security Vulnerabilities */}
            {result.security_vulnerabilities && result.security_vulnerabilities.length > 0 && (
              <section className="result-section security-section">
                <h2><span className="icon">&#128274;</span> Security Vulnerabilities ({result.security_vulnerabilities.length})</h2>
                <div className="vulnerabilities-list">
                  {result.security_vulnerabilities.map((vuln, idx) => (
                    <div key={idx} className={`vulnerability-item severity-${vuln.severity}`}>
                      <div className="vuln-header">
                        <span className={`severity-badge ${vuln.severity}`}>
                          {vuln.severity.toUpperCase()}
                        </span>
                        <span className="vuln-name">{vuln.name}</span>
                        {vuln.cwe && <span className="cwe-badge">{vuln.cwe}</span>}
                        <span className="vuln-line">Line {vuln.line}</span>
                      </div>
                      <p className="vuln-description">{vuln.description}</p>
                      <code className="vuln-snippet">{vuln.code_snippet}</code>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Performance Issues */}
            {result.performance_issues && result.performance_issues.length > 0 && (
              <section className="result-section performance-section">
                <h2><span className="icon">&#9889;</span> Performance &amp; Memory Issues ({result.performance_issues.length})</h2>
                <div className="performance-list">
                  {result.performance_issues.map((issue, idx) => (
                    <div key={idx} className={`performance-item category-${issue.category}`}>
                      <div className="perf-header">
                        <span className={`category-badge ${issue.category}`}>
                          {issue.category === 'performance' ? '⚡' : '💾'} {issue.category}
                        </span>
                        <span className={`severity-badge ${issue.severity}`}>{issue.severity}</span>
                        <span className="perf-line">Line {issue.line}</span>
                      </div>
                      <p className="perf-issue">{issue.issue}</p>
                      <code className="perf-snippet">{issue.code_snippet}</code>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section className="result-section">
              <h2><span className="icon">&#128202;</span> Code Summary</h2>
              <div className="summary-grid">
                <div className="summary-item">
                  <strong>Language:</strong> {detectedLang?.name || result.language}
                </div>
                <div className="summary-item">
                  <strong>Functions:</strong>{' '}
                  {result.summary?.functions?.length
                    ? result.summary.functions.join(', ')
                    : 'None'}
                </div>
                <div className="summary-item">
                  <strong>Classes:</strong>{' '}
                  {result.summary?.classes?.length
                    ? result.summary.classes.join(', ')
                    : 'None'}
                </div>
                <div className="summary-item">
                  <strong>Imports:</strong>{' '}
                  {result.summary?.imports?.length
                    ? result.summary.imports.slice(0, 5).join(', ') + (result.summary.imports.length > 5 ? '...' : '')
                    : 'None'}
                </div>
              </div>
            </section>

            <section className="result-section">
              <h2><span className="icon">&#128270;</span> Static Analysis</h2>
              <pre className="output-pre">{result.static_analysis}</pre>
            </section>

            {/* AI Fix Suggestions */}
            {result.ai_review?.fix_suggestions && result.ai_review.fix_suggestions.length > 0 && (
              <section className="result-section fix-suggestions-section">
                <h2><span className="icon">&#128161;</span> AI Fix Suggestions</h2>
                <div className="fix-suggestions-list">
                  {result.ai_review.fix_suggestions.map((fix, idx) => (
                    <div key={idx} className="fix-suggestion-item">
                      <div className="fix-header">
                        <span className="fix-line">Line {fix.line}</span>
                      </div>
                      <div className="fix-diff">
                        <div className="diff-before">
                          <span className="diff-label">Before:</span>
                          <code>{fix.original}</code>
                        </div>
                        <div className="diff-after">
                          <span className="diff-label">After:</span>
                          <code>{fix.fixed}</code>
                        </div>
                      </div>
                      <p className="fix-explanation">{fix.explanation}</p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section className="result-section highlight">
              <h2><span className="icon">&#129302;</span> AI Review</h2>
              {result.ai_review?.review ? (
                <div className="ai-output">{result.ai_review.review}</div>
              ) : (
                <div className="ai-output">{typeof result.ai_review === 'string' ? result.ai_review : JSON.stringify(result.ai_review)}</div>
              )}
              
              {/* AI Issues */}
              {result.ai_review?.issues && result.ai_review.issues.length > 0 && (
                <div className="ai-issues">
                  <h4>Issues Found ({result.ai_review.issues.length})</h4>
                  {result.ai_review.issues.map((issue, idx) => (
                    <div key={idx} className={`ai-issue severity-${issue.severity}`}>
                      <span className={`severity-badge ${issue.severity}`}>{issue.severity}</span>
                      <span className="issue-category">{issue.category}</span>
                      {issue.line && <span className="issue-line">Line {issue.line}</span>}
                      <p>{issue.description}</p>
                      {issue.suggestion && <p className="issue-suggestion">💡 {issue.suggestion}</p>}
                    </div>
                  ))}
                </div>
              )}

              {/* Positive Aspects */}
              {result.ai_review?.positive_aspects && result.ai_review.positive_aspects.length > 0 && (
                <div className="positive-aspects">
                  <h4>✅ What's Done Well</h4>
                  <ul>
                    {result.ai_review.positive_aspects.map((aspect, idx) => (
                      <li key={idx}>{aspect}</li>
                    ))}
                  </ul>
                </div>
              )}
            </section>

            {/* Report ID */}
            {result.report_id && (
              <div className="report-id">
                <span>Report ID: {result.report_id}</span>
              </div>
            )}
          </>
        )}
      </div>

      <footer className="footer">
        <p>
          Supports: 🐍 Python &bull; 🟨 JavaScript &bull; 🔷 TypeScript &bull; ☕ Java &bull; ⚙️ C++
        </p>
      </footer>
    </div>
  );
}

export default App;
