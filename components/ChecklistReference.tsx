import React, { useState } from 'react';
import { CalendarDays, Wrench } from 'lucide-react';
import { AREA_CLEANING_SCHEDULE, AREA_EQUIPMENT, AREA_HYGIENE_STATION, HYGIENE_STATIONS, SHIFT_TIMES, Shift } from '../constants';
import { CLEANING_SCHEDULES } from '../cleaningSchedule';
import { CleaningTask } from '../types';

const notSet = <em style={{ fontSize: '12px', color: '#475569' }}>Not set for this sub-area</em>;

function TaskRow({ task }: { task: CleaningTask }) {
  return (
    <div className="schedule-task">
      <div style={{ flex: 1, minWidth: 0 }}>
        <span className="schedule-item">{task.item}</span>
        <span className="schedule-activity">{task.activity}</span>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '3px', flexShrink: 0 }}>
        <span className="schedule-freq">{task.frequency}</span>
        {task.shifts.length > 0 && (
          <span className="schedule-shifts">
            {task.shifts.map(s => (s === 'G' ? 'General' : s)).join(' · ')}
          </span>
        )}
      </div>
    </div>
  );
}

// Cleaning tasks for the sub-area: those due in the audited shift first, full schedule on demand
export function CleaningScheduleInfo({ areaId, shift }: { areaId: string; shift: Shift }) {
  const [showAll, setShowAll] = useState(false);
  const schedule = CLEANING_SCHEDULES[AREA_CLEANING_SCHEDULE[areaId]];

  if (!schedule) {
    return <p style={{ fontSize: '12px', color: '#94a3b8', margin: '6px 0 0' }}><CalendarDays size={13} style={{ verticalAlign: '-2px', marginRight: '4px' }} />Cleaning schedule: {notSet}</p>;
  }

  const dueThisShift = schedule.tasks.filter(t => t.shifts.includes(shift));
  const shown = showAll ? schedule.tasks : dueThisShift;

  return (
    <div style={{ marginTop: '8px' }}>
      <p style={{ fontSize: '12px', color: '#94a3b8', margin: '0 0 6px' }}>
        <CalendarDays size={13} style={{ verticalAlign: '-2px', marginRight: '4px' }} /><strong style={{ color: '#cbd5e1' }}>{schedule.title}</strong>
        <span style={{ color: '#475569' }}> · {schedule.source}</span>
      </p>
      <p className="schedule-heading">
        {showAll
          ? `Full schedule (${schedule.tasks.length} tasks)`
          : `Due in ${shift} shift (${SHIFT_TIMES[shift]}) — ${dueThisShift.length} task${dueThisShift.length === 1 ? '' : 's'}`}
      </p>
      {shown.length > 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          {shown.map((t, i) => <TaskRow key={i} task={t} />)}
        </div>
      ) : (
        <em style={{ fontSize: '12px', color: '#475569' }}>No tasks assigned to this shift.</em>
      )}
      <button onClick={() => setShowAll(v => !v)} className="schedule-toggle">
        {showAll ? 'Show only this shift' : `Show full schedule (${schedule.tasks.length})`}
      </button>
    </div>
  );
}

// Hygiene-station cleaning equipment plus any machines listed for the sub-area itself
export function EquipmentInfo({ areaId }: { areaId: string }) {
  const station = HYGIENE_STATIONS[AREA_HYGIENE_STATION[areaId]];
  const areaItems = AREA_EQUIPMENT[areaId] || [];

  if (!station && areaItems.length === 0) {
    return <p style={{ fontSize: '12px', color: '#94a3b8', margin: '6px 0 0' }}><Wrench size={13} style={{ verticalAlign: '-2px', marginRight: '4px' }} />Equipment to check: {notSet}</p>;
  }

  return (
    <div style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
      {station && (
        <div>
          <p style={{ fontSize: '12px', color: '#94a3b8', margin: '0 0 4px' }}>
            <Wrench size={13} style={{ verticalAlign: '-2px', marginRight: '4px' }} /><strong style={{ color: '#cbd5e1' }}>{station.name}</strong>
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
            {station.equipment.map(eq => <span key={eq} className="equipment-chip">{eq}</span>)}
          </div>
          <p style={{ fontSize: '11px', color: '#64748b', margin: '4px 0 0' }}>
            Area owners: {station.owners.join(', ')}
          </p>
        </div>
      )}
      {areaItems.length > 0 && (
        <div>
          <p style={{ fontSize: '12px', color: '#94a3b8', margin: '0 0 4px' }}>In this sub-area:</p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
            {areaItems.map(eq => <span key={eq} className="equipment-chip">{eq}</span>)}
          </div>
        </div>
      )}
    </div>
  );
}
