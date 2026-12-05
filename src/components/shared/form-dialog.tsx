import { useState, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { Modal } from '../ui/dialog';
import { Button } from '../ui/button';
import { toMinor } from '../../lib/finance';

export type Choice = { value: string; label: string };
export type Field = {
  name: string;
  label: string;
  value?: string;
  type?: 'text' | 'number' | 'date' | 'month' | 'time' | 'select' | 'textarea' | 'color' | 'checklist';
  options?: Choice[];
  wide?: boolean;
  required?: boolean;
  min?: number | string;
  max?: number | string;
  step?: string;
  hint?: string;
};
export type FormValues = Record<string, string | undefined>;
const text = (values: FormValues, key: string) => (values[key] ?? '').trim();
export const optionalText = (values: FormValues, key: string) => text(values, key) || null;
export const optionalMoney = (values: FormValues, key: string) => {
  const value = text(values, key);
  return value ? toMinor(value) : null;
};
export const requiredMoney = (values: FormValues, key: string) => toMinor(text(values, key));
export const optionalNumber = (values: FormValues, key: string) => {
  const value = text(values, key);
  return value ? Number(value) : null;
};
export const displayAmount = (value: number | null | undefined) =>
  value == null ? '' : (value / 100).toFixed(2);
export const choices = (strings: readonly string[]) => strings.map((value) => ({ value, label: value }));
export const dayChoices = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
].map((label, index) => ({ label, value: String(index) }));
export const moneyField = (
  name: string,
  label: string,
  value?: number | null,
  required = false,
): Field => ({
  name,
  label,
  value: displayAmount(value),
  required,
  type: 'number',
  min: 0,
  max: 1_000_000_000,
  step: '.01',
});

export function FormDialog({
  title,
  description,
  fields,
  onSave,
  onDelete,
  onClose,
  children,
}: {
  title: string;
  description?: string;
  fields: Field[];
  onSave: (values: FormValues) => void | Promise<void>;
  onDelete?: () => void;
  onClose: () => void;
  children?: ReactNode;
}) {
  const form = useForm<FormValues>({
    defaultValues: Object.fromEntries(fields.map((field) => [field.name, field.value ?? ''])),
  });
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { isSubmitting },
  } = form;
  const submit = handleSubmit(async (values) => {
    setError('');
    try {
      await onSave(values);
      onClose();
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : '';
      setError(
        message.startsWith('[')
          ? 'Check the values you entered and try again.'
          : message || 'Jarvis could not save this record.',
      );
    }
  });
  return (
    <Modal title={title} description={description} onClose={onClose}>
      <form onSubmit={submit}>
        <div className="field-grid">
          {fields.map((field) => {
            const attrs = { ...register(field.name), required: field.required };
            if (field.type === 'checklist') {
              const checked = (watch(field.name) ?? '').split(',').filter(Boolean);
              return (
                <fieldset key={field.name} className={'field ' + (field.wide ? 'span-two' : '')}>
                  <legend>{field.label}</legend>
                  <div className="wrap">
                    {field.options?.map((option) => (
                      <label key={option.value} className="check-line">
                        <input
                          type="checkbox"
                          checked={checked.includes(option.value)}
                          onChange={(event) =>
                            setValue(
                              field.name,
                              (event.target.checked
                                ? [...checked, option.value]
                                : checked.filter((value) => value !== option.value)
                              ).join(','),
                            )
                          }
                        />
                        {option.label}
                      </label>
                    ))}
                  </div>
                </fieldset>
              );
            }
            return (
              <label key={field.name} className={'field ' + (field.wide ? 'span-two' : '')}>
                {field.label}
                {field.type === 'select' ? (
                  <select {...attrs}>
                    {field.options?.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                ) : field.type === 'textarea' ? (
                  <textarea {...attrs} maxLength={1000} />
                ) : (
                  <input
                    {...attrs}
                    type={field.type ?? 'text'}
                    min={field.min}
                    max={field.max}
                    step={field.step}
                    maxLength={field.type === 'text' || !field.type ? 100 : undefined}
                  />
                )}
                {field.hint && <small>{field.hint}</small>}
              </label>
            );
          })}
        </div>
        {children}
        {error && (
          <p role="alert" className="error-note">
            {error}
          </p>
        )}
        {confirm && <p className="notice">Remove this record from your workspace?</p>}
        <div className="form-footer">
          {onDelete && (
            <Button
              className="delete"
              variant={confirm ? 'danger' : 'ghost'}
              onClick={() => {
                if (!confirm) {
                  setConfirm(true);
                  return;
                }
                try {
                  onDelete();
                  onClose();
                } catch {
                  setError('This record could not be removed.');
                }
              }}
            >
              {confirm ? 'Confirm removal' : 'Delete'}
            </Button>
          )}
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={isSubmitting} variant="primary">
            Save
          </Button>
        </div>
      </form>
    </Modal>
  );
}
