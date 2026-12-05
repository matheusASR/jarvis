import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Activity,
  Bell,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  Cloud,
  House,
  LogOut,
  Settings2,
  WalletCards,
} from 'lucide-react';
import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../features/auth/session';
import { dateLabel, timeLabel } from '../../lib/dates';
import { upcomingReminders } from '../../services/recurrence';
import { useWorkspace } from '../../services/workspace';
import { Button } from '../ui/button';
import { Modal } from '../ui/dialog';
import { Brand } from './brand';

const links = [
  { url: '/', label: 'Home', icon: House },
  { url: '/finances', label: 'Finances', icon: WalletCards },
  { url: '/health', label: 'Health', icon: Activity },
  { url: '/routine', label: 'Routine', icon: CalendarDays },
];
const pageNames: Record<string, string> = {
  '/': 'Overview',
  '/finances': 'Finances',
  '/health': 'Health',
  '/routine': 'Routine',
  '/settings': 'Settings',
  '/onboarding': 'Welcome',
};
export function Shell() {
  const jarvis = useWorkspace();
  const auth = useAuth();
  const location = useLocation();
  const [profile, setProfile] = useState(false);
  const [notifications, setNotifications] = useState(false);
  const [signout, setSignout] = useState(false);
  const reduced = useReducedMotion();
  const name = jarvis.workspace.profiles[0]?.display_name ?? 'Your profile';
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();
  const avatar = (
    <span className="avatar" aria-hidden="true">
      {initials}
    </span>
  );
  const nav = links.map(({ url, label, icon: Icon }) => (
    <NavLink end={url === '/'} to={url} key={url} className="nav-link">
      <Icon size={19} strokeWidth={1.8} />
      {label}
    </NavLink>
  ));
  const reminders = upcomingReminders(jarvis.workspace.reminders, jarvis.today, jarvis.time).slice(0, 5);
  const canSignOut = !jarvis.localOnly;
  const exit = async () => {
    try {
      await auth.exit();
    } catch {
      jarvis.notify('Jarvis could not sign you out.');
    }
  };
  return (
    <div className="app-shell">
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <aside className="sidebar">
        <Link to="/" aria-label="Jarvis home">
          <Brand />
        </Link>
        <nav className="desktop-nav" aria-label="Main navigation">
          <p className="nav-label">Workspace</p>
          {nav}
        </nav>
        <div className="sidebar-lower">
          <div className="sidebar-status">
            <span className={'status-dot ' + (jarvis.status === 'Synced' ? 'green' : '')} />
            {jarvis.status}
          </div>
          <Link to="/settings" className="identity">
            {avatar}
            <span className="identity-text">
              <strong>{name}</strong>
              <small>{jarvis.localOnly ? 'Local workspace' : 'Personal workspace'}</small>
            </span>
            <ChevronRight size={15} color="var(--muted)" />
          </Link>
        </div>
      </aside>
      <header className="topbar">
        <div className="crumb">
          <span>Workspace</span>
          <ChevronRight size={14} />
          <strong>{pageNames[location.pathname] ?? 'Page'}</strong>
        </div>
        <Link to="/" className="mobile-brand" aria-label="Jarvis home">
          <Brand />
        </Link>
        <div className="top-actions">
          {jarvis.localOnly && (
            <Link to="/settings" className="chip local-workspace-chip">
              <span className="status-dot" />
              Local workspace
            </Link>
          )}
          <Button
            size="icon"
            variant="ghost"
            aria-label="Reminders"
            onClick={() => {
              setNotifications(true);
              setProfile(false);
            }}
          >
            <Bell size={19} />
          </Button>
          <div className="menu-wrap">
            <button
              className="wrap"
              type="button"
              aria-expanded={profile}
              aria-label="Profile menu"
              onClick={() => setProfile(!profile)}
            >
              {avatar}
              <ChevronDown size={13} color="var(--muted)" />
            </button>
            {profile && (
              <div
                className="menu-drop"
                onKeyDown={(event) => {
                  if (event.key === 'Escape') setProfile(false);
                }}
              >
                <Button asChild variant="ghost">
                  <Link to="/settings" onClick={() => setProfile(false)}>
                    <Settings2 size={16} />
                    Settings
                  </Link>
                </Button>
                {canSignOut && (
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setProfile(false);
                      if (jarvis.pending) setSignout(true);
                      else void exit();
                    }}
                  >
                    <LogOut size={16} />
                    Sign out
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="main-content">
        <div className="page-container">
          {jarvis.syncProblem && (
            <div className="notice wrap">
              <Cloud size={16} />
              {jarvis.syncProblem}
              <Link className="text-link" to="/settings">
                Sync settings
              </Link>
            </div>
          )}
          {jarvis.loading ? (
            <div className="skeleton" role="status" aria-label="Loading workspace" />
          ) : jarvis.error ? (
            <div className="notice wrap">
              {jarvis.error}
              <Button size="small" onClick={jarvis.refresh}>
                Retry
              </Button>
            </div>
          ) : (
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={location.pathname}
                initial={reduced ? false : { opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: reduced ? 0 : 0.13 }}
              >
                <Outlet />
              </motion.div>
            </AnimatePresence>
          )}
        </div>
      </main>
      <nav className="mobile-nav" aria-label="Main navigation">
        {nav}
      </nav>
      <AnimatePresence>
        {jarvis.alert && (
          <motion.div
            className="toast"
            role="status"
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
          >
            <CircleCheck size={17} />
            {jarvis.alert}
          </motion.div>
        )}
      </AnimatePresence>
      {notifications && (
        <Modal title="Reminders" onClose={() => setNotifications(false)}>
          {reminders.length ? (
            <div className="list">
              {reminders.map((row) => (
                <div className="list-row" key={row.id}>
                  <Bell size={16} />
                  <div>
                    <strong>{row.title}</strong>
                    <small>
                      {row.kind} · {dateLabel(row.nextDate)} ·{' '}
                      {timeLabel(row.entry_time, jarvis.preferences.time_format)}
                    </small>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="muted">You have no upcoming reminders.</p>
          )}
          <div className="form-footer">
            <Button asChild>
              <Link to="/settings#reminders" onClick={() => setNotifications(false)}>
                Manage reminders
              </Link>
            </Button>
          </div>
        </Modal>
      )}
      {signout && (
        <Modal
          title="Sign out?"
          description="Signing out clears pending edits from this device. Sync or export your edits from Settings to keep a copy."
          onClose={() => setSignout(false)}
        >
          <div className="form-footer">
            <Button onClick={() => setSignout(false)}>Cancel</Button>
            <Button
              variant="danger"
              onClick={() => {
                setSignout(false);
                void exit();
              }}
            >
              Sign out
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
