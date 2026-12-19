import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import axios from 'axios';
import App from './App';

jest.mock('axios');
jest.mock('./components/editor/CodeEditor', () => function MockCodeEditor({ value, onChange, label }) {
  return (
    <textarea
      aria-label={label || 'Code editor'}
      value={value}
      onChange={(event) => onChange?.(event.target.value)}
    />
  );
});

const savedReport = {
  id: '0123456789abcdef',
  report_id: '0123456789abcdef',
  timestamp: '2026-12-19T20:00:00',
  language: 'python',
  language_confidence: 1,
  summary: { functions: ['calculate_total'], classes: [], imports: [] },
  static_analysis: 'Pylint analysis timed out.',
  classified_issues: [{
    message: 'C0114: Missing module docstring',
    severity: 'medium',
    line: 1,
    code: 'C0114',
    verification_status: 'tool-output',
  }],
  security_vulnerabilities: [{
    line: 5,
    severity: 'high',
    name: 'Unsafe deserialization',
    description: 'Untrusted data may execute during deserialization.',
    cwe: 'CWE-502',
    code_snippet: 'pickle.loads(payload)',
    verification_status: 'heuristic',
  }],
  performance_issues: [{
    line: 2,
    severity: 'low',
    category: 'performance',
    issue: 'Use enumerate() instead of range(len())',
    code_snippet: 'for index in range(len(items)):',
    verification_status: 'heuristic',
  }],
  metrics: {
    loc: 8,
    sloc: 6,
    blank_lines: 2,
    comment_ratio: 0,
    average_complexity: 2,
    complexity_rating: { label: 'Simple', color: '#22c55e' },
    maintainability: { score: 88, rating: 'A', label: 'Excellent' },
  },
  quality_score: {
    score: 86,
    grade: 'B',
    label: 'Good',
    color: '#84cc16',
    breakdown: { security: 35, complexity: 20, maintainability: 20, static_analysis: 11 },
  },
  ai_review: {
    review: 'AI review failed. Static analysis remains available.',
    issues: [],
    fix_suggestions: [],
    positive_aspects: [],
    provider: 'openai',
    status: 'error',
  },
};

const historyReports = [{
  id: '0123456789abcdef',
  timestamp: '2026-12-19T20:00:00',
  language: 'python',
  quality_score: 86,
  quality_grade: 'B',
}, {
  id: 'abcdef0123456789',
  timestamp: '2026-12-19T19:00:00',
  language: 'javascript',
  quality_score: 82,
  quality_grade: 'B',
}];

beforeEach(() => {
  axios.get.mockReset().mockImplementation((url) => {
    if (url.endsWith('/llm/status')) {
      return Promise.resolve({ data: { current_provider: 'none', ollama: { available: false } } });
    }
    if (url.endsWith('/reports/0123456789abcdef')) {
      return Promise.resolve({ data: savedReport });
    }
    return Promise.reject(new Error(`Unexpected GET ${url}`));
  });
  axios.post.mockReset().mockRejectedValue(new Error('Unexpected API request'));
});

test('renders the product landing page and accurately reports static-only status', async () => {
  render(<App />);
  expect(await screen.findByRole('heading', { name: /Ship better code with a second set of eyes/i })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Start a code review/i })).toBeInTheDocument();
  expect(await screen.findByText(/Static analysis available · AI not configured/i)).toBeInTheDocument();
  expect(screen.getByText(/may also be sent to that provider/i)).toBeInTheDocument();
});

test('loads, filters by language and date, searches, and reopens a saved report', async () => {
  axios.post.mockImplementation((url, query) => {
    if (url.endsWith('/history')) {
      const reports = historyReports.filter((report) => (
        (!query.language || report.language === query.language) &&
        (!query.start_date || report.timestamp >= query.start_date) &&
        (!query.end_date || report.timestamp <= query.end_date)
      ));
      return Promise.resolve({ data: { reports } });
    }
    return Promise.reject(new Error(`Unexpected POST ${url}`));
  });

  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: 'History' }));
  expect(await screen.findByRole('dialog', { name: /Review history/i })).toBeInTheDocument();
  expect(await screen.findByRole('button', { name: /Python review/i })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /JavaScript review/i })).toBeInTheDocument();

  fireEvent.change(screen.getByLabelText('Language'), { target: { value: 'javascript' } });
  expect(await screen.findByRole('button', { name: /JavaScript review/i })).toBeInTheDocument();
  await waitFor(() => expect(screen.queryByRole('button', { name: /Python review/i })).not.toBeInTheDocument());
  expect(axios.post).toHaveBeenLastCalledWith(expect.stringMatching(/\/history$/), expect.objectContaining({ language: 'javascript', limit: 100 }));

  fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-12-01' } });
  await waitFor(() => expect(axios.post).toHaveBeenLastCalledWith(
    expect.stringMatching(/\/history$/),
    expect.objectContaining({ language: 'javascript', start_date: '2026-12-01T00:00:00', limit: 100 }),
  ));
  fireEvent.change(screen.getByLabelText('Language'), { target: { value: 'all' } });
  fireEvent.change(screen.getByLabelText('From'), { target: { value: '' } });

  fireEvent.change(screen.getByPlaceholderText(/Language, filename, or report ID/i), { target: { value: '0123456789abcdef' } });
  expect(await screen.findByRole('button', { name: /Python review/i })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /JavaScript review/i })).not.toBeInTheDocument();
  fireEvent.change(screen.getByPlaceholderText(/Language, filename, or report ID/i), { target: { value: '' } });
  fireEvent.click(await screen.findByRole('button', { name: /Python review/i }));

  expect(await screen.findByRole('heading', { name: /Python review/i })).toBeInTheDocument();
  expect(screen.getByText(/Report 0123456789abcdef/)).toBeInTheDocument();
  expect(screen.getByText('Unsafe deserialization')).toBeInTheDocument();
  expect(axios.get).toHaveBeenCalledWith(expect.stringMatching(/\/reports\/0123456789abcdef$/));
});

test('runs a single-file review and combines severity, category, and text filters', async () => {
  axios.post.mockImplementation((url) => {
    if (url.endsWith('/review')) return Promise.resolve({ data: savedReport });
    return Promise.reject(new Error(`Unexpected POST ${url}`));
  });

  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: /Start a code review/i }));
  fireEvent.click(screen.getByRole('button', { name: /Run code review/i }));

  expect(await screen.findByText(/AI review failed\. Static-analysis findings above remain available\./i)).toBeInTheDocument();
  expect(screen.getByText('Pylint analysis timed out.')).toBeInTheDocument();
  expect(screen.getAllByText('Timed out', { exact: true }).length).toBeGreaterThan(1);
  expect(screen.getByText('Unsafe deserialization')).toBeInTheDocument();
  expect(axios.post).toHaveBeenCalledWith(expect.stringMatching(/\/review$/), expect.objectContaining({
    language: 'python',
    filename: 'main.py',
    code: expect.stringContaining('def calculate_total'),
  }));

  fireEvent.change(screen.getByLabelText('Filter by severity'), { target: { value: 'high' } });
  fireEvent.change(screen.getByLabelText('Filter by category'), { target: { value: 'Security' } });
  fireEvent.change(screen.getByPlaceholderText('Search findings…'), { target: { value: 'payload' } });
  expect(screen.getByText('Unsafe deserialization')).toBeInTheDocument();
  expect(screen.queryByText('C0114: Missing module docstring')).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Filter by severity'), { target: { value: 'critical' } });
  expect(screen.getByText('No findings match these filters.')).toBeInTheDocument();
});

test('does not present analyzer status messages as issues', async () => {
  const noIssueReport = {
    ...savedReport,
    classified_issues: [{ message: 'No issues found by ESLint', severity: 'info' }],
    security_vulnerabilities: [],
    performance_issues: [],
  };
  axios.post.mockImplementation((url) => (
    url.endsWith('/review')
      ? Promise.resolve({ data: noIssueReport })
      : Promise.reject(new Error(`Unexpected POST ${url}`))
  ));
  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: /Start a code review/i }));
  fireEvent.click(screen.getByRole('button', { name: /Run code review/i }));
  expect(await screen.findByText('No findings were returned by the available checks.')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: /Findings 0/i })).toBeInTheDocument();
});

test('submits batch reviews and displays real aggregate and per-file results', async () => {
  axios.post.mockImplementation((url) => {
    if (url.endsWith('/review/batch')) {
      return Promise.resolve({
        data: {
          batch_summary: {
            total_files: 1,
            successful: 1,
            failed: 0,
            average_quality_score: 86,
            overall_grade: 'B',
            total_issues: 1,
            total_vulnerabilities: 1,
            languages: ['python'],
          },
          files: [{ ...savedReport, filename: 'file1.py' }],
        },
      });
    }
    return Promise.reject(new Error(`Unexpected POST ${url}`));
  });

  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: /Start a code review/i }));
  fireEvent.click(screen.getByRole('button', { name: 'Batch review' }));
  fireEvent.click(screen.getByRole('button', { name: /Review 1 file/i }));
  expect(await screen.findByRole('heading', { name: /Review summary/i })).toBeInTheDocument();
  expect(screen.getAllByText('86')).toHaveLength(2);
  expect(axios.post).toHaveBeenCalledWith(expect.stringMatching(/\/review\/batch$/), expect.objectContaining({
    files: [expect.objectContaining({ filename: 'file1.py', code: expect.stringContaining('def calculate_total') })],
    use_local_llm: false,
  }));
  fireEvent.click(screen.getByText('file1.py', { selector: '.batch-result-main strong' }));
  expect(await screen.findByText('Unsafe deserialization')).toBeInTheDocument();
});

test('shows request errors and leaves the editor available for retry', async () => {
  axios.post.mockRejectedValueOnce(new Error('Network Error'));
  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: /Start a code review/i }));
  fireEvent.click(screen.getByRole('button', { name: /Run code review/i }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Network Error');
  expect(screen.getByRole('button', { name: /Run code review/i })).toBeEnabled();
});

test('shows a real pending state while a review request is in flight', async () => {
  let resolveReview;
  axios.post.mockImplementation(() => new Promise((resolve) => { resolveReview = resolve; }));
  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: /Start a code review/i }));
  fireEvent.click(screen.getByRole('button', { name: /Run code review/i }));
  expect(screen.getByText('Waiting for the configured analyzers to return their results.')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Reviewing/i })).toBeDisabled();
  await act(async () => { resolveReview({ data: savedReport }); });
  expect(await screen.findByText('Unsafe deserialization')).toBeInTheDocument();
});

test('shows history loading failures without presenting them as an empty result', async () => {
  axios.post.mockRejectedValue(new Error('History service unavailable'));
  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: 'History' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not load reports');
  expect(screen.getByText('History is temporarily unavailable')).toBeInTheDocument();
  expect(screen.queryByText('No saved reports found')).not.toBeInTheDocument();
});
