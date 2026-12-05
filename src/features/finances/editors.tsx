import {
  choices,
  dayChoices,
  FormDialog,
  moneyField,
  optionalMoney,
  optionalText,
  requiredMoney,
} from '../../components/shared/form-dialog';
import { colors, currencies, type Payload, type Row } from '../../services/model';
import { useWorkspace } from '../../services/workspace';
import { iconChoices, transactionChoices } from '../entries/entry-dialog';

export type FinanceEditor =
  | { type: 'budget' }
  | { type: 'category'; row?: Row<'financial_categories'> }
  | { type: 'limit'; row?: Row<'daily_spending_limits'> }
  | { type: 'goal'; row?: Row<'financial_goals'> }
  | { type: 'category-budget'; category: Row<'financial_categories'> };
export function FinanceEditors({
  editor,
  month,
  close,
}: {
  editor: FinanceEditor;
  month: string;
  close: () => void;
}) {
  const { workspace, preferences, save, remove, notify } = useWorkspace();
  const monthDate = month + '-01';
  const currency = preferences.currency;
  if (editor.type === 'budget') {
    const row = workspace.monthly_budgets.find(
      (item) => item.month === monthDate && item.currency === currency,
    );
    return (
      <FormDialog
        title="Monthly plan"
        description={'Set amounts in ' + currency + '.'}
        onClose={close}
        fields={[
          moneyField('budget', 'Monthly budget', row?.budget_minor),
          moneyField('income', 'Expected monthly income', row?.income_minor),
          moneyField('savings', 'Planned savings', row?.savings_minor),
        ]}
        onSave={(values) => {
          save(
            'monthly_budgets',
            {
              month: monthDate,
              currency,
              budget_minor: optionalMoney(values, 'budget'),
              income_minor: optionalMoney(values, 'income'),
              savings_minor: optionalMoney(values, 'savings'),
            },
            row,
          );
          notify('Monthly plan saved');
        }}
        onDelete={
          row
            ? () => {
                remove('monthly_budgets', row);
                notify('Monthly plan removed');
              }
            : undefined
        }
      />
    );
  }
  if (editor.type === 'category') {
    const row = editor.row;
    const referenced = !!row && workspace.transactions.some((item) => item.category_id === row.id);
    return (
      <FormDialog
        title={row ? 'Edit category' : 'Add category'}
        description={
          referenced
            ? 'Archive this category to hide it from new transactions and preserve its history.'
            : undefined
        }
        onClose={close}
        fields={[
          { name: 'name', label: 'Name', value: row?.name ?? '', required: true },
          {
            name: 'type',
            label: 'Transaction type',
            type: 'select',
            options: transactionChoices,
            value: row?.type ?? 'expense',
          },
          { name: 'color', label: 'Color', type: 'color', value: row?.color ?? colors[0] },
          {
            name: 'icon',
            label: 'Icon',
            type: 'select',
            options: iconChoices,
            value: row?.icon ?? 'wallet',
          },
          moneyField('budget', 'Default monthly budget', row?.budget_minor),
          {
            name: 'budget_currency',
            label: 'Default budget currency',
            type: 'select',
            options: choices(currencies),
            value: row?.budget_currency ?? currency,
          },
          {
            name: 'archived',
            label: 'Visibility',
            type: 'select',
            value: row?.archived ? 'archived' : 'active',
            options: [
              { value: 'active', label: 'Active' },
              { value: 'archived', label: 'Archived' },
            ],
          },
        ]}
        onSave={(values) => {
          if (referenced && row?.type !== values.type)
            throw new Error('This category’s transaction type is used by existing records.');
          const budget_minor = optionalMoney(values, 'budget');
          save(
            'financial_categories',
            {
              ...values,
              budget_minor,
              budget_currency: budget_minor === null ? null : values.budget_currency,
              archived: values.archived === 'archived',
            } as Payload<'financial_categories'>,
            row,
          );
          notify('Category saved');
        }}
        onDelete={
          row && !referenced
            ? () => {
                remove('financial_categories', row);
                notify('Category removed');
              }
            : undefined
        }
      />
    );
  }
  if (editor.type === 'category-budget') {
    const { category } = editor;
    const row = workspace.category_budgets.find(
      (item) =>
        item.month === monthDate && item.currency === currency && item.category_id === category.id,
    );
    return (
      <FormDialog
        title={category.name + ' budget'}
        onClose={close}
        fields={[
          moneyField(
            'amount',
            'Planned amount',
            row?.amount_minor ?? (category.budget_currency === currency ? category.budget_minor : null),
            true,
          ),
        ]}
        onSave={(values) => {
          save(
            'category_budgets',
            {
              month: monthDate,
              currency,
              category_id: category.id,
              amount_minor: requiredMoney(values, 'amount'),
            },
            row,
          );
          notify('Category budget saved');
        }}
        onDelete={
          row
            ? () => {
                remove('category_budgets', row);
                notify('Monthly override removed');
              }
            : undefined
        }
      />
    );
  }
  if (editor.type === 'limit') {
    const row = editor.row;
    return (
      <FormDialog
        title={row ? 'Edit spending limit' : 'Add spending limit'}
        description="A zero limit means you plan to spend zero. Remove a limit when you no longer want to track it."
        onClose={close}
        fields={[
          {
            name: 'weekday',
            label: 'Weekday',
            type: 'select',
            options: dayChoices,
            value: String(row?.weekday ?? 1),
          },
          {
            name: 'category_id',
            label: 'Category',
            type: 'select',
            options: [
              { value: '', label: 'All categories' },
              ...workspace.financial_categories
                .filter(
                  (item) => item.type === 'expense' && (!item.archived || item.id === row?.category_id),
                )
                .map((item) => ({ value: item.id, label: item.name })),
            ],
            value: row?.category_id ?? '',
          },
          moneyField('amount', 'Spending limit', row?.amount_minor, true),
        ]}
        onSave={(values) => {
          const category_id = optionalText(values, 'category_id');
          const weekday = Number(values.weekday);
          if (
            workspace.daily_spending_limits.some(
              (item) =>
                item.currency === currency &&
                item.weekday === weekday &&
                item.category_id === category_id &&
                item.id !== row?.id,
            )
          )
            throw new Error('A limit already exists for this weekday and category.');
          save(
            'daily_spending_limits',
            { weekday, currency, category_id, amount_minor: requiredMoney(values, 'amount') },
            row,
          );
          notify('Spending limit saved');
        }}
        onDelete={
          row
            ? () => {
                remove('daily_spending_limits', row);
                notify('Spending limit removed');
              }
            : undefined
        }
      />
    );
  }
  const row = editor.row;
  return (
    <FormDialog
      title={row ? 'Edit goal' : 'Create goal'}
      onClose={close}
      fields={[
        { name: 'name', label: 'Goal name', value: row?.name, required: true, wide: true },
        moneyField('target', 'Target amount', row?.target_minor, true),
        moneyField('initial', 'Initial amount saved', row?.initial_minor),
        {
          name: 'currency',
          label: 'Currency',
          type: 'select',
          value: row?.currency ?? currency,
          options: row ? choices([row.currency]) : choices(currencies),
        },
        { name: 'target_date', label: 'Target date', type: 'date', value: row?.target_date ?? '' },
        {
          name: 'icon',
          label: 'Icon',
          type: 'select',
          options: iconChoices,
          value: row?.icon ?? 'target',
        },
        { name: 'color', label: 'Color', type: 'color', value: row?.color ?? colors[0] },
      ]}
      onSave={(values) => {
        const target_minor = requiredMoney(values, 'target');
        if (!target_minor) throw new Error('Enter a target amount above zero.');
        save(
          'financial_goals',
          {
            ...values,
            target_minor,
            initial_minor: optionalMoney(values, 'initial') ?? 0,
            target_date: optionalText(values, 'target_date'),
          } as Payload<'financial_goals'>,
          row,
        );
        notify('Financial goal saved');
      }}
      onDelete={
        row
          ? () => {
              remove('financial_goals', row);
              notify('Goal and its contributions removed');
            }
          : undefined
      }
    />
  );
}
