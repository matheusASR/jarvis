import { addMonths, format, parseISO } from 'date-fns';
import { Check, Dumbbell, HeartPulse, Pencil, Plus, Utensils } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button } from '../../components/ui/button';
import { Empty, IconTile, PageHeading, Panel, Progress, Tabs } from '../../components/shared/ui';
import { MonthCalendar, MonthControl } from '../../components/shared/calendar';
import { TrendChart } from '../../components/charts/charts';
import { choices, FormDialog, optionalNumber, type Field } from '../../components/shared/form-dialog';
import { dateLabel, dayOffset, timeLabel, weekStart } from '../../lib/dates';
import { nutrientStatus, nutrientTotal, weekCount } from '../../lib/wellness';
import { defaultNutrition, metricTypes, type Payload, type Row } from '../../services/model';
import { useWorkspace } from '../../services/workspace';
import { useEntry } from '../entries/quick-actions';

const sections = [
  { value: 'workouts', label: 'Workouts' },
  { value: 'nutrition', label: 'Nutrition' },
  { value: 'metrics', label: 'Health metrics' },
] as const;
const nutrients = [
  { key: 'calories', label: 'Calories', unit: 'kcal' },
  { key: 'protein', label: 'Protein', unit: 'g' },
  { key: 'carbohydrates', label: 'Carbohydrates', unit: 'g' },
  { key: 'fat', label: 'Fat', unit: 'g' },
  { key: 'fiber', label: 'Fiber', unit: 'g' },
] as const;
const extra = ['carbohydrates', 'fat', 'fiber'] as const;
function metricUnit(metric: string, system: string) {
  if (metric === 'Body fat') return '%';
  if (metric === 'Workout frequency') return 'check-ins per week';
  if (metric === 'Running distance') return system === 'metric' ? 'km' : 'mi';
  return system === 'metric' ? 'kg' : 'lb';
}
function displayMetric(metric: string, value: number, system: string) {
  const factor =
    system === 'metric' || metric === 'Body fat' || metric === 'Workout frequency'
      ? 1
      : metric === 'Running distance'
        ? 1 / 1.609344
        : 1 / 0.45359237;
  return Math.round(value * factor * 100) / 100;
}
export default function Health() {
  const { workspace, today, preferences, save, remove, notify } = useWorkspace();
  const [params, setParams] = useSearchParams();
  const tab = sections.find((item) => params.get('tab') === item.value)?.value ?? 'workouts';
  const [date, setDate] = useState(today);
  const [month, setMonth] = useState(today.slice(0, 7));
  const [period, setPeriod] = useState<'day' | 'week' | 'month'>('day');
  const [nutritionEditor, setNutritionEditor] = useState(false);
  const [metricEditor, setMetricEditor] = useState<{
    metric: string;
    mode: 'goal' | 'record';
    row?: Row<'health_metrics'>;
  } | null>(null);
  const open = useEntry();
  const checkins = workspace.workout_checkins;
  const week = weekCount(checkins, today, preferences.first_day);
  const monthCount = checkins.filter((item) => item.entry_date.startsWith(month)).length;
  const nutrition = workspace.nutrition_goals[0] ?? defaultNutrition;
  const beginWeek = weekStart(date, preferences.first_day);
  const mealRows = workspace.meals
    .filter((item) =>
      period === 'day'
        ? item.entry_date === date
        : period === 'month'
          ? item.entry_date.startsWith(date.slice(0, 7))
          : item.entry_date >= beginWeek && item.entry_date < dayOffset(beginWeek, 7),
    )
    .sort(
      (a, b) =>
        b.entry_date.localeCompare(a.entry_date) ||
        (a.entry_time ?? '').localeCompare(b.entry_time ?? ''),
    );
  const tracked = nutrients.filter(
    (item) =>
      item.key === 'calories' ||
      item.key === 'protein' ||
      nutrition[('track_' + item.key) as 'track_fiber'],
  );
  const monthly = Array.from({ length: 6 }, (_, index) => {
    const currentMonth = addMonths(parseISO(month + '-01'), index - 5);
    const prefix = format(currentMonth, 'yyyy-MM');
    return {
      label: format(currentMonth, 'MMM'),
      checkins: checkins.filter((item) => item.entry_date.startsWith(prefix)).length,
    };
  });
  const loggedToday = checkins.some((item) => item.entry_date === today);
  return (
    <div className="section-stack">
      <PageHeading
        title="Health"
        description="Make space for movement and keep track of what you eat."
        action={
          <Button
            variant="primary"
            onClick={() => open(tab === 'nutrition' ? { kind: 'meal', date } : { kind: 'workout' })}
          >
            {tab === 'nutrition' ? <Utensils size={17} /> : <Dumbbell size={17} />}
            {tab === 'nutrition' ? 'Log meal' : 'Workout check-in'}
          </Button>
        }
      />
      <Tabs
        label="Health sections"
        options={sections}
        value={tab}
        onChange={(value) => setParams({ tab: value })}
      />
      {tab === 'workouts' && (
        <div className="split">
          <Panel
            title="Workout calendar"
            subtitle="Choose a date to log or remove a check-in."
            action={<MonthControl month={month} change={setMonth} label="Workout month" />}
          >
            <MonthCalendar
              month={month}
              firstDay={preferences.first_day}
              today={today}
              marks={Object.fromEntries(checkins.map((row) => [row.entry_date, 1]))}
              badge="workout"
              max={today}
              label="Workout calendar"
              onPick={(entryDate) => open({ kind: 'workout', date: entryDate })}
            />
          </Panel>
          <div className="section-stack">
            <Panel
              title="Your check-ins"
              action={
                loggedToday ? (
                  <span className="chip green">
                    <Check size={14} />
                    Logged today
                  </span>
                ) : null
              }
            >
              <div className="split">
                <div className="stat-box">
                  <span>This week</span>
                  <strong>{week}</strong>
                </div>
                <div className="stat-box">
                  <span>{dateLabel(month + '-01', 'MMMM yyyy')}</span>
                  <strong>{monthCount}</strong>
                </div>
              </div>
              {preferences.workout_days.length > 0 && (
                <p className="muted workout-note">
                  Preferred days{' '}
                  {preferences.workout_days
                    .map((day) => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][day])
                    .join(', ')}
                </p>
              )}
            </Panel>
            <Panel title="Workout frequency" subtitle="Check-ins by month">
              <TrendChart data={monthly} bars series={[{ key: 'checkins', label: 'Check-ins' }]} />
            </Panel>
          </div>
        </div>
      )}
      {tab === 'nutrition' && (
        <>
          <div className="toolbar">
            <Tabs
              label="Nutrition period"
              value={period}
              options={[
                { value: 'day', label: 'Daily' },
                { value: 'week', label: 'Weekly' },
                { value: 'month', label: 'Monthly' },
              ]}
              onChange={setPeriod}
            />
            <div className="wrap">
              <label className="field day-filter">
                Nutrition date
                <input
                  type="date"
                  value={date}
                  max={today}
                  onChange={(event) => {
                    if (event.target.value) setDate(event.target.value);
                  }}
                />
              </label>
              <Button size="small" onClick={() => setNutritionEditor(true)}>
                Nutrition goals
              </Button>
            </div>
          </div>
          <div className="split">
            {tracked.map((item) => {
              const total = nutrientTotal(mealRows, item.key);
              const goal = nutrition[item.key];
              return (
                <Panel
                  key={item.key}
                  title={item.label}
                  subtitle={
                    period === 'day'
                      ? dateLabel(date, 'EEEE, MMMM d')
                      : period === 'week'
                        ? 'Week of ' + dateLabel(beginWeek)
                        : dateLabel(date, 'MMMM yyyy')
                  }
                >
                  <div className="nutrition-metric">
                    <strong>
                      {total.toLocaleString('en-US', { maximumFractionDigits: 2 })} {item.unit}
                    </strong>
                    <span>consumed</span>
                  </div>
                  {period === 'day' && (
                    <>
                      <p className="muted">
                        {goal
                          ? 'Daily goal ' + goal.toLocaleString('en-US') + ' ' + item.unit
                          : 'No daily goal configured'}
                      </p>
                      {goal && (
                        <>
                          <Progress
                            value={(total / goal) * 100}
                            tone={item.key === 'protein' ? 'green' : 'blue'}
                            label={item.label + ' goal'}
                          />
                          <small>{nutrientStatus(total, goal, item.unit)}</small>
                        </>
                      )}
                    </>
                  )}
                </Panel>
              );
            })}
          </div>
          <Panel
            title="Meals"
            action={
              <Button size="small" onClick={() => open({ kind: 'meal', date })}>
                <Plus size={15} />
                Log meal
              </Button>
            }
          >
            {mealRows.length ? (
              <div className="list">
                {mealRows.map((row) => (
                  <div className="list-row" key={row.id}>
                    <IconTile icon={Utensils} tone="amber" />
                    <div className="grow">
                      <strong>{row.name}</strong>
                      <small>
                        {dateLabel(row.entry_date, 'MMM d')}
                        {row.entry_time
                          ? ' · ' + timeLabel(row.entry_time, preferences.time_format)
                          : ''}
                      </small>
                    </div>
                    <small>
                      {row.calories} kcal · {row.protein} g protein
                    </small>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={'Edit ' + row.name}
                      onClick={() => open({ kind: 'meal', row })}
                    >
                      <Pencil size={16} />
                    </Button>
                  </div>
                ))}
              </div>
            ) : (
              <Empty title="No meals logged for this period" icon={Utensils} />
            )}
          </Panel>
        </>
      )}
      {tab === 'metrics' && (
        <div className="split">
          {!preferences.metrics.length && (
            <Panel className="span-two" title="Optional health metrics">
              <Empty title="Choose what to track" icon={HeartPulse}>
                <Button asChild size="small">
                  <a href="/settings#preferences">Open preferences</a>
                </Button>
              </Empty>
            </Panel>
          )}
          {preferences.metrics.map((metric) => {
            if (metric === 'Workout frequency') {
              const target = workspace.health_goals.find((row) => row.metric === metric)?.target;
              return (
                <Panel
                  key={metric}
                  title={metric}
                  subtitle={
                    target
                      ? week + ' of ' + target + ' check-ins this week'
                      : 'No weekly goal configured'
                  }
                  action={
                    <Button size="small" onClick={() => setMetricEditor({ metric, mode: 'goal' })}>
                      Set goal
                    </Button>
                  }
                >
                  {target && (
                    <Progress value={(week / target) * 100} label="Weekly workout goal" tone="cyan" />
                  )}
                  <TrendChart data={monthly} series={[{ key: 'checkins', label: 'Check-ins' }]} />
                </Panel>
              );
            }
            const records = workspace.health_metrics
              .filter((row) => row.metric === metric)
              .sort((a, b) => a.entry_date.localeCompare(b.entry_date));
            const unit = metricUnit(metric, preferences.units);
            const goal = workspace.health_goals.find((row) => row.metric === metric);
            return (
              <Panel
                key={metric}
                title={metric}
                subtitle={
                  goal
                    ? 'Your target · ' +
                      displayMetric(metric, goal.target, preferences.units) +
                      ' ' +
                      unit
                    : 'No goal configured'
                }
                action={
                  <Button size="small" onClick={() => setMetricEditor({ metric, mode: 'goal' })}>
                    Set goal
                  </Button>
                }
              >
                <TrendChart
                  data={records.map((row) => ({
                    label: dateLabel(row.entry_date, 'MMM d'),
                    value: displayMetric(metric, row.value, preferences.units),
                  }))}
                  series={[{ key: 'value', label: metric + ' (' + unit + ')' }]}
                />
                <Button size="small" onClick={() => setMetricEditor({ metric, mode: 'record' })}>
                  <Plus size={15} />
                  Log measurement
                </Button>
                <div className="list">
                  {[...records].reverse().map((row) => (
                    <div className="list-row" key={row.id}>
                      <div className="grow">
                        <strong>
                          {displayMetric(metric, row.value, preferences.units)} {unit}
                        </strong>
                        <small>{dateLabel(row.entry_date)}</small>
                      </div>
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={'Edit ' + metric}
                        onClick={() => setMetricEditor({ metric, mode: 'record', row })}
                      >
                        <Pencil size={16} />
                      </Button>
                    </div>
                  ))}
                </div>
              </Panel>
            );
          })}
        </div>
      )}
      {nutritionEditor && (
        <FormDialog
          title="Nutrition goals"
          description="Set optional daily targets and choose additional nutrients."
          onClose={() => setNutritionEditor(false)}
          fields={[
            ...nutrients.map((nutrient): Field => ({
              name: nutrient.key,
              label: nutrient.label + ' (' + nutrient.unit + ')',
              type: 'number',
              min: 0.01,
              max: 1_000_000,
              step: '.01',
              value: nutrition[nutrient.key]?.toString(),
            })),
            {
              name: 'track',
              label: 'Track additional nutrients',
              type: 'checklist',
              wide: true,
              options: extra.map((key) => ({
                value: key,
                label: nutrients.find((item) => item.key === key)?.label ?? key,
              })),
              value: extra.filter((key) => nutrition[('track_' + key) as 'track_fiber']).join(','),
            },
          ]}
          onSave={(values) => {
            const enabled = (values.track ?? '').split(',');
            save(
              'nutrition_goals',
              {
                calories: optionalNumber(values, 'calories'),
                protein: optionalNumber(values, 'protein'),
                carbohydrates: optionalNumber(values, 'carbohydrates'),
                fat: optionalNumber(values, 'fat'),
                fiber: optionalNumber(values, 'fiber'),
                track_carbohydrates: enabled.includes('carbohydrates'),
                track_fat: enabled.includes('fat'),
                track_fiber: enabled.includes('fiber'),
              },
              workspace.nutrition_goals[0],
            );
            notify('Nutrition goals saved');
          }}
        />
      )}
      {metricEditor &&
        (() => {
          const { metric, mode, row } = metricEditor;
          const goal = workspace.health_goals.find((item) => item.metric === metric);
          const original = mode === 'goal' ? goal?.target : row?.value;
          const unit = metricUnit(metric, preferences.units);
          const metricKey = metric as (typeof metricTypes)[number];
          return (
            <FormDialog
              title={mode === 'goal' ? 'Set health goal' : row ? 'Edit measurement' : 'Log measurement'}
              onClose={() => setMetricEditor(null)}
              fields={[
                {
                  name: 'metric',
                  label: 'Metric',
                  type: 'select',
                  options: choices([metric]),
                  value: metric,
                },
                {
                  name: 'value',
                  label: (mode === 'goal' ? 'Target' : 'Value') + ' (' + unit + ')',
                  type: 'number',
                  min: metric === 'Workout frequency' ? 1 : mode === 'goal' ? '.01' : 0,
                  max: metric === 'Workout frequency' ? 7 : metric === 'Body fat' ? 100 : 50000,
                  step: metric === 'Workout frequency' ? '1' : '.01',
                  required: true,
                  value:
                    original == null ? '' : String(displayMetric(metric, original, preferences.units)),
                },
                ...(mode === 'record'
                  ? [
                      {
                        name: 'entry_date',
                        label: 'Date',
                        type: 'date' as const,
                        value: row?.entry_date ?? today,
                        max: today,
                        required: true,
                      },
                    ]
                  : []),
              ]}
              onSave={(values) => {
                const factor =
                  preferences.units === 'metric' ||
                  metric === 'Body fat' ||
                  metric === 'Workout frequency'
                    ? 1
                    : metric === 'Running distance'
                      ? 1.609344
                      : 0.45359237;
                const value = Math.round(Number(values.value) * factor * 100) / 100;
                if (mode === 'goal') save('health_goals', { metric: metricKey, target: value }, goal);
                else {
                  if (
                    workspace.health_metrics.some(
                      (item) =>
                        item.metric === metric &&
                        item.entry_date === values.entry_date &&
                        item.id !== row?.id,
                    )
                  )
                    throw new Error('A measurement already exists for this date.');
                  save(
                    'health_metrics',
                    {
                      metric: metricKey,
                      value,
                      entry_date: values.entry_date,
                    } as Payload<'health_metrics'>,
                    row,
                  );
                }
                notify('Health record saved');
              }}
              onDelete={
                row
                  ? () => remove('health_metrics', row)
                  : mode === 'goal' && goal
                    ? () => remove('health_goals', goal)
                    : undefined
              }
            />
          );
        })()}
    </div>
  );
}
