import { addMonths, format, parseISO } from 'date-fns';
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  WalletCards,
} from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button } from '../../components/ui/button';
import { Empty, IconTile, PageHeading, Panel, Progress, Tabs } from '../../components/shared/ui';
import { productIcons } from '../../components/shared/product-icons';
import { SpendingChart, TrendChart } from '../../components/charts/charts';
import { breakdown, financialTotals, goalProgress, money, spendingLimit } from '../../lib/finance';
import { dateLabel, weekdays } from '../../lib/dates';
import { transactionTypes } from '../../services/model';
import { useWorkspace } from '../../services/workspace';
import { useEntry } from '../entries/quick-actions';
import { FinanceEditors, type FinanceEditor } from './editors';

const modes = [
  { value: 'overview', label: 'Overview' },
  { value: 'transactions', label: 'Transactions' },
  { value: 'budgets', label: 'Budgets & limits' },
  { value: 'goals', label: 'Goals' },
  { value: 'categories', label: 'Categories' },
] as const;
type Mode = (typeof modes)[number]['value'];
export default function Finances() {
  const { workspace, today, preferences } = useWorkspace();
  const { currency } = preferences;
  const [params, setParams] = useSearchParams();
  const tab = modes.find((mode) => mode.value === params.get('tab'))?.value ?? 'overview';
  const [month, setMonth] = useState(today.slice(0, 7));
  const [editor, setEditor] = useState<FinanceEditor | null>(null);
  const [view, setView] = useState<'daily' | 'monthly'>('monthly');
  const [day, setDay] = useState(today);
  const [query, setQuery] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [type, setType] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const open = useEntry();
  const monthDate = month + '-01';
  const display = (value: number | null | undefined, decimals = true) =>
    value == null ? '—' : money(value, currency, decimals);
  const all = workspace.transactions.filter((row) => row.currency === currency);
  const transactions = all.filter((row) => row.entry_date.startsWith(month));
  const totals = financialTotals(transactions);
  const budget = workspace.monthly_budgets.find(
    (row) => row.month === monthDate && row.currency === currency,
  );
  const categories = workspace.financial_categories;
  const monthAdjust = (amount: number) =>
    setMonth(format(addMonths(parseISO(monthDate), amount), 'yyyy-MM'));
  const trend = Array.from({ length: 6 }, (_, index) => {
    const date = addMonths(parseISO(monthDate), index - 5);
    const scoped = financialTotals(
      all.filter((row) => row.entry_date.startsWith(format(date, 'yyyy-MM'))),
    );
    const plan = workspace.monthly_budgets.find(
      (item) => item.currency === currency && item.month === format(date, 'yyyy-MM-dd'),
    );
    return { label: format(date, 'MMM'), ...scoped, budget: plan?.budget_minor ?? null };
  });
  const filtered = (
    view === 'monthly'
      ? transactions.filter(
          (row) =>
            (!query ||
              (row.description + ' ' + (row.payment_method ?? ''))
                .toLowerCase()
                .includes(query.toLowerCase())) &&
            (!categoryId || row.category_id === categoryId) &&
            (!type || row.type === type) &&
            (!dateFilter || row.entry_date === dateFilter),
        )
      : all.filter((row) => row.entry_date === day)
  ).sort((a, b) => b.entry_date.localeCompare(a.entry_date));
  const limits = workspace.daily_spending_limits
    .filter((row) => row.currency === currency)
    .sort(
      (a, b) =>
        ((a.weekday - preferences.first_day + 7) % 7) - ((b.weekday - preferences.first_day + 7) % 7),
    );
  const actual = (id: string) =>
    financialTotals(transactions.filter((item) => item.category_id === id)).expense;
  const planCategories = categories.filter(
    (row) => row.type === 'expense' && (!row.archived || actual(row.id) > 0),
  );
  return (
    <div className="section-stack">
      <PageHeading
        title="Finances"
        description="Manage what comes in, what goes out, and what you’re saving for."
        action={
          <Button variant="primary" onClick={() => open({ kind: 'transaction' })}>
            <Plus size={17} />
            Add transaction
          </Button>
        }
      />
      <div className="toolbar">
        <Tabs<Mode>
          label="Finance sections"
          value={tab}
          options={modes}
          onChange={(value) => setParams({ tab: value })}
        />
        {['overview', 'transactions', 'budgets'].includes(tab) && (
          <div className="wrap month-control">
            <Button size="icon" aria-label="Previous month" onClick={() => monthAdjust(-1)}>
              <ChevronLeft size={17} />
            </Button>
            <input
              type="month"
              value={month}
              aria-label="Finance month"
              onChange={(event) => {
                if (event.target.value) setMonth(event.target.value);
              }}
            />
            <Button size="icon" aria-label="Next month" onClick={() => monthAdjust(1)}>
              <ChevronRight size={17} />
            </Button>
          </div>
        )}
      </div>
      {tab === 'overview' && (
        <>
          <div className="stat-grid">
            {[
              [
                'Available budget',
                budget?.budget_minor == null ? null : budget.budget_minor - totals.expense,
              ],
              ['Total expenses', totals.expense],
              ['Total income', totals.income],
              ['Savings recorded', totals.savings],
            ].map(([label, value]) => (
              <div className="stat-box" key={label}>
                <span>{label}</span>
                <strong>{display(value as number | null)}</strong>
              </div>
            ))}
          </div>
          <div className="split">
            <Panel title="Spending breakdown" subtitle={dateLabel(monthDate, 'MMMM yyyy')}>
              <SpendingChart data={breakdown(transactions, categories)} display={display} />
            </Panel>
            <Panel
              title="Monthly spending trend"
              subtitle="Expenses for the selected month and the five months before it"
            >
              <TrendChart
                data={trend}
                series={[{ key: 'expense', label: 'Expenses' }]}
                display={(value) => display(value, false)}
              />
            </Panel>
            <Panel title="Income vs. expenses" subtitle="Recorded transactions by month">
              <TrendChart
                data={trend}
                series={[
                  { key: 'income', label: 'Income' },
                  { key: 'expense', label: 'Expenses' },
                ]}
                bars
                display={(value) => display(value, false)}
              />
            </Panel>
            <Panel
              title="Budget vs. actual spending"
              subtitle="Monthly spending plans and recorded expenses"
            >
              <TrendChart
                data={trend}
                series={[
                  { key: 'budget', label: 'Budget' },
                  { key: 'expense', label: 'Expenses' },
                ]}
                bars
                display={(value) => display(value, false)}
              />
            </Panel>
            <Panel title="Savings trend" subtitle="Savings transactions over the last six months">
              <TrendChart
                data={trend}
                series={[{ key: 'savings', label: 'Savings' }]}
                display={(value) => display(value, false)}
              />
            </Panel>
            <Panel
              title="Monthly plan"
              action={
                <Button size="small" onClick={() => setEditor({ type: 'budget' })}>
                  Edit plan
                </Button>
              }
            >
              <dl className="detail-list">
                <div>
                  <dt>Expected monthly income</dt>
                  <dd>{display(budget?.income_minor)}</dd>
                </div>
                <div>
                  <dt>Monthly budget</dt>
                  <dd>{display(budget?.budget_minor)}</dd>
                </div>
                <div>
                  <dt>Planned savings</dt>
                  <dd>{display(budget?.savings_minor)}</dd>
                </div>
                <div>
                  <dt>Transfers recorded</dt>
                  <dd>{display(totals.transfer)}</dd>
                </div>
                <div>
                  <dt>Budget utilization</dt>
                  <dd>
                    {budget?.budget_minor
                      ? Math.round((totals.expense / budget.budget_minor) * 100) + '%'
                      : '—'}
                  </dd>
                </div>
                <div>
                  <dt>Change from previous month</dt>
                  <dd>{display(totals.expense - trend[4].expense)}</dd>
                </div>
              </dl>
            </Panel>
          </div>
        </>
      )}
      {tab === 'transactions' && (
        <Panel
          title="Transactions"
          subtitle={
            view === 'monthly'
              ? dateLabel(monthDate, 'MMMM yyyy') + ' · ' + currency
              : dateLabel(day, 'EEEE, MMMM d')
          }
        >
          <div className="section-stack">
            <Tabs
              label="Transaction period"
              value={view}
              options={[
                { value: 'daily', label: 'Daily' },
                { value: 'monthly', label: 'Monthly' },
              ]}
              onChange={(value) => {
                setView(value);
                setDateFilter('');
              }}
            />
            <div className="wrap controls">
              {view === 'daily' ? (
                <label className="field">
                  Transaction day
                  <input
                    type="date"
                    value={day}
                    onChange={(event) => {
                      if (event.target.value) setDay(event.target.value);
                    }}
                  />
                </label>
              ) : (
                <>
                  <label className="field">
                    Search
                    <input
                      type="search"
                      value={query}
                      placeholder="Search transactions"
                      onChange={(event) => setQuery(event.target.value)}
                    />
                  </label>
                  <label className="field">
                    Category
                    <select value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
                      <option value="">All categories</option>
                      {categories.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="field">
                    Type
                    <select value={type} onChange={(event) => setType(event.target.value)}>
                      <option value="">All types</option>
                      {transactionTypes.map((item) => (
                        <option key={item} value={item}>
                          {item[0].toUpperCase() + item.slice(1)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="field">
                    Exact date
                    <input
                      type="date"
                      value={dateFilter}
                      onChange={(event) => setDateFilter(event.target.value)}
                    />
                  </label>
                </>
              )}
            </div>
            {filtered.length ? (
              <div className="list">
                {filtered.map((row) => {
                  const category = categories.find((item) => item.id === row.category_id);
                  return (
                    <div key={row.id} className="list-row">
                      <IconTile
                        icon={
                          category
                            ? productIcons[category.icon]
                            : row.type === 'income'
                              ? ArrowUpRight
                              : ArrowDownLeft
                        }
                        tone={row.type === 'income' ? 'green' : 'blue'}
                      />
                      <div className="grow">
                        <strong>{row.description}</strong>
                        <small>
                          {category?.name ?? row.type[0].toUpperCase() + row.type.slice(1)} ·{' '}
                          {dateLabel(row.entry_date, 'MMM d')}
                          {row.payment_method ? ' · ' + row.payment_method : ''}
                        </small>
                      </div>
                      <strong className={row.type === 'income' ? 'positive' : ''}>
                        {row.type === 'expense' ? '−' : row.type === 'income' ? '+' : ''}
                        {display(row.amount_minor)}
                      </strong>
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={'Edit ' + row.description}
                        onClick={() => open({ kind: 'transaction', row })}
                      >
                        <Pencil size={15} />
                      </Button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <Empty title="No matching transactions" icon={WalletCards}>
                <Button
                  size="small"
                  onClick={() => open({ kind: 'transaction', date: view === 'daily' ? day : undefined })}
                >
                  Add transaction
                </Button>
              </Empty>
            )}
          </div>
        </Panel>
      )}
      {tab === 'budgets' && (
        <div className="split">
          <Panel
            title="Monthly budget"
            subtitle={dateLabel(monthDate, 'MMMM yyyy')}
            action={
              <Button size="small" onClick={() => setEditor({ type: 'budget' })}>
                Edit plan
              </Button>
            }
          >
            <dl className="detail-list">
              <div>
                <dt>Planned spending</dt>
                <dd>{display(budget?.budget_minor)}</dd>
              </div>
              <div>
                <dt>Actual spending</dt>
                <dd>{display(totals.expense)}</dd>
              </div>
              <div>
                <dt>Available budget</dt>
                <dd>
                  {display(budget?.budget_minor == null ? null : budget.budget_minor - totals.expense)}
                </dd>
              </div>
            </dl>
            {budget?.budget_minor ? (
              <Progress
                value={(totals.expense / budget.budget_minor) * 100}
                label="Monthly budget used"
              />
            ) : null}
          </Panel>
          <Panel title="Category budgets" subtitle="Set a monthly amount for any spending category.">
            {planCategories.length ? (
              <div className="list">
                {planCategories.map((category) => {
                  const limit =
                    workspace.category_budgets.find(
                      (row) =>
                        row.category_id === category.id &&
                        row.month === monthDate &&
                        row.currency === currency,
                    )?.amount_minor ??
                    (category.budget_currency === currency ? category.budget_minor : null);
                  return (
                    <div className="list-row" key={category.id}>
                      <IconTile icon={productIcons[category.icon]} />
                      <div className="grow">
                        <strong>{category.name}</strong>
                        <small>
                          {display(actual(category.id))} spent ·{' '}
                          {limit == null ? 'No budget set' : display(limit) + ' planned'}
                        </small>
                      </div>
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={'Edit ' + category.name + ' budget'}
                        onClick={() => setEditor({ type: 'category-budget', category })}
                      >
                        <Pencil size={15} />
                      </Button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <Empty title="No spending categories yet" />
            )}
          </Panel>
          <Panel
            className="span-two"
            title="Daily spending limits"
            subtitle={'Spending for ' + dateLabel(day, 'EEEE, MMMM d')}
            action={
              <Button size="small" onClick={() => setEditor({ type: 'limit' })}>
                <Plus size={15} />
                Add limit
              </Button>
            }
          >
            <label className="field day-filter">
              Review date
              <input
                type="date"
                value={day}
                onChange={(event) => {
                  if (event.target.value) setDay(event.target.value);
                }}
              />
            </label>
            {limits.length ? (
              <div className="list">
                {limits.map((row) => {
                  const applies = row.weekday === parseISO(day).getDay();
                  const spent = financialTotals(
                    all.filter(
                      (item) =>
                        item.entry_date === day &&
                        (!row.category_id || item.category_id === row.category_id),
                    ),
                  ).expense;
                  const result = spendingLimit(row.amount_minor, spent);
                  return (
                    <div className="list-row" key={row.id}>
                      <div className="grow">
                        <strong>
                          {weekdays[row.weekday]} ·{' '}
                          {categories.find((item) => item.id === row.category_id)?.name ??
                            'All categories'}
                        </strong>
                        <small>
                          Daily limit {display(row.amount_minor)}
                          {applies
                            ? ' · Spent ' + display(spent) + ' · Remaining ' + display(result.remaining)
                            : ''}
                        </small>
                        {applies && !!result.above && (
                          <small className="warning">{display(result.above)} above limit</small>
                        )}
                      </div>
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={'Edit ' + weekdays[row.weekday] + ' limit'}
                        onClick={() => setEditor({ type: 'limit', row })}
                      >
                        <Pencil size={15} />
                      </Button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <Empty title="No daily limits configured" />
            )}
          </Panel>
        </div>
      )}
      {tab === 'categories' && (
        <Panel
          title="Categories"
          subtitle="Organize transactions with your own categories."
          action={
            <Button size="small" onClick={() => setEditor({ type: 'category' })}>
              <Plus size={15} />
              Add category
            </Button>
          }
        >
          {categories.length ? (
            <div className="list">
              {categories.map((row) => (
                <div key={row.id} className="list-row">
                  <IconTile icon={productIcons[row.icon]} />
                  <div className="grow">
                    <strong>{row.name}</strong>
                    <small>
                      {row.type[0].toUpperCase() + row.type.slice(1)}
                      {row.archived ? ' · Archived' : ''}
                    </small>
                  </div>
                  <span className="swatch" style={{ background: row.color }} />
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={'Edit ' + row.name}
                    onClick={() => setEditor({ type: 'category', row })}
                  >
                    <Pencil size={15} />
                  </Button>
                </div>
              ))}
            </div>
          ) : (
            <Empty title="Create your first category" />
          )}
        </Panel>
      )}
      {tab === 'goals' && (
        <>
          <div className="wrap">
            <Button variant="primary" onClick={() => setEditor({ type: 'goal' })}>
              <Plus size={16} />
              Create goal
            </Button>
          </div>
          {workspace.financial_goals.length ? (
            <div className="split">
              {workspace.financial_goals.map((row) => {
                const progress = goalProgress(row, workspace.financial_contributions, today);
                const inCurrency = (value: number) => money(value, row.currency);
                return (
                  <Panel
                    key={row.id}
                    title={row.name}
                    subtitle={
                      row.target_date
                        ? 'Target date ' + dateLabel(row.target_date)
                        : 'Flexible target date'
                    }
                    action={
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={'Edit ' + row.name}
                        onClick={() => setEditor({ type: 'goal', row })}
                      >
                        <Pencil size={16} />
                      </Button>
                    }
                  >
                    <div className="section-stack">
                      <div className="wrap">
                        <IconTile icon={productIcons[row.icon]} tone="purple" />
                        <strong>
                          {inCurrency(progress.saved)} of {inCurrency(row.target_minor)}
                        </strong>
                        <span className="chip">{Math.round(progress.percent)}%</span>
                      </div>
                      <Progress value={progress.percent} label={row.name} tone="purple" />
                      <small>
                        {progress.remaining
                          ? inCurrency(progress.remaining) + ' remaining'
                          : 'Goal reached'}
                        {progress.monthly && progress.remaining
                          ? ' · About ' + inCurrency(progress.monthly) + ' per month'
                          : ''}
                      </small>
                      <Button size="small" onClick={() => open({ kind: 'contribution', goal: row.id })}>
                        <Plus size={15} />
                        Add contribution
                      </Button>
                      <details>
                        <summary>Contribution history</summary>
                        <div className="list">
                          {workspace.financial_contributions
                            .filter((item) => item.goal_id === row.id)
                            .sort((a, b) => b.entry_date.localeCompare(a.entry_date))
                            .map((item) => (
                              <div key={item.id} className="list-row">
                                <div className="grow">
                                  <strong>{item.note || 'Contribution'}</strong>
                                  <small>{dateLabel(item.entry_date)}</small>
                                </div>
                                <strong>{inCurrency(item.amount_minor)}</strong>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  aria-label="Edit contribution"
                                  onClick={() => open({ kind: 'contribution', row: item })}
                                >
                                  <Pencil size={15} />
                                </Button>
                              </div>
                            ))}
                        </div>
                      </details>
                    </div>
                  </Panel>
                );
              })}
            </div>
          ) : (
            <Empty title="Set a financial goal">Build a savings plan at your own pace.</Empty>
          )}
        </>
      )}
      {editor && <FinanceEditors editor={editor} month={month} close={() => setEditor(null)} />}
    </div>
  );
}
