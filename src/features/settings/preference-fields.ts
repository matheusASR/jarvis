import { choices, dayChoices, type Field, type FormValues } from '../../components/shared/form-dialog';
import { currencies, metricTypes, type Payload } from '../../services/model';

export const zoneChoices = (current: string) => {
  const enumerate = (Intl as unknown as { supportedValuesOf?: (key: string) => string[] })
    .supportedValuesOf;
  return choices(
    [
      ...new Set([
        'UTC',
        current,
        ...(enumerate?.('timeZone') ?? ['America/New_York', 'America/Sao_Paulo', 'Europe/London']),
      ]),
    ].sort(),
  );
};
export function preferenceFields(preferences: Payload<'user_preferences'>): Field[] {
  return [
    {
      name: 'currency',
      label: 'Currency',
      value: preferences.currency,
      type: 'select',
      options: choices(currencies),
    },
    {
      name: 'time_zone',
      label: 'Time zone',
      value: preferences.time_zone,
      type: 'select',
      options: zoneChoices(preferences.time_zone),
    },
    {
      name: 'units',
      label: 'Measurements',
      value: preferences.units,
      type: 'select',
      options: [
        { value: 'imperial', label: 'US customary' },
        { value: 'metric', label: 'Metric' },
      ],
    },
    {
      name: 'time_format',
      label: 'Time format',
      value: preferences.time_format,
      type: 'select',
      options: [
        { value: '12', label: '12-hour' },
        { value: '24', label: '24-hour' },
      ],
    },
    {
      name: 'first_day',
      label: 'First day of the week',
      value: String(preferences.first_day),
      type: 'select',
      options: dayChoices,
    },
    {
      name: 'workout_days',
      label: 'Preferred workout days',
      type: 'checklist',
      wide: true,
      value: preferences.workout_days.join(','),
      options: dayChoices,
    },
    {
      name: 'metrics',
      label: 'Optional health metrics',
      type: 'checklist',
      wide: true,
      value: preferences.metrics.join(','),
      options: choices(metricTypes),
    },
  ];
}
export function parsePreferences(values: FormValues): Payload<'user_preferences'> {
  return {
    currency: values.currency as Payload<'user_preferences'>['currency'],
    time_zone: values.time_zone ?? 'UTC',
    units: values.units as Payload<'user_preferences'>['units'],
    time_format: values.time_format as Payload<'user_preferences'>['time_format'],
    first_day: Number(values.first_day),
    workout_days: (values.workout_days ?? '').split(',').filter(Boolean).map(Number),
    metrics: (values.metrics ?? '').split(',').filter(Boolean) as Payload<'user_preferences'>['metrics'],
  };
}
