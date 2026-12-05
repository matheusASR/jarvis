import { Check, HeartPulse, Settings2, WalletCards } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FormDialog,
  moneyField,
  optionalMoney,
  optionalNumber,
} from '../../components/shared/form-dialog';
import { IconTile, Panel, Progress } from '../../components/shared/ui';
import { Button } from '../../components/ui/button';
import { colors, defaultNotifications, defaultNutrition } from '../../services/model';
import { useWorkspace } from '../../services/workspace';
import { parsePreferences, preferenceFields } from '../settings/preference-fields';
import { useEntry } from '../entries/quick-actions';

export default function Onboarding() {
  const { workspace, save, preferences, today, notify } = useWorkspace();
  const [step, setStep] = useState(0);
  const [edit, setEdit] = useState(false);
  const navigate = useNavigate();
  const open = useEntry();
  const steps = [
    {
      title: 'Make Jarvis yours',
      description: 'Choose how your workspace displays money, time, and measurements.',
      icon: Settings2,
    },
    {
      title: 'Plan your finances',
      description: 'Add a monthly plan or set aside money for a personal goal.',
      icon: WalletCards,
    },
    {
      title: 'Care for your day',
      description: 'Choose your nutrition targets, preferred activities, and reminder settings.',
      icon: HeartPulse,
    },
  ];
  const current = steps[step];
  function finish() {
    try {
      if (!workspace.user_preferences.length) save('user_preferences', preferences);
      const profile = workspace.profiles[0];
      save(
        'profiles',
        { display_name: profile?.display_name ?? 'My workspace', onboarded: true },
        profile,
      );
      navigate('/', { replace: true });
    } catch {
      notify('Jarvis could not finish setup.');
    }
  }
  return (
    <div className="onboarding-shell">
      <Panel
        title={current.title}
        subtitle={current.description}
        action={<IconTile icon={current.icon} tone="blue" />}
      >
        <div className="section-stack">
          <Progress value={((step + 1) / steps.length) * 100} label="Setup progress" />
          {step < 2 ? (
            <Button onClick={() => setEdit(true)}>
              {step === 0 ? 'Set preferences' : 'Set monthly plan and savings goal'}
            </Button>
          ) : (
            <>
              <Button onClick={() => setEdit(true)}>Set nutrition and reminders</Button>
              <div className="wrap">
                <Button onClick={() => open({ kind: 'activity' })}>
                  Add a work block or routine activity
                </Button>
                <Button onClick={() => navigate('/health?tab=metrics')}>Health goals</Button>
              </div>
            </>
          )}
          <div className="form-footer">
            <Button variant="ghost" onClick={finish}>
              Skip setup
            </Button>
            {step > 0 && <Button onClick={() => setStep(step - 1)}>Back</Button>}
            <Button variant="primary" onClick={step < 2 ? () => setStep(step + 1) : finish}>
              {step < 2 ? (
                'Continue'
              ) : (
                <>
                  <Check size={16} />
                  Finish
                </>
              )}
            </Button>
          </div>
        </div>
      </Panel>
      {edit && step === 0 && (
        <FormDialog
          title="Workspace preferences"
          onClose={() => setEdit(false)}
          fields={[
            {
              name: 'display_name',
              label: 'Display name',
              value: workspace.profiles[0]?.display_name,
              required: true,
              wide: true,
            },
            ...preferenceFields(preferences),
          ]}
          onSave={(values) => {
            save('user_preferences', parsePreferences(values), workspace.user_preferences[0]);
            save(
              'profiles',
              {
                display_name: values.display_name ?? '',
                onboarded: workspace.profiles[0]?.onboarded ?? false,
              },
              workspace.profiles[0],
            );
            notify('Preferences saved');
          }}
        />
      )}
      {edit && step === 1 && (
        <FormDialog
          title="Plan your finances"
          onClose={() => setEdit(false)}
          fields={[
            moneyField('income', 'Expected monthly income'),
            moneyField('budget', 'Monthly budget'),
            { name: 'goal', label: 'Savings goal name' },
            moneyField('target', 'Goal amount'),
          ]}
          onSave={(values) => {
            const income_minor = optionalMoney(values, 'income');
            const budget_minor = optionalMoney(values, 'budget');
            const target = optionalMoney(values, 'target');
            const goal = values.goal?.trim();
            if ((!goal && target !== null) || (goal && !target))
              throw new Error('Enter a name and a positive amount for the goal.');
            const month = today.slice(0, 7) + '-01';
            if (income_minor !== null || budget_minor !== null) {
              const prior = workspace.monthly_budgets.find(
                (item) => item.month === month && item.currency === preferences.currency,
              );
              save(
                'monthly_budgets',
                {
                  month,
                  currency: preferences.currency,
                  income_minor,
                  budget_minor,
                  savings_minor: prior?.savings_minor ?? null,
                },
                prior,
              );
            }
            if (goal && target)
              save('financial_goals', {
                name: goal,
                currency: preferences.currency,
                target_minor: target,
                initial_minor: 0,
                target_date: null,
                icon: 'target',
                color: colors[0],
              });
            notify('Financial plan saved');
          }}
        />
      )}
      {edit && step === 2 && (
        <FormDialog
          title="Nutrition and reminders"
          onClose={() => setEdit(false)}
          fields={[
            { name: 'calories', label: 'Daily calorie goal (kcal)', type: 'number', min: 1, step: '1' },
            { name: 'protein', label: 'Daily protein goal (g)', type: 'number', min: 1, step: '.01' },
            {
              name: 'enabled',
              label: 'Allow push reminders after device setup',
              type: 'select',
              value: workspace.notification_preferences[0]?.enabled ? 'yes' : 'no',
              options: [
                { value: 'yes', label: 'Yes' },
                { value: 'no', label: 'No' },
              ],
              wide: true,
            },
          ]}
          onSave={(values) => {
            const calories = optionalNumber(values, 'calories');
            const protein = optionalNumber(values, 'protein');
            if (calories !== null || protein !== null)
              save(
                'nutrition_goals',
                { ...(workspace.nutrition_goals[0] ?? defaultNutrition), calories, protein },
                workspace.nutrition_goals[0],
              );
            save(
              'notification_preferences',
              {
                ...(workspace.notification_preferences[0] ?? defaultNotifications),
                enabled: values.enabled === 'yes',
              },
              workspace.notification_preferences[0],
            );
            notify('Health preferences saved');
          }}
        />
      )}
    </div>
  );
}
