const app = document.getElementById('app');
const modalHost = document.getElementById('modal-host');
const toastNode = document.getElementById('toast');

let state = null;
let activeView = 'overview';
let toastTimer = null;
let emailImportDraft = null;

const viewMeta = {
  overview: ['Overview', 'Interactive demo · Use fictional data only.'],
  activity: ['Spending', 'Record your activity or import bank transaction notices.'],
  bills: ['Bills & savings', 'Plan upcoming payments and protect your savings.'],
  forecast: ['Payday forecast', 'See how different spending patterns may affect payday.'],
  alerts: ['Smart alerts', 'Helpful reminders based on your budget and forecast.'],
  settings: ['Settings', 'Manage your profile, payday, savings, and alert preferences.'],
};

const navigation = [
  ['overview', 'Overview', '◫'],
  ['activity', 'Spending', '↻'],
  ['bills', 'Bills & savings', '▤'],
  ['forecast', 'Forecast', '⌁'],
  ['alerts', 'Smart alerts', '◉'],
];

const categoryOptions = ['Food & drink', 'Transport', 'Bills', 'Shopping', 'Education', 'Health', 'Entertainment', 'Other'];

function money(cents, { signed = false } = {}) {
  const value = Number(cents || 0) / 100;
  const formatted = new Intl.NumberFormat('en-MY', { style: 'currency', currency: 'MYR', minimumFractionDigits: 2 }).format(Math.abs(value));
  if (signed && value > 0) return `+${formatted}`;
  if (signed && value < 0) return `−${formatted}`;
  return value < 0 ? `−${formatted}` : formatted;
}

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

function todayISO() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function dateLabel(value, options = { day: 'numeric', month: 'short', year: 'numeric' }) {
  if (!value) return '—';
  const parsed = new Date(`${value}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat('en-MY', options).format(parsed);
}

function daysUntil(value) {
  const target = new Date(`${value}T00:00:00`);
  const now = new Date(`${todayISO()}T00:00:00`);
  return Math.round((target - now) / 86400000);
}

function toast(message, type = 'success') {
  toastNode.textContent = message;
  toastNode.className = `toast is-visible ${type === 'error' ? 'toast-error' : ''}`;
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastNode.classList.remove('is-visible'), 3200);
}

function initials(name) {
  return String(name || 'D').split(/\s+/).slice(0, 2).map((part) => part[0] || '').join('').toUpperCase();
}

function brand(compact = false) {
  return `<div class="brand ${compact ? 'brand-compact' : ''}"><span class="brand-mark">D</span><span class="brand-name">duit<span>sense</span></span></div>`;
}

function renderAuth(mode = 'signup', error = '') {
  const signup = mode === 'signup';
  const nextPayday = new Date();
  nextPayday.setDate(nextPayday.getDate() + 14);
  const dateDefault = `${nextPayday.getFullYear()}-${String(nextPayday.getMonth() + 1).padStart(2, '0')}-${String(nextPayday.getDate()).padStart(2, '0')}`;

  app.innerHTML = `
    <main class="auth-page">
      <section class="auth-story">
        ${brand()}
        <div class="auth-copy">
          <span class="eyebrow">A calmer way to manage student money</span>
          <h1>Make your money<br><em>last to payday.</em></h1>
          <p>See what is safe to spend, prepare for upcoming bills, and make your next payday feel more predictable.</p>
          <div class="auth-illustration" aria-hidden="true">
            <div class="orbit orbit-one"></div><div class="orbit orbit-two"></div>
            <div class="auth-card auth-card-main"><span class="tiny-label">SAFE TODAY</span><strong>RM 42.50</strong><span class="tiny-positive">You’re on track</span><div class="auth-progress"><i></i></div></div>
            <div class="auth-card auth-card-float"><span class="sparkle">✦</span><span>Payday forecast</span><strong>Looking steady</strong></div>
            <span class="auth-leaf leaf-one">✳</span><span class="auth-leaf leaf-two">✳</span>
          </div>
        </div>
        <div class="auth-footnote">Small steps today can make payday easier.</div>
      </section>
      <section class="auth-panel">
        <div class="auth-form-wrap">
          <div class="auth-mobile-brand">${brand(true)}</div>
          <span class="eyebrow">${signup ? 'LET’S GET YOU SET UP' : 'WELCOME BACK'}</span>
          <h2 data-auth-heading>${signup ? 'Create your account' : 'Sign in to DuitSense'}</h2>
          <p class="form-intro" data-auth-intro>${signup ? 'Start with your name, email and password.' : 'Pick up where you left off.'}</p>
          ${error ? `<div class="form-error" role="alert">${esc(error)}</div>` : ''}
          ${signup ? `<div class="signup-progress" role="progressbar" aria-label="Account setup" aria-valuemin="1" aria-valuemax="2" aria-valuenow="1"><span></span><span></span><p class="signup-step-label">Step 1 of 2 <b>Account details</b></p></div>` : ''}
          <form id="auth-form" data-form="${signup ? 'signup' : 'login'}" class="stack-form">
            ${signup ? `
              <section class="signup-step" data-signup-step="1" aria-label="Account details">
                <label>Your name<input name="name" autocomplete="name" maxlength="60" placeholder="e.g. Aina Rahman" required></label>
                <label>Email address<input name="email" type="email" autocomplete="email" maxlength="180" placeholder="you@example.com" required></label>
                <label>Password<input name="password" type="password" autocomplete="new-password" minlength="8" placeholder="At least 8 characters" required></label>
                <button class="button button-primary button-full" type="button" data-action="signup-next">Continue <span aria-hidden="true">→</span></button>
              </section>
              <section class="signup-step" data-signup-step="2" aria-label="Payday setup" hidden>
                <div class="form-divider"><span>Your payday picture</span></div>
                <label>Starting balance <span class="label-hint">(RM)</span><input name="opening_balance" inputmode="decimal" type="number" step="0.01" min="0" placeholder="0.00" required></label>
                <label>Next payday<input name="payday_date" type="date" min="${todayISO()}" value="${dateDefault}" required></label>
                <div class="form-row">
                  <label>Protected savings <span class="label-hint">(RM)</span><input name="protected_savings" inputmode="decimal" type="number" step="0.01" min="0" value="0.00" required></label>
                  <label>Savings goal <span class="label-hint">(RM)</span><input name="savings_goal" inputmode="decimal" type="number" step="0.01" min="0" value="0.00" required></label>
                </div>
                <p class="field-note">Your starting balance is what you have available today. You can change these details later.</p>
                <div class="signup-actions">
                  <button class="button button-secondary" type="button" data-action="signup-back">Back</button>
                  <button class="button button-primary" type="submit">Create account <span aria-hidden="true">→</span></button>
                </div>
              </section>
            ` : ''}
            ${!signup ? `
              <label>Email address<input name="email" type="email" autocomplete="email" maxlength="180" placeholder="you@example.com" required></label>
              <label>Password<input name="password" type="password" autocomplete="current-password" minlength="8" placeholder="Your password" required></label>
              <button class="button button-primary button-full" type="submit">Sign in <span aria-hidden="true">→</span></button>
            ` : ''}
          </form>
          <p class="auth-switch">${signup ? 'Already using DuitSense?' : 'New to DuitSense?'} <button type="button" class="text-button" data-auth-mode="${signup ? 'login' : 'signup'}">${signup ? 'Sign in' : 'Create an account'}</button></p>
          <p class="privacy-note"><span>⌑</span> Your data stays in this local app database on this device.</p>
        </div>
      </section>
    </main>`;
}

function navButton([id, label, icon], mobile = false) {
  const unread = id === 'alerts' ? (state?.alerts || []).filter((alert) => !alert.is_read).length : 0;
  return `<button class="nav-link ${activeView === id ? 'active' : ''} ${mobile ? 'mobile-nav-link' : ''}" data-view="${id}" type="button"><span class="nav-icon" aria-hidden="true">${icon}</span><span>${label}</span>${unread ? `<span class="nav-count">${unread > 9 ? '9+' : unread}</span>` : ''}</button>`;
}

function renderShell() {
  const [title, subtitle] = viewMeta[activeView] || viewMeta.overview;
  app.innerHTML = `
    <div class="workspace">
      <aside class="sidebar">
        <a class="sidebar-brand" href="#overview" aria-label="DuitSense overview">${brand()}</a>
        <div class="sidebar-label">YOUR MONEY</div>
        <nav class="primary-nav" aria-label="Main navigation">${navigation.map((item) => navButton(item)).join('')}</nav>
        <div class="sidebar-bottom">
          <button class="nav-link ${activeView === 'settings' ? 'active' : ''}" data-view="settings" type="button"><span class="nav-icon" aria-hidden="true">⚙</span><span>Settings</span></button>
          <div class="sidebar-profile"><span class="avatar">${esc(initials(state.profile.name))}</span><span class="profile-identity"><strong>${esc(state.profile.name)}</strong><small>${esc(state.profile.email)}</small></span><button class="icon-button logout-button" type="button" data-action="logout" aria-label="Reset demo" title="Reset demo">↻</button></div>
        </div>
      </aside>
      <main class="main-area">
        <header class="topbar">
          <div><p class="breadcrumb">DUITSENSE <span>/</span> ${esc(title.toUpperCase())}</p><h1>${esc(title)}</h1><p class="topbar-subtitle">${esc(subtitle)}</p></div>
          <div class="topbar-actions"><span class="today-pill"><span class="status-dot"></span>${dateLabel(todayISO(), { weekday: 'short', day: 'numeric', month: 'short' })}</span><button class="button button-primary add-top-button" type="button" data-action="add-transaction"><span class="plus">+</span> Add entry</button></div>
        </header>
        <section class="view-content" id="view-content"></section>
      </main>
      <nav class="mobile-nav" aria-label="Mobile navigation">${navigation.map((item) => navButton(item, true)).join('')}<button class="nav-link mobile-nav-link ${activeView === 'settings' ? 'active' : ''}" data-view="settings" type="button"><span class="nav-icon" aria-hidden="true">⚙</span><span>Settings</span></button></nav>
    </div>`;
  renderView();
}

function sectionHeading(title, action = '') {
  return `<div class="section-heading"><h2>${title}</h2>${action}</div>`;
}

function metricCard(label, value, note, icon, tone = 'green') {
  return `<article class="metric-card"><div class="metric-top"><span>${label}</span><span class="metric-icon ${tone}">${icon}</span></div><strong>${value}</strong><small>${note}</small></article>`;
}

function alertIcon(kind) {
  return ({ limit: '↻', bill: '▤', shortfall: '!', savings: '◇', unusual: '⌁' })[kind] || '•';
}

function renderDashboard() {
  const f = state.finance;
  const normal = f.forecast.scenarios.find((item) => item.name === 'Normal');
  const remaining = Math.max(0, f.safe_daily_limit_cents - f.today_spent_cents);
  const usage = f.safe_daily_limit_cents > 0 ? Math.min(100, Math.round(f.today_spent_cents * 100 / f.safe_daily_limit_cents)) : (f.today_spent_cents > 0 ? 100 : 0);
  const alerts = state.alerts.filter((item) => !item.is_read).slice(0, 2);
  const upcoming = f.bills.filter((bill) => !bill.paid).sort((a, b) => a.due_date.localeCompare(b.due_date)).slice(0, 3);
  const chartMax = Math.max(1, ...f.daily_history.map((item) => item.spent_cents));
  const chartBars = f.daily_history.map((item) => {
    const height = item.spent_cents ? Math.max(8, Math.round(item.spent_cents * 100 / chartMax)) : 3;
    const today = item.date === f.today;
    return `<div class="chart-column" title="${dateLabel(item.date)} · ${money(item.spent_cents)}"><span class="chart-value">${item.spent_cents ? money(item.spent_cents) : ''}</span><i class="chart-bar ${today ? 'is-today' : ''}" style="height:${height}%"></i><small>${dateLabel(item.date, { day: 'numeric' })}</small></div>`;
  }).join('');
  const confidenceTone = f.forecast.confidence.toLowerCase();

  return `
    <div class="welcome-row"><div><span class="eyebrow">YOUR SNAPSHOT</span><h2>Hi, ${esc(state.profile.name.split(' ')[0])} <span class="wave">✳</span></h2><p>Here’s where things stand until your next payday.</p></div><button class="button button-secondary" type="button" data-view="bills">Plan a bill <span aria-hidden="true">→</span></button></div>
    <section class="balance-hero">
      <div class="balance-copy"><span class="hero-overline"><span class="hero-dot"></span> AVAILABLE UNTIL PAYDAY</span><strong class="hero-amount">${money(f.spendable_cents)}</strong><p>After protected savings and upcoming bills</p><div class="hero-divider"></div><div class="hero-detail"><span>Next payday</span><strong>${dateLabel(f.payday_date, { day: 'numeric', month: 'long' })}</strong><span class="hero-days">${f.days_until_payday} ${f.days_until_payday === 1 ? 'day' : 'days'} away</span></div></div>
      <div class="hero-art" aria-hidden="true"><div class="hero-ring ring-back"></div><div class="hero-ring ring-front"></div><div class="hero-spark">✳</div><div class="hero-note"><span>Small steps</span><strong>add up.</strong></div><div class="hero-leaf">✦</div></div>
    </section>
    <section class="metric-grid">
      ${metricCard('Current balance', money(f.current_balance_cents), 'Including your logged entries', 'RM', 'green')}
      ${metricCard('Safe daily limit', money(f.safe_daily_limit_cents), `${money(remaining)} left after today’s entries`, '↻', 'blue')}
      ${metricCard('Bills before payday', money(f.upcoming_commitments_cents), `${f.bills.filter((bill) => !bill.paid && bill.due_date <= f.payday_date).length} unpaid commitment${f.bills.filter((bill) => !bill.paid && bill.due_date <= f.payday_date).length === 1 ? '' : 's'}`, '▤', 'amber')}
      ${metricCard('Normal forecast', money(normal?.end_balance_cents || 0), `Confidence: ${f.forecast.confidence.toLowerCase()}`, '⌁', 'plum')}
    </section>
    <div class="dashboard-grid">
      <section class="panel chart-panel">
        ${sectionHeading('Spending rhythm', '<span class="panel-period">LAST 14 DAYS</span>')}
        <div class="chart-summary"><strong>${money(f.today_spent_cents)}</strong><span>recorded today</span><span class="chart-legend"><i></i> Spending</span></div>
        <div class="chart-plot">${chartBars}</div>
        ${f.forecast.history_days < 5 ? `<p class="data-hint"><span>i</span> Add a few days of spending to make your forecast more personal.</p>` : ''}
      </section>
      <section class="panel safe-panel">
        ${sectionHeading('Today’s safe limit', '<span class="tiny-tag">DAILY</span>')}
        <div class="limit-value"><strong>${money(f.safe_daily_limit_cents)}</strong><span>${usage}% used</span></div>
        <div class="progress-track"><span style="width:${usage}%" class="${usage >= 80 ? 'progress-warn' : ''}"></span></div>
        <div class="limit-scale"><span>${money(f.today_spent_cents)} spent</span><span>${money(f.safe_daily_limit_cents)} limit</span></div>
        <div class="safe-tip"><span class="tip-icon">✳</span><p>${usage >= 80 ? 'You’re close to today’s limit. Check your plans before spending more.' : 'You’re within your calculated limit. Keep logging spending to sharpen your forecast.'}</p></div>
        <button class="text-link" type="button" data-view="forecast">View payday forecast <span>→</span></button>
      </section>
    </div>
    <div class="dashboard-grid lower-grid">
      <section class="panel list-panel">
        ${sectionHeading('Recent activity', '<button class="text-link" type="button" data-view="activity">See all <span>→</span></button>')}
        ${f.transactions.length ? `<div class="activity-list">${f.transactions.slice(0, 5).map(transactionRow).join('')}</div>` : `<div class="empty-state compact-empty"><span class="empty-icon">↻</span><strong>No spending logged yet</strong><p>Add your first entry to start seeing your money picture.</p><button class="button button-secondary" data-action="add-transaction" type="button">Add your first entry</button></div>`}
      </section>
      <section class="panel list-panel">
        ${sectionHeading('Coming up', '<button class="text-link" type="button" data-view="bills">Manage <span>→</span></button>')}
        ${upcoming.length ? `<div class="upcoming-list">${upcoming.map((bill) => `<div class="upcoming-item"><span class="bill-icon">▤</span><span class="upcoming-name"><strong>${esc(bill.name)}</strong><small>Due ${dateLabel(bill.due_date, { day: 'numeric', month: 'short' })}</small></span><strong>${money(bill.amount_cents)}</strong></div>`).join('')}</div>` : `<div class="empty-state compact-empty"><span class="empty-icon">▤</span><strong>No bills due before payday</strong><p>Add bills or subscriptions so your safe limit can account for them.</p></div>`}
      </section>
    </div>
    ${alerts.length ? `<section class="alert-preview"><div class="alert-preview-icon">${alertIcon(alerts[0].kind)}</div><div><strong>${esc(alerts[0].title)}</strong><p>${esc(alerts[0].message)}</p></div><button type="button" class="text-link" data-view="alerts">Review alerts →</button></section>` : ''}
    <p class="disclaimer">DuitSense estimates are based on the information you enter. Forecasts are guidance, not guarantees.</p>`;
}

function transactionRow(item, showDelete = false) {
  const isIncome = item.kind === 'income';
  const icon = item.category === 'Food & drink' ? '♨' : item.category === 'Transport' ? '↻' : item.category === 'Bills' ? '▤' : item.category === 'Education' ? '⌑' : item.category === 'Health' ? '✚' : item.category === 'Shopping' ? '◈' : item.category === 'Entertainment' ? '✦' : isIncome ? '＋' : '•';
  return `<div class="activity-item"><span class="activity-icon ${isIncome ? 'income-icon' : ''}">${icon}</span><span class="activity-info"><strong>${esc(item.note || item.category)}</strong><small>${esc(item.category)} <span>·</span> ${dateLabel(item.occurred_on, { day: 'numeric', month: 'short' })}</small></span><strong class="activity-amount ${isIncome ? 'amount-positive' : ''}">${money(isIncome ? item.amount_cents : -item.amount_cents, { signed: true })}</strong>${showDelete && !item.source_bill_id ? `<button class="icon-button delete-button" type="button" data-action="delete-transaction" data-id="${item.id}" aria-label="Delete ${esc(item.note)}">×</button>` : ''}</div>`;
}

function renderActivity() {
  const transactions = state.finance.transactions;
  const income = transactions.filter((item) => item.kind === 'income').reduce((sum, item) => sum + item.amount_cents, 0);
  const expenses = transactions.filter((item) => item.kind === 'expense').reduce((sum, item) => sum + item.amount_cents, 0);
  return `
    <div class="page-intro"><div><span class="eyebrow">MODULE 2 · SPENDING</span><h2>Your activity, all in one place</h2><p>Record expenses and income or import bank transaction notifications. Your entries update your balance, daily limit, and forecast.</p></div><button class="button button-primary" type="button" data-action="add-transaction"><span class="plus">+</span> Add entry</button></div>
    <div class="metric-grid summary-grid">
      ${metricCard('Logged expenses', money(expenses), 'Latest 100 entries shown', '↘', 'amber')}
      ${metricCard('Logged income', money(income), 'Latest 100 entries shown', '↻', 'green')}
      ${metricCard('Entries recorded', String(transactions.length), 'Most recent entries shown first', '≡', 'blue')}
    </div>
    <section class="email-import-banner"><div class="email-import-icon">✉</div><div><strong>Import a transaction from your bank notification</strong><p>Paste the message, check the suggested details, and approve it before it reaches your transaction history. ${Number(state.email_import_count || 0)} ${Number(state.email_import_count || 0) === 1 ? 'email imported' : 'emails imported'} so far.</p></div><button class="button button-secondary" type="button" data-action="import-email">Import email <span>→</span></button></section>
    <section class="panel table-panel">${sectionHeading('Transaction history', `<span class="panel-period">${transactions.length} ENTRIES</span>`)}
      ${transactions.length ? `<div class="activity-list full-activity">${transactions.map((item) => transactionRow(item, true)).join('')}</div>` : `<div class="empty-state"><span class="empty-icon">↻</span><strong>Your history starts here</strong><p>Record expenses or income to build a useful picture of your spending.</p><button class="button button-secondary" type="button" data-action="add-transaction">Add an entry</button></div>`}
    </section>
    <p class="disclaimer">An entry dated on or after your setup date changes your calculated current balance. Earlier entries help build history without changing the starting balance.</p>`;
}

function renderBills() {
  const bills = state.finance.bills;
  const unpaid = bills.filter((bill) => !bill.paid);
  const paid = bills.filter((bill) => bill.paid);
  const savingsActivity = state.savings_activity || [];
  const protectedSavings = state.finance.protected_savings_cents;
  const savingsGoal = state.finance.savings_goal_cents;
  const savingsProgress = savingsGoal > 0 ? Math.min(100, Math.round(protectedSavings / savingsGoal * 100)) : 0;
  return `
    <div class="page-intro"><div><span class="eyebrow">MODULE 2 · BILLS & SAVINGS</span><h2>Plan ahead for payments</h2><p>Track upcoming bills and protect savings so your spendable balance stays clear.</p></div></div>
    <div class="bill-summary-row">
      <article class="bill-summary-card"><span>UNPAID BEFORE PAYDAY</span><strong>${money(state.finance.upcoming_commitments_cents)}</strong><small>Included in your safe daily limit</small></article>
      <article class="bill-summary-card savings-card"><span>PROTECTED SAVINGS</span><strong>${money(protectedSavings)}</strong><small>${savingsGoal > 0 ? `${savingsProgress}% of ${money(savingsGoal)} goal` : 'Kept out of your spendable balance'}</small>${savingsGoal > 0 ? `<div class="progress-track savings-progress"><span style="width:${savingsProgress}%"></span></div>` : ''}<button class="button button-small button-secondary savings-movement-button" type="button" data-action="add-savings">Record movement</button><button class="text-link" type="button" data-view="settings">Update savings goal <span>→</span></button></article>
    </div>
    <div class="content-two-col bills-layout">
      <section class="panel list-panel">${sectionHeading(`Upcoming payments <span class="heading-count">${unpaid.length}</span>`)}
        ${unpaid.length ? `<div class="bill-list">${unpaid.map((bill) => billRow(bill)).join('')}</div>` : `<div class="empty-state"><span class="empty-icon">▤</span><strong>You’re clear for now</strong><p>Add an upcoming bill or subscription so it is included in your payday plan.</p></div>`}
        ${paid.length ? `<div class="subsection-title"><span>Paid</span><span class="panel-period">${paid.length}</span></div><div class="bill-list paid-bill-list">${paid.map((bill) => billRow(bill)).join('')}</div>` : ''}
      </section>
      <section class="panel form-panel">${sectionHeading('Add a bill or subscription')}
        <form data-form="bill" class="stack-form compact-form">
          <label>Bill or service name<input name="name" maxlength="100" placeholder="e.g. Mobile plan" required></label>
          <label>Amount <span class="label-hint">(RM)</span><input name="amount" type="number" inputmode="decimal" step="0.01" min="0.01" placeholder="0.00" required></label>
          <label>Next due date<input name="due_date" type="date" value="${todayISO()}" required></label>
          <label>Payment schedule<select name="cadence"><option>One-off</option><option>Monthly</option><option>Weekly</option></select></label>
          <p class="field-note">Recurring schedules are saved for reference. Add the next due date when a recurring bill renews.</p>
          <button class="button button-primary button-full" type="submit">Add to my plan <span>→</span></button>
        </form>
      </section>
    </div>
    <section class="panel list-panel savings-history">${sectionHeading('Savings activity', `<span class="panel-period">${savingsActivity.length} RECORDS</span>`)}
      ${savingsActivity.length ? `<div class="activity-list">${savingsActivity.map(savingsActivityRow).join('')}</div>` : `<div class="empty-state compact-empty"><span class="empty-icon">◇</span><strong>No savings activity yet</strong><p>Record a deposit or withdrawal to keep your protected savings balance up to date.</p></div>`}
    </section>`;
}

function savingsActivityRow(item) {
  const deposited = item.direction === 'deposit';
  return `<article class="activity-item"><span class="activity-icon ${deposited ? 'income-icon' : ''}">${deposited ? '↻' : '↘'}</span><div class="activity-info"><strong>${esc(item.note || (deposited ? 'Savings contribution' : 'Savings withdrawal'))}</strong><small>${deposited ? 'Added to protected savings' : 'Taken from protected savings'} <span>·</span> ${dateLabel(item.occurred_on)}</small></div><span class="activity-amount ${deposited ? 'amount-positive' : ''}">${deposited ? '+' : '−'}${money(item.amount_cents)}</span></article>`;
}

function billRow(bill) {
  const isPaid = Boolean(bill.paid);
  const days = daysUntil(bill.due_date);
  const status = isPaid ? 'Paid' : days < 0 ? `${Math.abs(days)} days overdue` : days === 0 ? 'Due today' : days === 1 ? 'Due tomorrow' : `Due in ${days} days`;
  return `<article class="bill-row ${isPaid ? 'bill-paid' : ''}"><span class="bill-icon">${isPaid ? '✓' : '▤'}</span><div class="bill-main"><strong>${esc(bill.name)}</strong><small>${esc(bill.cadence)} <span>·</span> ${dateLabel(bill.due_date, { day: 'numeric', month: 'short', year: 'numeric' })}</small></div><div class="bill-amount"><strong>${money(bill.amount_cents)}</strong><small class="${days <= 2 && !isPaid ? 'due-soon' : ''}">${status}</small></div><div class="bill-actions">${!isPaid ? `<button class="button button-small button-secondary" type="button" data-action="toggle-bill" data-id="${bill.id}" data-paid="true">Mark paid</button>` : `<button class="button button-small button-quiet" type="button" data-action="toggle-bill" data-id="${bill.id}" data-paid="false">Undo</button>`}<button class="icon-button delete-button" type="button" data-action="delete-bill" data-id="${bill.id}" aria-label="Delete ${esc(bill.name)}">×</button></div></article>`;
}

function renderForecast() {
  const f = state.finance;
  const forecast = f.forecast;
  const scenarios = forecast.scenarios;
  const evaluation = forecast.evaluation;
  const maxSpend = Math.max(1, ...scenarios.map((item) => item.projected_spend_cents));
  const confidenceClass = forecast.confidence.toLowerCase();
  return `
    <div class="page-intro"><div><span class="eyebrow">MODULE 1 · FORECASTING</span><h2>See how your choices may add up</h2><p>These estimates use your logged expenses and the time left until your next payday.</p></div><span class="confidence-pill confidence-${confidenceClass}"><i></i> ${forecast.confidence} confidence</span></div>
    <section class="forecast-hero panel"><div class="forecast-copy"><span class="hero-overline dark-overline">NORMAL SPENDING OUTLOOK</span><strong>${money(forecast.projected_end_balance_cents)}</strong><p>Estimated balance after upcoming bills and expected spending, on ${dateLabel(f.payday_date, { day: 'numeric', month: 'long' })}.</p><div class="forecast-meta"><span>Average logged spend</span><b>${money(forecast.average_daily_spend_cents)} / day</b><span>Remaining days</span><b>${Math.max(0, f.days_until_payday - 1)} days</b></div></div><div class="forecast-emblem" aria-hidden="true"><span>✳</span><i></i><b></b></div></section>
    <div class="forecast-disclaimer"><span class="info-badge">i</span><p><strong>How to read this:</strong> your forecast is a planning estimate, not a promise. It gets more personal as you record spending across more days. Right now it uses ${forecast.history_days} day${forecast.history_days === 1 ? '' : 's'} with recorded expenses.</p></div>
    ${sectionHeading('Compare spending scenarios')}
    <div class="scenario-grid">${scenarios.map((scenario, index) => {
      const names = { Careful: 'A little more careful', Normal: 'Your recent pattern', Excessive: 'A higher-spend period' };
      const descriptions = { Careful: 'Spend about 20% less than your recent daily average.', Normal: 'Continue around your recent daily average.', Excessive: 'Spend about 25% more than your recent daily average.' };
      return `<article class="scenario-card scenario-${scenario.name.toLowerCase()} ${scenario.at_risk ? 'scenario-risk' : ''}"><div class="scenario-top"><span class="scenario-number">0${index + 1}</span><span class="scenario-label">${scenario.at_risk ? 'NEEDS ATTENTION' : 'SCENARIO'}</span></div><h3>${names[scenario.name]}</h3><p>${descriptions[scenario.name]}</p><div class="scenario-bar"><i style="width:${Math.max(6, Math.round(scenario.projected_spend_cents * 100 / maxSpend))}%"></i></div><div class="scenario-stats"><span>Est. daily spend</span><strong>${money(scenario.daily_spend_cents)}</strong><span>Est. left on payday</span><strong class="${scenario.at_risk ? 'text-danger' : ''}">${money(scenario.end_balance_cents)}</strong></div>${scenario.at_risk ? `<div class="scenario-warning">May dip into protected savings</div>` : ''}</article>`;
    }).join('')}</div>
    <section class="panel evaluation-panel">${sectionHeading('Forecast accuracy check', `<span class="panel-period">${evaluation.samples ? `${evaluation.samples} BACKTEST DAYS` : 'BUILDING HISTORY'}</span>`)}
      ${evaluation.samples ? `<div class="evaluation-grid"><div><span>MAE</span><strong>${money(evaluation.mae_cents)}</strong><small>Average absolute error</small></div><div><span>RMSE</span><strong>${money(evaluation.rmse_cents)}</strong><small>Highlights larger misses</small></div><p>These compare a simple 7-day rolling-average baseline with recorded daily spending. They appear after enough history is available; missing recorded days are treated as RM0.</p></div>` : `<p class="evaluation-empty">DuitSense needs at least eight days of past dates before it can compare a 7-day baseline with recorded spending.</p>`}
    </section>
    <section class="panel forecast-note"><span class="tip-icon">✳</span><div><strong>Want a more reliable forecast?</strong><p>Log spending regularly and keep your payday and upcoming bills up to date. DuitSense uses your recorded activity, so missing entries can change the estimate.</p></div><button class="text-link" type="button" data-action="add-transaction">Add spending <span>→</span></button></section>`;
}

function renderAlerts() {
  const alerts = state.alerts;
  const unread = alerts.filter((item) => !item.is_read).length;
  return `
    <div class="page-intro"><div><span class="eyebrow">MODULE 3 · SMART NOTIFICATIONS</span><h2>Timely reminders, in one place</h2><p>Alerts are based on the budget details and forecast you have entered.</p></div>${unread ? `<button class="button button-secondary" type="button" data-action="mark-alerts-read">Mark all read</button>` : ''}</div>
    <section class="panel alerts-panel">${sectionHeading(`Alert history <span class="heading-count">${alerts.length}</span>`)}
      ${alerts.length ? `<div class="alert-list">${alerts.map((alert) => `<article class="alert-row ${alert.is_read ? 'alert-read' : 'alert-unread'}"><span class="alert-kind-icon alert-kind-${esc(alert.kind)}">${alertIcon(alert.kind)}</span><div class="alert-main"><strong>${esc(alert.title)}</strong><p>${esc(alert.message)}</p><small>${dateLabel(alert.created_at.slice(0, 10), { day: 'numeric', month: 'short' })} · ${new Date(alert.created_at).toLocaleTimeString('en-MY', { hour: 'numeric', minute: '2-digit' })}</small></div>${alert.is_read ? '' : '<i class="unread-dot" title="Unread"></i>'}</article>`).join('')}</div>` : `<div class="empty-state"><span class="empty-icon">◉</span><strong>You’re all caught up</strong><p>When a bill is near, your limit is close, or your forecast needs attention, it will appear here.</p><button class="button button-secondary" type="button" data-view="settings">Review alert settings</button></div>`}
    </section>
    <div class="channels-note"><span class="channels-icon">⌁</span><p><strong>In-app alerts are active.</strong> Push and email delivery can be connected after the project’s notification provider is configured.</p><button class="text-link" type="button" data-view="settings">Preferences <span>→</span></button></div>`;
}

function renderSettings() {
  const p = state.profile;
  const notifications = p.notifications;
  return `
    <div class="page-intro"><div><span class="eyebrow">YOUR DUITSENSE PROFILE</span><h2>Make the plan yours</h2><p>Keep your payday and savings details current so the estimates stay useful.</p></div></div>
    <div class="settings-grid">
      <section class="panel form-panel">${sectionHeading('Profile & payday')}
        <form data-form="settings" class="stack-form compact-form">
          <label>Your name<input name="name" value="${esc(p.name)}" maxlength="60" required></label>
          <label>Email address<input value="${esc(p.email)}" disabled><small class="input-hint">Email is used for sign-in in this local version.</small></label>
          <label>Next payday<input name="payday_date" type="date" min="${todayISO()}" value="${esc(p.payday_date)}" required></label>
          <div class="form-row"><label>Protected savings <span class="label-hint">(RM)</span><input name="protected_savings" type="number" inputmode="decimal" step="0.01" min="0" value="${(p.protected_savings_cents / 100).toFixed(2)}" required></label><label>Savings goal <span class="label-hint">(RM)</span><input name="savings_goal" type="number" inputmode="decimal" step="0.01" min="0" value="${(p.savings_goal_cents / 100).toFixed(2)}" required></label></div>
          <div class="setting-note"><span>i</span><p>Your starting balance is ${money(state.finance.current_balance_cents)} now. Log income and expenses to keep it updated.</p></div>
          <button class="button button-primary" type="submit">Save changes <span>→</span></button>
        </form>
      </section>
      <section class="panel preferences-panel">${sectionHeading('Alert preferences')}
        <p class="settings-intro">Choose which in-app alerts DuitSense should keep in your history.</p>
        <form data-form="preferences" class="preference-list">
          ${preferenceRow('limit', 'Daily limit', 'When you use most of your safe daily amount.', notifications.limit)}
          ${preferenceRow('bill', 'Bills due soon', 'A reminder for unpaid bills due in the next three days.', notifications.bill)}
          ${preferenceRow('shortfall', 'Forecast shortfall', 'When your normal forecast may reach protected savings.', notifications.shortfall)}
          ${preferenceRow('savings', 'Savings goal', 'When protected savings are below your target.', notifications.savings)}
          ${preferenceRow('unusual', 'Unusual spending', 'When today is much higher than your recent daily average.', notifications.unusual)}
          <button class="button button-primary" type="submit">Save alert preferences <span>→</span></button>
        </form>
        <div class="privacy-card"><span class="privacy-shield">⌑</span><div><strong>Browser demo</strong><p>Only use fictional details. Changes stay in this tab. <button type="button" class="button button-secondary" data-action="logout">Reset demo</button></p></div></div>
      </section>
    </div>`;
}

function preferenceRow(key, title, description, checked) {
  return `<label class="preference-row"><span><strong>${title}</strong><small>${description}</small></span><input type="checkbox" name="${key}" ${checked ? 'checked' : ''}><i aria-hidden="true"></i></label>`;
}

function renderView() {
  const view = document.getElementById('view-content');
  if (!view || !state) return;
  const renderers = { overview: renderDashboard, activity: renderActivity, bills: renderBills, forecast: renderForecast, alerts: renderAlerts, settings: renderSettings };
  view.innerHTML = (renderers[activeView] || renderDashboard)();
}

function openTransactionModal(kind = 'expense') {
  const isIncome = kind === 'income';
  const categoryMarkup = isIncome
    ? '<option value="Income">Income</option>'
    : `<option value="Auto">Auto-categorise</option>${categoryOptions.map((item) => `<option value="${esc(item)}">${esc(item)}</option>`).join('')}`;
  modalHost.innerHTML = `
    <div class="modal-backdrop" data-action="close-modal">
      <section class="modal-card" role="dialog" aria-modal="true" aria-labelledby="entry-title">
        <div class="modal-header"><div><span class="eyebrow">${isIncome ? 'MONEY IN' : 'MONEY OUT'}</span><h2 id="entry-title">Add ${isIncome ? 'income' : 'an expense'}</h2></div><button class="icon-button modal-close" type="button" data-action="close-modal" aria-label="Close">×</button></div>
        <form data-form="transaction" class="stack-form compact-form">
          <div class="segmented-control"><button type="button" data-transaction-kind="expense" class="${!isIncome ? 'selected' : ''}">Expense</button><button type="button" data-transaction-kind="income" class="${isIncome ? 'selected' : ''}">Income</button></div>
          <input type="hidden" name="kind" value="${isIncome ? 'income' : 'expense'}">
          <label>Description<input name="note" maxlength="100" placeholder="e.g. Lunch on campus" required autofocus></label>
          <div class="form-row"><label>Amount <span class="label-hint">(RM)</span><input name="amount" type="number" inputmode="decimal" step="0.01" min="0.01" placeholder="0.00" required></label><label>Category<select name="category">${categoryMarkup}</select></label></div>
          <label>Date<input name="occurred_on" type="date" value="${todayISO()}" required></label>
          <p class="field-note">Your balance and forecast update when you save this entry.</p>
          <div class="modal-actions"><button class="button button-secondary" type="button" data-action="close-modal">Cancel</button><button class="button button-primary" type="submit">Save entry <span>→</span></button></div>
        </form>
      </section>
    </div>`;
  window.setTimeout(() => modalHost.querySelector('input[name="note"]')?.focus(), 30);
}

function openEmailImportModal(subject = '', rawEmail = '') {
  emailImportDraft = null;
  renderEmailPasteStep(subject, rawEmail);
}

function openSavingsModal() {
  modalHost.innerHTML = `
    <div class="modal-backdrop" data-action="close-modal">
      <section class="modal-card savings-movement-modal" role="dialog" aria-modal="true" aria-labelledby="savings-movement-title">
        <div class="modal-header"><div><span class="eyebrow">BILLS & SAVINGS</span><h2 id="savings-movement-title">Record savings activity</h2></div><button class="icon-button modal-close" type="button" data-action="close-modal" aria-label="Close">×</button></div>
        <p class="email-import-intro">Deposits move available money into protected savings. Withdrawals release money from the protected amount.</p>
        <form data-form="savings" class="stack-form compact-form">
          <label>Movement<select name="direction"><option value="deposit">Deposit into savings</option><option value="withdrawal">Withdraw from savings</option></select></label>
          <label>Amount <span class="label-hint">(RM)</span><input name="amount" type="number" inputmode="decimal" step="0.01" min="0.01" placeholder="0.00" required></label>
          <label>Description <span class="label-hint">(optional)</span><input name="note" maxlength="100" placeholder="e.g. Monthly savings top-up"></label>
          <label>Date<input name="occurred_on" type="date" value="${todayISO()}" required></label>
          <p class="field-note">Deposits cannot exceed money outside protected savings. Withdrawals cannot exceed your protected savings balance.</p>
          <div class="modal-actions"><button class="button button-secondary" type="button" data-action="close-modal">Cancel</button><button class="button button-primary" type="submit">Save movement <span>→</span></button></div>
        </form>
      </section>
    </div>`;
  window.setTimeout(() => modalHost.querySelector('input[name="amount"]')?.focus(), 30);
}

function renderEmailPasteStep(subject = '', rawEmail = '') {
  modalHost.innerHTML = `
    <div class="modal-backdrop" data-action="close-modal">
      <section class="modal-card email-import-modal" role="dialog" aria-modal="true" aria-labelledby="email-import-title">
        <div class="modal-header"><div><span class="eyebrow">BANK EMAIL · PROTOTYPE</span><h2 id="email-import-title">Import a transaction</h2></div><button class="icon-button modal-close" type="button" data-action="close-modal" aria-label="Close">×</button></div>
        <p class="email-import-intro">Use a fictitious notification only. DuitSense will suggest the amount, date, and description for you to review.</p>
        <form data-form="email-parse" class="stack-form compact-form">
          <label>Email subject <span class="label-hint">(optional)</span><input name="subject" maxlength="200" value="${esc(subject)}" placeholder="e.g. Transaction alert"></label>
          <label>Notification text<textarea name="raw_email" rows="7" maxlength="12000" placeholder="Paste the bank transaction notification here" required>${esc(rawEmail)}</textarea></label>
          <div class="privacy-note email-privacy"><span>◈</span><p><strong>Prototype privacy:</strong> message text is used only to suggest fields and is not saved in the database. Only the approved finance record and a one-way duplicate check are kept.</p></div>
          <div class="modal-actions"><button class="button button-secondary" type="button" data-action="close-modal">Cancel</button><button class="button button-primary" type="submit">Review details <span>→</span></button></div>
        </form>
      </section>
    </div>`;
  window.setTimeout(() => modalHost.querySelector('textarea[name="raw_email"]')?.focus(), 30);
}

function renderEmailReview(candidate) {
  const kindOptions = [
    ['expense', 'Expense'], ['income', 'Income'],
    ['savings_deposit', 'Savings deposit'], ['savings_withdrawal', 'Savings withdrawal'],
  ];
  const categoryOptionsMarkup = `<option value="Auto">Auto-categorise</option>${categoryOptions.map((item) => `<option value="${esc(item)}">${esc(item)}</option>`).join('')}<option value="Income">Income</option>`;
  const billOptions = candidate.bill_options || [];
  const billOptionsMarkup = `<option value="">No bill match — record as a regular expense</option>${billOptions.map((bill) => `<option value="${bill.id}" ${Number(candidate.suggested_bill_id) === Number(bill.id) ? 'selected' : ''}>${esc(bill.name)} · ${money(bill.amount_cents)} · due ${dateLabel(bill.due_date, { day: 'numeric', month: 'short' })}</option>`).join('')}`;
  modalHost.innerHTML = `
    <div class="modal-backdrop" data-action="close-modal">
      <section class="modal-card email-import-modal" role="dialog" aria-modal="true" aria-labelledby="email-review-title">
        <div class="modal-header"><div><span class="eyebrow">CHECK BEFORE SAVING</span><h2 id="email-review-title">Review transaction details</h2></div><button class="icon-button modal-close" type="button" data-action="close-modal" aria-label="Close">×</button></div>
        <p class="email-import-intro">These are suggestions only. Correct anything that does not match your bank notification.</p>
        ${candidate.duplicate ? '<div class="import-warning" role="alert"><strong>Already imported</strong><span>This same notification is already in your tracker, so it cannot be saved again.</span></div>' : ''}
        <form data-form="email-import-review" class="stack-form compact-form">
          <div class="form-row"><label>Record as<select name="kind">${kindOptions.map(([value, title]) => `<option value="${value}" ${candidate.kind === value ? 'selected' : ''}>${title}</option>`).join('')}</select></label><label>Amount <span class="label-hint">(RM)</span><input name="amount" type="number" inputmode="decimal" step="0.01" min="0.01" value="${esc(candidate.amount)}" placeholder="0.00" required></label></div>
          <label>Merchant or description<input name="note" maxlength="100" value="${esc(candidate.note)}" placeholder="e.g. Campus cafe" required></label>
          <div class="form-row"><label>Transaction date<input name="occurred_on" type="date" value="${esc(candidate.occurred_on || todayISO())}" required></label><label>Category<select name="category">${categoryOptionsMarkup}</select></label></div>
          <label class="bill-match-field" ${candidate.kind === 'expense' ? '' : 'hidden'}>Match a planned payment<select name="bill_id">${billOptionsMarkup}</select><span class="field-note">Choose a bill only when this email confirms its full payment. The amount must match exactly.</span></label>
          <p class="field-note">${candidate.amount_found ? 'Amount detected.' : 'Amount not detected; enter it yourself.'} ${candidate.date_found ? 'Date detected.' : 'No date detected; today is prefilled.'}</p>
          <label class="import-confirm"><input type="checkbox" name="confirmed" required ${candidate.duplicate ? 'disabled' : ''}><span>I checked the details and want to add this record.</span></label>
          <div class="modal-actions"><button class="button button-secondary" type="button" data-action="email-import-back">Back</button><button class="button button-primary" type="submit" ${candidate.duplicate ? 'disabled' : ''}>Save to tracker <span>→</span></button></div>
        </form>
      </section>
    </div>`;
  const category = modalHost.querySelector('select[name="category"]');
  if (category) category.value = candidate.category || 'Auto';
  const kind = modalHost.querySelector('select[name="kind"]');
  if (kind?.value === 'income' && category) category.value = 'Income';
}

function closeModal() {
  modalHost.innerHTML = '';
  emailImportDraft = null;
}

async function useUpdatedData(result) {
  state = result.data || result;
  closeModal();
  renderShell();
}

function showAuthError(message) {
  const formError = document.querySelector('.form-error');
  if (formError) formError.textContent = message;
  else {
    const form = document.getElementById('auth-form');
    form?.insertAdjacentHTML('beforebegin', `<div class="form-error" role="alert">${esc(message)}</div>`);
  }
}

function setSignupStep(form, step) {
  if (!form) return;
  const showPayday = step === 2;
  const accountStep = form.querySelector('[data-signup-step="1"]');
  const paydayStep = form.querySelector('[data-signup-step="2"]');
  const wrap = form.closest('.auth-form-wrap');
  const progress = wrap?.querySelector('.signup-progress');
  const label = progress?.querySelector('.signup-step-label');
  const heading = wrap?.querySelector('[data-auth-heading]');
  const intro = wrap?.querySelector('[data-auth-intro]');
  if (!accountStep || !paydayStep || !progress || !label) return;

  accountStep.hidden = showPayday;
  paydayStep.hidden = !showPayday;
  progress.classList.toggle('is-step-two', showPayday);
  progress.setAttribute('aria-valuenow', String(step));
  label.innerHTML = showPayday ? 'Step 2 of 2 <b>Payday setup</b>' : 'Step 1 of 2 <b>Account details</b>';
  if (heading) heading.textContent = showPayday ? 'Set up your payday' : 'Create your account';
  if (intro) intro.textContent = showPayday
    ? 'Add a starting balance and savings goal. You can change these details later.'
    : 'Start with your name, email and password.';
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function handleSubmit(event) {
  const form = event.target.closest('form[data-form]');
  if (!form) return;
  event.preventDefault();
  if (form.dataset.form === 'signup' && !form.querySelector('[data-signup-step="1"]')?.hidden) {
    form.querySelector('[data-action="signup-next"]')?.click();
    return;
  }
  const data = new FormData(form);
  const formType = form.dataset.form;
  const submit = form.querySelector('[type="submit"]');
  if (submit) {
    submit.disabled = true;
    submit.classList.add('is-loading');
  }
  try {
    let result;
    if (formType === 'signup') {
      result = await request('/api/register', { method: 'POST', body: {
        name: data.get('name'), email: data.get('email'), password: data.get('password'),
        opening_balance: data.get('opening_balance'), payday_date: data.get('payday_date'),
        protected_savings: data.get('protected_savings'), savings_goal: data.get('savings_goal'),
      }});
      state = result.data;
      activeView = 'overview';
      renderShell();
      toast('Your DuitSense account is ready.');
      return;
    }
    if (formType === 'login') {
      result = await request('/api/login', { method: 'POST', body: { email: data.get('email'), password: data.get('password') } });
      state = result.data;
      activeView = 'overview';
      renderShell();
      toast(`Welcome back, ${state.profile.name.split(' ')[0]}.`);
      return;
    }
    if (formType === 'transaction') {
      result = await request('/api/transactions', { method: 'POST', body: {
        kind: data.get('kind'), amount: data.get('amount'), category: data.get('category'),
        note: data.get('note'), occurred_on: data.get('occurred_on'),
      }});
      await useUpdatedData(result);
      toast('Entry saved and your plan updated.');
      return;
    }
    if (formType === 'bill') {
      result = await request('/api/bills', { method: 'POST', body: {
        name: data.get('name'), amount: data.get('amount'), due_date: data.get('due_date'), cadence: data.get('cadence'),
      }});
      await useUpdatedData(result);
      toast('Payment added to your plan.');
      return;
    }
    if (formType === 'savings') {
      result = await request('/api/savings', { method: 'POST', body: {
        direction: data.get('direction'), amount: data.get('amount'), note: data.get('note'),
        occurred_on: data.get('occurred_on'),
      }});
      await useUpdatedData(result);
      toast('Savings activity saved and protected savings updated.');
      return;
    }
    if (formType === 'email-parse') {
      const subject = data.get('subject') || '';
      const rawEmail = data.get('raw_email') || '';
      const result = await request('/api/email/parse', { method: 'POST', body: { subject, raw_email: rawEmail } });
      emailImportDraft = { subject, raw_email: rawEmail };
      renderEmailReview(result.candidate);
      return;
    }
    if (formType === 'email-import-review') {
      if (!emailImportDraft) throw new Error('Please start the email import again.');
      result = await request('/api/email/import', { method: 'POST', body: {
        subject: emailImportDraft.subject, raw_email: emailImportDraft.raw_email,
        kind: data.get('kind'), amount: data.get('amount'), note: data.get('note'),
        occurred_on: data.get('occurred_on'), category: data.get('category'), bill_id: data.get('bill_id'),
        confirmed: form.elements.confirmed.checked,
      }});
      const savedKind = data.get('kind');
      await useUpdatedData(result);
      toast(savedKind.startsWith('savings_') ? 'Savings activity saved and protected savings updated.' : 'Transaction saved and your plan updated.');
      return;
    }
    if (formType === 'settings') {
      result = await request('/api/profile', { method: 'PUT', body: {
        name: data.get('name'), payday_date: data.get('payday_date'),
        protected_savings: data.get('protected_savings'), savings_goal: data.get('savings_goal'),
      }});
      await useUpdatedData(result);
      toast('Your profile has been updated.');
      return;
    }
    if (formType === 'preferences') {
      const prefs = Object.fromEntries(['limit', 'bill', 'shortfall', 'savings', 'unusual'].map((key) => [key, form.elements[key].checked]));
      const current = state.profile;
      result = await request('/api/profile', { method: 'PUT', body: {
        name: current.name, payday_date: current.payday_date,
        protected_savings: (current.protected_savings_cents / 100).toFixed(2),
        savings_goal: (current.savings_goal_cents / 100).toFixed(2), notifications: prefs,
      }});
      await useUpdatedData(result);
      activeView = 'settings';
      renderShell();
      toast('Alert preferences saved.');
    }
  } catch (error) {
    if (formType === 'signup' || formType === 'login') showAuthError(error.message);
    else toast(error.message, 'error');
  } finally {
    if (submit?.isConnected) {
      submit.disabled = false;
      submit.classList.remove('is-loading');
    }
  }
}

async function handleClick(event) {
  const viewButton = event.target.closest('[data-view]');
  if (viewButton) {
    activeView = viewButton.dataset.view;
    renderShell();
    return;
  }
  const authMode = event.target.closest('[data-auth-mode]');
  if (authMode) {
    renderAuth(authMode.dataset.authMode);
    return;
  }
  const kindButton = event.target.closest('[data-transaction-kind]');
  if (kindButton) {
    const previous = modalHost.querySelector('[data-form="transaction"]');
    const saved = previous ? Object.fromEntries(new FormData(previous).entries()) : {};
    openTransactionModal(kindButton.dataset.transactionKind);
    const next = modalHost.querySelector('[data-form="transaction"]');
    if (saved.note) next.elements.note.value = saved.note;
    if (saved.amount) next.elements.amount.value = saved.amount;
    if (saved.occurred_on) next.elements.occurred_on.value = saved.occurred_on;
    return;
  }
  const action = event.target.closest('[data-action]');
  if (!action) return;
  switch (action.dataset.action) {
    case 'signup-next': {
      const form = action.closest('[data-form="signup"]');
      const firstInvalid = form?.querySelector('[data-signup-step="1"] :invalid');
      if (firstInvalid) {
        firstInvalid.reportValidity();
        return;
      }
      document.activeElement?.blur();
      setSignupStep(form, 2);
      break;
    }
    case 'signup-back':
      document.activeElement?.blur();
      setSignupStep(action.closest('[data-form="signup"]'), 1);
      break;
    case 'add-transaction': openTransactionModal('expense'); break;
    case 'add-savings': openSavingsModal(); break;
    case 'import-email': openEmailImportModal(); break;
    case 'email-import-back':
      if (emailImportDraft) renderEmailPasteStep(emailImportDraft.subject, emailImportDraft.raw_email);
      break;
    case 'close-modal':
      if (action.classList.contains('modal-backdrop') && event.target !== action) return;
      closeModal();
      break;
    case 'logout':
      resetDemo()
      break;
    case 'delete-transaction':
      if (!window.confirm('Delete this entry? Your balance and forecast will be recalculated.')) return;
      try { await useUpdatedData(await request(`/api/transactions?id=${encodeURIComponent(action.dataset.id)}`, { method: 'DELETE' })); toast('Entry deleted.'); }
      catch (error) { toast(error.message, 'error'); }
      break;
    case 'delete-bill':
      if (!window.confirm('Delete this bill from your plan?')) return;
      try { await useUpdatedData(await request(`/api/bills?id=${encodeURIComponent(action.dataset.id)}`, { method: 'DELETE' })); toast('Bill removed.'); }
      catch (error) { toast(error.message, 'error'); }
      break;
    case 'toggle-bill':
      try { await useUpdatedData(await request('/api/bills', { method: 'PATCH', body: { id: action.dataset.id, paid: action.dataset.paid === 'true' } })); toast(action.dataset.paid === 'true' ? 'Bill marked paid and added to spending.' : 'Payment marked unpaid.'); }
      catch (error) { toast(error.message, 'error'); }
      break;
    case 'mark-alerts-read':
      try { await useUpdatedData(await request('/api/alerts/read', { method: 'POST', body: {} })); toast('Alerts marked as read.'); }
      catch (error) { toast(error.message, 'error'); }
      break;
  }
}

function handleChange(event) {
  const kindSelect = event.target.closest('select[name="kind"]');
  if (!kindSelect || !kindSelect.form?.matches('[data-form="email-import-review"]')) return;
  const category = kindSelect.form.elements.category;
  if (kindSelect.value === 'income') category.value = 'Income';
  else if (category.value === 'Income') category.value = 'Auto';
  const billMatch = kindSelect.form.querySelector('.bill-match-field');
  if (billMatch) billMatch.hidden = kindSelect.value !== 'expense';
}

async function init() {
  document.addEventListener('submit', handleSubmit);
  document.addEventListener('click', handleClick);
  document.addEventListener('change', handleChange);
  try {
    const session = await request('/api/session');
    if (!session.user) {
      renderAuth('signup');
      return;
    }
    const result = await request('/api/data');
    state = result;
    renderShell();
  } catch (error) {
    app.textContent = 'Demo could not load: ' + error.message;
  }
}

init();
