import { addMonths, format, parseISO } from 'date-fns';
import { CalendarDays, Check, Clock3, Download, Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../components/ui/button';
import { Empty, IconTile, PageHeading, Panel, Tabs } from '../../components/shared/ui';
import { choices, FormDialog } from '../../components/shared/form-dialog';
import { MonthCalendar, MonthControl } from '../../components/shared/calendar';
import { productIcons } from '../../components/shared/product-icons';
import { calendarWeeks, dateLabel, dayOffset, timeLabel, weekStart } from '../../lib/dates';
import { activitiesFor, activityInProgress, routineTimeline } from '../../lib/wellness';
import { downloadCalendar } from '../../services/calendar-export';
import type { Row } from '../../services/model';
import { useWorkspace } from '../../services/workspace';
import { useEntry } from '../entries/quick-actions';

const options = [
  { value: 'day', label: 'Daily timeline' },
  { value: 'week', label: 'Weekly overview' },
  { value: 'calendar', label: 'Calendar' },
  { value: 'templates', label: 'Templates' },
] as const;
export default function Routine() {
  const { workspace, preferences, today, time, save, remove, notify } = useWorkspace();
  const [view, setView] = useState<(typeof options)[number]['value']>('day');
  const [date, setDate] = useState(today);
  const [month, setMonth] = useState(today.slice(0, 7));
  const [template, setTemplate] = useState<{ row?: Row<'routine_templates'> } | null>(null);
  const [assign, setAssign] = useState(false);
  const [complete, setComplete] = useState<
    (Row<'routine_activities'> & { occurrenceDate: string }) | null
  >(null);
  const open = useEntry();
  const entries = routineTimeline(workspace, date);
  const current =
    date === today ? entries.find((row) => activityInProgress(row, date, time)) : undefined;
  const next =
    date === today
      ? entries.find((row) => row.occurrenceDate === date && row.start_time > time)
      : undefined;
  const assignment = workspace.routine_assignments.find((row) => row.entry_date === date);
  const name = workspace.routine_templates.find((row) => row.id === assignment?.template_id)?.name;
  const start = weekStart(date, preferences.first_day);
  const dates = Array.from({ length: 7 }, (_, index) => dayOffset(start, index));
  const marks = Object.fromEntries(
    calendarWeeks(month, preferences.first_day).map((day) => [
      day,
      activitiesFor(workspace, day).length,
    ]),
  );
  function toggle(row: Row<'routine_activities'> & { occurrenceDate: string }) {
    const existing = workspace.routine_completions.find(
      (item) => item.activity_id === row.id && item.entry_date === row.occurrenceDate,
    );
    try {
      if (existing) {
        remove('routine_completions', existing);
        notify('Activity marked as open');
      } else if (row.alternatives.length) setComplete(row);
      else {
        save('routine_completions', {
          activity_id: row.id,
          entry_date: row.occurrenceDate,
          alternative: null,
        });
        notify('Activity completed');
      }
    } catch {
      notify('Jarvis could not update this activity.');
    }
  }
  function exportSchedule() {
    const first = view === 'calendar' ? month + '-01' : view === 'week' ? start : date;
    const end =
      view === 'calendar'
        ? format(addMonths(parseISO(first), 1), 'yyyy-MM-dd')
        : dayOffset(first, view === 'week' ? 7 : 1);
    const days: string[] = [];
    for (let day = first; day < end; day = dayOffset(day, 1)) days.push(day);
    downloadCalendar(
      'jarvis-routine',
      preferences.time_zone,
      days.flatMap((day) =>
        activitiesFor(workspace, day).map((row) => ({
          uid: row.id + '-' + day,
          title: row.title,
          date: day,
          time: row.start_time,
          end: row.end_time,
          description: row.description,
          reminder: row.reminder_minutes,
        })),
      ),
    );
    notify('Calendar file downloaded');
  }
  return (
    <div className="section-stack">
      <PageHeading
        title="Routine"
        description="Give your days structure and room to change."
        action={
          <Button variant="primary" onClick={() => open({ kind: 'activity', date })}>
            <Plus size={17} />
            Add activity
          </Button>
        }
      />
      <div className="toolbar">
        <Tabs label="Routine views" options={options} value={view} onChange={setView} />
        {view !== 'templates' && (
          <Button size="small" onClick={exportSchedule}>
            <Download size={15} />
            Export calendar
          </Button>
        )}
      </div>
      {view === 'day' && (
        <div className="split">
          <Panel
            title="Daily timeline"
            subtitle={dateLabel(date, 'EEEE, MMMM d') + (name ? ' · ' + name : '')}
            action={
              <Button
                size="small"
                onClick={() =>
                  workspace.routine_templates.length ? setAssign(true) : setView('templates')
                }
              >
                Assign template
              </Button>
            }
          >
            <label className="field day-filter">
              Routine date
              <input
                type="date"
                value={date}
                onChange={(event) => {
                  if (event.target.value) setDate(event.target.value);
                }}
              />
            </label>
            {date === today && (
              <p className="time-marker">
                <Clock3 size={15} />
                Current time {timeLabel(time, preferences.time_format)}
              </p>
            )}
            {entries.length ? (
              <div className="timeline">
                {entries.map((row) => {
                  const done = workspace.routine_completions.find(
                    (item) => item.activity_id === row.id && item.entry_date === row.occurrenceDate,
                  );
                  return (
                    <div
                      className={'timeline-row ' + (row === current ? 'current' : '')}
                      key={row.id + row.occurrenceDate}
                    >
                      <time>
                        {row.occurrenceDate < date
                          ? 'Overnight'
                          : timeLabel(row.start_time, preferences.time_format)}
                      </time>
                      <span className="timeline-pin" style={{ background: row.color }} />
                      <div className="timeline-card">
                        <IconTile icon={productIcons[row.icon]} tone="purple" size={15} />
                        <div>
                          <strong>{row.title}</strong>
                          <small>
                            {row.category} · Until {timeLabel(row.end_time, preferences.time_format)}
                          </small>
                          {row.description && <small>{row.description}</small>}
                          {row.alternatives.length > 0 && (
                            <small>{done?.alternative || row.alternatives.join(' / ')}</small>
                          )}
                        </div>
                        <Button
                          size="icon"
                          variant={done ? 'secondary' : 'ghost'}
                          aria-pressed={Boolean(done)}
                          aria-label={(done ? 'Reopen ' : 'Complete ') + row.title}
                          onClick={() => toggle(row)}
                        >
                          <Check size={16} />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label={'Edit ' + row.title}
                          onClick={() => open({ kind: 'activity', row })}
                        >
                          <Pencil size={15} />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <Empty title="No activities scheduled" icon={CalendarDays}>
                <Button size="small" onClick={() => open({ kind: 'activity', date })}>
                  Add activity
                </Button>
              </Empty>
            )}
          </Panel>
          <Panel title={date === today ? 'At a glance' : 'Day summary'}>
            <dl className="detail-list">
              {date === today && (
                <>
                  <div>
                    <dt>Current activity</dt>
                    <dd>{current?.title ?? 'Open time'}</dd>
                  </div>
                  <div>
                    <dt>Next activity</dt>
                    <dd>
                      {next
                        ? next.title + ' · ' + timeLabel(next.start_time, preferences.time_format)
                        : 'No upcoming activity'}
                    </dd>
                  </div>
                </>
              )}
              <div>
                <dt>Scheduled activities</dt>
                <dd>{entries.length}</dd>
              </div>
              <div>
                <dt>Completed</dt>
                <dd>
                  {
                    entries.filter((row) =>
                      workspace.routine_completions.some(
                        (item) => item.entry_date === row.occurrenceDate && item.activity_id === row.id,
                      ),
                    ).length
                  }
                </dd>
              </div>
              <div>
                <dt>Template</dt>
                <dd>{name ?? 'No template assigned'}</dd>
              </div>
            </dl>
          </Panel>
        </div>
      )}
      {view === 'week' && (
        <Panel
          title="Weekly overview"
          subtitle={'Week of ' + dateLabel(start)}
          action={
            <div className="wrap">
              <Button size="small" onClick={() => setDate(dayOffset(date, -7))}>
                Previous week
              </Button>
              <Button size="small" onClick={() => setDate(dayOffset(date, 7))}>
                Next week
              </Button>
            </div>
          }
        >
          <div className="week-list">
            {dates.map((day) => {
              const rows = activitiesFor(workspace, day);
              return (
                <div key={day} className="week-column">
                  <Button
                    size="small"
                    onClick={() => {
                      setDate(day);
                      setView('day');
                    }}
                  >
                    {dateLabel(day, 'EEE d')}
                  </Button>
                  {rows.length ? (
                    rows.map((row) => (
                      <div key={row.id} className="week-block" style={{ borderColor: row.color }}>
                        <small>{timeLabel(row.start_time, preferences.time_format)}</small>
                        <strong>{row.title}</strong>
                      </div>
                    ))
                  ) : (
                    <small>Open day</small>
                  )}
                </div>
              );
            })}
          </div>
        </Panel>
      )}
      {view === 'calendar' && (
        <Panel
          title="Routine calendar"
          subtitle="Select a date to open its timeline."
          action={<MonthControl month={month} change={setMonth} label="Routine month" />}
        >
          <MonthCalendar
            month={month}
            today={today}
            selected={date}
            firstDay={preferences.first_day}
            marks={marks}
            badge="scheduled"
            label="Routine calendar"
            onPick={(day) => {
              setDate(day);
              setView('day');
            }}
          />
        </Panel>
      )}
      {view === 'templates' && (
        <Panel
          title="Routine templates"
          subtitle="Build reusable schedules and assign them to dates."
          action={
            <Button size="small" onClick={() => setTemplate({})}>
              <Plus size={15} />
              Create template
            </Button>
          }
        >
          {workspace.routine_templates.length ? (
            <div className="list">
              {workspace.routine_templates.map((row) => (
                <div className="list-row" key={row.id}>
                  <IconTile icon={CalendarDays} tone="purple" />
                  <div className="grow">
                    <strong>{row.name}</strong>
                    <small>
                      {workspace.routine_activities.filter((item) => item.template_id === row.id).length}{' '}
                      activities
                    </small>
                  </div>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={'Edit ' + row.name}
                    onClick={() => setTemplate({ row })}
                  >
                    <Pencil size={15} />
                  </Button>
                </div>
              ))}
            </div>
          ) : (
            <Empty title="Create a routine template">
              Use a template for office days, weekends, or any repeating schedule.
            </Empty>
          )}
          {workspace.routine_templates.length > 0 && (
            <Button size="small" onClick={() => setAssign(true)}>
              Assign template to a date
            </Button>
          )}
        </Panel>
      )}
      {template && (
        <FormDialog
          title={template.row ? 'Edit template' : 'Create template'}
          onClose={() => setTemplate(null)}
          fields={[
            {
              name: 'name',
              label: 'Template name',
              value: template.row?.name,
              required: true,
              wide: true,
            },
          ]}
          onSave={(values) => {
            save('routine_templates', { name: values.name ?? '' }, template.row);
            notify('Template saved');
          }}
          onDelete={template.row ? () => remove('routine_templates', template.row!) : undefined}
        />
      )}
      {assign && (
        <FormDialog
          title="Assign template"
          onClose={() => setAssign(false)}
          fields={[
            { name: 'entry_date', label: 'Date', type: 'date', value: date, required: true },
            {
              name: 'template_id',
              label: 'Template',
              type: 'select',
              value: assignment?.template_id ?? workspace.routine_templates[0]?.id,
              options: workspace.routine_templates.map((row) => ({ value: row.id, label: row.name })),
              required: true,
            },
          ]}
          onSave={(values) => {
            const entry_date = values.entry_date ?? date;
            save(
              'routine_assignments',
              { template_id: values.template_id ?? '', entry_date },
              workspace.routine_assignments.find((row) => row.entry_date === entry_date),
            );
            setDate(entry_date);
            setView('day');
            notify('Template assigned');
          }}
          onDelete={assignment ? () => remove('routine_assignments', assignment) : undefined}
        />
      )}
      {complete && (
        <FormDialog
          title="Complete activity"
          description={complete.title}
          onClose={() => setComplete(null)}
          fields={[
            {
              name: 'alternative',
              label: 'Activity completed',
              type: 'select',
              value: complete.title,
              options: choices([
                complete.title,
                ...complete.alternatives.filter((value) => value !== complete.title),
              ]),
              wide: true,
            },
          ]}
          onSave={(values) => {
            save('routine_completions', {
              activity_id: complete.id,
              entry_date: complete.occurrenceDate,
              alternative: values.alternative ?? null,
            });
            notify('Activity completed');
          }}
        />
      )}
    </div>
  );
}
