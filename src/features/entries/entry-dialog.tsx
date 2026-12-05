import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/ui/button';
import { Modal } from '../../components/ui/dialog';
import {
  choices,
  dayChoices,
  FormDialog,
  moneyField,
  optionalNumber,
  optionalText,
  requiredMoney,
  type Choice,
  type Field,
  type FormValues,
} from '../../components/shared/form-dialog';
import { dateLabel } from '../../lib/dates';
import {
  colors,
  currencies,
  defaultNutrition,
  icons,
  recurrences,
  transactionTypes,
  type Payload,
  type Row,
} from '../../services/model';
import { useWorkspace } from '../../services/workspace';

export type Entry =
  | { kind: 'expense' | 'income' | 'transaction'; row?: Row<'transactions'>; date?: string }
  | { kind: 'meal'; row?: Row<'meals'>; date?: string }
  | { kind: 'workout'; date?: string }
  | { kind: 'activity'; row?: Row<'routine_activities'>; date?: string }
  | { kind: 'contribution'; row?: Row<'financial_contributions'>; goal?: string };

const none: Choice = { value: '', label: 'None' };
const toTitle = (value: string) => value[0].toUpperCase() + value.slice(1);
export const iconChoices = icons.map((value) => ({ value, label: toTitle(value) }));
export const recurrenceChoices = recurrences.map((value) => ({ value, label: toTitle(value) }));
export const transactionChoices = transactionTypes.map((value) => ({ value, label: toTitle(value) }));
const entryDate = (value: string): Field => ({
  name: 'entry_date',
  label: 'Date',
  type: 'date',
  value,
  required: true,
});

export function EntryDialog({ entry, close }: { entry: Entry; close: () => void }) {
  const jarvis = useWorkspace();
  const { workspace, today, preferences, save, remove, notify } = jarvis;
  const [failure, setFailure] = useState('');
  if (entry.kind === 'workout') {
    const date = entry.date ?? today;
    const existing = workspace.workout_checkins.find((row) => row.entry_date === date);
    return (
      <Modal
        title={existing ? 'Workout logged' : 'Workout check-in'}
        description={dateLabel(date, 'EEEE, MMMM d, yyyy')}
        onClose={close}
      >
        <p>
          {existing
            ? 'This date already has a check-in. You can remove it if you logged it by mistake.'
            : date <= today
              ? 'Would you like to log a workout for this day?'
              : 'You can log a workout for today or an earlier date.'}
        </p>
        {failure && (
          <p className="error-note" role="alert">
            {failure}
          </p>
        )}
        <div className="form-footer">
          <Button onClick={close}>Cancel</Button>
          <Button
            variant={existing ? 'danger' : 'primary'}
            disabled={date > today}
            onClick={() => {
              try {
                if (existing) remove('workout_checkins', existing);
                else {
                  if (date > today || workspace.workout_checkins.some((row) => row.entry_date === date))
                    return;
                  if (!jarvis.localOnly && !workspace.user_preferences.length)
                    save('user_preferences', preferences);
                  save('workout_checkins', { entry_date: date });
                }
                notify(existing ? 'Workout removed' : 'Workout logged');
                close();
              } catch {
                setFailure('Jarvis could not update this check-in.');
              }
            }}
          >
            {existing ? 'Remove check-in' : 'Log workout'}
          </Button>
        </div>
      </Modal>
    );
  }

  if (entry.kind === 'expense' || entry.kind === 'income' || entry.kind === 'transaction') {
    const row = entry.row;
    const type = row?.type ?? (entry.kind === 'income' ? 'income' : 'expense');
    const title = row
      ? 'Edit transaction'
      : entry.kind === 'expense'
        ? 'Add expense'
        : entry.kind === 'income'
          ? 'Add income'
          : 'Add transaction';
    return (
      <FormDialog
        title={title}
        onClose={close}
        fields={[
          {
            name: 'description',
            label: 'Description',
            value: row?.description,
            required: true,
            wide: true,
          },
          moneyField('amount', 'Amount', row?.amount_minor, true),
          {
            name: 'currency',
            label: 'Currency',
            type: 'select',
            options: choices(currencies),
            value: row?.currency ?? preferences.currency,
          },
          {
            name: 'type',
            label: 'Transaction type',
            type: 'select',
            options: transactionChoices,
            value: type,
          },
          {
            name: 'category_id',
            label: 'Category',
            type: 'select',
            options: [
              none,
              ...workspace.financial_categories
                .filter((category) => !category.archived || category.id === row?.category_id)
                .map((category) => ({
                  value: category.id,
                  label: category.name + ' · ' + toTitle(category.type),
                })),
            ],
            value: row?.category_id ?? '',
          },
          entryDate(row?.entry_date ?? entry.date ?? today),
          { name: 'payment_method', label: 'Payment method', value: row?.payment_method ?? '' },
          {
            name: 'recurrence',
            label: 'Recurrence',
            type: 'select',
            options: recurrenceChoices,
            value: row?.recurrence ?? 'none',
          },
        ]}
        onSave={(values) => {
          const category = workspace.financial_categories.find((item) => item.id === values.category_id);
          if (category && category.type !== values.type)
            throw new Error('Choose a category for this transaction type.');
          const amount = requiredMoney(values, 'amount');
          if (!amount) throw new Error('Enter an amount above zero.');
          save(
            'transactions',
            {
              ...values,
              amount_minor: amount,
              category_id: optionalText(values, 'category_id'),
              payment_method: optionalText(values, 'payment_method'),
            } as Payload<'transactions'>,
            row,
          );
          notify('Transaction saved');
        }}
        onDelete={
          row
            ? () => {
                remove('transactions', row);
                notify('Transaction removed');
              }
            : undefined
        }
      />
    );
  }

  if (entry.kind === 'meal') {
    const row = entry.row;
    const goals = workspace.nutrition_goals[0] ?? defaultNutrition;
    const nutrientField = (
      name: 'calories' | 'protein' | 'carbohydrates' | 'fat' | 'fiber',
      label: string,
      required: boolean,
    ): Field => ({
      name,
      label,
      value: row?.[name]?.toString() ?? '',
      type: 'number',
      min: 0,
      max: 1000000,
      step: '0.01',
      required,
    });
    return (
      <FormDialog
        title={row ? 'Edit meal' : 'Log meal'}
        onClose={close}
        fields={[
          { name: 'name', label: 'Meal name', value: row?.name, required: true, wide: true },
          nutrientField('calories', 'Calories (kcal)', true),
          nutrientField('protein', 'Protein (g)', true),
          ...(['carbohydrates', 'fat', 'fiber'] as const)
            .filter((name) => goals[('track_' + name) as 'track_fiber'])
            .map((name) => nutrientField(name, toTitle(name) + ' (g)', false)),
          entryDate(row?.entry_date ?? entry.date ?? today),
          { name: 'entry_time', label: 'Time', type: 'time', value: row?.entry_time ?? '' },
        ]}
        onSave={(values) => {
          save(
            'meals',
            {
              name: values.name ?? '',
              entry_date: values.entry_date ?? today,
              entry_time: optionalText(values, 'entry_time'),
              calories: Number(values.calories),
              protein: Number(values.protein),
              carbohydrates: goals.track_carbohydrates
                ? optionalNumber(values, 'carbohydrates')
                : (row?.carbohydrates ?? null),
              fat: goals.track_fat ? optionalNumber(values, 'fat') : (row?.fat ?? null),
              fiber: goals.track_fiber ? optionalNumber(values, 'fiber') : (row?.fiber ?? null),
            },
            row,
          );
          notify('Meal saved');
        }}
        onDelete={
          row
            ? () => {
                remove('meals', row);
                notify('Meal removed');
              }
            : undefined
        }
      />
    );
  }

  if (entry.kind === 'activity') {
    const row = entry.row;
    const dayIndex = new Date((entry.date ?? today) + 'T12:00:00').getDay();
    return (
      <FormDialog
        title={row ? 'Edit activity' : 'Add activity'}
        onClose={close}
        fields={[
          { name: 'title', label: 'Title', value: row?.title, required: true, wide: true },
          {
            name: 'description',
            label: 'Description',
            type: 'textarea',
            value: row?.description ?? '',
            wide: true,
          },
          {
            name: 'start_time',
            label: 'Start time',
            type: 'time',
            value: row?.start_time ?? '09:00',
            required: true,
          },
          {
            name: 'end_time',
            label: 'End time',
            hint: 'An earlier time ends the next day.',
            type: 'time',
            value: row?.end_time ?? '10:00',
            required: true,
          },
          {
            name: 'recurrence',
            label: 'Recurrence',
            type: 'select',
            value: row?.recurrence ?? 'weekly',
            options: [
              { value: 'weekly', label: 'Weekly' },
              { value: 'once', label: 'One time' },
            ],
          },
          { ...entryDate(row?.entry_date ?? entry.date ?? today), label: 'Date for one-time activity' },
          {
            name: 'weekdays',
            label: 'Days for weekly activity',
            type: 'checklist',
            options: dayChoices,
            value: (row?.weekdays ?? [dayIndex]).join(','),
            wide: true,
          },
          { name: 'category', label: 'Category', value: row?.category ?? 'Personal', required: true },
          {
            name: 'template_id',
            label: 'Template',
            type: 'select',
            options: [
              none,
              ...workspace.routine_templates.map((item) => ({ value: item.id, label: item.name })),
            ],
            value: row?.template_id ?? '',
          },
          { name: 'color', label: 'Color', type: 'color', value: row?.color ?? colors[0] },
          {
            name: 'icon',
            label: 'Icon',
            type: 'select',
            value: row?.icon ?? 'clock',
            options: iconChoices,
          },
          {
            name: 'reminder_minutes',
            label: 'Reminder (minutes before)',
            type: 'number',
            min: 0,
            max: 120,
            value: row?.reminder_minutes?.toString(),
            hint: 'Leave blank to turn off.',
          },
          {
            name: 'position',
            label: 'Order among matching start times',
            type: 'number',
            min: 0,
            max: 10000,
            value: String(row?.position ?? 0),
            required: true,
          },
          {
            name: 'alternatives',
            label: 'Alternative activities',
            value: row?.alternatives.join(', '),
            hint: 'Separate choices with commas.',
            wide: true,
          },
        ]}
        onSave={(values) => {
          if (values.end_time === values.start_time)
            throw new Error('Choose different start and end times.');
          const weekdays = (values.weekdays ?? '').split(',').filter(Boolean).map(Number);
          if (values.recurrence === 'weekly' && !weekdays.length)
            throw new Error('Choose at least one day of the week.');
          save(
            'routine_activities',
            {
              ...values,
              weekdays,
              entry_date: values.recurrence === 'once' ? values.entry_date : null,
              position: Number(values.position),
              description: optionalText(values, 'description'),
              template_id: optionalText(values, 'template_id'),
              reminder_minutes: optionalNumber(values, 'reminder_minutes'),
              alternatives: (values.alternatives ?? '')
                .split(',')
                .map((value) => value.trim())
                .filter(Boolean),
            } as Payload<'routine_activities'>,
            row,
          );
          notify('Activity saved');
        }}
        onDelete={
          row
            ? () => {
                remove('routine_activities', row);
                notify('Activity removed');
              }
            : undefined
        }
      />
    );
  }

  if (entry.kind !== 'contribution') return null;
  const row = entry.row;
  const goals = workspace.financial_goals;
  if (!goals.length)
    return (
      <Modal
        title="Add contribution"
        description="Create a financial goal to track contributions."
        onClose={close}
      >
        <Button asChild variant="primary">
          <Link to="/finances?tab=goals" onClick={close}>
            Open financial goals
          </Link>
        </Button>
      </Modal>
    );
  return (
    <FormDialog
      title={row ? 'Edit contribution' : 'Add contribution'}
      onClose={close}
      fields={[
        {
          name: 'goal_id',
          label: 'Goal',
          type: 'select',
          value: row?.goal_id ?? entry.goal ?? goals[0].id,
          options: goals.map((goal) => ({
            value: goal.id,
            label: goal.name + ' (' + goal.currency + ')',
          })),
          wide: true,
        },
        moneyField('amount', 'Amount', row?.amount_minor, true),
        entryDate(row?.entry_date ?? today),
        { name: 'note', label: 'Note', type: 'textarea', wide: true, value: row?.note ?? '' },
      ]}
      onSave={(values: FormValues) => {
        const amount = requiredMoney(values, 'amount');
        if (!amount) throw new Error('Enter an amount above zero.');
        save(
          'financial_contributions',
          {
            goal_id: values.goal_id ?? '',
            amount_minor: amount,
            entry_date: values.entry_date ?? today,
            note: optionalText(values, 'note'),
          },
          row,
        );
        notify('Contribution saved');
      }}
      onDelete={
        row
          ? () => {
              remove('financial_contributions', row);
              notify('Contribution removed');
            }
          : undefined
      }
    />
  );
}
