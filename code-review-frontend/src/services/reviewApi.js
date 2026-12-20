import axios from 'axios';

const API_URL =
  process.env.REACT_APP_API_URL ||
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    ? 'http://localhost:8000'
    : '');

export const fetchLLMStatus = () => axios.get(`${API_URL}/llm/status`);

export const reviewSingleFile = (payload) => axios.post(`${API_URL}/review`, payload);

export const reviewBatch = (payload) => axios.post(`${API_URL}/review/batch`, payload);

export const fetchHistory = (filters = {}) => {
  const query = { limit: 100 };
  if (filters.language && filters.language !== 'all') query.language = filters.language;
  if (filters.startDate) query.start_date = `${filters.startDate}T00:00:00`;
  if (filters.endDate) query.end_date = `${filters.endDate}T23:59:59.999`;
  return axios.post(`${API_URL}/history`, query);
};

export const fetchReport = (reportId) =>
  axios.get(`${API_URL}/reports/${encodeURIComponent(reportId)}`);

export function getErrorMessage(error, fallback) {
  const detail = error.response?.data?.detail;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail)) {
    return detail.map((item) => item.msg || JSON.stringify(item)).join('; ');
  }
  return error.message || fallback;
}
