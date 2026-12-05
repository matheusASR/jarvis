import { ArrowDownLeft, CirclePlus, Dumbbell, HandCoins, TrendingUp, Utensils } from 'lucide-react';
import { createContext, useContext, useState, type ReactNode } from 'react';
import { IconTile } from '../../components/shared/ui';
import { EntryDialog, type Entry } from './entry-dialog';

export const quickActions = [
  { key: 'expense', label: 'Add Expense', icon: ArrowDownLeft, tone: 'blue' },
  { key: 'income', label: 'Add Income', icon: TrendingUp, tone: 'green' },
  { key: 'meal', label: 'Log Meal', icon: Utensils, tone: 'amber' },
  { key: 'workout', label: 'Workout Check-in', icon: Dumbbell, tone: 'cyan' },
  { key: 'activity', label: 'Add Activity', icon: CirclePlus, tone: 'purple' },
  { key: 'contribution', label: 'Add Contribution', icon: HandCoins, tone: 'rose' },
] as const;
const Entries = createContext<(entry: Entry) => void>(() => {});
export const useEntry = () => useContext(Entries);
export function EntriesProvider({ children }: { children: ReactNode }) {
  const [entry, setEntry] = useState<Entry | null>(null);
  return (
    <Entries.Provider value={setEntry}>
      {children}
      {entry && <EntryDialog entry={entry} close={() => setEntry(null)} />}
    </Entries.Provider>
  );
}
export function QuickActions() {
  const open = useEntry();
  return (
    <section>
      <div className="quick-heading">
        <h2>Quick actions</h2>
      </div>
      <div className="quick-grid">
        {quickActions.map((action) => (
          <button
            type="button"
            className="quick-card"
            key={action.key}
            onClick={() => open({ kind: action.key })}
          >
            <IconTile icon={action.icon} tone={action.tone} />
            <span>{action.label}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
