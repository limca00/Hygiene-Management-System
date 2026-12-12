import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, PlusCircle, X, Users } from 'lucide-react';
import {
  SHIFT_TIMES, toLocalDateString, FPR_PEOPLE,
  AREA_HYGIENE_STATION, getAreaOwners, getAreaStationName, defaultTargetDate,
} from '../../constants';
import { PriorityAlert } from '../../types';

// One pending ticket: every unassigned alert for the same sub-area + checkpoint.
// Top-level fields come from the latest occurrence; status is FAIL if any occurrence failed.
export interface AlertGroup extends PriorityAlert {
  key: string;
  occurrences: PriorityAlert[]; // newest first
}

// One FPR to create: the data plus every alert it covers
export interface FprAssignment {
  fprData: any;
  alertIds: string[];
}

const MAX_OCCURRENCES_SHOWN = 4;

interface Props {
  items: AlertGroup[];
  chronicIssues: Set<string>;
  // Resolves with the indexes of assignments that failed (empty = all saved)
  onAssignFprs: (assignments: FprAssignment[]) => Promise<number[]>;
}

export default function PriorityAlertPanel({ items, chronicIssues, onAssignFprs }: Props) {
  const [targets, setTargets] = useState<AlertGroup[] | null>(null); // tickets in the open Assign dialog
  const [selected, setSelected] = useState<Set<string>>(new Set()); // ticket keys ticked for bulk assign
  const [personChoice, setPersonChoice] = useState(''); // a listed name, or 'Other'
  const [otherName, setOtherName] = useState('');
  const [remarks, setRemarks] = useState('');
  const [date, setDate] = useState('');
  const [assigneeError, setAssigneeError] = useState(false);
  const [dateError, setDateError] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Drop selections that are no longer visible (filtered out or assigned)
  useEffect(() => {
    setSelected(prev => {
      const visible = new Set(items.map(i => i.key));
      const next = new Set([...prev].filter(k => visible.has(k)));
      return next.size === prev.size ? prev : next;
    });
  }, [items]);

  const assignee = (personChoice === 'Other' ? otherName : personChoice).trim();

  // Station owners shared by every ticket in the dialog (suggested FPRs)
  const owners = useMemo(() => {
    if (!targets?.length) return [];
    const station = AREA_HYGIENE_STATION[targets[0].areaId];
    return station && targets.every(t => AREA_HYGIENE_STATION[t.areaId] === station) ? getAreaOwners(targets[0].areaId) : [];
  }, [targets]);
  const otherPeople = FPR_PEOPLE.filter(p => !owners.includes(p));

  const openAssignModal = (tickets: AlertGroup[]) => {
    const station = AREA_HYGIENE_STATION[tickets[0].areaId];
    const sameStation = !!station && tickets.every(t => AREA_HYGIENE_STATION[t.areaId] === station);
    setTargets(tickets);
    setPersonChoice(sameStation ? getAreaOwners(tickets[0].areaId)[0] : ''); // A: suggest the area owner
    setOtherName('');
    setRemarks('');
    setDate(defaultTargetDate(tickets.some(t => t.status === 'FAIL') ? 'FAIL' : 'PARTIAL')); // B
    setAssigneeError(false);
    setDateError(false);
  };

  const toggleSelected = (key: string) => setSelected(prev => {
    const next = new Set(prev);
    if (next.has(key)) next.delete(key); else next.add(key);
    return next;
  });
  const allSelected = items.length > 0 && selected.size === items.length;

  const handleAssign = async () => {
    const ae = !assignee;
    const de = !date;
    setAssigneeError(ae);
    setDateError(de);
    if (ae || de || isSaving || !targets) return;

    // One FPR per ticket; each covers every occurrence of its issue
    const assignments: FprAssignment[] = targets.map(t => {
      const count = t.occurrences.length;
      const firstSeen = t.occurrences[count - 1];
      const repeatNote = count > 1 ? ` (repeated ${count}× since ${firstSeen.date} Shift ${firstSeen.shift})` : '';
      return {
        fprData: {
          area: t.areaName,
          section: t.section,
          issue: `${t.checkpointName} - ${t.reason || 'No description provided'}${repeatNote}`,
          checkpointStatus: t.status,
          checkpointName: t.checkpointName,
          areaId: t.areaId,
          assignPerson: assignee,
          remarks: remarks.trim(),
          targetDate: date,
          status: 'OPEN',
          actionTaken: '',
          openDate: toLocalDateString(),
          closeDate: null,
          shift: t.shift,
          auditor: t.auditor,
          date: t.date,
        },
        alertIds: t.occurrences.map(o => o.id),
      };
    });

    setIsSaving(true);
    try {
      const failed = await onAssignFprs(assignments);
      if (failed.length === 0) {
        setTargets(null);
        setSelected(new Set());
      } else {
        // Keep the dialog open with only the tickets that failed, inputs intact
        setTargets(failed.map(i => targets[i]));
      }
    } finally {
      setIsSaving(false);
    }
  };

  const single = targets?.length === 1 ? targets[0] : null;

  return (
    <div style={{ backgroundColor: '#1a2a3a', border: '1px solid #1e3a4a', borderRadius: '14px', padding: '16px' }}>
      
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
        <AlertCircle color="#ef4444" size={22} />
        <h2 style={{ color: '#e2e8f0', fontSize: '18px', fontWeight: 700, flex: 1, margin: 0 }}>
          Priority Alerts
        </h2>
        <span style={{
          backgroundColor: 'rgba(239,68,68,0.15)',
          color: '#ef4444',
          border: '1px solid rgba(239,68,68,0.3)',
          borderRadius: '9999px',
          padding: '3px 10px',
          fontSize: '13px',
          fontWeight: 800,
        }}>
          {items.length} Pending
        </span>
      </div>
      {items.some(i => i.occurrences.length > 1) && (
        <p style={{ color: '#64748b', fontSize: '12px', margin: '-8px 0 14px' }}>
          Repeats of the same sub-area + checkpoint are combined into one ticket
          ({items.reduce((n, i) => n + i.occurrences.length, 0)} alerts in total).
        </p>
      )}

      {/* Bulk assign toolbar */}
      {items.length > 1 && (
        <div className="bulk-bar">
          <label className="bulk-select-all">
            <input
              type="checkbox"
              checked={allSelected}
              onChange={() => setSelected(allSelected ? new Set() : new Set(items.map(i => i.key)))}
            />
            Select all
          </label>
          <button
            className="bulk-assign-btn"
            disabled={selected.size === 0}
            onClick={() => openAssignModal(items.filter(i => selected.has(i.key)))}
          >
            <Users size={16} /> Assign selected ({selected.size})
          </button>
        </div>
      )}

      {/* Empty state */}
      {items.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">✅</div>
          <p className="empty-state-text">No pending issues. All areas are in good shape!</p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {items.map(item => {
            const isFail = item.status === 'FAIL';
            const isChronic = chronicIssues.has(`${item.areaId}_${item.checkpointName}`);
            const repeats = item.occurrences.length;

            return (
              <div
                key={item.key}
                style={{
                  backgroundColor: '#0d1b2a',
                  border: `1px solid ${isFail ? '#ef4444' : '#f59e0b'}`,
                  borderLeft: `4px solid ${isFail ? '#ef4444' : '#f59e0b'}`,
                  borderRadius: '12px',
                  overflow: 'hidden',
                  position: 'relative',
                }}
              >
                {/* Line 1: Area + Status badge */}
                <div style={{
                  padding: '12px 14px 10px',
                  display: 'flex',
                  alignItems: 'flex-start',
                  justifyContent: 'space-between',
                  gap: '10px',
                  borderBottom: '1px solid #1a2a3a',
                }}>
                  <input
                    type="checkbox"
                    className="ticket-checkbox"
                    checked={selected.has(item.key)}
                    onChange={() => toggleSelected(item.key)}
                    aria-label={`Select ${item.areaName} – ${item.checkpointName}`}
                  />
                  <h3 style={{
                    fontSize: '16px',
                    fontWeight: 700,
                    color: '#e2e8f0',
                    margin: 0,
                    flex: 1,
                    wordBreak: 'break-word',
                  }}>
                    {item.areaName}
                  </h3>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px', flexShrink: 0 }}>
                    <span className={isFail ? 'badge-fail' : 'badge-partial'}>
                      {item.status}
                    </span>
                    {repeats > 1 && <span className="repeat-badge">Repeated ×{repeats}</span>}
                    {isChronic && (
                      <span style={{
                        backgroundColor: '#ef4444',
                        color: '#fff',
                        fontSize: '10px',
                        fontWeight: 800,
                        padding: '2px 7px',
                        borderRadius: '9999px',
                        textTransform: 'uppercase',
                        letterSpacing: '0.05em',
                      }} className="chronic-badge">
                        🔴 Chronic
                      </span>
                    )}
                  </div>
                </div>

                {/* Line 2: Line + latest Shift/Date, then earlier occurrences */}
                <div style={{ padding: '8px 14px', borderBottom: '1px solid #0f1e2e' }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
                    <span className="badge-section">{item.section}</span>
                    <span className="badge-section">Shift {item.shift} ({SHIFT_TIMES[item.shift as keyof typeof SHIFT_TIMES] ?? '—'})</span>
                    <span style={{ color: '#475569', fontSize: '12px', fontFamily: 'monospace' }}>{item.date}{repeats > 1 ? ' (latest)' : ''}</span>
                  </div>
                  {repeats > 1 && (
                    <p className="occurrence-list">
                      Also seen: {item.occurrences.slice(1, MAX_OCCURRENCES_SHOWN + 1).map(o => `${o.date} ${o.shift}`).join(' · ')}
                      {repeats - 1 > MAX_OCCURRENCES_SHOWN && ` · +${repeats - 1 - MAX_OCCURRENCES_SHOWN} more`}
                    </p>
                  )}
                </div>

                {/* Line 3: Checkpoint name */}
                <div style={{
                  padding: '8px 14px',
                  backgroundColor: isFail ? 'rgba(239,68,68,0.06)' : 'rgba(245,158,11,0.06)',
                  borderBottom: '1px solid #0f1e2e',
                }}>
                  <p style={{
                    fontSize: '14px',
                    fontWeight: 700,
                    color: isFail ? '#f87171' : '#fbbf24',
                    margin: 0,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}>
                    {isFail ? '❌' : '⚠️'} {item.checkpointName}
                  </p>
                </div>

                {/* Line 4: Issue description */}
                <div style={{ padding: '10px 14px', borderBottom: '1px solid #0f1e2e' }}>
                  <p style={{
                    fontSize: '14px',
                    color: '#94a3b8',
                    lineHeight: '1.6',
                    margin: 0,
                    wordBreak: 'break-word',
                  }}>
                    {item.reason
                      ? `"${item.reason}"`
                      : <span style={{ fontStyle: 'italic', color: '#475569' }}>No specific reason provided by auditor.</span>
                    }
                  </p>
                </div>

                {/* Line 5: Assign FPR button */}
                <div style={{ padding: '10px 14px' }}>
                  <button
                    onClick={() => openAssignModal([item])}
                    style={{
                      width: '100%',
                      minHeight: '48px',
                      backgroundColor: '#00bcd4',
                      color: '#0d1b2a',
                      border: 'none',
                      borderRadius: '10px',
                      fontSize: '15px',
                      fontWeight: 700,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                      cursor: 'pointer',
                      fontFamily: 'Inter, sans-serif',
                    }}
                  >
                    <PlusCircle size={18} />
                    {repeats > 1 ? `Assign FPR (covers all ${repeats})` : 'Assign FPR'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── ASSIGN MODAL ── */}
      {targets && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0,0,0,0.8)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'center',
            zIndex: 200,
            padding: '0',
          }}
          onClick={(e) => { if (e.target === e.currentTarget && !isSaving) setTargets(null); }}
        >
          <div style={{
            backgroundColor: '#0f1e2e',
            border: '1px solid #1a3a4a',
            borderRadius: '20px 20px 0 0',
            padding: '20px 20px 32px',
            width: '100%',
            maxWidth: '480px',
            maxHeight: '92vh',
            overflowY: 'auto',
            boxShadow: '0 -8px 40px rgba(0,0,0,0.5)',
          }}>
            {/* Handle */}
            <div style={{ width: '40px', height: '4px', backgroundColor: '#334155', borderRadius: '9999px', margin: '0 auto 16px' }} />

            {/* Title */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
              <h3 style={{ color: '#e2e8f0', fontSize: '18px', fontWeight: 700, margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                <PlusCircle color="#00bcd4" size={20} />
                {single ? 'Assign FPR' : `Assign ${targets.length} FPRs`}
              </h3>
              <button
                onClick={() => setTargets(null)}
                disabled={isSaving}
                style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', padding: '4px' }}
              >
                <X size={22} />
              </button>
            </div>

            {/* Context */}
            <div style={{
              backgroundColor: '#1a2a3a',
              border: '1px solid #1e3a4a',
              borderRadius: '10px',
              padding: '12px',
              marginBottom: '16px',
            }}>
              {single ? (
                <>
                  <p style={{ color: '#64748b', fontSize: '12px', fontFamily: 'monospace', margin: '0 0 4px' }}>
                    {single.areaName}
                  </p>
                  <p style={{ color: '#e2e8f0', fontSize: '14px', fontWeight: 600, margin: 0 }}>
                    {single.checkpointName}
                  </p>
                  {single.occurrences.length > 1 && (
                    <p style={{ color: '#fbbf24', fontSize: '12px', margin: '6px 0 0' }}>
                      This FPR will cover all {single.occurrences.length} repeat alerts of this issue.
                    </p>
                  )}
                </>
              ) : (
                <>
                  <p style={{ color: '#e2e8f0', fontSize: '14px', fontWeight: 600, margin: '0 0 6px' }}>
                    One FPR will be created for each of these {targets.length} tickets:
                  </p>
                  <ul className="bulk-target-list">
                    {targets.map(t => (
                      <li key={t.key}>
                        <strong>{t.areaName}</strong> · {t.checkpointName}
                        {t.occurrences.length > 1 && <span style={{ color: '#fbbf24' }}> (×{t.occurrences.length})</span>}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>

            {/* Assign Person */}
            <div style={{ marginBottom: '14px' }}>
              <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#94a3b8', marginBottom: '6px' }}>
                Assign FPR (First Person Responsible)
              </label>
              <select
                value={personChoice}
                onChange={e => { setPersonChoice(e.target.value); setAssigneeError(false); }}
                className={`mobile-input ${assigneeError && !personChoice ? 'input-error' : ''}`}
              >
                <option value="" disabled>Select a person…</option>
                {owners.length > 0 ? (
                  <>
                    <optgroup label={`Area owners – ${getAreaStationName(targets[0].areaId)}`}>
                      {owners.map(p => <option key={p} value={p}>{p}</option>)}
                    </optgroup>
                    <optgroup label="Others">
                      {otherPeople.map(p => <option key={p} value={p}>{p}</option>)}
                      <option value="Other">Other</option>
                    </optgroup>
                  </>
                ) : (
                  <>
                    {FPR_PEOPLE.map(p => <option key={p} value={p}>{p}</option>)}
                    <option value="Other">Other</option>
                  </>
                )}
              </select>
              {owners.length > 0 && personChoice === owners[0] && (
                <p className="field-hint">Suggested: area owner for {getAreaStationName(targets[0].areaId)}</p>
              )}
              {personChoice === 'Other' && (
                <input
                  type="text"
                  placeholder="Enter name"
                  value={otherName}
                  autoFocus
                  onChange={e => { setOtherName(e.target.value); setAssigneeError(false); }}
                  className={`mobile-input ${assigneeError ? 'input-error' : ''}`}
                  style={{ marginTop: '8px' }}
                />
              )}
              {assigneeError && (
                <p className="validation-msg">
                  {personChoice === 'Other' ? 'Please enter the name' : 'Please select a person'}
                </p>
              )}
            </div>

            {/* Target Date */}
            <div style={{ marginBottom: '20px' }}>
              <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#94a3b8', marginBottom: '6px' }}>
                Target Completion Date
              </label>
              <input
                type="date"
                value={date}
                onChange={e => { setDate(e.target.value); setDateError(false); }}
                className={`mobile-input ${dateError ? 'input-error' : ''}`}
              />
              {dateError
                ? <p className="validation-msg">Please select a target date</p>
                : <p className="field-hint">Default: FAIL → tomorrow, PARTIAL → in 3 days</p>}
            </div>

            {/* Remarks (optional) */}
            <div style={{ marginBottom: '20px' }}>
              <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#94a3b8', marginBottom: '6px' }}>
                Remarks <span style={{ color: '#475569', fontWeight: 400 }}>(optional)</span>
              </label>
              <textarea
                placeholder="Notes or instructions for the person assigned…"
                value={remarks}
                onChange={e => setRemarks(e.target.value)}
                className="mobile-input"
                style={{ minHeight: '72px', resize: 'vertical', lineHeight: '1.5' }}
              />
            </div>

            {/* Actions */}
            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                onClick={() => setTargets(null)}
                disabled={isSaving}
                style={{
                  flex: 1,
                  minHeight: '48px',
                  backgroundColor: 'transparent',
                  border: '1.5px solid #334155',
                  color: '#94a3b8',
                  borderRadius: '10px',
                  fontSize: '15px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  fontFamily: 'Inter, sans-serif',
                }}
              >
                Cancel
              </button>
              <button
                onClick={handleAssign}
                disabled={isSaving}
                style={{
                  flex: 2,
                  minHeight: '48px',
                  backgroundColor: isSaving ? '#94a3b8' : '#00bcd4',
                  border: 'none',
                  color: '#0d1b2a',
                  borderRadius: '10px',
                  fontSize: '15px',
                  fontWeight: 700,
                  cursor: isSaving ? 'not-allowed' : 'pointer',
                  fontFamily: 'Inter, sans-serif',
                }}
              >
                {isSaving ? 'Creating...' : single ? 'Create Ticket' : `Create ${targets.length} Tickets`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
