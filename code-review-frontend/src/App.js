import { useCallback, useEffect, useState } from 'react';
import HistoryDialog from './components/history/HistoryDialog';
import LandingPage from './pages/LandingPage';
import ReviewPage from './pages/ReviewPage';
import { LANGUAGES, SAMPLE_CODE } from './data/languages';
import {
  fetchLLMStatus,
  fetchReport,
  getErrorMessage,
  reviewBatch,
  reviewSingleFile,
} from './services/reviewApi';
import './App.css';

function createBatchFile(index = 1, code = '') {
  return { filename: `file${index}.py`, code, language: 'auto' };
}

export default function App() {
  const [page, setPage] = useState('landing');
  const [selectedLanguage, setSelectedLanguage] = useState('python');
  const [fileName, setFileName] = useState('main.py');
  const [code, setCode] = useState(SAMPLE_CODE);
  const [savedReportMode, setSavedReportMode] = useState(false);
  const [result, setResult] = useState(null);
  const [batchMode, setBatchMode] = useState(false);
  const [batchFiles, setBatchFiles] = useState([createBatchFile(1, SAMPLE_CODE)]);
  const [batchResult, setBatchResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [error, setError] = useState(null);
  const [llmStatus, setLlmStatus] = useState(null);
  const [llmStatusError, setLlmStatusError] = useState(false);
  const [useLocalLLM, setUseLocalLLM] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyError, setHistoryError] = useState(null);
  const [openingReportId, setOpeningReportId] = useState(null);

  useEffect(() => {
    let active = true;
    fetchLLMStatus()
      .then(({ data }) => {
        if (active) {
          setLlmStatus(data);
          setLlmStatusError(false);
        }
      })
      .catch(() => {
        if (active) setLlmStatusError(true);
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!loading) {
      setElapsedSeconds(0);
      return undefined;
    }
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - startedAt) / 1000));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [loading]);

  const goHome = useCallback(() => setPage('landing'), []);
  const goToReview = useCallback(() => setPage('review'), []);
  const closeHistory = useCallback(() => setHistoryOpen(false), []);
  const openHistory = useCallback(() => {
    setHistoryError(null);
    setHistoryOpen(true);
  }, []);

  const changeBatchMode = useCallback((enabled) => {
    setBatchMode(enabled);
    setError(null);
    setResult(null);
    setBatchResult(null);
  }, []);

  const handleLanguageChange = (language) => {
    setSelectedLanguage(language);
    const extension = LANGUAGES.find((item) => item.id === language)?.extension;
    if (extension && !savedReportMode) {
      setFileName((current) => current
        ? (/\.[^./\\]+$/.test(current) ? current.replace(/\.[^./\\]+$/, `.${extension}`) : `${current}.${extension}`)
        : `main.${extension}`);
    }
  };

  const handleCodeChange = (value) => {
    setCode(value);
    setSavedReportMode(false);
  };

  const handleFileNameChange = (value) => {
    setFileName(value);
  };

  const handleSingleReview = async () => {
    setLoading(true);
    setError(null);
    setResult(null);
    setBatchResult(null);
    try {
      const { data } = await reviewSingleFile({
        code,
        language: selectedLanguage === 'auto' ? null : selectedLanguage,
        filename: fileName.trim() || undefined,
      });
      setResult(data);
      setSavedReportMode(false);
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Could not complete the review. Check your backend connection and try again.'));
    } finally {
      setLoading(false);
    }
  };

  const handleBatchReview = async () => {
    setLoading(true);
    setError(null);
    setBatchResult(null);
    setResult(null);
    try {
      const payload = {
        files: batchFiles.map((file) => ({
          filename: file.filename,
          code: file.code,
          language: file.language === 'auto' ? null : file.language,
        })),
        use_local_llm: useLocalLLM,
      };
      const { data } = await reviewBatch(payload);
      setBatchResult(data);
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Could not complete the batch review. Check your backend connection and try again.'));
    } finally {
      setLoading(false);
    }
  };

  const handleOpenReport = async (reportId) => {
    setOpeningReportId(reportId);
    setHistoryError(null);
    try {
      const { data } = await fetchReport(reportId);
      setResult(data);
      setCode('');
      setFileName(data.filename || '');
      setSavedReportMode(true);
      setSelectedLanguage(data.language || 'auto');
      setBatchResult(null);
      setBatchMode(false);
      setHistoryOpen(false);
      setPage('review');
    } catch (requestError) {
      setHistoryError(getErrorMessage(requestError, 'Could not open this report. It may have been removed.'));
    } finally {
      setOpeningReportId(null);
    }
  };

  return (
    <>
      {page === 'landing' ? (
        <LandingPage
          status={llmStatus}
          statusError={llmStatusError}
          onHome={goHome}
          onReview={goToReview}
          onHistory={openHistory}
        />
      ) : (
        <ReviewPage
          status={llmStatus}
          statusError={llmStatusError}
          page={page}
          onHome={goHome}
          onReview={goToReview}
          onHistory={openHistory}
          selectedLanguage={selectedLanguage}
          onLanguageChange={handleLanguageChange}
          code={code}
          onCodeChange={handleCodeChange}
          fileName={fileName}
          onFileNameChange={handleFileNameChange}
          savedReportMode={savedReportMode}
          batchMode={batchMode}
          onBatchModeChange={changeBatchMode}
          batchFiles={batchFiles}
          onBatchFilesChange={setBatchFiles}
          result={result}
          batchResult={batchResult}
          loading={loading}
          elapsedSeconds={elapsedSeconds}
          error={error}
          onDismissError={() => setError(null)}
          onReviewSingle={handleSingleReview}
          onReviewBatch={handleBatchReview}
          useLocalLLM={useLocalLLM}
          onUseLocalLLMChange={setUseLocalLLM}
        />
      )}
      {historyOpen && (
        <HistoryDialog
          onClose={closeHistory}
          onOpenReport={handleOpenReport}
          openingReportId={openingReportId}
          reportError={historyError}
          onClearReportError={() => setHistoryError(null)}
        />
      )}
    </>
  );
}
