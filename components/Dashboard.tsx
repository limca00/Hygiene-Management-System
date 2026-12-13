import React, { useState, useMemo } from 'react';
import { AuditRecord, FPR, PriorityAlert } from '../types';
import { SECTIONS, AREAS, CHECKPOINTS, SHIFT_TIMES, getCurrentShift, getFprCheckpoint } from '../constants';
import { BarChart3, AlertCircle, History, FileText, ClipboardList, CheckCircle2 } from 'lucide-react';
import PriorityAlertPanel, { AlertGroup, FprAssignment } from './DashboardWidgets/PriorityAlertPanel';
import FPRTracker from './DashboardWidgets/FPRTracker';
import SectionHealthCards from './DashboardWidgets/SectionHealthCards';
import ChartsWidget from './DashboardWidgets/ChartsWidget';
import AuditHistoryTable from './DashboardWidgets/AuditHistoryTable';
import ReportsTab from './DashboardWidgets/ReportsTab';
import CompletedTab from './DashboardWidgets/CompletedTab';
import TicketFilterBar, { TicketFilters, DEFAULT_TICKET_FILTERS, matchesTicketFilters } from './DashboardWidgets/TicketFilterBar';

const FPR_DEFAULTS: TicketFilters = { ...DEFAULT_TICKET_FILTERS, status: 'PENDING' };

interface DashboardProps {
  records: AuditRecord[];
  fprs: FPR[];
  alerts: PriorityAlert[];
  onUpdateFpr: (id: string, updates: Partial<FPR>) => Promise<void>;
  onAssignFprs: (assignments: FprAssignment[]) => Promise<number[]>;
  apiConnected: boolean;
}

export default function Dashboard({ 
  records, 
  fprs, 
  alerts, 
  onUpdateFpr, 
  onAssignFprs,
  apiConnected
}: DashboardProps) {
  const [currentDate, setCurrentDate] = useState(() => getCurrentShift().date);
  const [currentShift, setCurrentShift] = useState<'All' | 'P' | 'Q' | 'R'>('All');
  const [currentSection, setCurrentSection] = useState<any>('BISCUIT');
  const [activeTab, setActiveTab] = useState<'analytics' | 'tickets' | 'fprs' | 'completed' | 'history' | 'reports'>('analytics');
  const [ticketFilters, setTicketFilters] = useState<TicketFilters>(DEFAULT_TICKET_FILTERS);
  const [fprFilters, setFprFilters] = useState<TicketFilters>(FPR_DEFAULTS);

  const today = new Date().toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

  // Records for the selected date and shift
  const selectedDateRecords = useMemo(() => {
    return records.filter(r => r.date === currentDate && (currentShift === 'All' || r.shift === currentShift));
  }, [records, currentDate, currentShift]);

  // Section Health
  const sectionHealth = useMemo(() => {
    const health: Record<string, { scoreSum: number, maxSum: number, openFprs: number, areaCount: number, shiftCount: number }> = {};
    const shiftsBySection: Record<string, Set<string>> = {};

    SECTIONS.forEach(s => {
      health[s] = { scoreSum: 0, maxSum: 0, openFprs: 0, areaCount: 0, shiftCount: 0 };
      shiftsBySection[s] = new Set();
    });

    selectedDateRecords.forEach(r => {
      const sectionsInThisRecord = new Set<string>();
      r.areas.forEach(a => {
        const areaDef = AREAS.find(x => x.id === a.areaId);
        if (areaDef) {
          health[areaDef.section].scoreSum += a.areaScore;
          health[areaDef.section].maxSum += areaDef.weightage;
          health[areaDef.section].areaCount++;
          sectionsInThisRecord.add(areaDef.section);
        }
      });
      sectionsInThisRecord.forEach(sect => shiftsBySection[sect].add(r.shift));
    });

    SECTIONS.forEach(s => {
      health[s].shiftCount = shiftsBySection[s].size;
    });

    fprs.filter(f => f.status !== 'CLOSED').forEach(f => {
      if (health[f.section]) {
        health[f.section].openFprs++;
      }
    });

    return health;
  }, [selectedDateRecords, fprs]);

  // Pending tickets: unassigned alerts (Tickets filters; date = audit date),
  // with repeats of the same sub-area + checkpoint collapsed into one ticket
  const alertGroups = useMemo<AlertGroup[]>(() => {
    const groups = new Map<string, PriorityAlert[]>();
    alerts
      .filter(i => matchesTicketFilters(ticketFilters, {
        date: i.date,
        section: i.section,
        shift: i.shift,
        areaName: i.areaName,
        checkpoint: i.checkpointName,
        severity: i.status,
      }))
      .forEach(a => {
        const key = `${a.areaId}|${a.checkpointName}`;
        groups.set(key, [...(groups.get(key) || []), a]);
      });

    const firstSeen = (g: AlertGroup) => g.occurrences[g.occurrences.length - 1].date;
    return Array.from(groups, ([key, list]): AlertGroup => {
      // newest first (shifts sort P < Q < R within a day)
      const occurrences = [...list].sort((x, y) => `${y.date}${y.shift}`.localeCompare(`${x.date}${x.shift}`));
      return {
        ...occurrences[0],
        key,
        status: occurrences.some(o => o.status === 'FAIL') ? 'FAIL' : 'PARTIAL',
        occurrences,
      };
    }).sort((x, y) =>
      Number(y.status === 'FAIL') - Number(x.status === 'FAIL')   // FAIL first
      || y.occurrences.length - x.occurrences.length                // most repeated next
      || firstSeen(x).localeCompare(firstSeen(y))                   // then oldest first
    );
  }, [alerts, ticketFilters]);

  // FPRs (FPR tab filters; date = audit date)
  const filteredFprs = useMemo(() => fprs.filter(f => matchesTicketFilters(fprFilters, {
    date: f.date,
    section: f.section,
    shift: f.shift,
    areaName: f.area,
    checkpoint: getFprCheckpoint(f),
    severity: f.checkpointStatus,
    status: f.status,
    person: f.assignPerson,
  })), [fprs, fprFilters]);

  // Sub-areas present in tickets but not in AREAS (e.g. legacy records)
  const extraSubAreas = useMemo(() => {
    const known = new Set(AREAS.map(a => a.name));
    return Array.from(new Set([...alerts.map(a => a.areaName), ...fprs.map(f => f.area)]))
      .filter(a => a && !known.has(a));
  }, [alerts, fprs]);
  const knownPeople = useMemo(() => fprs.map(f => f.assignPerson), [fprs]);

  const sectionChips = (
    <div className="section-chips-row">
      {SECTIONS.map(s => (
        <button
          key={s}
          className={`section-chip ${currentSection === s ? 'active' : ''}`}
          onClick={() => setCurrentSection(s)}
        >
          {s}
        </button>
      ))}
    </div>
  );

  // Chronic Issues
  const chronicIssues = useMemo(() => {
    const issues = new Set<string>();
    const sortedRecords = [...records]
      .sort((a, b) => `${a.date}${a.shift}`.localeCompare(`${b.date}${b.shift}`))
      .slice(-15); // Only look at the last ~5 days to prevent UI freezing
    AREAS.forEach(area => {
      CHECKPOINTS.forEach(cp => {
        let consecutiveFails = 0;
        for (const record of sortedRecords) {
          const areaAudit = record.areas.find(a => a.areaId === area.id);
          if (areaAudit) {
            const checkpoint = areaAudit.checkpoints.find(c => c.name === cp.name);
            if (checkpoint && (checkpoint.status === 'FAIL' || checkpoint.status === 'PARTIAL')) {
              consecutiveFails++;
              if (consecutiveFails >= 3) {
                issues.add(`${area.id}_${cp.name}`);
              }
            } else {
              consecutiveFails = 0;
            }
          }
        }
      });
    });
    return issues;
  }, [records]);

  return (
    <div style={{ paddingBottom: '96px' }}>

      {/* ── STICKY HEADER ── */}
      <div className="sticky-header">
        <div style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <h1 style={{ color: '#00bcd4', fontSize: '18px', fontWeight: 800, lineHeight: 1.2, margin: 0 }}>
                Hygiene Audit System
              </h1>
              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                padding: '2px 6px',
                borderRadius: '4px',
                backgroundColor: apiConnected ? 'rgba(34,197,94,0.1)' : 'rgba(239,68,68,0.1)',
                border: `1px solid ${apiConnected ? 'rgba(34,197,94,0.2)' : 'rgba(239,68,68,0.2)'}`,
              }}>
                <div style={{
                  width: '6px',
                  height: '6px',
                  borderRadius: '50%',
                  backgroundColor: apiConnected ? '#22c55e' : '#ef4444'
                }} />
                <span style={{ fontSize: '10px', fontWeight: 600, color: apiConnected ? '#22c55e' : '#ef4444' }}>
                  {apiConnected ? 'Connected' : 'Disconnected'}
                </span>
              </div>
            </div>
            <p style={{ color: '#64748b', fontSize: '12px', margin: 0, marginTop: '2px' }}>
              {today}
            </p>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div style={{
          display: 'flex',
          borderTop: '1px solid #1a2a3a',
          padding: '4px 8px 8px',
          gap: '4px',
          backgroundColor: 'rgba(13, 27, 42, 0.95)',
        }}>
          {[
            { id: 'analytics', label: 'Analytics', icon: <BarChart3 size={16} /> },
            { id: 'tickets', label: 'Tickets', icon: <AlertCircle size={16} /> },
            { id: 'fprs', label: 'FPRs', icon: <ClipboardList size={16} /> },
            { id: 'completed', label: 'Closed', icon: <CheckCircle2 size={16} /> },
            { id: 'history', label: 'History', icon: <History size={16} /> },
            { id: 'reports', label: 'Reports', icon: <FileText size={16} /> }
          ].map(t => (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id as any)}
              // Icon above label so all 5 tabs fit on a phone
              style={{
                flex: 1,
                minWidth: 0,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '3px',
                padding: '6px 2px',
                minHeight: '48px',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: activeTab === t.id ? 'rgba(0, 188, 212, 0.15)' : 'transparent',
                color: activeTab === t.id ? '#00bcd4' : '#94a3b8',
                fontWeight: 700,
                cursor: 'pointer',
                transition: 'all 0.15s ease',
                fontFamily: 'Inter, sans-serif',
                outline: 'none',
              }}
            >
              {t.icon}
              <span className="tab-label">{t.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* ── MAIN CONTENT ── */}
      <div style={{ padding: '16px', maxWidth: '900px', margin: '0 auto' }}>

        {/* ════════ ANALYTICS TAB ════════ */}
        {activeTab === 'analytics' && (
          <>
            {/* ── FILTER BAR ── */}
            <div style={{
              backgroundColor: '#1a2a3a',
              border: '1px solid #1e3a4a',
              borderRadius: '14px',
              padding: '16px',
              marginBottom: '20px',
            }}>
              <h2 style={{ color: '#94a3b8', fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '14px' }}>
                Dashboard Filters
              </h2>

              {/* Date — full width */}
              <div style={{ marginBottom: '14px' }}>
                <label style={{ display: 'block', fontSize: '12px', color: '#64748b', fontWeight: 600, marginBottom: '6px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Date
                </label>
                <input
                  type="date"
                  value={currentDate}
                  onChange={e => setCurrentDate(e.target.value)}
                  className="mobile-input"
                />
              </div>

              {/* Shift — 3 large toggle buttons */}
              <div style={{ marginBottom: '14px' }}>
                <label style={{ display: 'block', fontSize: '12px', color: '#64748b', fontWeight: 600, marginBottom: '6px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Shift
                </label>
                <div className="shift-toggle-group">
                  {(['All', 'P', 'Q', 'R'] as const).map(s => (
                    <button
                      key={s}
                      className={`shift-toggle-btn ${currentShift === s ? 'active' : ''}`}
                      onClick={() => setCurrentShift(s)}
                    >
                      {s === 'All' ? 'All' : (
                        <>
                          <span>{s} Shift</span>
                          <span className="shift-time">{SHIFT_TIMES[s]}</span>
                        </>
                      )}
                    </button>
                  ))}
                </div>
              </div>

              {/* Section — horizontally scrollable chips */}
              <div>
                <label style={{ display: 'block', fontSize: '12px', color: '#64748b', fontWeight: 600, marginBottom: '6px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Line
                </label>
                {sectionChips}
              </div>
            </div>

            <div className="divider" />

            {/* ── SECTION HEALTH CARDS ── */}
            <SectionHealthCards
              health={sectionHealth}
              activeSection={currentSection}
              selectedDate={currentShift === 'All' ? currentDate : `${currentDate} · Shift ${currentShift} (${SHIFT_TIMES[currentShift]})`}
              onSectionClick={(s: string) => setCurrentSection(s)}
            />

            <div className="divider" style={{ marginTop: '20px' }} />

            {/* ── CHARTS ── */}
            <ChartsWidget
              records={records}
              selectedDate={currentDate}
              selectedSection={currentSection}
              selectedShift={currentShift}
            />
          </>
        )}

        {/* ════════ TICKETS TAB ════════ */}
        {activeTab === 'tickets' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <TicketFilterBar
              filters={ticketFilters}
              onChange={setTicketFilters}
              fields={['date', 'line', 'shift', 'subArea', 'checkpoint', 'severity']}
              dateLabel="Audit Date"
              extraSubAreas={extraSubAreas}
            />
            <PriorityAlertPanel
              items={alertGroups}
              chronicIssues={chronicIssues}
              onAssignFprs={onAssignFprs}
            />
          </div>
        )}

        {/* ════════ FPR TRACKER TAB ════════ */}
        {activeTab === 'fprs' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <TicketFilterBar
              filters={fprFilters}
              onChange={setFprFilters}
              defaults={FPR_DEFAULTS}
              fields={['date', 'line', 'shift', 'subArea', 'checkpoint', 'severity', 'status', 'person']}
              dateLabel="Audit Date"
              extraSubAreas={extraSubAreas}
              knownPeople={knownPeople}
            />
            <FPRTracker fprs={filteredFprs} onUpdate={onUpdateFpr} />
          </div>
        )}

        {/* ════════ COMPLETED TAB (closed FPR log) ════════ */}
        {activeTab === 'completed' && <CompletedTab fprs={fprs} />}

        {/* ════════ HISTORY TAB ════════ */}
        {activeTab === 'history' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {sectionChips}
            <AuditHistoryTable records={records} selectedSection={currentSection} />
          </div>
        )}

        {/* ════════ REPORTS TAB ════════ */}
        {activeTab === 'reports' && (
          <ReportsTab fprs={fprs} onUpdateFpr={onUpdateFpr} />
        )}

      </div>
    </div>
  );
}
