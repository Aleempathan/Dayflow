import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { addDays, addMonths, addWeeks, addYears, format, isToday, isTomorrow, isYesterday, parseISO, startOfDay, startOfMonth, startOfWeek, startOfYear } from 'date-fns';
import {
  ArrowRight, BarChart3, Bell, BellRing, Briefcase, CalendarDays, Check, CheckCircle2, ChevronLeft, ChevronRight, Clock3,
  CalendarRange, Cloud, GraduationCap, Heart, HeartPulse, Home, Layers, LogOut, Menu, Moon, Palette, Plus, Repeat, Search, Settings, Shapes, Sun, Target, Timer, Trash2, User, Wallet, X,
} from 'lucide-react';
import { supabase } from './supabase';
import type { Category, Priority, Task } from './types';

const categories: Category[] = ['Work', 'Learning', 'Personal', 'Family', 'Health', 'Finance', 'Other'];
const catIcon: Record<Category, typeof Briefcase> = {
  Work: Briefcase, Learning: GraduationCap, Personal: User, Family: Heart, Health: HeartPulse, Finance: Wallet, Other: Shapes,
};
const catDot: Record<Category, string> = { Work: '#7c3aed', Learning: '#3b82f6', Personal: '#ec4899', Family: '#f59e0b', Health: '#22c55e', Finance: '#eab308', Other: '#94a3b8' };
const priorityRank: Record<Priority, number> = { High: 0, Medium: 1, Low: 2 };

const at = (h: number, m: number, dayOffset = 0) => { const d = addDays(new Date(), dayOffset); d.setHours(h, m, 0, 0); return d.toISOString(); };
const initial: Task[] = [
  { id: 'a1', title: 'Review procurement dashboard updates', category: 'Work', priority: 'High', dueAt: at(10, 30), completed: false, notes: 'Check the purchase request and vendor quotation flows.', repeat: 'Never', createdAt: new Date().toISOString() },
  { id: 'a2', title: 'Study React performance patterns', category: 'Learning', priority: 'Medium', dueAt: at(20, 0), completed: false, notes: 'Memoization, virtualization and rendering.', repeat: 'Daily', createdAt: new Date().toISOString() },
  { id: 'a3', title: '30-minute walk', category: 'Health', priority: 'Medium', dueAt: at(18, 0), completed: true, notes: '', repeat: 'Daily', createdAt: new Date().toISOString() },
  { id: 'a4', title: 'Check monthly expenses', category: 'Finance', priority: 'Low', dueAt: at(9, 0, 1), completed: false, notes: '', repeat: 'Never', createdAt: new Date().toISOString() },
  { id: 'a5', title: 'Family time', category: 'Family', priority: 'Low', dueAt: at(19, 0, 1), completed: false, notes: '', repeat: 'Daily', createdAt: new Date().toISOString() },
];

const localKey = 'dayflow.tasks.v1';
const ownerKey = 'dayflow.owner';
const pendingEmailKey = 'dayflow.pendingEmail';
const onboardedKey = 'dayflow.onboarded';
const nameKey = 'dayflow.name';
const mutedKey = 'dayflow.mutedReminders';
const themeKey = 'dayflow.theme.v2';
const demoIds = new Set(initial.map(t => t.id));

const toRow = (t: Task, uid: string) => ({ id: t.id, user_id: uid, title: t.title, category: t.category, priority: t.priority, due_at: t.dueAt, completed: t.completed, notes: t.notes, repeat_rule: t.repeat, created_at: t.createdAt });
const dayKey = (d: Date) => format(d, 'yyyy-MM-dd');
const taskDay = (t: Task) => dayKey(parseISO(t.dueAt));
const byPlan = (a: Task, b: Task) => Number(a.completed) - Number(b.completed) || a.dueAt.localeCompare(b.dueAt) || priorityRank[a.priority] - priorityRank[b.priority];
function dayTitle(d: Date) {
  if (isToday(d)) return 'Today';
  if (isTomorrow(d)) return 'Tomorrow';
  if (isYesterday(d)) return 'Yesterday';
  return format(d, 'EEE, d MMM');
}
function readJSON<T>(key: string, fallback: T): T {
  try { return JSON.parse(localStorage.getItem(key) || 'null') ?? fallback; } catch { return fallback; }
}

type View = 'home' | 'plan' | 'done' | 'insights' | 'profile';
type Theme = 'light' | 'dark';
type Range = 'Week' | 'Month' | 'Year';
type Form = { title: string; notes: string; category: Category; priority: Priority; date: string; time: string; repeat: Task['repeat']; reminder: boolean };

export default function App() {
  const [tasks, setTasks] = useState<Task[]>(() => readJSON(localKey, initial));
  const [view, setView] = useState<View>('home');
  const [onboarded, setOnboarded] = useState(() => !!localStorage.getItem(onboardedKey));
  const [selectedDay, setSelectedDay] = useState(() => dayKey(new Date()));
  const [planTab, setPlanTab] = useState<'Upcoming' | 'All'>('Upcoming');
  const [drawer, setDrawer] = useState(false);
  const [theme, setTheme] = useState<Theme>(() => localStorage.getItem(themeKey) === 'dark' ? 'dark' : 'light');
  const [planCategory, setPlanCategory] = useState<Category | 'All'>('All');
  const [query, setQuery] = useState('');
  const [range, setRange] = useState<Range>('Week');
  const [name, setName] = useState(() => localStorage.getItem(nameKey) || '');
  const [muted, setMuted] = useState<string[]>(() => readJSON(mutedKey, []));
  const [editing, setEditing] = useState<Task | null>(null);
  const [form, setForm] = useState<Form | null>(null);

  const [email, setEmail] = useState(() => localStorage.getItem(pendingEmailKey) || '');
  const [codeSent, setCodeSent] = useState(() => !!localStorage.getItem(pendingEmailKey));
  const [code, setCode] = useState('');
  const [user, setUser] = useState<any>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [permission, setPermission] = useState(typeof Notification !== 'undefined' ? Notification.permission : 'unsupported');

  useEffect(() => { localStorage.setItem(localKey, JSON.stringify(tasks)); }, [tasks]);
  useEffect(() => { localStorage.setItem(mutedKey, JSON.stringify(muted)); }, [muted]);
  useEffect(() => { localStorage.setItem(nameKey, name); }, [name]);
  useEffect(() => {
    localStorage.setItem(themeKey, theme);
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#0f0d1a' : '#f6f4fd');
  }, [theme]);
  useEffect(() => {
    if (!drawer) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setDrawer(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawer]);
  useEffect(() => { if (!notice) return; const id = window.setTimeout(() => setNotice(''), 6000); return () => window.clearTimeout(id); }, [notice]);

  // Reminders: fire a notification at each task's due minute (unless muted), plus an 8 AM summary.
  useEffect(() => {
    const tick = () => {
      if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
      const now = new Date();
      const minuteKey = format(now, 'yyyy-MM-dd HH:mm');
      tasks.filter(t => !t.completed && !muted.includes(t.id) && format(parseISO(t.dueAt), 'yyyy-MM-dd HH:mm') === minuteKey).forEach(t => {
        const k = `dayflow.notified.${t.id}.${minuteKey}`;
        if (!localStorage.getItem(k)) { new Notification('DayFlow reminder', { body: t.title, icon: '/icon-192.png' }); localStorage.setItem(k, '1'); }
      });
      if (now.getHours() === 8 && now.getMinutes() === 0) {
        const k = `dayflow.summary.${dayKey(now)}`;
        if (!localStorage.getItem(k)) {
          const due = tasks.filter(t => !t.completed && isToday(parseISO(t.dueAt))).length;
          new Notification('Good morning — your DayFlow plan', { body: `You have ${due} task${due === 1 ? '' : 's'} scheduled for today.`, icon: '/icon-192.png' });
          localStorage.setItem(k, '1');
        }
      }
    };
    tick();
    const id = window.setInterval(tick, 30000);
    return () => window.clearInterval(id);
  }, [tasks, muted]);

  // Auth: clear tasks only on a real sign-out of a synced account, never just because nobody is signed in.
  useEffect(() => {
    if (!supabase) return;
    let active = true;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, s) => {
      if (!active) return;
      const nextUser = s?.user || null;
      setUser(nextUser);
      if (nextUser) { localStorage.removeItem(pendingEmailKey); setCodeSent(false); loadCloud(nextUser.id); }
      else if (event === 'SIGNED_OUT' && localStorage.getItem(ownerKey)) { localStorage.removeItem(ownerKey); setTasks([]); }
    });
    return () => { active = false; subscription.unsubscribe(); };
  }, []);

  async function loadCloud(uid: string) {
    if (!supabase) return;
    // First sign-in on this browser: upload tasks created while signed out before showing the cloud list.
    if (!localStorage.getItem(ownerKey)) {
      const local = readJSON<Task[]>(localKey, []);
      const rows = local.filter(t => !demoIds.has(t.id)).map(t => toRow(t, uid));
      if (rows.length) { const { error } = await supabase.from('tasks').upsert(rows); if (error) { setNotice(`Could not upload this device's tasks: ${error.message}`); return; } }
      localStorage.setItem(ownerKey, uid);
    }
    const { data, error } = await supabase.from('tasks').select('*').eq('user_id', uid).order('due_at');
    if (error) { setNotice(`Cloud sync error: ${error.message}`); return; }
    if (data) setTasks(data.map((r: any) => ({ id: r.id, title: r.title, category: r.category, priority: r.priority, dueAt: r.due_at, completed: r.completed, notes: r.notes || '', repeat: r.repeat_rule || 'Never', createdAt: r.created_at })));
  }

  // Also refresh when the app is reopened or refocused, in case live updates were missed.
  useEffect(() => {
    if (!supabase || !user?.id) return;
    const refresh = () => { if (document.visibilityState === 'visible') loadCloud(user.id); };
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    return () => { document.removeEventListener('visibilitychange', refresh); window.removeEventListener('focus', refresh); };
  }, [user?.id]);
  useEffect(() => {
    if (!supabase || !user?.id) return;
    const channel = supabase.channel(`dayflow-tasks-${user.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks', filter: `user_id=eq.${user.id}` }, () => { loadCloud(user.id); })
      .subscribe(status => { if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') setNotice('Live sync is unavailable. Refresh to load the latest tasks.'); });
    return () => { supabase?.removeChannel(channel); };
  }, [user?.id]);

  async function signIn() {
    if (!supabase) { setNotice('Add your Supabase project keys to .env to enable cloud sync. Your tasks are saved on this device for now.'); return; }
    const address = email.trim();
    if (!address) return;
    setAuthBusy(true);
    const { error } = await supabase.auth.signInWithOtp({ email: address, options: { emailRedirectTo: location.origin } });
    setAuthBusy(false);
    if (error) { setNotice(error.message); return; }
    // Remembered so the code box is still there if iOS reloads the app while the user is reading the email.
    localStorage.setItem(pendingEmailKey, address);
    setCode(''); setCodeSent(true); setNotice('Email sent. Enter the code from the newest message.');
  }
  async function verifyCode() {
    if (!supabase) return;
    const token = code.replace(/\D/g, '');
    if (token.length < 6) return;
    setAuthBusy(true);
    const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token, type: 'email' });
    setAuthBusy(false);
    if (error) { setNotice(error.message); return; }
    resetSignIn();
    setNotice('Signed in. Your tasks will sync on this device.');
  }
  function resetSignIn() { localStorage.removeItem(pendingEmailKey); setCodeSent(false); setCode(''); }
  async function persistCloud(t: Task, remove = false) {
    if (!supabase || !user) return;
    const { error } = remove ? await supabase.from('tasks').delete().eq('id', t.id).eq('user_id', user.id) : await supabase.from('tasks').upsert(toRow(t, user.id));
    if (error) setNotice(`Could not save to cloud: ${error.message}`);
  }
  async function askPermission() {
    if (!('Notification' in window)) { setNotice('Notifications are not supported in this browser.'); return; }
    const p = await Notification.requestPermission();
    setPermission(p);
    setNotice(p === 'granted' ? 'Notifications enabled on this device.' : 'Notification permission was not granted.');
  }

  function openEditor(t?: Task) {
    setEditing(t || null);
    setForm(t
      ? { title: t.title, notes: t.notes, category: t.category, priority: t.priority, date: taskDay(t), time: format(parseISO(t.dueAt), 'HH:mm'), repeat: t.repeat, reminder: !muted.includes(t.id) }
      : { title: '', notes: '', category: 'Work', priority: 'Medium', date: selectedDay, time: '09:00', repeat: 'Never', reminder: true });
  }
  function saveTask() {
    if (!form || !form.title.trim()) return;
    const t: Task = { id: editing?.id || crypto.randomUUID(), title: form.title.trim(), category: form.category, priority: form.priority, dueAt: new Date(`${form.date}T${form.time}:00`).toISOString(), completed: editing?.completed || false, notes: form.notes.trim(), repeat: form.repeat, createdAt: editing?.createdAt || new Date().toISOString() };
    setTasks(old => editing ? old.map(x => x.id === t.id ? t : x) : [t, ...old]);
    setMuted(old => form.reminder ? old.filter(id => id !== t.id) : [...new Set([...old, t.id])]);
    persistCloud(t);
    setForm(null);
  }
  function toggle(t: Task) { const n = { ...t, completed: !t.completed }; setTasks(old => old.map(x => x.id === t.id ? n : x)); persistCloud(n); }
  function remove(t: Task) {
    if (!window.confirm(`Delete "${t.title}"?`)) return;
    setTasks(old => old.filter(x => x.id !== t.id));
    setMuted(old => old.filter(id => id !== t.id));
    persistCloud(t, true);
    setForm(null);
  }
  function finishOnboarding(next: View) { localStorage.setItem(onboardedKey, '1'); setOnboarded(true); setView(next); }

  const displayName = name.trim() || 'there';
  const toast = notice ? <div className="toast" role="status"><span>{notice}</span><button aria-label="Dismiss" onClick={() => setNotice('')}><X size={16} /></button></div> : null;

  if (!onboarded && !user) {
    return <div className="phone onboarding">
      <div className="logo-row"><span className="logo-mark"><Check size={20} strokeWidth={3} /></span>DayFlow</div>
      <Illustration />
      <h1>Small Steps<br />Big Changes</h1>
      <p>Plan, track and complete your personal, work and family goals in one place.</p>
      <div className="dots"><i className="on" /><i /><i /></div>
      <button className="btn-primary wide" onClick={() => finishOnboarding('home')}>Get Started <ArrowRight size={18} /></button>
      <p className="small-link">Already have an account? <button onClick={() => finishOnboarding('profile')}>Sign in</button></p>
      {toast}
    </div>;
  }

  if (form) {
    const set = (patch: Partial<Form>) => setForm({ ...form, ...patch });
    return <div className="phone editor">
      <header className="editor-head">
        <button className="round-btn ghost" aria-label="Back" onClick={() => setForm(null)}><ChevronLeft size={22} /></button>
        <h1>{editing ? 'Edit Task' : 'Add Task'}</h1>
        {editing ? <button className="round-btn ghost danger" aria-label="Delete task" onClick={() => remove(editing)}><Trash2 size={19} /></button> : <span className="round-btn ghost" />}
      </header>
      <form className="editor-body" onSubmit={e => { e.preventDefault(); saveTask(); }}>
        <label className="field-label">Task Title <b>*</b></label>
        <input className="input" autoFocus placeholder="What needs to get done?" value={form.title} onChange={e => set({ title: e.target.value })} />

        <label className="field-label">Description</label>
        <textarea className="input textarea" rows={2} placeholder="Add details (optional)" value={form.notes} onChange={e => set({ notes: e.target.value })} />

        <label className="field-label">Category</label>
        <div className="cat-grid">{categories.map(c => {
          const Icon = catIcon[c];
          return <button type="button" key={c} className={`cat-tile cat-${c.toLowerCase()} ${form.category === c ? 'on' : ''}`} onClick={() => set({ category: c })}><Icon size={21} /><span>{c}</span></button>;
        })}</div>

        <label className="field-label">Priority</label>
        <div className="prio-row">{(['Low', 'Medium', 'High'] as Priority[]).map(p =>
          <button type="button" key={p} className={`prio-pill prio-${p.toLowerCase()} ${form.priority === p ? 'on' : ''}`} onClick={() => set({ priority: p })}><i />{p}</button>)}
        </div>

        <label className="field-label">Due Date &amp; Time</label>
        <div className="two-col">
          <label className="input picker"><CalendarDays size={18} /><span>{format(parseISO(form.date), 'EEE, d MMM yyyy')}</span>
            <input type="date" required value={form.date} onClick={e => { try { e.currentTarget.showPicker(); } catch { /* not supported */ } }} onChange={e => e.target.value && set({ date: e.target.value })} /></label>
          <label className="input picker"><Clock3 size={18} /><span>{format(parseISO(`${form.date}T${form.time}`), 'h:mm a')}</span>
            <input type="time" required value={form.time} onClick={e => { try { e.currentTarget.showPicker(); } catch { /* not supported */ } }} onChange={e => e.target.value && set({ time: e.target.value })} /></label>
        </div>

        <label className="field-label">Repeat</label>
        <label className="input picker select"><Repeat size={18} /><span>{form.repeat === 'Never' ? 'Does not repeat' : form.repeat}</span><ChevronRight className="chev" size={18} />
          <select value={form.repeat} onChange={e => set({ repeat: e.target.value as Task['repeat'] })}><option value="Never">Does not repeat</option><option>Daily</option><option>Weekly</option></select></label>

        <div className="toggle-row">
          <span><Bell size={19} /> Reminder</span>
          <button type="button" role="switch" aria-checked={form.reminder} className={`switch ${form.reminder ? 'on' : ''}`} onClick={() => { set({ reminder: !form.reminder }); if (!form.reminder && permission === 'default') askPermission(); }}><i /></button>
        </div>
        {form.reminder && permission !== 'granted' && <p className="hint">Reminders need notifications turned on for this device. <button type="button" className="link" onClick={askPermission}>Enable</button></p>}

        <button type="submit" className="btn-primary wide submit" disabled={!form.title.trim()}>{editing ? 'Save Changes' : 'Add Task'}</button>
      </form>
      {toast}
    </div>;
  }

  const go = (v: View) => { setView(v); setDrawer(false); window.scrollTo(0, 0); };
  const todayOpen = tasks.filter(t => !t.completed && isToday(parseISO(t.dueAt))).length;
  const doneTotal = tasks.filter(t => t.completed).length;
  const initialChar = (name.trim()[0] || user?.email?.[0] || 'D').toUpperCase();
  const overdueAny = tasks.some(t => !t.completed && parseISO(t.dueAt) < new Date());

  function MenuItem({ icon: Icon, label, active, count, dot, trail, onClick }: { icon: typeof Home; label: string; active?: boolean; count?: number; dot?: string; trail?: string; onClick: () => void }) {
    return <button className={`menu-item ${active ? 'on' : ''}`} onClick={onClick}>
      <Icon size={21} /><span className="grow">{label}</span>
      {!!count && <span className="count">{count}</span>}
      {dot && <i className="cat-dot" style={{ background: dot }} />}
      {trail && <span className="trail">{trail}</span>}
    </button>;
  }
  function menuContent() {
    const planOn = (tab: 'Upcoming' | 'All') => view === 'plan' && planCategory === 'All' && planTab === tab;
    return <>
      <button className="menu-profile" onClick={() => go('profile')}>
        <span className="avatar">{initialChar}</span>
        <span className="grow"><b>{name.trim() || 'Your profile'}</b><small>{user?.email || 'Not signed in'}</small></span>
        <ChevronRight size={18} />
      </button>
      <nav className="menu-list">
        <MenuItem icon={Home} label="Home" active={view === 'home'} onClick={() => go('home')} />
        <MenuItem icon={CalendarDays} label="Today" count={todayOpen} onClick={() => { setSelectedDay(dayKey(new Date())); go('home'); }} />
        <MenuItem icon={CalendarRange} label="Upcoming" active={planOn('Upcoming')} onClick={() => { setPlanTab('Upcoming'); setPlanCategory('All'); go('plan'); }} />
        <MenuItem icon={Layers} label="All Tasks" active={planOn('All')} onClick={() => { setPlanTab('All'); setPlanCategory('All'); go('plan'); }} />
        <MenuItem icon={CheckCircle2} label="Completed" active={view === 'done'} count={doneTotal} onClick={() => { setPlanCategory('All'); go('done'); }} />
        <MenuItem icon={BarChart3} label="Insights" active={view === 'insights'} onClick={() => go('insights')} />
      </nav>
      <div className="menu-label">CATEGORIES</div>
      <nav className="menu-list">{categories.map(c =>
        <MenuItem key={c} icon={catIcon[c]} label={c} dot={catDot[c]} active={view === 'plan' && planCategory === c} onClick={() => { setPlanTab('All'); setPlanCategory(c); go('plan'); }} />)}
      </nav>
      <hr className="menu-rule" />
      <nav className="menu-list">
        <MenuItem icon={Settings} label="Settings" active={view === 'profile'} onClick={() => go('profile')} />
        <MenuItem icon={theme === 'dark' ? Sun : Moon} label="Appearance" trail={theme === 'dark' ? 'Dark' : 'Light'} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} />
      </nav>
    </>;
  }

  return <div className="phone app">
    <aside className="sidebar">
      <div className="logo-row side-logo"><span className="logo-mark"><Check size={18} strokeWidth={3} /></span>DayFlow</div>
      <button className="btn-primary wide" onClick={() => openEditor()}><Plus size={19} /> New Task</button>
      {menuContent()}
    </aside>
    <main className={`screen view-${view}`}>
      <header className="topbar">
        <button className="glass-btn menu-btn" aria-label="Open menu" onClick={() => setDrawer(true)}><Menu size={24} /></button>
        <div className="logo-row top-logo"><span className="logo-mark"><Check size={17} strokeWidth={3} /></span>DayFlow</div>
        <button className="glass-btn" aria-label="Notifications" onClick={() => permission === 'granted' ? (setPlanTab('Upcoming'), setPlanCategory('All'), go('plan')) : askPermission()}><Bell size={22} />{overdueAny && <i className="badge" />}</button>
      </header>
      {view === 'home' && HomeView()}
      {(view === 'plan' || view === 'done') && PlanView()}
      {view === 'insights' && InsightsView()}
      {view === 'profile' && ProfileView()}
    </main>
    <nav className="tabbar glass">
      <TabButton v="home" icon={<Home size={22} />} label="Home" />
      <TabButton v="plan" icon={<CalendarDays size={22} />} label="Plan" />
      <button className="fab" aria-label="Add task" onClick={() => openEditor()}><Plus size={28} strokeWidth={2.4} /></button>
      <TabButton v="done" icon={<CheckCircle2 size={22} />} label="Done" />
      <TabButton v="insights" icon={<BarChart3 size={22} />} label="Insights" />
    </nav>
    {drawer && <div className="drawer-backdrop" onClick={() => setDrawer(false)}>
      <aside className="drawer" role="dialog" aria-label="Menu" onClick={e => e.stopPropagation()}>{menuContent()}</aside>
    </div>}
    {toast}
  </div>;

  function TabButton({ v, icon, label }: { v: View; icon: ReactNode; label: string }) {
    return <button className={`tab ${view === v ? 'on' : ''}`} onClick={() => go(v)}>{icon}<span>{label}</span></button>;
  }

  function TaskRow({ t, showDay }: { t: Task; showDay?: boolean }) {
    const Icon = catIcon[t.category];
    const d = parseISO(t.dueAt);
    const overdue = !t.completed && d < new Date();
    return <article className={`task ${t.completed ? 'done' : ''}`}>
      <button className={`check ${t.completed ? 'on' : ''}`} aria-label={t.completed ? 'Mark as not done' : 'Mark as done'} onClick={() => toggle(t)}>{t.completed && <Check size={15} strokeWidth={3} />}</button>
      <button className="task-body" onClick={() => openEditor(t)}>
        <span className="task-top"><span className="task-title">{t.title}</span>{!t.completed && t.priority !== 'Low' && <span className={`tag prio-${t.priority.toLowerCase()}`}>{t.priority}</span>}</span>
        <span className="task-meta">
          <span className="chip"><Icon size={12} />{t.category}</span>
          <span className={overdue ? 'late' : ''}><Clock3 size={13} />{showDay ? `${dayTitle(d)}, ` : ''}{format(d, 'h:mm a')}</span>
          {t.repeat !== 'Never' && <span><Repeat size={12} />{t.repeat}</span>}
        </span>
      </button>
    </article>;
  }

  function HomeView() {
    const today = startOfDay(new Date());
    const strip = Array.from({ length: 7 }, (_, i) => addDays(today, i - 1));
    const dayTasks = tasks.filter(t => taskDay(t) === selectedDay).sort(byPlan);
    const done = dayTasks.filter(t => t.completed).length;
    const pct = dayTasks.length ? Math.round(done / dayTasks.length * 100) : 0;
    const focus = dayTasks.filter(t => !t.completed).sort((a, b) => priorityRank[a.priority] - priorityRank[b.priority] || a.dueAt.localeCompare(b.dueAt))[0];
    const sel = parseISO(selectedDay);
    const hour = new Date().getHours();
    return <>
      <header className="hello">
        <div><h1>Hey, {displayName} <span className="wave">👋</span></h1><p>{hour < 12 ? 'Good morning! ' : hour < 18 ? '' : 'Good evening! '}Let's make progress today!</p></div>
      </header>

      <div className="week card">{strip.map(d => {
        const k = dayKey(d);
        const has = tasks.some(t => taskDay(t) === k && !t.completed);
        return <button key={k} className={`day ${k === selectedDay ? 'on' : ''} ${isToday(d) ? 'today' : ''}`} onClick={() => setSelectedDay(k)}>
          <small>{format(d, 'EEE')}</small><b>{format(d, 'd')}</b><i className={has ? 'dot' : ''} />
        </button>;
      })}</div>

      <section className="card progress">
        <Ring pct={pct} />
        <div className="progress-text">
          <h2>Daily Progress</h2>
          <p>{dayTasks.length ? `${done} of ${dayTasks.length} task${dayTasks.length === 1 ? '' : 's'} completed` : 'No tasks planned'}</p>
          <div className="bar"><span style={{ width: `${pct}%` }} /></div>
        </div>
      </section>

      <button className="card focus" onClick={() => focus ? openEditor(focus) : openEditor()}>
        <span className="focus-icon"><Target size={22} /></span>
        <span className="focus-text"><b>{isToday(sel) ? "Today's Focus" : `Focus for ${dayTitle(sel)}`}</b><span>{focus ? focus.title : dayTasks.length ? 'Everything is done. Nice work!' : 'Nothing planned yet. Add a task.'}</span></span>
        <ChevronRight size={20} className="muted" />
      </button>

      <div className="section-head"><h2>{isToday(sel) ? "Today's Tasks" : `${dayTitle(sel)}'s Tasks`} <span>({dayTasks.length})</span></h2><button className="link" onClick={() => { setPlanTab('Upcoming'); setPlanCategory('All'); go('plan'); }}>See All</button></div>
      <div className="list">{dayTasks.length ? dayTasks.map(t => <TaskRow key={t.id} t={t} />) : <Empty text="No tasks for this day." action="Add a task" />}</div>
    </>;
  }

  function PlanView() {
    const isDone = view === 'done';
    const q = query.trim().toLowerCase();
    const todayStart = startOfDay(new Date());
    const list = tasks.filter(t => {
      const tabOk = isDone ? t.completed : planTab === 'Upcoming' ? !t.completed : true;
      return tabOk && (planCategory === 'All' || t.category === planCategory) && (!q || t.title.toLowerCase().includes(q) || t.notes.toLowerCase().includes(q));
    }).sort(isDone ? (a, b) => b.dueAt.localeCompare(a.dueAt) : byPlan);
    const groups = new Map<string, Task[]>();
    for (const t of list) {
      const d = parseISO(t.dueAt);
      const key = !isDone && !t.completed && d < todayStart ? 'Overdue' : dayTitle(d);
      groups.set(key, [...(groups.get(key) || []), t]);
    }
    const ordered = [...groups.entries()];
    return <>
      <header className="page-head"><div><h1>{isDone ? 'Done' : planCategory !== 'All' ? planCategory : 'Plan'}</h1><p>{isDone ? "Everything you've finished. Nice work." : 'Everything on your list, by day.'}</p></div></header>
      <div className="search"><Search size={18} /><input placeholder="Search tasks" value={query} onChange={e => setQuery(e.target.value)} />{query && <button aria-label="Clear search" onClick={() => setQuery('')}><X size={16} /></button>}</div>
      {!isDone && <Segmented options={['Upcoming', 'All'] as const} value={planTab} onChange={setPlanTab} />}
      <div className="chips">{(['All', ...categories] as const).map(c => <button key={c} className={`filter ${planCategory === c ? 'on' : ''}`} onClick={() => setPlanCategory(c)}>{c}</button>)}</div>
      {ordered.length ? ordered.map(([label, items]) => <section key={label} className="group">
        <h3 className={label === 'Overdue' ? 'late' : ''}>{label} <span>{items.length}</span></h3>
        <div className="list">{items.map(t => <TaskRow key={t.id} t={t} showDay={label === 'Overdue'} />)}</div>
      </section>) : <Empty text={isDone ? 'No completed tasks yet.' : q ? 'No tasks match your search.' : "You're all caught up."} action={isDone ? undefined : 'Add a task'} />}
    </>;
  }

  function InsightsView() {
    const now = new Date();
    const periodStart = (offset: number) => range === 'Week' ? addWeeks(startOfWeek(now, { weekStartsOn: 1 }), offset) : range === 'Month' ? addMonths(startOfMonth(now), offset) : addYears(startOfYear(now), offset);
    const periodEnd = (start: Date) => range === 'Week' ? addWeeks(start, 1) : range === 'Month' ? addMonths(start, 1) : addYears(start, 1);
    const within = (offset: number) => { const s = periodStart(offset), e = periodEnd(s); return tasks.filter(t => { const d = parseISO(t.dueAt); return d >= s && d < e; }); };
    const cur = within(0), prev = within(-1);
    const doneCount = cur.filter(t => t.completed).length;
    const pending = cur.length - doneCount;
    const rate = cur.length ? Math.round(doneCount / cur.length * 100) : 0;
    const prevRate = prev.length ? Math.round(prev.filter(t => t.completed).length / prev.length * 100) : null;
    const diff = prevRate === null ? null : rate - prevRate;
    const unit = range.toLowerCase();

    const start = periodStart(0);
    const buckets: { label: string; value: number; current: boolean }[] =
      range === 'Week' ? Array.from({ length: 7 }, (_, i) => { const d = addDays(start, i); const k = dayKey(d); return { label: format(d, 'EEE'), value: cur.filter(t => t.completed && taskDay(t) === k).length, current: isToday(d) }; })
      : range === 'Month' ? Array.from({ length: Math.ceil(new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate() / 7) }, (_, i) => ({ label: `W${i + 1}`, value: cur.filter(t => t.completed && Math.floor((parseISO(t.dueAt).getDate() - 1) / 7) === i).length, current: Math.floor((now.getDate() - 1) / 7) === i }))
      : Array.from({ length: 12 }, (_, i) => ({ label: format(new Date(start.getFullYear(), i, 1), 'LLLLL'), value: cur.filter(t => t.completed && parseISO(t.dueAt).getMonth() === i).length, current: now.getMonth() === i }));
    const max = Math.max(1, ...buckets.map(b => b.value));

    const cats = categories.map(c => { const all = cur.filter(t => t.category === c); return { c, total: all.length, done: all.filter(t => t.completed).length }; })
      .filter(x => x.total).sort((a, b) => b.total - a.total || b.done - a.done).slice(0, 4);

    return <>
      <header className="page-head"><div><h1>Insights</h1><p>Track. Reflect. Improve.</p></div><span className="round-btn soft"><BarChart3 size={21} /></span></header>
      <Segmented options={['Week', 'Month', 'Year'] as const} value={range} onChange={setRange} />
      <div className="stats">
        <div className="card stat"><CheckCircle2 size={22} className="ok" /><b>{doneCount}</b><span>Tasks<br />Completed</span></div>
        <div className="card stat"><Timer size={22} className="warn" /><b>{pending}</b><span>Tasks<br />Pending</span></div>
      </div>
      <section className="card trend">
        <h2>Completion Trend</h2>
        <div className="rate"><b>{rate}%</b>{diff === null ? <span className="muted">No data from last {unit}</span> : <span className={diff >= 0 ? 'up' : 'down'}>{diff >= 0 ? '↑ +' : '↓ '}{diff}% <em>from last {unit}</em></span>}</div>
        <div className={`bars n${buckets.length}`}>{buckets.map((b, i) =>
          <div key={i} className={`col ${b.current ? 'on' : ''}`} title={`${b.value} completed`}><div className="track"><span style={{ height: `${Math.max(8, b.value / max * 100)}%` }} /></div><small>{b.label}</small></div>)}
        </div>
      </section>
      <section className="card cats">
        <h2>Top Categories</h2>
        {cats.length ? cats.map(({ c, total, done }) => { const Icon = catIcon[c]; return <div key={c} className="cat-line">
          <span className={`cat-icon cat-${c.toLowerCase()}`}><Icon size={19} /></span>
          <div><span className="cat-name"><b>{c}</b><span>{done}/{total}</span></span><div className="bar"><span style={{ width: `${done / total * 100}%` }} /></div></div>
        </div>; }) : <p className="muted">No tasks in this {unit} yet.</p>}
      </section>
    </>;
  }

  function ProfileView() {
    const total = tasks.length, done = tasks.filter(t => t.completed).length;
    return <>
      <header className="page-head"><div><h1>Settings</h1><p>Your profile, sync, reminders and appearance.</p></div></header>
      <section className="card profile-card">
        <span className="avatar">{initialChar}</span>
        <div className="grow">
          <label className="field-label tight">Your name</label>
          <input className="input" placeholder="What should we call you?" value={name} onChange={e => setName(e.target.value)} />
        </div>
      </section>
      <div className="stats">
        <div className="card stat"><CheckCircle2 size={22} className="ok" /><b>{done}</b><span>Completed<br />all time</span></div>
        <div className="card stat"><Shapes size={22} className="brand" /><b>{total}</b><span>Tasks<br />created</span></div>
      </div>

      <section className="card settings">
        <h2><Cloud size={19} /> Cloud sync</h2>
        {!supabase ? <p className="muted">Connect a Supabase project to enable secure cloud backup and sync. Your tasks are saved on this device for now.</p>
          : user ? <div className="account"><span className="avatar sm">{(user.email?.[0] || 'U').toUpperCase()}</span><div className="grow"><b>{user.email}</b><small>Synced across your devices</small></div><button className="round-btn ghost" aria-label="Sign out" onClick={() => supabase?.auth.signOut()}><LogOut size={18} /></button></div>
          : codeSent ? <form className="signin" onSubmit={e => { e.preventDefault(); verifyCode(); }}>
            <p className="muted">Enter the code we sent to <b>{email}</b>.</p>
            <input className="input code" value={code} onChange={e => setCode(e.target.value)} placeholder="Code from email" aria-label="Sign-in code" inputMode="numeric" autoComplete="one-time-code" />
            <button type="submit" className="btn-primary wide" disabled={authBusy || code.replace(/\D/g, '').length < 6}>{authBusy ? 'Checking…' : 'Verify & Sign in'}</button>
            <button type="button" className="link center" onClick={resetSignIn}>Use another email or resend</button>
          </form>
          : <form className="signin" onSubmit={e => { e.preventDefault(); signIn(); }}>
            <p className="muted">Sign in to keep your tasks in sync across devices. We'll email you a sign-in code.</p>
            <input className="input" value={email} onChange={e => setEmail(e.target.value)} placeholder="Your email address" type="email" autoComplete="email" />
            <button type="submit" className="btn-primary wide" disabled={authBusy || !email.trim()}>{authBusy ? 'Sending…' : 'Send sign-in code'}</button>
          </form>}
      </section>

      <section className="card settings">
        <h2><BellRing size={19} /> Reminders</h2>
        <div className="toggle-row flat">
          <span className="grow"><b>Notifications</b><small>{permission === 'granted' ? 'On for this device' : permission === 'denied' ? 'Blocked in browser settings' : permission === 'unsupported' ? 'Not supported in this browser' : 'Get a nudge when tasks are due'}</small></span>
          <button role="switch" aria-checked={permission === 'granted'} className={`switch ${permission === 'granted' ? 'on' : ''}`} onClick={askPermission} disabled={permission === 'granted' || permission === 'unsupported'}><i /></button>
        </div>
      </section>
      <section className="card settings">
        <h2><Palette size={19} /> Appearance</h2>
        <div className="appearance"><Segmented options={['Light', 'Dark'] as const} value={theme === 'dark' ? 'Dark' : 'Light'} onChange={v => setTheme(v === 'Dark' ? 'dark' : 'light')} /></div>
      </section>
      <p className="footer">DayFlow · Small steps, big changes</p>
    </>;
  }

  function Empty({ text, action }: { text: string; action?: string }) {
    return <div className="empty"><span className="empty-icon"><CheckCircle2 size={26} /></span><p>{text}</p>{action && <button className="btn-soft" onClick={() => openEditor()}><Plus size={16} />{action}</button>}</div>;
  }
}

function Segmented<T extends string>({ options, value, onChange }: { options: readonly T[]; value: T; onChange: (v: T) => void }) {
  return <div className="segmented">{options.map(o => <button key={o} className={value === o ? 'on' : ''} onClick={() => onChange(o)}>{o}</button>)}</div>;
}

function Ring({ pct }: { pct: number }) {
  const r = 38, c = 2 * Math.PI * r;
  return <div className="ring">
    <svg viewBox="0 0 92 92" aria-hidden="true">
      <defs><linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#8B5CF6" /><stop offset="1" stopColor="#6D3CF0" /></linearGradient></defs>
      <circle cx="46" cy="46" r={r} className="ring-bg" />
      <circle cx="46" cy="46" r={r} className="ring-fg" strokeDasharray={c} strokeDashoffset={c - c * pct / 100} />
    </svg>
    <b>{pct}%</b>
  </div>;
}

function Illustration() {
  return <div className="illustration" aria-hidden="true">
    <div className="blob" />
    <div className="sheet">
      {[true, true, false].map((on, i) => <div key={i} className="sheet-row"><span className={`mini-check ${on ? 'on' : ''} ${i === 1 ? 'soft' : ''}`}>{on && <Check size={14} strokeWidth={3} />}</span><span className="lines"><i /><i /></span></div>)}
    </div>
    <div className="cal"><div className="cal-top"><i /><i /></div><div className="cal-grid">{Array.from({ length: 6 }, (_, i) => <i key={i} />)}</div></div>
  </div>;
}
