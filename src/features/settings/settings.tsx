import { Bell, Cloud, Download, Pencil, Plus, Upload } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Button } from '../../components/ui/button';
import { Modal } from '../../components/ui/dialog';
import { choices, FormDialog, optionalText } from '../../components/shared/form-dialog';
import { Empty, IconTile, PageHeading, Panel } from '../../components/shared/ui';
import { dateLabel, timeLabel } from '../../lib/dates';
import { parseBackup, planImport } from '../../services/backup';
import { download, downloadCalendar } from '../../services/calendar-export';
import {
  defaultNotifications,
  reminderKinds,
  widgetKeys,
  type Payload,
  type Row,
} from '../../services/model';
import { supabase } from '../../services/supabase';
import { useWorkspace } from '../../services/workspace';
import { useAuth } from '../auth/session';
import { recurrenceChoices } from '../entries/entry-dialog';
import { disablePush, enablePush, pushAvailable } from '../notifications/push';
import { parsePreferences, preferenceFields } from './preference-fields';

const widgetLabels = [
  'Financial overview',
  'Today’s routine',
  'Workout check-ins',
  'Daily nutrition',
  'Financial goals',
  'Reminders',
];
type Editor =
  'profile' | 'preferences' | 'notifications' | 'delete' | 'discard' | { reminder?: Row<'reminders'> };
export default function Settings() {
  const {
    workspace,
    today,
    preferences,
    localOnly,
    save,
    remove,
    notify,
    pending,
    status,
    refresh,
    discardPending,
  } = useWorkspace();
  const auth = useAuth();
  const { hash } = useLocation();
  const [editor, setEditor] = useState<Editor | null>(null);
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [importing, setImporting] = useState<File | null>(null);
  const profile = workspace.profiles[0];
  const dashboard = workspace.dashboard_preferences[0];
  const notifications = workspace.notification_preferences[0] ?? defaultNotifications;
  useEffect(() => {
    if (!hash) return;
    const handle = window.requestAnimationFrame(() =>
      document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' }),
    );
    return () => window.cancelAnimationFrame(handle);
  }, [hash]);
  const close = () => {
    setEditor(null);
    setError('');
    setConfirmation('');
  };
  function exportBackup() {
    download(
      'jarvis-backup-' + today + '.json',
      JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), records: workspace }, null, 2),
      'application/json',
    );
    notify('Backup downloaded');
  }
  async function importBackup() {
    if (!importing) return;
    setBusy(true);
    setError('');
    try {
      if (importing.size > 10_000_000) throw new Error('Choose a backup smaller than 10 MB.');
      const plan = await planImport(
        parseBackup(await importing.text()),
        workspace,
        auth.session?.user.id ?? 'local-personal',
      );
      for (const item of plan) save(item.table, item.data, undefined, item.id);
      setImporting(null);
      notify(
        plan.length ? plan.length + ' records imported' : 'This workspace already has these records',
      );
    } catch {
      setError('Jarvis couldn’t import this file. Use a complete Jarvis backup with valid records.');
    } finally {
      setBusy(false);
    }
  }
  async function deleteAccount() {
    if (!supabase || confirmation !== 'DELETE') return;
    setBusy(true);
    setError('');
    try {
      const { error: deletionError } = await supabase.rpc('delete_jarvis_account');
      if (deletionError) throw deletionError;
      try {
        await disablePush(true);
      } finally {
        await auth.exit();
      }
    } catch {
      setError('Jarvis couldn’t finish deleting your account.');
    } finally {
      setBusy(false);
    }
  }
  async function changePush(enabled: boolean) {
    try {
      if (enabled) await enablePush();
      else await disablePush();
      notify(enabled ? 'This device is registered for push' : 'Push disabled on this device');
    } catch (reason) {
      notify(reason instanceof Error ? reason.message : 'Jarvis couldn’t update this device.');
    }
  }
  return (
    <div className="section-stack settings-page">
      <PageHeading title="Settings" description="Personalize Jarvis and manage your data." />
      <div className="split">
        <Panel
          title="Profile"
          action={
            <Button size="small" onClick={() => setEditor('profile')}>
              Edit profile
            </Button>
          }
        >
          <dl className="detail-list">
            <div>
              <dt>Display name</dt>
              <dd>{profile?.display_name ?? 'My workspace'}</dd>
            </div>
            <div>
              <dt>{localOnly ? 'Workspace' : 'Email'}</dt>
              <dd>{localOnly ? 'This browser' : auth.session?.user.email}</dd>
            </div>
          </dl>
          {localOnly && (
            <p className="muted">
              Your records are saved in this browser. Export a backup to keep a copy or move your records
              to your owner account.
            </p>
          )}
        </Panel>
        <div id="preferences">
          <Panel
            title="Preferences"
            action={
              <Button size="small" onClick={() => setEditor('preferences')}>
                Edit preferences
              </Button>
            }
          >
            <dl className="detail-list">
              <div>
                <dt>Currency</dt>
                <dd>{preferences.currency}</dd>
              </div>
              <div>
                <dt>Time zone</dt>
                <dd>{preferences.time_zone}</dd>
              </div>
              <div>
                <dt>Measurements</dt>
                <dd>{preferences.units === 'metric' ? 'Metric' : 'US customary'}</dd>
              </div>
              <div>
                <dt>Time format</dt>
                <dd>{preferences.time_format}-hour</dd>
              </div>
            </dl>
          </Panel>
        </div>
        <div id="dashboard">
          <Panel title="Dashboard widgets" subtitle="Choose what appears on Home.">
            {widgetKeys.map((key, index) => (
              <label key={key} className="check-line">
                <input
                  type="checkbox"
                  checked={!dashboard?.hidden.includes(key)}
                  onChange={(event) => {
                    try {
                      const hidden = dashboard?.hidden ?? [];
                      save(
                        'dashboard_preferences',
                        {
                          hidden: event.target.checked
                            ? hidden.filter((value) => value !== key)
                            : [...hidden, key],
                        },
                        dashboard,
                      );
                      notify('Dashboard updated');
                    } catch {
                      notify('Jarvis could not save your dashboard preferences.');
                    }
                  }}
                />
                {widgetLabels[index]}
              </label>
            ))}
          </Panel>
        </div>
        <Panel
          title={localOnly ? 'Installation' : 'Sync and installation'}
          action={<IconTile icon={Cloud} tone="cyan" />}
        >
          {!localOnly && (
            <div className="wrap">
              <p className="muted">
                {status}
                {pending ? ' · ' + pending + ' pending edits' : ''}
              </p>
              <Button size="small" onClick={refresh}>
                Retry sync
              </Button>
              {pending > 0 && (
                <Button size="small" variant="ghost" onClick={() => setEditor('discard')}>
                  Discard pending edits
                </Button>
              )}
            </div>
          )}
          <details>
            <summary>Install Jarvis</summary>
            <p className="muted">
              On iPhone, open Jarvis in Safari and choose Share, then Add to Home Screen. On Android or
              desktop, use Install app from your browser when the option appears.
            </p>
          </details>
        </Panel>
        <div id="reminders" className="span-two">
          <Panel
            title="Reminders"
            subtitle="Choose what to remember and when."
            action={
              <Button size="small" onClick={() => setEditor({})}>
                <Plus size={15} />
                Add reminder
              </Button>
            }
          >
            {workspace.reminders.length ? (
              <div className="list">
                {workspace.reminders.map((row) => (
                  <div key={row.id} className="list-row">
                    <IconTile icon={Bell} tone="amber" />
                    <div className="grow">
                      <strong>{row.title}</strong>
                      <small>
                        {row.kind} · {dateLabel(row.entry_date)} ·{' '}
                        {timeLabel(row.entry_time, preferences.time_format)}
                        {row.enabled ? '' : ' · Paused'}
                      </small>
                    </div>
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={'Edit ' + row.title}
                      onClick={() => setEditor({ reminder: row })}
                    >
                      <Pencil size={15} />
                    </Button>
                  </div>
                ))}
              </div>
            ) : (
              <Empty title="No reminders scheduled" />
            )}
            <div className="wrap settings-actions">
              <Button size="small" onClick={() => setEditor('notifications')}>
                Notification preferences
              </Button>
              <Button
                size="small"
                disabled={!workspace.reminders.some((row) => row.enabled)}
                onClick={() => {
                  downloadCalendar(
                    'jarvis-reminders',
                    preferences.time_zone,
                    workspace.reminders
                      .filter((row) => row.enabled)
                      .map((row) => ({
                        uid: row.id,
                        title: row.title,
                        date: row.entry_date,
                        time: row.entry_time,
                        recurrence: row.recurrence,
                        reminder: 0,
                      })),
                  );
                  notify('Calendar file downloaded');
                }}
              >
                <Download size={15} />
                Export reminders
              </Button>
            </div>
            {!localOnly && pushAvailable() ? (
              <div className="wrap settings-actions">
                <Button size="small" onClick={() => void changePush(true)}>
                  Enable push on this device
                </Button>
                <Button size="small" onClick={() => void changePush(false)}>
                  Disable push on this device
                </Button>
              </div>
            ) : (
              <p className="muted settings-actions">
                Web Push is unavailable here. Export reminders to use your calendar app.
              </p>
            )}
          </Panel>
        </div>
        <Panel className="span-two" title="Data and privacy">
          <div className="wrap">
            <Button size="small" onClick={exportBackup}>
              <Download size={15} />
              Export my data
            </Button>
            <label className="button button-secondary button-small upload-button">
              <Upload size={15} />
              Import backup
              <input
                aria-label="Import backup"
                type="file"
                accept=".json,application/json"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) {
                    setImporting(file);
                    setError('');
                  }
                  event.target.value = '';
                }}
              />
            </label>
            {!localOnly && (
              <Button size="small" variant="danger" onClick={() => setEditor('delete')}>
                Delete account
              </Button>
            )}
          </div>
        </Panel>
      </div>
      {editor === 'profile' && (
        <FormDialog
          title="Edit profile"
          onClose={close}
          fields={[
            {
              name: 'display_name',
              label: 'Display name',
              value: profile?.display_name,
              required: true,
              wide: true,
            },
          ]}
          onSave={(values) => {
            save(
              'profiles',
              { display_name: values.display_name ?? '', onboarded: profile?.onboarded ?? true },
              profile,
            );
            notify('Profile saved');
          }}
        />
      )}
      {editor === 'preferences' && (
        <FormDialog
          title="Edit preferences"
          onClose={close}
          fields={preferenceFields(preferences)}
          onSave={(values) => {
            save('user_preferences', parsePreferences(values), workspace.user_preferences[0]);
            notify('Preferences saved');
          }}
        />
      )}
      {editor === 'notifications' && (
        <FormDialog
          title="Notification preferences"
          description={
            'Reminder schedules use ' + preferences.time_zone + '. Set both times to enable quiet hours.'
          }
          onClose={close}
          fields={[
            {
              name: 'enabled',
              label: 'Global push reminders',
              type: 'select',
              value: notifications.enabled ? 'yes' : 'no',
              options: [
                { value: 'yes', label: 'On' },
                { value: 'no', label: 'Off' },
              ],
              wide: true,
            },
            {
              name: 'quiet_start',
              label: 'Quiet hours start',
              type: 'time',
              value: notifications.quiet_start ?? '',
            },
            {
              name: 'quiet_end',
              label: 'Quiet hours end',
              type: 'time',
              value: notifications.quiet_end ?? '',
            },
            {
              name: 'kinds',
              label: 'Enabled reminder types',
              type: 'checklist',
              value: notifications.kinds.join(','),
              options: choices(reminderKinds),
              wide: true,
            },
          ]}
          onSave={(values) => {
            const quiet_start = optionalText(values, 'quiet_start');
            const quiet_end = optionalText(values, 'quiet_end');
            if (Boolean(quiet_start) !== Boolean(quiet_end))
              throw new Error('Enter both times for quiet hours.');
            save(
              'notification_preferences',
              {
                enabled: values.enabled === 'yes',
                quiet_start,
                quiet_end,
                kinds: (values.kinds ?? '')
                  .split(',')
                  .filter(Boolean) as Payload<'notification_preferences'>['kinds'],
              },
              workspace.notification_preferences[0],
            );
            notify('Notification preferences saved');
          }}
        />
      )}
      {typeof editor === 'object' &&
        editor !== null &&
        (() => {
          const row = editor.reminder;
          return (
            <FormDialog
              title={row ? 'Edit reminder' : 'Add reminder'}
              onClose={close}
              fields={[
                { name: 'title', label: 'Title', value: row?.title, required: true, wide: true },
                {
                  name: 'kind',
                  label: 'Reminder type',
                  type: 'select',
                  value: row?.kind ?? 'Personal',
                  options: choices(reminderKinds),
                },
                {
                  name: 'recurrence',
                  label: 'Repeat',
                  type: 'select',
                  value: row?.recurrence ?? 'none',
                  options: recurrenceChoices,
                },
                {
                  name: 'entry_date',
                  label: 'Start date',
                  type: 'date',
                  value: row?.entry_date ?? today,
                  required: true,
                },
                {
                  name: 'entry_time',
                  label: 'Time',
                  type: 'time',
                  value: row?.entry_time ?? '09:00',
                  required: true,
                },
                {
                  name: 'enabled',
                  label: 'Status',
                  type: 'select',
                  value: row?.enabled === false ? 'no' : 'yes',
                  options: [
                    { value: 'no', label: 'Paused' },
                    { value: 'yes', label: 'Enabled' },
                  ],
                },
              ]}
              onSave={(values) => {
                save(
                  'reminders',
                  { ...values, enabled: values.enabled === 'yes' } as Payload<'reminders'>,
                  row,
                );
                notify('Reminder saved');
              }}
              onDelete={row ? () => remove('reminders', row) : undefined}
            />
          );
        })()}
      {editor === 'delete' && (
        <Modal
          title="Delete your account?"
          description="This permanently removes your account and records. You can export a copy first."
          onClose={close}
        >
          <label className="field">
            Type DELETE to confirm
            <input value={confirmation} onChange={(event) => setConfirmation(event.target.value)} />
          </label>
          {error && (
            <p className="error-note" role="alert">
              {error}
            </p>
          )}
          <div className="form-footer">
            <Button onClick={close}>Cancel</Button>
            <Button
              variant="danger"
              disabled={busy || confirmation !== 'DELETE'}
              onClick={() => void deleteAccount()}
            >
              Delete account
            </Button>
          </div>
        </Modal>
      )}
      {editor === 'discard' && (
        <Modal
          title="Discard pending edits?"
          description="This removes unsynced edits from this device. Your server records will reload."
          onClose={close}
        >
          <div className="form-footer">
            <Button onClick={close}>Cancel</Button>
            <Button
              variant="danger"
              onClick={() => {
                discardPending();
                close();
              }}
            >
              Discard edits
            </Button>
          </div>
        </Modal>
      )}
      {importing && (
        <Modal
          title="Import Jarvis backup?"
          description="Missing records will be added. Existing records keep their current values."
          onClose={() => setImporting(null)}
        >
          <p className="muted">{importing.name}</p>
          {error && (
            <p className="error-note" role="alert">
              {error}
            </p>
          )}
          <div className="form-footer">
            <Button onClick={() => setImporting(null)} disabled={busy}>
              Cancel
            </Button>
            <Button variant="primary" onClick={() => void importBackup()} disabled={busy}>
              Import records
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
