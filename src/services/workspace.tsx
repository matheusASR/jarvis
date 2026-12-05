import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { clock } from '../lib/dates';
import {
  defaultPreferences,
  emptyWorkspace,
  tables,
  validateRow,
  type Entity,
  type Payload,
  type Row,
  type Workspace,
} from './model';
import {
  applyOperations,
  flushOperations,
  makeOperation,
  type Delivery,
  type Operation,
} from './operations';
import { supabase } from './supabase';
import { materializeLocalTransactions } from './recurrence';

const queuePrefix = 'jarvis.queue.v1.';
const personalWorkspaceKey = 'jarvis.personal.v1';
const noRows = emptyWorkspace();
function readStorage<T>(key: string, fallback: T): T {
  try {
    const item = localStorage.getItem(key);
    return item ? (JSON.parse(item) as T) : fallback;
  } catch {
    return fallback;
  }
}
function queueKeys(prefix: string) {
  return Object.keys(localStorage).filter((key) => key.startsWith(prefix + '.'));
}
function readQueue(prefix: string) {
  return queueKeys(prefix)
    .flatMap((key) => {
      const item = readStorage<Operation | null>(key, null);
      return item ? [item] : [];
    })
    .sort((a, b) => a.queuedAt - b.queuedAt || a.key.localeCompare(b.key));
}
export function clearAccountQueue(owner: string) {
  for (const key of queueKeys(queuePrefix + owner)) localStorage.removeItem(key);
}
function readPersonalWorkspace() {
  return readStorage(personalWorkspaceKey, { workspace: emptyWorkspace(), receipts: [] as string[] });
}
type Context = {
  workspace: Workspace;
  localOnly: boolean;
  today: string;
  time: string;
  hour: number;
  loading: boolean;
  error: string | null;
  preferences: Payload<'user_preferences'>;
  status: string;
  pending: number;
  syncProblem: string;
  refresh: () => void;
  discardPending: () => void;
  save: <K extends Entity>(table: K, payload: Payload<K>, existing?: Row<K>, newId?: string) => Row<K>;
  remove: <K extends Entity>(table: K, existing: Row<K>) => void;
  notify: (message: string) => void;
  alert: string;
};
const WorkspaceContext = createContext<Context | null>(null);
export function useWorkspace() {
  const context = useContext(WorkspaceContext);
  if (!context) throw new Error('Open a Jarvis workspace first.');
  return context;
}
async function fetchWorkspace(owner: string): Promise<Workspace> {
  if (!supabase) return noRows;
  const client = supabase;
  const recurring = await client.rpc('record_jarvis_recurrences');
  if (recurring.error?.code === '42501')
    throw new Error('This workspace is reserved for its configured owner account.');
  if (recurring.error) throw new Error('Your workspace could not be updated.');
  const entries = await Promise.all(
    tables.map(async (table) => {
      const rows: unknown[] = [];
      const pageSize = 500;
      for (let offset = 0; ; offset += pageSize) {
        const response = await client
          .from(table)
          .select('*')
          .eq('user_id', owner)
          .order('id')
          .range(offset, offset + pageSize - 1);
        if (response.error) throw new Error('Your workspace could not be loaded.');
        rows.push(...response.data);
        if (response.data.length < pageSize) break;
      }
      return [table, rows.map((row) => validateRow(table, row))];
    }),
  );
  return Object.fromEntries(entries) as Workspace;
}
export function WorkspaceProvider({
  owner,
  localOnly,
  children,
}: {
  owner: string;
  localOnly: boolean;
  children: ReactNode;
}) {
  const queryClient = useQueryClient();
  const queryKey = useMemo(() => ['workspace', owner], [owner]);
  const [localData] = useState(() => (localOnly ? readPersonalWorkspace() : null));
  const [local, setLocal] = useState<Workspace>(() => localData?.workspace ?? noRows);
  const localReceipts = useRef(new Set(localData?.receipts ?? []));
  const queueKey = queuePrefix + owner;
  const [pending, setPending] = useState<Operation[]>(() => (localOnly ? [] : readQueue(queueKey)));
  const pendingRef = useRef(pending);
  const localRef = useRef(local);
  const busy = useRef(false);
  const active = useRef(true);
  const [online, setOnline] = useState(navigator.onLine);
  const [syncProblem, setSyncProblem] = useState('');
  const [alert, notify] = useState('');
  const [tick, setTick] = useState(() => new Date());

  const query = useQuery({
    queryKey,
    queryFn: () => fetchWorkspace(owner),
    enabled: !localOnly,
    staleTime: 20000,
    refetchInterval: 60000,
    retry: 1,
  });
  const workspace = useMemo(
    () => (localOnly ? local : applyOperations(query.data ?? noRows, pending)),
    [localOnly, local, query.data, pending],
  );
  const preferences = workspace.user_preferences[0] ?? defaultPreferences;
  const now = clock(preferences.time_zone, tick);

  const updateQueue = useCallback(() => {
    const operations = readQueue(queueKey);
    pendingRef.current = operations;
    setPending(operations);
  }, [queueKey]);
  const sync = useCallback(async () => {
    if (localOnly || !supabase || busy.current || !navigator.onLine || !active.current) return;
    busy.current = true;
    setSyncProblem('');
    let outcome: Delivery = 'retry';
    try {
      const client = supabase;
      outcome = await flushOperations(
        () => (active.current ? pendingRef.current : []),
        async (operation) => {
          const { data: sessionData } = await client.auth.getSession();
          if (!active.current || sessionData.session?.user.id !== owner) return 'retry';
          const { data, error } = await client.rpc('apply_jarvis_operation', {
            operation_key: operation.key,
            entity_name: operation.table,
            record_id: operation.id,
            expected_revision: operation.expected,
            payload: operation.row,
          });
          if (error)
            return error.code &&
              !['57014', 'PGRST000', 'PGRST001', 'PGRST002', 'PGRST003'].includes(error.code)
              ? 'rejected'
              : 'retry';
          if (data !== 'applied') return data === 'conflict' ? 'conflict' : 'rejected';
          queryClient.setQueryData<Workspace>(queryKey, (prior) =>
            applyOperations(prior ?? noRows, [operation]),
          );
          return 'applied';
        },
        (key) => {
          if (active.current) {
            localStorage.removeItem(queueKey + '.' + key);
            updateQueue();
          }
        },
      );
    } catch {
      outcome = 'retry';
    } finally {
      busy.current = false;
    }
    if (!active.current) return;
    if (outcome === 'conflict')
      setSyncProblem(
        'A record changed on another device. Export your local copy before discarding pending edits.',
      );
    if (outcome === 'rejected')
      setSyncProblem(
        'A pending edit could not be accepted. Export your local copy before discarding pending edits.',
      );
    if (outcome === 'retry' && navigator.onLine)
      setSyncProblem('Sync is temporarily unavailable. Your changes are saved on this device.');
    await queryClient.invalidateQueries({ queryKey });
  }, [localOnly, owner, queryClient, queryKey, queueKey, updateQueue]);

  useEffect(() => {
    active.current = true;
    const refreshNetwork = () => {
      setOnline(navigator.onLine);
      if (navigator.onLine && pendingRef.current.length) void sync();
    };
    const refreshQueue = (event: StorageEvent) => {
      if (!localOnly && (!event.key || event.key.startsWith(queueKey + '.'))) updateQueue();
    };
    const interval = window.setInterval(() => setTick(new Date()), 30000);
    window.addEventListener('storage', refreshQueue);
    window.addEventListener('online', refreshNetwork);
    window.addEventListener('offline', refreshNetwork);
    window.addEventListener('focus', refreshNetwork);
    if (pendingRef.current.length) void sync();
    return () => {
      active.current = false;
      clearInterval(interval);
      window.removeEventListener('storage', refreshQueue);
      window.removeEventListener('online', refreshNetwork);
      window.removeEventListener('offline', refreshNetwork);
      window.removeEventListener('focus', refreshNetwork);
    };
  }, [localOnly, queueKey, sync, updateQueue]);
  useEffect(() => {
    if (!localOnly) return;
    function persist(workspace: Workspace) {
      const receipts = new Set(localReceipts.current);
      const next = materializeLocalTransactions(workspace, now.date, receipts);
      try {
        localStorage.setItem(
          personalWorkspaceKey,
          JSON.stringify({ workspace: next, receipts: [...receipts] }),
        );
      } catch {
        /* Report storage errors on user writes. */
        return;
      }
      localReceipts.current = receipts;
      localRef.current = next;
      setLocal(next);
    }
    persist(localRef.current);
    if (
      localRef.current.profiles.length ||
      !['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)
    )
      return;

    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch('/__jarvis/local-profile', {
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!response.ok || !response.headers.get('Content-Type')?.startsWith('application/json'))
          return;
        const { displayName } = (await response.json()) as { displayName?: unknown };
        const workspace = localRef.current;
        if (controller.signal.aborted || workspace.profiles.length || typeof displayName !== 'string')
          return;
        const profile = validateRow('profiles', {
          id: crypto.randomUUID(),
          revision: 0,
          display_name: displayName,
          onboarded: true,
        });
        persist({ ...workspace, profiles: [profile] });
      } catch {
        /* The local display name is optional when the server is unavailable. */
      }
    })();
    return () => controller.abort();
  }, [localOnly, now.date]);
  useEffect(() => {
    if (localOnly || !supabase) return;
    const client = supabase;
    const channel = client
      .channel('workspace:' + owner)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'workspace_versions',
          filter: 'user_id=eq.' + owner,
        },
        () => {
          if (!busy.current) void queryClient.invalidateQueries({ queryKey });
        },
      )
      .subscribe();
    return () => {
      void client.removeChannel(channel);
    };
  }, [localOnly, owner, queryClient, queryKey]);
  useEffect(() => {
    if (!alert) return;
    const timer = window.setTimeout(() => notify(''), 4000);
    return () => clearTimeout(timer);
  }, [alert]);

  function commit(operation: Operation) {
    if (localOnly) {
      const receipts = new Set(localReceipts.current);
      const next = materializeLocalTransactions(
        applyOperations(localRef.current, [operation]),
        now.date,
        receipts,
      );
      localStorage.setItem(
        personalWorkspaceKey,
        JSON.stringify({ workspace: next, receipts: [...receipts] }),
      );
      localReceipts.current = receipts;
      localRef.current = next;
      setLocal(next);
    } else {
      localStorage.setItem(queueKey + '.' + operation.key, JSON.stringify(operation));
      updateQueue();
      if (navigator.onLine && !syncProblem) void sync();
    }
  }
  function save<K extends Entity>(
    table: K,
    payload: Payload<K>,
    existing?: Row<K>,
    newId?: string,
  ): Row<K> {
    const row = validateRow(table, {
      ...payload,
      id: existing?.id ?? newId ?? crypto.randomUUID(),
      revision: existing ? existing.revision + 1 : 0,
    });
    commit(makeOperation(table, row.id, existing?.revision ?? null, row));
    return row;
  }
  function remove<K extends Entity>(table: K, existing: Row<K>) {
    commit(makeOperation(table, existing.id, existing.revision, null));
  }
  function discardPending() {
    if (busy.current) {
      notify('Sync is currently in progress.');
      return;
    }
    clearAccountQueue(owner);
    updateQueue();
    setSyncProblem('');
    void queryClient.invalidateQueries({ queryKey });
  }
  const status = localOnly
    ? 'Saved locally'
    : syncProblem
      ? 'Sync failed'
      : pending.length
        ? online
          ? 'Pending sync'
          : 'Saved locally'
        : online
          ? 'Synced'
          : 'Offline';
  return (
    <WorkspaceContext.Provider
      value={{
        workspace,
        preferences,
        localOnly,
        save,
        remove,
        ...{ today: now.date, time: now.time, hour: now.hour },
        alert,
        notify,
        loading: !localOnly && query.isLoading,
        error: !localOnly && query.isError && !query.data && online ? query.error.message : null,
        status,
        syncProblem,
        pending: pending.length,
        discardPending,
        refresh: () => {
          if (pendingRef.current.length) void sync();
          else void query.refetch();
        },
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}
