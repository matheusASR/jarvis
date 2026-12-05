import { addMonths, format, parseISO } from 'date-fns';
import {
  Activity,
  ArrowDownLeft,
  Bell,
  CalendarDays,
  Clock3,
  Dumbbell,
  LayoutGrid,
  Target,
  WalletCards,
} from 'lucide-react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Button } from '../../components/ui/button';
import { Empty, IconTile, PageHeading, Panel, Progress, TextLink } from '../../components/shared/ui';
import { productIcons } from '../../components/shared/product-icons';
import { dateLabel, dayOffset, timeLabel, weekStart } from '../../lib/dates';
import { financialTotals, goalProgress, money } from '../../lib/finance';
import { activityInProgress, nutrientTotal, routineTimeline, weekCount } from '../../lib/wellness';
import { upcomingReminders } from '../../services/recurrence';
import { useWorkspace } from '../../services/workspace';
import { QuickActions, useEntry } from '../entries/quick-actions';
import { Link } from 'react-router-dom';

export default function Home() {
  const { workspace, today, time, hour, preferences } = useWorkspace();
  const { currency } = preferences;
  const open = useEntry();
  const hidden = workspace.dashboard_preferences[0]?.hidden ?? [];
  const name = workspace.profiles[0]?.display_name.trim().split(/\s+/)[0];
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const month = today.slice(0, 7);
  const financials = workspace.transactions.filter((row) => row.currency === currency);
  const monthRows = financials.filter((row) => row.entry_date.startsWith(month));
  const totals = financialTotals(monthRows);
  const daily = financialTotals(monthRows.filter((row) => row.entry_date === today)).expense;
  const budget = workspace.monthly_budgets.find(
    (row) => row.month === month + '-01' && row.currency === currency,
  )?.budget_minor;
  const activeGoals = workspace.financial_goals
    .map((goal) => ({ goal, progress: goalProgress(goal, workspace.financial_contributions, today) }))
    .filter((item) => item.progress.remaining > 0);
  const workouts = weekCount(workspace.workout_checkins, today, preferences.first_day);
  const nutrition = workspace.nutrition_goals[0];
  const meals = workspace.meals.filter((row) => row.entry_date === today);
  const list = routineTimeline(workspace, today);
  const current = list.find((row) => activityInProgress(row, today, time));
  const next = list.find((row) => row.occurrenceDate === today && row.start_time > time);
  const series = Array.from({ length: 6 }, (_, index) => {
    const date = addMonths(parseISO(month + '-01'), index - 5);
    return {
      label: format(date, 'MMM'),
      spending: financialTotals(
        financials.filter((row) => row.entry_date.startsWith(format(date, 'yyyy-MM'))),
      ).expense,
    };
  });
  const moneyValue = (value: number, decimals = true) => money(value, currency, decimals);
  const start = weekStart(today, preferences.first_day);
  const reminders = upcomingReminders(workspace.reminders, today, time).slice(0, 4);
  return (
    <div className="section-stack overview">
      <PageHeading
        title="Overview"
        description="A clear look at the things that matter today."
        action={
          <Button asChild className="customize">
            <Link to="/settings#dashboard">
              <LayoutGrid size={15} />
              Customize
            </Link>
          </Button>
        }
      />
      <section className="greeting-banner" aria-labelledby="greeting">
        <div className="greeting-copy">
          <p className="hero-date">
            <CalendarDays size={15} />
            {dateLabel(today, 'EEEE, MMMM d')}
          </p>
          <h2 id="greeting">
            {greeting}
            {name ? ', ' + name : ''}.
          </h2>
          <p>Here’s what’s happening across your day.</p>
        </div>
      </section>
      <QuickActions />
      {(!hidden.includes('finances') || !hidden.includes('routine')) && (
        <div className="overview-main">
          {!hidden.includes('finances') && (
            <Panel
              title="Financial overview"
              subtitle={dateLabel(today, 'MMMM yyyy')}
              action={<TextLink to="/finances">View finances</TextLink>}
            >
              {budget == null && !monthRows.length ? (
                <Empty title="Start with your first transaction" icon={WalletCards}>
                  <Button size="small" onClick={() => open({ kind: 'expense' })}>
                    Add expense
                  </Button>
                </Empty>
              ) : (
                <>
                  <div className="overview-finance-stats">
                    <div>
                      <span className="finance-label">
                        <WalletCards size={15} />
                        Available budget
                      </span>
                      <strong>{budget == null ? '—' : moneyValue(budget - totals.expense)}</strong>
                      {budget != null && <small>of {moneyValue(budget, false)} monthly budget</small>}
                    </div>
                    <div>
                      <span className="finance-label">
                        <ArrowDownLeft size={16} />
                        Today’s expenses
                      </span>
                      <strong>{moneyValue(daily)}</strong>
                      <small>
                        {
                          monthRows.filter((row) => row.entry_date === today && row.type === 'expense')
                            .length
                        }{' '}
                        transactions today
                      </small>
                    </div>
                  </div>
                  {budget != null && (
                    <div className="budget-strip">
                      <Progress
                        value={budget ? (totals.expense / budget) * 100 : totals.expense ? 100 : 0}
                        label="Monthly budget used"
                      />
                      <small>
                        {budget ? Math.round((totals.expense / budget) * 100) + '% used' : 'Zero budget'}
                      </small>
                    </div>
                  )}
                  {series.some((point) => point.spending) && (
                    <div className="overview-chart">
                      <div className="chart-heading">
                        <h3>Spending trend</h3>
                        <small>Last 6 months</small>
                      </div>
                      <div className="compact-chart">
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart
                            data={series}
                            margin={{ left: 2, right: 14, top: 8, bottom: 0 }}
                            accessibilityLayer
                          >
                            <defs>
                              <linearGradient id="overview-wave" x1="0" x2="0" y1="0" y2="1">
                                <stop offset="0%" stopColor="#5487fd" stopOpacity={0.36} />
                                <stop offset="100%" stopColor="#5487fd" stopOpacity={0.01} />
                              </linearGradient>
                            </defs>
                            <CartesianGrid vertical={false} stroke="#24334b" strokeDasharray="4 4" />
                            <XAxis
                              dataKey="label"
                              axisLine={false}
                              tickLine={false}
                              tick={{ fill: '#93a6c4', fontSize: 11 }}
                              tickMargin={8}
                            />
                            <YAxis hide />
                            <Tooltip
                              formatter={(value) => [moneyValue(Number(value)), 'Spending']}
                              contentStyle={{
                                background: '#172642',
                                border: '1px solid #31456a',
                                borderRadius: 8,
                              }}
                            />
                            <Area
                              dataKey="spending"
                              type="monotone"
                              stroke="#77a4ff"
                              strokeWidth={2.6}
                              fill="url(#overview-wave)"
                              animationDuration={360}
                              dot={false}
                              activeDot={{ r: 4 }}
                            />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  )}
                </>
              )}
            </Panel>
          )}
          {!hidden.includes('routine') && (
            <Panel
              title="Today’s routine"
              subtitle={dateLabel(today, 'EEEE, MMMM d')}
              action={<TextLink to="/routine">View routine</TextLink>}
            >
              {list.length ? (
                <div className="timeline overview-timeline">
                  {list.slice(0, 5).map((row) => {
                    const description = current === row ? 'In progress' : next === row ? 'Up next' : '';
                    return (
                      <div
                        className={'timeline-row ' + (current === row ? 'current' : '')}
                        key={row.id + row.occurrenceDate}
                      >
                        <time>
                          {row.occurrenceDate < today
                            ? 'Overnight'
                            : timeLabel(row.start_time, preferences.time_format)}
                        </time>
                        <span className="timeline-pin" style={{ background: row.color }} />
                        <div className="timeline-card">
                          <IconTile
                            icon={productIcons[row.icon]}
                            tone={
                              row.category === 'Health'
                                ? 'green'
                                : row.icon === 'moon'
                                  ? 'purple'
                                  : row.icon === 'coffee'
                                    ? 'amber'
                                    : 'blue'
                            }
                            size={16}
                          />
                          <div>
                            <strong>{row.title}</strong>
                            <small>
                              {row.alternatives.length ? row.alternatives.join(' / ') : row.category}
                            </small>
                          </div>
                          {description && (
                            <span className={'chip ' + (current === row ? 'green' : '')}>
                              {description}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <Empty title="No activities today" icon={Clock3}>
                  <Button size="small" onClick={() => open({ kind: 'activity' })}>
                    Add activity
                  </Button>
                </Empty>
              )}
            </Panel>
          )}
        </div>
      )}
      <div className="overview-bottom">
        {!hidden.includes('workouts') && (workouts > 0 || preferences.workout_days.length > 0) && (
          <Panel title="Workout check-ins" action={<TextLink to="/health">Health</TextLink>}>
            <div className="mini-metric">
              <IconTile icon={Dumbbell} tone="cyan" />
              <div>
                <strong>{workouts}</strong>
                <small>This week</small>
              </div>
            </div>
            <div className="week-dots">
              {Array.from({ length: 7 }, (_, index) => {
                const date = dayOffset(start, index);
                const logged = workspace.workout_checkins.some((row) => row.entry_date === date);
                return (
                  <div
                    key={date}
                    aria-label={dateLabel(date, 'EEEE') + (logged ? ', workout logged' : '')}
                  >
                    <span>{dateLabel(date, 'EEEEE')}</span>
                    <i className={logged ? 'logged' : ''}>{logged ? '✓' : '·'}</i>
                  </div>
                );
              })}
            </div>
          </Panel>
        )}
        {!hidden.includes('nutrition') && (nutrition || meals.length > 0) && (
          <Panel
            title="Daily nutrition"
            action={<TextLink to="/health?tab=nutrition">Nutrition</TextLink>}
          >
            {(['calories', 'protein'] as const).map((key, index) => {
              const consumed = nutrientTotal(meals, key);
              const goal = nutrition?.[key];
              const unit = index ? 'g' : 'kcal';
              return (
                <div className="dash-meter" key={key}>
                  <div>
                    <span>{index ? 'Protein' : 'Calories'}</span>
                    <strong>
                      {consumed.toLocaleString('en-US')}
                      {goal ? ' / ' + goal.toLocaleString('en-US') : ''} {unit}
                    </strong>
                  </div>
                  {goal && (
                    <Progress
                      label={key}
                      value={(consumed / goal) * 100}
                      tone={index ? 'green' : 'blue'}
                    />
                  )}
                </div>
              );
            })}
          </Panel>
        )}
        {!hidden.includes('goals') && activeGoals.length > 0 && (
          <Panel title="Financial goals" action={<TextLink to="/finances?tab=goals">Goals</TextLink>}>
            {activeGoals.map(({ goal, progress }) => (
              <div className="dash-meter" key={goal.id}>
                <div>
                  <span className="wrap">
                    <Target size={14} color={goal.color} />
                    {goal.name}
                  </span>
                  <strong>{Math.round(progress.percent)}%</strong>
                </div>
                <Progress label={goal.name} value={progress.percent} tone="purple" />
              </div>
            ))}
          </Panel>
        )}
        {!hidden.includes('reminders') && reminders.length > 0 && (
          <Panel title="Reminders" action={<TextLink to="/settings#reminders">Manage</TextLink>}>
            {reminders.map((row) => (
              <div className="list-row" key={row.id}>
                <IconTile icon={Bell} tone="amber" size={15} />
                <div className="grow">
                  <strong>{row.title}</strong>
                  <small>
                    {dateLabel(row.nextDate)} · {timeLabel(row.entry_time, preferences.time_format)}
                  </small>
                </div>
              </div>
            ))}
          </Panel>
        )}
      </div>
      {hidden.length === 6 && (
        <Empty title="Choose what appears on Home" icon={Activity}>
          <TextLink to="/settings#dashboard">Customize dashboard</TextLink>
        </Empty>
      )}
    </div>
  );
}
