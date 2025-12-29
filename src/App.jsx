import { useState, useCallback } from 'react';
import { extractZip, downloadFile } from './utils/zipHandler';
import { processCalls, generateCallsCSV } from './utils/callsProcessor';
import { processTexts, generateTextsCSV } from './utils/textsProcessor';
import './App.css';

function App() {
  const [files, setFiles] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState('calls');
  const [results, setResults] = useState(null);

  // Filter state
  const [filters, setFilters] = useState({
    year: '',
    month: '',
    startDate: '',
    endDate: '',
    groupBy: '',
  });

  const handleFileDrop = useCallback(async (e) => {
    e.preventDefault();
    e.stopPropagation();

    const droppedFile = e.dataTransfer?.files[0] || e.target.files?.[0];
    if (!droppedFile) return;

    if (!droppedFile.name.endsWith('.zip')) {
      setError('Please upload a ZIP file');
      return;
    }

    setLoading(true);
    setError(null);
    setResults(null);

    try {
      const extractedFiles = await extractZip(droppedFile);
      const fileCount = Object.keys(extractedFiles).length;

      if (fileCount === 0) {
        setError('No HTML files found in the Calls folder. Make sure the ZIP contains a "Calls" directory.');
        setFiles(null);
      } else {
        setFiles(extractedFiles);
        setError(null);
      }
    } catch (err) {
      setError(`Error processing ZIP: ${err.message}`);
      setFiles(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const handleDragOver = useCallback((e) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  const processData = useCallback(() => {
    if (!files) return;

    setLoading(true);
    setError(null);

    try {
      const config = {
        year: filters.year ? parseInt(filters.year, 10) : null,
        month: filters.month ? parseInt(filters.month, 10) : null,
        startDate: filters.startDate || null,
        endDate: filters.endDate || null,
        groupBy: filters.groupBy || null,
      };

      let result;
      if (activeTab === 'calls') {
        result = processCalls(files, config);
      } else {
        result = processTexts(files, config);
      }

      setResults(result);
    } catch (err) {
      setError(`Error processing data: ${err.message}`);
    } finally {
      setLoading(false);
    }
  }, [files, filters, activeTab]);

  const handleDownload = useCallback(() => {
    if (!results) return;

    let csv, filename;
    if (activeTab === 'calls') {
      csv = generateCallsCSV(results);
      filename = 'calls';
    } else {
      csv = generateTextsCSV(results);
      filename = 'text-messages';
    }

    // Build filename based on filters
    if (filters.year) {
      filename += `-${filters.year}`;
      if (filters.month) {
        filename += `-${filters.month.toString().padStart(2, '0')}`;
      }
    }
    if (filters.groupBy) {
      filename += `-${filters.groupBy}`;
    }
    filename += '.csv';

    downloadFile(csv, filename);
  }, [results, activeTab, filters]);

  const handleFilterChange = (key, value) => {
    setFilters(prev => ({ ...prev, [key]: value }));
    setResults(null);
  };

  const clearFilters = () => {
    setFilters({
      year: '',
      month: '',
      startDate: '',
      endDate: '',
      groupBy: '',
    });
    setResults(null);
  };

  const fileCount = files ? Object.keys(files).length : 0;
  const callsCount = files ? Object.keys(files).filter(f => f.includes(' - Placed -') || f.includes(' - Received -')).length : 0;
  const textsCount = files ? Object.keys(files).filter(f => f.includes(' - Text -')).length : 0;

  return (
    <div className="app">
      <header className="header">
        <div className="header-content">
          <h1>📞 Google Voice Analyzer</h1>
          <p>Process your Google Takeout data and generate detailed reports</p>
        </div>
      </header>

      <main className="main">
        {/* Upload Section */}
        <section className="upload-section">
          <div
            className={`dropzone ${loading ? 'loading' : ''} ${files ? 'has-files' : ''}`}
            onDrop={handleFileDrop}
            onDragOver={handleDragOver}
          >
            <input
              type="file"
              accept=".zip"
              onChange={handleFileDrop}
              id="file-input"
              className="file-input"
            />
            <label htmlFor="file-input" className="dropzone-content">
              {loading ? (
                <>
                  <div className="spinner"></div>
                  <span>Processing ZIP file...</span>
                </>
              ) : files ? (
                <>
                  <span className="checkmark">✓</span>
                  <span className="file-info">
                    <strong>{fileCount}</strong> files loaded
                    <small>{callsCount} calls · {textsCount} texts</small>
                  </span>
                  <span className="change-file">Click or drop to change file</span>
                </>
              ) : (
                <>
                  <span className="upload-icon">📁</span>
                  <span>Drop your Google Takeout ZIP here</span>
                  <small>or click to browse</small>
                </>
              )}
            </label>
          </div>

          {error && <div className="error-message">{error}</div>}
        </section>

        {/* Processing Options */}
        {files && (
          <section className="options-section">
            {/* Tabs */}
            <div className="tabs">
              <button
                className={`tab ${activeTab === 'calls' ? 'active' : ''}`}
                onClick={() => { setActiveTab('calls'); setResults(null); }}
              >
                📞 Calls ({callsCount})
              </button>
              <button
                className={`tab ${activeTab === 'texts' ? 'active' : ''}`}
                onClick={() => { setActiveTab('texts'); setResults(null); }}
              >
                💬 Texts ({textsCount})
              </button>
            </div>

            {/* Filters */}
            <div className="filters">
              <h3>Filters</h3>
              <div className="filter-grid">
                <div className="filter-group">
                  <label>Year</label>
                  <input
                    type="number"
                    placeholder="e.g., 2024"
                    value={filters.year}
                    onChange={(e) => handleFilterChange('year', e.target.value)}
                    min="2000"
                    max="2099"
                  />
                </div>
                <div className="filter-group">
                  <label>Month</label>
                  <select
                    value={filters.month}
                    onChange={(e) => handleFilterChange('month', e.target.value)}
                    disabled={!filters.year}
                  >
                    <option value="">All months</option>
                    {[...Array(12)].map((_, i) => (
                      <option key={i + 1} value={i + 1}>
                        {new Date(2000, i).toLocaleString('default', { month: 'long' })}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="filter-group">
                  <label>Start Date</label>
                  <input
                    type="date"
                    value={filters.startDate}
                    onChange={(e) => handleFilterChange('startDate', e.target.value)}
                  />
                </div>
                <div className="filter-group">
                  <label>End Date</label>
                  <input
                    type="date"
                    value={filters.endDate}
                    onChange={(e) => handleFilterChange('endDate', e.target.value)}
                  />
                </div>
                <div className="filter-group">
                  <label>Group By</label>
                  <select
                    value={filters.groupBy}
                    onChange={(e) => handleFilterChange('groupBy', e.target.value)}
                  >
                    <option value="">No grouping</option>
                    <option value="daily">Daily</option>
                    <option value="weekly">Weekly</option>
                    <option value="monthly">Monthly</option>
                    <option value="yearly">Yearly</option>
                  </select>
                </div>
                <div className="filter-group filter-actions">
                  <button className="btn-clear" onClick={clearFilters}>
                    Clear Filters
                  </button>
                </div>
              </div>
            </div>

            {/* Process Button */}
            <div className="process-actions">
              <button
                className="btn-process"
                onClick={processData}
                disabled={loading}
              >
                {loading ? 'Processing...' : `Generate ${activeTab === 'calls' ? 'Calls' : 'Texts'} Report`}
              </button>
            </div>
          </section>
        )}

        {/* Results Section */}
        {results && (
          <section className="results-section">
            <div className="results-header">
              <h2>Results</h2>
              <button className="btn-download" onClick={handleDownload}>
                ⬇️ Download CSV
              </button>
            </div>

            {/* Summary */}
            <div className="summary-cards">
              {activeTab === 'calls' ? (
                <>
                  <div className="summary-card">
                    <span className="summary-value">{results.summary.totalCalls}</span>
                    <span className="summary-label">Total Calls</span>
                  </div>
                  <div className="summary-card">
                    <span className="summary-value">{results.summary.placedCount}</span>
                    <span className="summary-label">Placed</span>
                  </div>
                  <div className="summary-card">
                    <span className="summary-value">{results.summary.receivedCount}</span>
                    <span className="summary-label">Received</span>
                  </div>
                  <div className="summary-card highlight">
                    <span className="summary-value">{results.summary.totalDuration}</span>
                    <span className="summary-label">Total Duration</span>
                  </div>
                </>
              ) : (
                <>
                  <div className="summary-card">
                    <span className="summary-value">{results.summary.totalChats}</span>
                    <span className="summary-label">Conversations</span>
                  </div>
                  <div className="summary-card">
                    <span className="summary-value">{results.summary.totalMessages}</span>
                    <span className="summary-label">Messages Sent</span>
                  </div>
                  <div className="summary-card">
                    <span className="summary-value">{results.summary.totalCharacters.toLocaleString()}</span>
                    <span className="summary-label">Characters</span>
                  </div>
                  <div className="summary-card highlight">
                    <span className="summary-value">{results.summary.avgCharsPerMessage}</span>
                    <span className="summary-label">Avg Chars/Message</span>
                  </div>
                </>
              )}
            </div>

            {/* Data Table */}
            <div className="table-container">
              <table className="results-table">
                <thead>
                  <tr>
                    {results.headers.map((header, i) => (
                      <th key={i}>{header}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {results.rows.slice(0, 100).map((row, i) => (
                    <tr key={i}>
                      {activeTab === 'calls' ? (
                        <>
                          <td className="cell-receiver">{row.receiver || '—'}</td>
                          <td className="cell-date">{row.date}</td>
                          <td className="cell-duration">{row.duration}</td>
                        </>
                      ) : (
                        <>
                          <td className="cell-receiver">{row.receiver || '—'}</td>
                          <td className="cell-date">{row.date}</td>
                          <td className="cell-number">{row.messageCount}</td>
                          <td className="cell-number">{row.totalCharacters.toLocaleString()}</td>
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
              {results.rows.length > 100 && (
                <div className="table-footer">
                  Showing first 100 of {results.rows.length} rows. Download CSV for complete data.
                </div>
              )}
            </div>
          </section>
        )}
      </main>

      <footer className="footer">
        <p>
          Your data is processed entirely in your browser. Nothing is uploaded to any server.
        </p>
      </footer>
    </div>
  );
}

export default App;
