import React, { useState, useEffect, useMemo } from 'react';
import JSZip from 'jszip';
import {
  Ticket,
  Download,
  Volume2,
  VolumeX,
  Dices,
  Trophy,
  RotateCcw,
  Plus,
  Search,
  CheckCircle2,
  Sparkles,
  Play,
  Pause,
  Trash2
} from 'lucide-react';
import { NUMBER_FACTS, WINNING_PATTERNS, TICKET_THEMES } from './data/numberFacts';
import {
  parseEmployeeList,
  generateTicketsForPlayers,
  renderPlayerSheetToBlob
} from './utils/ticketGenerator';

const SAMPLE_EMPLOYEES = `Aarav Sharma, EMP101
Priya Nair, EMP102
Rohan Deshmukh, EMP103
Sneha Kulkarni, EMP104
Vikram Mehta, EMP105
Ananya Iyer, EMP106`;

const STORAGE_KEY = 'tambola_event_manager_state_v1';

export default function App() {
  const [activeTab, setActiveTab] = useState('tickets');

  // Event & Tickets state
  const [eventName, setEventName] = useState('Annual Team Tambola Night');
  const [themeKey, setThemeKey] = useState('festive');
  const [rawInput, setRawInput] = useState('');
  const [playerSets, setPlayerSets] = useState([]);
  const [ticketSearch, setTicketSearch] = useState('');
  const [zipProgress, setZipProgress] = useState(null);

  // Number Caller state
  const [calledNumbers, setCalledNumbers] = useState([]);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [autoPlay, setAutoPlay] = useState(false);
  const [autoSpeed, setAutoSpeed] = useState(5);

  // Winners state
  // Record map: { [empKey]: { checked: boolean, pattern: string, name: string, empId: string, time: string } }
  const [winnerRows, setWinnerRows] = useState([]);
  const [manualName, setManualName] = useState('');
  const [manualEmpId, setManualEmpId] = useState('');
  const [manualPattern, setManualPattern] = useState(WINNING_PATTERNS[0]);

  // Load saved state from localStorage on first render
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.eventName) setEventName(parsed.eventName);
        if (parsed.themeKey) setThemeKey(parsed.themeKey);
        if (parsed.playerSets) setPlayerSets(parsed.playerSets);
        if (parsed.calledNumbers) setCalledNumbers(parsed.calledNumbers);
        if (parsed.winnerRows) setWinnerRows(parsed.winnerRows);
      }
    } catch {
      // Ignore storage read errors
    }
  }, []);

  // Persist state automatically
  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ eventName, themeKey, playerSets, calledNumbers, winnerRows })
      );
    } catch {
      // Ignore storage write errors
    }
  }, [eventName, themeKey, playerSets, calledNumbers, winnerRows]);

  const theme = TICKET_THEMES[themeKey] || TICKET_THEMES.festive;
  const currentNumber = calledNumbers.length > 0 ? calledNumbers[calledNumbers.length - 1] : null;
  const calledSet = useMemo(() => new Set(calledNumbers), [calledNumbers]);

  // Speak number aloud if enabled
  const speakNumber = (num) => {
    if (!voiceEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const info = NUMBER_FACTS[num];
    const utterance = new SpeechSynthesisUtterance(
      `Number ${num}. ${info ? info.call : ''}`
    );
    utterance.rate = 0.95;
    window.speechSynthesis.speak(utterance);
  };

  const callNextNumber = () => {
    if (calledNumbers.length >= 90) {
      setAutoPlay(false);
      return;
    }
    const remaining = [];
    for (let n = 1; n <= 90; n++) {
      if (!calledSet.has(n)) remaining.push(n);
    }
    const next = remaining[Math.floor(Math.random() * remaining.length)];
    setCalledNumbers((prev) => [...prev, next]);
    speakNumber(next);
  };

  // Auto-call interval
  useEffect(() => {
    if (!autoPlay) return;
    if (calledNumbers.length >= 90) {
      setAutoPlay(false);
      return;
    }
    const timer = setInterval(() => {
      callNextNumber();
    }, autoSpeed * 1000);
    return () => clearInterval(timer);
  });

  // Generate tickets for pasted employees
  const handleGenerateTickets = () => {
    const parsed = parseEmployeeList(rawInput);
    if (parsed.length === 0) {
      alert('Please paste at least one employee name (e.g., "Priya Nair, EMP102").');
      return;
    }
    const generated = generateTicketsForPlayers(parsed, eventName.slice(0, 3));
    setPlayerSets(generated);

    // Sync employees into Winners Tracker grid (preserving existing checked winners)
    setWinnerRows((prev) => {
      const existingByEmp = new Map(prev.map((r) => [r.empId, r]));
      return generated.map((p) => {
        if (existingByEmp.has(p.empId)) return existingByEmp.get(p.empId);
        return {
          id: p.id,
          name: p.name,
          empId: p.empId,
          won: false,
          pattern: WINNING_PATTERNS[0],
          claimedAt: ''
        };
      });
    });
  };

  // Download single player PNG
  const handleDownloadSingle = async (playerSet) => {
    const blob = await renderPlayerSheetToBlob(playerSet, eventName, theme);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${playerSet.empId}_${playerSet.name.replace(/[^a-zA-Z0-9]/g, '_')}_Tickets.png`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Bulk ZIP download of all generated ticket sheets
  const handleDownloadAllZip = async () => {
    if (playerSets.length === 0) return;
    const zip = new JSZip();
    const folderName = eventName.replace(/[^a-zA-Z0-9]/g, '_') || 'Tambola_Tickets';
    const folder = zip.folder(folderName);

    setZipProgress({ current: 0, total: playerSets.length });

    for (let i = 0; i < playerSets.length; i++) {
      const p = playerSets[i];
      const blob = await renderPlayerSheetToBlob(p, eventName, theme);
      const safeName = p.name.replace(/[^a-zA-Z0-9]/g, '_');
      folder.file(`${p.empId}_${safeName}_SetOf2.png`, blob);
      setZipProgress({ current: i + 1, total: playerSets.length });
    }

    const zipBlob = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(zipBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${folderName}_All_Tickets.zip`;
    a.click();
    URL.revokeObjectURL(url);
    setZipProgress(null);
  };

  // Winner grid actions
  const toggleWinnerCheck = (rowId) => {
    setWinnerRows((prev) =>
      prev.map((row) =>
        row.id === rowId
          ? {
              ...row,
              won: !row.won,
              claimedAt: !row.won ? new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''
            }
          : row
      )
    );
  };

  const updateWinnerPattern = (rowId, pattern) => {
    setWinnerRows((prev) =>
      prev.map((row) => (row.id === rowId ? { ...row, pattern } : row))
    );
  };

  const addManualWinner = (e) => {
    e.preventDefault();
    if (!manualName.trim() || !manualEmpId.trim()) return;
    setWinnerRows((prev) => [
      {
        id: `manual_${Date.now()}`,
        name: manualName.trim(),
        empId: manualEmpId.trim(),
        won: true,
        pattern: manualPattern,
        claimedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      },
      ...prev
    ]);
    setManualName('');
    setManualEmpId('');
  };

  const removeWinnerRow = (rowId) => {
    setWinnerRows((prev) => prev.filter((r) => r.id !== rowId));
  };

  const exportWinnersCSV = () => {
    const winners = winnerRows.filter((r) => r.won);
    if (winners.length === 0) {
      alert('No winners checked yet!');
      return;
    }
    const header = 'Employee Name,Employee ID,Winning Pattern,Time Claimed\n';
    const rows = winners
      .map((w) => `"${w.name}","${w.empId}","${w.pattern}","${w.claimedAt}"`)
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${eventName.replace(/[^a-zA-Z0-9]/g, '_')}_Winners.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredSets = useMemo(() => {
    if (!ticketSearch.trim()) return playerSets;
    const q = ticketSearch.toLowerCase();
    return playerSets.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.empId.toLowerCase().includes(q) ||
        p.tickets.some((t) => t.ticketId.toLowerCase().includes(q))
    );
  }, [playerSets, ticketSearch]);

  const confirmedWinners = winnerRows.filter((r) => r.won);

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon">
            <Sparkles size={22} />
          </div>
          <div>
            <h1>Tambola Event Manager</h1>
            <p>{eventName} • {playerSets.length} Players • {calledNumbers.length}/90 Called</p>
          </div>
        </div>

        <nav className="tabs">
          <button
            className={activeTab === 'tickets' ? 'tab active' : 'tab'}
            onClick={() => setActiveTab('tickets')}
          >
            <Ticket size={18} /> 1. Tickets Generator
          </button>
          <button
            className={activeTab === 'caller' ? 'tab active' : 'tab'}
            onClick={() => setActiveTab('caller')}
          >
            <Dices size={18} /> 2. Number Caller
          </button>
          <button
            className={activeTab === 'winners' ? 'tab active' : 'tab'}
            onClick={() => setActiveTab('winners')}
          >
            <Trophy size={18} /> 3. Winners ({confirmedWinners.length})
          </button>
        </nav>
      </header>

      <main className="main-content">
        {/* TAB 1: TICKET GENERATOR */}
        {activeTab === 'tickets' && (
          <section className="panel-grid">
            <div className="card setup-card">
              <h2>Generate Customized Tickets (Set of 2 per Player)</h2>
              <p className="muted">
                Paste employee names and IDs below (one per line, copied from Excel or typed as <code>Name, EMP001</code>). Each player receives 2 unique tickets with unique Ticket IDs.
              </p>

              <div className="form-row">
                <div className="field">
                  <label>Event Title</label>
                  <input
                    type="text"
                    value={eventName}
                    onChange={(e) => setEventName(e.target.value)}
                    placeholder="e.g., Diwali Office Tambola 2026"
                  />
                </div>
                <div className="field">
                  <label>Ticket Color Theme</label>
                  <select value={themeKey} onChange={(e) => setThemeKey(e.target.value)}>
                    {Object.entries(TICKET_THEMES).map(([key, t]) => (
                      <option key={key} value={key}>{t.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="field">
                <div className="label-bar">
                  <label>Paste Employee List (Name, Employee ID)</label>
                  <button
                    type="button"
                    className="link-btn"
                    onClick={() => setRawInput(SAMPLE_EMPLOYEES)}
                  >
                    Load Sample List
                  </button>
                </div>
                <textarea
                  rows={7}
                  value={rawInput}
                  onChange={(e) => setRawInput(e.target.value)}
                  placeholder={`Aarav Sharma, EMP101
Priya Nair, EMP102
Rohan Deshmukh, EMP103`}
                />
              </div>

              <div className="actions-row">
                <button className="btn primary" onClick={handleGenerateTickets}>
                  <Ticket size={18} /> Generate Unique Ticket Sets
                </button>
                {playerSets.length > 0 && (
                  <button
                    className="btn success"
                    onClick={handleDownloadAllZip}
                    disabled={!!zipProgress}
                  >
                    <Download size={18} />
                    {zipProgress
                      ? `Zipping ${zipProgress.current}/${zipProgress.total}...`
                      : `Download All ${playerSets.length} Sets (.ZIP)`}
                  </button>
                )}
              </div>
            </div>

            {playerSets.length > 0 && (
              <div className="tickets-section">
                <div className="section-bar">
                  <h3>Generated Tickets ({playerSets.length} Players • {playerSets.length * 2} Unique Tickets)</h3>
                  <div className="search-box">
                    <Search size={16} />
                    <input
                      type="text"
                      placeholder="Search by Name, Emp ID, or Ticket ID..."
                      value={ticketSearch}
                      onChange={(e) => setTicketSearch(e.target.value)}
                    />
                  </div>
                </div>

                <div className="ticket-list">
                  {filteredSets.map((p) => (
                    <div
                      key={p.id}
                      className="ticket-sheet"
                      style={{ borderColor: theme.border }}
                    >
                      <div className="sheet-header" style={{ background: theme.headerBg }}>
                        <div>
                          <strong>{p.name}</strong>
                          <span className="emp-pill">{p.empId}</span>
                        </div>
                        <button
                          className="btn-mini"
                          onClick={() => handleDownloadSingle(p)}
                        >
                          <Download size={14} /> PNG
                        </button>
                      </div>

                      <div className="sheet-body">
                        {p.tickets.map((t) => (
                          <div key={t.ticketId} className="single-ticket">
                            <div
                              className="ticket-meta"
                              style={{ background: theme.cellEmpty, color: theme.text }}
                            >
                              <span>{t.label}</span>
                              <code>{t.ticketId}</code>
                            </div>
                            <div className="tambola-grid" style={{ borderColor: theme.border }}>
                              {t.grid.flat().map((cell, cIdx) => {
                                const isCalled = cell !== null && calledSet.has(cell);
                                return (
                                  <div
                                    key={cIdx}
                                    className={`grid-cell ${cell !== null ? 'filled' : 'empty'} ${isCalled ? 'marked' : ''}`}
                                    style={{
                                      borderColor: theme.border,
                                      background: isCalled
                                        ? theme.accent
                                        : cell !== null
                                        ? theme.cellFilled
                                        : '#f8fafc',
                                      color: isCalled ? '#ffffff' : '#0f172a'
                                    }}
                                  >
                                    {cell !== null ? cell : ''}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {/* TAB 2: LIVE NUMBER CALLER */}
        {activeTab === 'caller' && (
          <section className="caller-layout">
            <div className="card caller-spotlight">
              <div className="caller-controls-top">
                <button
                  className="icon-toggle"
                  onClick={() => setVoiceEnabled((v) => !v)}
                  title="Toggle Voice Announcement"
                >
                  {voiceEnabled ? <Volume2 size={18} /> : <VolumeX size={18} />}
                  {voiceEnabled ? 'Voice On' : 'Muted'}
                </button>
                <div className="auto-controls">
                  <button
                    className={`icon-toggle ${autoPlay ? 'active' : ''}`}
                    onClick={() => setAutoPlay((a) => !a)}
                  >
                    {autoPlay ? <Pause size={16} /> : <Play size={16} />}
                    {autoPlay ? 'Pause Auto' : 'Auto Call'}
                  </button>
                  <select
                    value={autoSpeed}
                    onChange={(e) => setAutoSpeed(Number(e.target.value))}
                    aria-label="Auto call interval"
                  >
                    <option value={3}>3s</option>
                    <option value={5}>5s</option>
                    <option value={8}>8s</option>
                    <option value={12}>12s</option>
                  </select>
                </div>
              </div>

              <div className="current-ball-wrap">
                <div className={`number-ball ${currentNumber ? 'has-num' : ''}`}>
                  {currentNumber ?? '—'}
                </div>
                {currentNumber ? (
                  <div className="fact-box">
                    <div className="call-phrase">“{NUMBER_FACTS[currentNumber].call}”</div>
                    <p className="fact-text">
                      <strong>Fun Fact:</strong> {NUMBER_FACTS[currentNumber].fact}
                    </p>
                  </div>
                ) : (
                  <p className="muted">Press "Call Next Number" to begin the game!</p>
                )}
              </div>

              <div className="caller-main-actions">
                <button
                  className="btn primary large"
                  onClick={callNextNumber}
                  disabled={calledNumbers.length >= 90}
                >
                  <Dices size={20} />
                  {calledNumbers.length >= 90 ? 'All 90 Numbers Called!' : 'Call Next Number'}
                </button>
                <button
                  className="btn danger-outline"
                  onClick={() => {
                    if (window.confirm('Reset the Tambola board and clear all called numbers?')) {
                      setCalledNumbers([]);
                      setAutoPlay(false);
                    }
                  }}
                >
                  <RotateCcw size={16} /> Reset Board
                </button>
              </div>

              {calledNumbers.length > 0 && (
                <div className="recent-strip">
                  <span className="recent-label">Recent:</span>
                  {calledNumbers
                    .slice(-6)
                    .reverse()
                    .map((n, i) => (
                      <span key={n} className={`recent-chip ${i === 0 ? 'latest' : ''}`}>
                        {n}
                      </span>
                    ))}
                </div>
              )}
            </div>

            <div className="card board-card">
              <div className="board-header">
                <h2>Full 1–90 Tambola Map</h2>
                <span className="count-pill">{calledNumbers.length} / 90 Called</span>
              </div>
              <div className="board-grid">
                {Array.from({ length: 90 }, (_, i) => i + 1).map((num) => {
                  const isCalled = calledSet.has(num);
                  const isCurrent = num === currentNumber;
                  return (
                    <div
                      key={num}
                      className={`board-cell ${isCalled ? 'called' : ''} ${isCurrent ? 'current' : ''}`}
                    >
                      {num}
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* TAB 3: WINNERS TRACKER */}
        {activeTab === 'winners' && (
          <section className="winners-layout">
            <div className="card">
              <div className="section-bar">
                <div>
                  <h2>Winners Tracker & Pattern Checklist</h2>
                  <p className="muted">
                    Check the box next to any employee who wins and pick their winning pattern from the dropdown, or add a winner manually below.
                  </p>
                </div>
                <button className="btn success" onClick={exportWinnersCSV}>
                  <Download size={16} /> Export Winners CSV
                </button>
              </div>

              <form className="manual-winner-form" onSubmit={addManualWinner}>
                <input
                  type="text"
                  placeholder="Employee Name"
                  value={manualName}
                  onChange={(e) => setManualName(e.target.value)}
                  required
                />
                <input
                  type="text"
                  placeholder="Employee ID (e.g. EMP108)"
                  value={manualEmpId}
                  onChange={(e) => setManualEmpId(e.target.value)}
                  required
                />
                <select
                  value={manualPattern}
                  onChange={(e) => setManualPattern(e.target.value)}
                >
                  {WINNING_PATTERNS.map((pat) => (
                    <option key={pat} value={pat}>{pat}</option>
                  ))}
                </select>
                <button type="submit" className="btn primary">
                  <Plus size={16} /> Add Winner
                </button>
              </form>

              {winnerRows.length === 0 ? (
                <div className="empty-state">
                  No employees loaded yet. Paste your employee list in Tab 1 or add a winner manually above.
                </div>
              ) : (
                <div className="table-wrap">
                  <table className="winners-table">
                    <thead>
                      <tr>
                        <th style={{ width: '70px' }}>Won</th>
                        <th>Employee Name</th>
                        <th>Employee ID</th>
                        <th>Winning Pattern</th>
                        <th>Claimed At</th>
                        <th style={{ width: '56px' }}></th>
                      </tr>
                    </thead>
                    <tbody>
                      {winnerRows.map((row) => (
                        <tr key={row.id} className={row.won ? 'winner-row-active' : ''}>
                          <td>
                            <input
                              type="checkbox"
                              className="winner-checkbox"
                              checked={row.won}
                              onChange={() => toggleWinnerCheck(row.id)}
                            />
                          </td>
                          <td>
                            <strong>{row.name}</strong>
                            {row.won && <CheckCircle2 size={15} className="inline-check" />}
                          </td>
                          <td><code>{row.empId}</code></td>
                          <td>
                            <select
                              className="pattern-select"
                              value={row.pattern}
                              onChange={(e) => updateWinnerPattern(row.id, e.target.value)}
                            >
                              {WINNING_PATTERNS.map((pat) => (
                                <option key={pat} value={pat}>{pat}</option>
                              ))}
                            </select>
                          </td>
                          <td className="muted">{row.claimedAt || '—'}</td>
                          <td>
                            <button
                              className="icon-delete"
                              onClick={() => removeWinnerRow(row.id)}
                              title="Remove row"
                            >
                              <Trash2 size={15} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
