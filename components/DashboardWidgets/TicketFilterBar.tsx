import React, { useMemo } from 'react';
import { FilterX } from 'lucide-react';
import { SECTIONS, AREAS, CHECKPOINTS, SHIFT_TIMES, FPR_PEOPLE, toLocalDateString } from '../../constants';

export interface TicketFilters {
  date: string;                                  // '' = any date
  line: string;                                  // 'ALL' or a section
  shift: 'All' | 'P' | 'Q' | 'R';
  subArea: string;                               // 'ALL' or a sub-area name
  checkpoint: string;                            // 'ALL' or a checkpoint name
  severity: 'ALL' | 'FAIL' | 'PARTIAL';
  status: 'ALL' | 'PENDING' | 'OPEN' | 'IN PROGRESS' | 'CLOSED';
  person: string;                                // '' = anyone; matched case-insensitively
}

export const DEFAULT_TICKET_FILTERS: TicketFilters = {
  date: '', line: 'ALL', shift: 'All', subArea: 'ALL', checkpoint: 'ALL', severity: 'ALL', status: 'ALL', person: '',
};

// Normalised view of an alert or FPR for filtering
export interface TicketLike {
  date?: string;
  section?: string;
  shift?: string;
  areaName?: string;
  checkpoint?: string;
  severity?: string;
  status?: string;
  person?: string;
}

export const matchesTicketFilters = (f: TicketFilters, t: TicketLike): boolean => {
  const person = f.person.trim().toLowerCase();
  return (!f.date || t.date === f.date)
    && (f.line === 'ALL' || t.section === f.line)
    && (f.shift === 'All' || t.shift === f.shift)
    && (f.subArea === 'ALL' || t.areaName === f.subArea)
    && (f.checkpoint === 'ALL' || t.checkpoint === f.checkpoint)
    && (f.severity === 'ALL' || t.severity === f.severity)
    && (!person || (t.person || '').toLowerCase().includes(person))
    && (f.status === 'ALL' || (f.status === 'PENDING' ? t.status !== 'CLOSED' : t.status === f.status));
};

type Field = 'date' | 'line' | 'shift' | 'subArea' | 'checkpoint' | 'severity' | 'status' | 'person';

interface Props {
  filters: TicketFilters;
  onChange: (filters: TicketFilters) => void;
  fields: Field[];
  dateLabel: string;
  defaults?: TicketFilters;
  extraSubAreas?: string[];  // sub-area names found in the data but not in AREAS (e.g. cobweb areas)
  knownPeople?: string[];    // names already assigned, offered as suggestions
}

const labelStyle: React.CSSProperties = {
  display: 'block', fontSize: '11px', color: '#64748b', fontWeight: 600,
  marginBottom: '5px', textTransform: 'uppercase', letterSpacing: '0.05em',
};

export default function TicketFilterBar({ filters, onChange, fields, dateLabel, defaults = DEFAULT_TICKET_FILTERS, extraSubAreas = [], knownPeople = [] }: Props) {
  const set = <K extends keyof TicketFilters>(key: K, value: TicketFilters[K]) => onChange({ ...filters, [key]: value });
  const has = (f: Field) => fields.includes(f);

  const subAreaOptions = useMemo(() => {
    const names = AREAS.filter(a => filters.line === 'ALL' || a.section === filters.line).map(a => a.name);
    return Array.from(new Set([...names, ...extraSubAreas])).sort();
  }, [filters.line, extraSubAreas]);

  const people = useMemo(
    () => Array.from(new Set([...FPR_PEOPLE, ...knownPeople.filter(Boolean)])).sort(),
    [knownPeople]
  );

  const today = toLocalDateString();
  const isFiltered = fields.some(f => filters[f] !== defaults[f]);

  return (
    <div style={{ backgroundColor: '#1a2a3a', border: '1px solid #1e3a4a', borderRadius: '14px', padding: '14px' }}>
      <div style={{ display: 'flex', alignItems: 'center', marginBottom: '12px' }}>
        <h2 style={{ color: '#94a3b8', fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', margin: 0, flex: 1 }}>
          Filters
        </h2>
        {isFiltered && (
          <button
            onClick={() => onChange(defaults)}
            style={{ background: 'none', border: 'none', color: '#00bcd4', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px', fontSize: '13px', fontWeight: 600, padding: '4px 0', minHeight: 'auto', fontFamily: 'Inter, sans-serif' }}
          >
            <FilterX size={15} /> Clear filters
          </button>
        )}
      </div>

      <div className="filter-grid">
        {has('person') && (
          <div style={{ gridColumn: '1 / -1' }}>
            <label style={labelStyle}>FPR (Assigned Person)</label>
            <input
              type="text"
              list="fpr-people"
              placeholder="Type or pick a name…"
              value={filters.person}
              onChange={e => set('person', e.target.value)}
              className="mobile-input"
            />
            <datalist id="fpr-people">
              {people.map(p => <option key={p} value={p} />)}
            </datalist>
          </div>
        )}

        {has('date') && (
          <div style={{ gridColumn: '1 / -1' }}>
            <label style={labelStyle}>{dateLabel}</label>
            <div style={{ display: 'flex', gap: '6px' }}>
              <input type="date" value={filters.date} onChange={e => set('date', e.target.value)} className="mobile-input" style={{ flex: 1, minWidth: 0 }} />
              <button
                onClick={() => set('date', filters.date === today ? '' : today)}
                className={`date-quick-btn ${filters.date === today ? 'active' : ''}`}
              >
                Today
              </button>
            </div>
          </div>
        )}

        {has('line') && (
          <div>
            <label style={labelStyle}>Line</label>
            <select
              value={filters.line}
              // Sub-area list depends on the line, so reset it
              onChange={e => onChange({ ...filters, line: e.target.value, subArea: 'ALL' })}
              className="mobile-input"
            >
              <option value="ALL">All Lines</option>
              {SECTIONS.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
        )}

        {has('shift') && (
          <div>
            <label style={labelStyle}>Shift</label>
            <select value={filters.shift} onChange={e => set('shift', e.target.value as TicketFilters['shift'])} className="mobile-input">
              <option value="All">All Shifts</option>
              {(['P', 'Q', 'R'] as const).map(s => <option key={s} value={s}>{s} ({SHIFT_TIMES[s]})</option>)}
            </select>
          </div>
        )}

        {has('subArea') && (
          <div style={{ gridColumn: '1 / -1' }}>
            <label style={labelStyle}>Sub-area</label>
            <select value={filters.subArea} onChange={e => set('subArea', e.target.value)} className="mobile-input">
              <option value="ALL">All Sub-areas</option>
              {subAreaOptions.map(a => <option key={a} value={a}>{a}</option>)}
            </select>
          </div>
        )}

        {has('checkpoint') && (
          <div style={{ gridColumn: '1 / -1' }}>
            <label style={labelStyle}>Checkpoint</label>
            <select value={filters.checkpoint} onChange={e => set('checkpoint', e.target.value)} className="mobile-input">
              <option value="ALL">All Checkpoints</option>
              {CHECKPOINTS.map(cp => <option key={cp.name} value={cp.name}>{cp.name}</option>)}
              <option value="Cobweb Recleaning Required">Cobweb Recleaning Required</option>
            </select>
          </div>
        )}

        {has('severity') && (
          <div>
            <label style={labelStyle}>Result</label>
            <select value={filters.severity} onChange={e => set('severity', e.target.value as TicketFilters['severity'])} className="mobile-input">
              <option value="ALL">Fail + Partial</option>
              <option value="FAIL">Fail</option>
              <option value="PARTIAL">Partial</option>
            </select>
          </div>
        )}

        {has('status') && (
          <div>
            <label style={labelStyle}>FPR Status</label>
            <select value={filters.status} onChange={e => set('status', e.target.value as TicketFilters['status'])} className="mobile-input">
              <option value="PENDING">Pending</option>
              <option value="OPEN">Open</option>
              <option value="IN PROGRESS">In Progress</option>
              <option value="CLOSED">Closed</option>
              <option value="ALL">All</option>
            </select>
          </div>
        )}
      </div>
    </div>
  );
}
