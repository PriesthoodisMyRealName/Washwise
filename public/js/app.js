/* Washwise — Laundromat Order & Pickup Tracking */

const API = '/api';
let currentView = 'dashboard';
let currentUser = null;

function getToken() { return localStorage.getItem('washwise_token'); }
function setToken(t) { localStorage.setItem('washwise_token', t); }
function clearToken() { localStorage.removeItem('washwise_token'); }

async function api(method, path, body) {
  const opts = { method, headers: { 'Content-Type': 'application/json' } };
  const token = getToken();
  if (token) opts.headers['Authorization'] = 'Bearer ' + token;
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(API + path, opts);
  if (res.status === 401) { clearToken(); showAuth(); throw new Error('Session expired. Please login again.'); }
  if (!res.ok) { const e = await res.json().catch(() => ({ error: res.statusText })); throw new Error(e.error); }
  return res.json();
}

/* ════════════════════════════════════════
   AUTH
   ════════════════════════════════════════ */
function showAuth() {
  document.getElementById('auth-app').classList.remove('hidden');
  document.getElementById('main-app').classList.add('hidden');
  renderAuth();
}

function showApp() {
  document.getElementById('auth-app').classList.add('hidden');
  document.getElementById('main-app').classList.remove('hidden');
}

function renderAuth() {
  const el = document.getElementById('view-auth');
  el.innerHTML = `
    <div class="auth-page">
      <div class="auth-card">
        <h1 class="auth-logo">Washwise</h1>
        <p class="auth-tagline">Laundromat Order &amp; Pickup Tracking</p>
        <div class="auth-tabs">
          <button class="auth-tab active" data-form="login">Sign In</button>
          <button class="auth-tab" data-form="register">Sign Up</button>
        </div>
        <div id="auth-form"></div>
      </div>
    </div>
  `;

  document.querySelectorAll('.auth-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.auth-tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      renderAuthForm(tab.dataset.form);
    });
  });

  renderAuthForm('login');
}

function renderAuthForm(form) {
  const el = document.getElementById('auth-form');
  if (form === 'login') {
    el.innerHTML = `
      <form onsubmit="login(event)">
        <div class="form-group">
          <label>Email</label>
          <input type="email" name="email" placeholder="you@example.com" required>
        </div>
        <div class="form-group">
          <label>Password</label>
          <input type="password" name="password" placeholder="Enter your password" required>
        </div>
        <div id="auth-error" class="auth-error hidden"></div>
        <button type="submit" class="btn btn-primary auth-submit">Sign In</button>
      </form>
    `;
  } else {
    el.innerHTML = `
      <form onsubmit="register(event)">
        <div class="form-group">
          <label>Name</label>
          <input name="name" placeholder="Your name" required>
        </div>
        <div class="form-group">
          <label>Email</label>
          <input type="email" name="email" placeholder="you@example.com" required>
        </div>
        <div class="form-group">
          <label>Password</label>
          <input type="password" name="password" placeholder="At least 6 characters" minlength="6" required>
        </div>
        <div id="auth-error" class="auth-error hidden"></div>
        <button type="submit" class="btn btn-primary auth-submit">Create Account</button>
      </form>
    `;
  }
}

function showAuthError(msg) {
  const el = document.getElementById('auth-error');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
}

async function login(e) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const btn = e.target.querySelector('button[type="submit"]');
  btn.disabled = true; btn.textContent = 'Signing in...';
  try {
    const data = await fetch(API + '/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: fd.get('email'), password: fd.get('password') })
    }).then(r => { if (!r.ok) return r.json().then(e => { throw new Error(e.error); }); return r.json(); });
    setToken(data.token);
    currentUser = data.user;
    document.getElementById('user-name').textContent = data.user.name;
    showApp();
    renderView('dashboard');
  } catch (e) { showAuthError(e.message); }
  finally { btn.disabled = false; btn.textContent = 'Sign In'; }
}

async function register(e) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const btn = e.target.querySelector('button[type="submit"]');
  btn.disabled = true; btn.textContent = 'Creating account...';
  try {
    const data = await fetch(API + '/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: fd.get('name'), email: fd.get('email'), password: fd.get('password') })
    }).then(r => { if (!r.ok) return r.json().then(e => { throw new Error(e.error); }); return r.json(); });
    setToken(data.token);
    currentUser = data.user;
    document.getElementById('user-name').textContent = data.user.name;
    showApp();
    renderView('dashboard');
  } catch (e) { showAuthError(e.message); }
  finally { btn.disabled = false; btn.textContent = 'Create Account'; }
}

function logout() {
  clearToken();
  currentUser = null;
  showAuth();
}

/* ════════════════════════════════════════
   INIT — check for existing session
   ════════════════════════════════════════ */
async function init() {
  const token = getToken();
  if (!token) { showAuth(); return; }

  try {
    const user = await fetch(API + '/auth/me', {
      headers: { 'Authorization': 'Bearer ' + token }
    }).then(r => { if (!r.ok) throw new Error(); return r.json(); });
    currentUser = user;
    document.getElementById('user-name').textContent = user.name;
    showApp();
    renderView('dashboard');
  } catch {
    clearToken();
    showAuth();
  }
}

/* ── Navigation ── */
document.querySelectorAll('.nav-btn[data-view]').forEach(btn => {
  btn.addEventListener('click', () => {
    if (btn.dataset.view === 'logout') return;
    document.querySelectorAll('.nav-btn[data-view]').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    document.querySelectorAll('#app .view').forEach(v => v.classList.remove('active'));
    document.getElementById('view-' + btn.dataset.view).classList.add('active');
    currentView = btn.dataset.view;
    renderView(currentView);
  });
});

/* ── Modal ── */
function openModal(title, bodyHtml) {
  document.getElementById('modal-title').textContent = title;
  document.getElementById('modal-body').innerHTML = bodyHtml;
  document.getElementById('modal-overlay').classList.remove('hidden');
}
function closeModal(e) {
  if (e && e.target !== e.currentTarget) return;
  document.getElementById('modal-overlay').classList.add('hidden');
}

/* ── Router ── */
function renderView(view) {
  if (view === 'dashboard') renderDashboard();
  else if (view === 'orders') renderOrders();
  else if (view === 'customers') renderCustomers();
}

/* ════════════════════════════════════════
   DASHBOARD
   ════════════════════════════════════════ */
async function renderDashboard() {
  const el = document.getElementById('view-dashboard');
  el.innerHTML = '<div class="stats-grid" id="stats-grid"></div><div class="section"><div class="section-header"><h2>Upcoming Pickups</h2></div><div class="section-body" id="pickup-list"></div></div><div class="section"><div class="section-header"><h2>Recent Orders</h2></div><div class="section-body" id="recent-orders"></div></div>';

  try {
    const stats = await api('GET', '/orders/stats/summary');
    const grid = document.getElementById('stats-grid');
    grid.innerHTML = `
      <div class="stat-card"><div class="label">Total Orders</div><div class="value blue">${stats.totalOrders}</div></div>
      <div class="stat-card"><div class="label">In Progress</div><div class="value amber">${stats.pendingOrders}</div></div>
      <div class="stat-card"><div class="label">Ready for Pickup</div><div class="value green">${stats.readyForPickup}</div></div>
      <div class="stat-card"><div class="label">Delivered Today</div><div class="value purple">${stats.deliveredToday}</div></div>
    `;

    const pickupEl = document.getElementById('pickup-list');
    if (stats.upcomingPickups.length === 0) {
      pickupEl.innerHTML = '<div class="empty-state"><p>No upcoming pickups scheduled</p></div>';
    } else {
      pickupEl.innerHTML = stats.upcomingPickups.map(o => `
        <div class="pickup-item">
          <div>
            <strong>${esc(o.customer_name)}</strong>
            <div class="meta">${o.pickup_date ? formatDate(o.pickup_date) : 'No date set'} · ${o.total_items} items</div>
          </div>
          <span class="badge badge-${o.status}">${o.status}</span>
        </div>
      `).join('');
    }

    const orders = await api('GET', '/orders');
    const recent = document.getElementById('recent-orders');
    if (orders.length === 0) {
      recent.innerHTML = '<div class="empty-state"><p>No orders yet — create your first one!</p></div>';
    } else {
      recent.innerHTML = table(orders.slice(0, 10), [
        { label: 'Order #', render: o => `#${o.id}` },
        { label: 'Customer', render: o => esc(o.customer_name) },
        { label: 'Items', render: o => o.total_items },
        { label: 'Status', render: o => badge(o.status) },
        { label: 'Pickup', render: o => o.pickup_date ? formatDate(o.pickup_date) : '—' },
        { label: '', render: o => `<button class="btn btn-ghost btn-sm" onclick="viewOrder(${o.id})">View</button>` }
      ]);
    }
  } catch (e) { el.innerHTML = `<div class="empty-state"><p>Error: ${esc(e.message)}</p></div>`; }
}

/* ════════════════════════════════════════
   ORDERS
   ════════════════════════════════════════ */
async function renderOrders() {
  const el = document.getElementById('view-orders');
  el.innerHTML = `
    <div class="section">
      <div class="section-header">
        <h2>All Orders</h2>
        <div style="display:flex;gap:8px">
          <select id="order-filter" onchange="renderOrders()" style="padding:6px 10px;border:1px solid var(--gray-300);border-radius:var(--radius);font-size:13px">
            <option value="">All Status</option>
            <option value="pending">Pending</option>
            <option value="washing">Washing</option>
            <option value="drying">Drying</option>
            <option value="folding">Folding</option>
            <option value="ready">Ready</option>
            <option value="delivered">Delivered</option>
            <option value="cancelled">Cancelled</option>
          </select>
          <button class="btn btn-primary" onclick="showNewOrder()">+ New Order</button>
        </div>
      </div>
      <div class="section-body" id="orders-list"></div>
    </div>`;

  try {
    const status = document.getElementById('order-filter').value;
    const orders = await api('GET', '/orders' + (status ? `?status=${status}` : ''));
    const list = document.getElementById('orders-list');
    if (orders.length === 0) {
      list.innerHTML = '<div class="empty-state"><p>No orders found</p></div>';
      return;
    }
    list.innerHTML = table(orders, [
      { label: 'ID', render: o => `#${o.id}` },
      { label: 'Customer', render: o => esc(o.customer_name) },
      { label: 'Phone', render: o => esc(o.customer_phone) },
      { label: 'Items', render: o => o.total_items },
      { label: 'Status', render: o => badge(o.status) },
      { label: 'Ordered', render: o => formatDate(o.order_date) },
      { label: 'Pickup', render: o => o.pickup_date ? formatDate(o.pickup_date) : '—' },
      { label: '', render: o => `
        <button class="btn btn-ghost btn-sm" onclick="viewOrder(${o.id})">View</button>
        <button class="btn btn-ghost btn-sm" onclick="deleteOrder(${o.id})">Delete</button>
      `}
    ]);
  } catch (e) { document.getElementById('orders-list').innerHTML = `<div class="empty-state"><p>Error: ${esc(e.message)}</p></div>`; }
}

async function showNewOrder() {
  const customers = await api('GET', '/customers');
  openModal('New Order', `
    <form id="order-form" onsubmit="createOrder(event)">
      <div class="form-group">
        <label>Customer</label>
        <select name="customer_id" required>
          <option value="">Select customer...</option>
          ${customers.map(c => `<option value="${c.id}">${esc(c.name)} — ${esc(c.phone)}</option>`).join('')}
        </select>
      </div>
      <div class="form-group">
        <label>Pickup Date</label>
        <input type="date" name="pickup_date">
      </div>
      <div class="form-group">
        <label>Notes</label>
        <textarea name="notes" rows="2"></textarea>
      </div>
      <div class="form-group">
        <label>Garment Items</label>
        <div id="items-container">
          <div class="item-row">
            <select name="item_type" required>
              <option value="">Type...</option>
              <option>Shirt</option>
              <option>Pants</option>
              <option>Dress</option>
              <option>Jacket</option>
              <option>Bed Sheet</option>
              <option>Towel</option>
              <option>Underwear</option>
              <option>Socks (pair)</option>
              <option>Other</option>
            </select>
            <input type="number" name="quantity" min="1" value="1" required>
            <button type="button" class="btn-icon" onclick="this.closest('.item-row').remove()">&times;</button>
          </div>
        </div>
        <button type="button" class="btn btn-ghost btn-sm" onclick="addItemRow()" style="margin-top:8px">+ Add Item</button>
      </div>
      <div class="form-actions">
        <button type="button" class="btn btn-ghost" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary">Create Order</button>
      </div>
    </form>
  `);
}

function addItemRow() {
  const c = document.getElementById('items-container');
  const row = document.createElement('div');
  row.className = 'item-row';
  row.innerHTML = `
    <select name="item_type" required>
      <option value="">Type...</option>
      <option>Shirt</option><option>Pants</option><option>Dress</option>
      <option>Jacket</option><option>Bed Sheet</option><option>Towel</option>
      <option>Underwear</option><option>Socks (pair)</option><option>Other</option>
    </select>
    <input type="number" name="quantity" min="1" value="1" required>
    <button type="button" class="btn-icon" onclick="this.closest('.item-row').remove()">&times;</button>
  `;
  c.appendChild(row);
}

async function createOrder(e) {
  e.preventDefault();
  const fd = new FormData(e.target);
  const customer_id = parseInt(fd.get('customer_id'));
  const itemTypes = e.target.querySelectorAll('select[name="item_type"]');
  const quantities = e.target.querySelectorAll('input[name="quantity"]');
  const items = [];
  for (let i = 0; i < itemTypes.length; i++) {
    if (itemTypes[i].value) items.push({ item_type: itemTypes[i].value, quantity: parseInt(quantities[i].value) || 1 });
  }
  try {
    await api('POST', '/orders', { customer_id, items, notes: fd.get('notes'), pickup_date: fd.get('pickup_date') || null });
    closeModal();
    renderView(currentView);
  } catch (e) { alert(e.message); }
}

async function viewOrder(id) {
  const o = await api('GET', `/orders/${id}`);
  let stageHtml = '';
  const stages = ['pending', 'washing', 'drying', 'folding', 'ready'];
  const currentIdx = stages.indexOf(o.status);
  stages.forEach((s, i) => {
    if (i > 0) stageHtml += '<span class="stage-arrow">→</span>';
    const cls = i < currentIdx ? 'done' : i === currentIdx ? 'active' : '';
    stageHtml += `<span class="stage-dot ${cls}">${s}</span>`;
  });

  const canAdvance = ['pending', 'washing', 'drying', 'folding'].includes(o.status);

  openModal(`Order #${o.id}`, `
    <div class="order-detail-grid">
      <div class="order-detail-field"><label>Customer</label><p>${esc(o.customer_name)}</p></div>
      <div class="order-detail-field"><label>Phone</label><p>${esc(o.customer_phone)}</p></div>
      <div class="order-detail-field"><label>Order Date</label><p>${formatDate(o.order_date)}</p></div>
      <div class="order-detail-field"><label>Pickup Date</label><p>${o.pickup_date ? formatDate(o.pickup_date) : 'Not set'}</p></div>
      <div class="order-detail-field"><label>Notes</label><p>${o.notes || 'None'}</p></div>
    </div>
    <div style="margin-bottom:16px">
      <div style="font-size:12px;font-weight:600;color:var(--gray-500);text-transform:uppercase;margin-bottom:8px">Processing Stage</div>
      <div class="stage-timeline">${stageHtml}</div>
    </div>
    ${canAdvance ? `<button class="btn btn-success btn-sm" onclick="advanceOrder(${o.id})" style="margin-bottom:16px">Advance to Next Stage</button>` : ''}
    ${o.status === 'ready' ? `<button class="btn btn-success btn-sm" onclick="markDelivered(${o.id})" style="margin-bottom:16px">Mark Delivered</button>` : ''}
    <div style="font-size:12px;font-weight:600;color:var(--gray-500);text-transform:uppercase;margin-bottom:8px">Items</div>
    ${table(o.items, [
      { label: 'Type', render: i => esc(i.item_type) },
      { label: 'Qty', render: i => i.quantity },
      { label: 'Status', render: i => badge(i.status) },
      { label: 'Notes', render: i => esc(i.notes) || '—' },
      { label: 'Actions', render: i => itemStageButtons(i) }
    ])}
    ${o.logs && o.logs.length ? `
      <div style="font-size:12px;font-weight:600;color:var(--gray-500);text-transform:uppercase;margin:16px 0 8px">Activity Log</div>
      <div style="font-size:13px;color:var(--gray-600)">
        ${o.logs.slice(0, 20).map(l => `<div style="padding:4px 0;border-bottom:1px solid var(--gray-100)">${esc(l.action)} ${esc(l.stage)} — ${formatDate(l.timestamp)}</div>`).join('')}
      </div>
    ` : ''}
  `);
}

function itemStageButtons(item) {
  const stages = ['washing', 'drying', 'folding'];
  const idx = stages.indexOf(item.status);
  if (item.status === 'completed') return '<span style="font-size:12px;color:var(--green);font-weight:600">Done</span>';
  if (item.status === 'pending') {
    return `<button class="btn btn-success btn-sm" onclick="startItemStage(${item.id},'washing')">Start Wash</button>`;
  }
  if (idx >= 0) {
    const next = idx < stages.length - 1 ? stages[idx + 1] : 'completed';
    return `
      <div class="item-stage-controls">
        <span style="font-size:11px;color:var(--gray-500);padding:3px 0;font-weight:500">${item.status}</span>
        <button class="btn btn-success btn-sm" onclick="completeItemStage(${item.id},'${item.status}')">Complete → ${next}</button>
      </div>
    `;
  }
  return '';
}

async function startItemStage(itemId, stage) {
  try {
    await api('PUT', `/orders/items/${itemId}/stage`, { stage, action: 'start' });
    closeModal();
    renderView(currentView);
  } catch (e) { alert(e.message); }
}

async function completeItemStage(itemId, stage) {
  try {
    await api('PUT', `/orders/items/${itemId}/stage`, { stage, action: 'complete' });
    const overlay = document.getElementById('modal-overlay');
    if (!overlay.classList.contains('hidden')) { closeModal(); }
    renderView(currentView);
  } catch (e) { alert(e.message); }
}

async function advanceOrder(id) {
  try {
    const o = await api('GET', `/orders/${id}`);
    const stage = o.status === 'pending' ? 'pending' : o.status;
    await api('POST', `/orders/${id}/advance`, { stage });
    closeModal();
    renderView(currentView);
  } catch (e) { alert(e.message); }
}

async function markDelivered(id) {
  try {
    await api('PUT', `/orders/${id}`, { status: 'delivered' });
    closeModal();
    renderView(currentView);
  } catch (e) { alert(e.message); }
}

async function deleteOrder(id) {
  if (!confirm('Delete this order?')) return;
  try {
    await api('DELETE', `/orders/${id}`);
    renderView(currentView);
  } catch (e) { alert(e.message); }
}

/* ════════════════════════════════════════
   CUSTOMERS
   ════════════════════════════════════════ */
async function renderCustomers() {
  const el = document.getElementById('view-customers');
  el.innerHTML = `
    <div class="section">
      <div class="section-header">
        <h2>Customers</h2>
        <button class="btn btn-primary" onclick="showNewCustomer()">+ Add Customer</button>
      </div>
      <div class="section-body">
        <div class="search-bar">
          <input type="text" id="customer-search" placeholder="Search by name or phone..." oninput="searchCustomers()">
        </div>
        <div id="customers-list"></div>
      </div>
    </div>`;
  searchCustomers();
}

async function searchCustomers() {
  const q = document.getElementById('customer-search').value;
  try {
    const customers = await api('GET', `/customers?search=${encodeURIComponent(q)}`);
    const list = document.getElementById('customers-list');
    if (customers.length === 0) {
      list.innerHTML = '<div class="empty-state"><p>No customers found</p></div>';
      return;
    }
    list.innerHTML = table(customers, [
      { label: 'Name', render: c => esc(c.name) },
      { label: 'Phone', render: c => esc(c.phone) },
      { label: 'Email', render: c => esc(c.email) || '—' },
      { label: 'Orders', render: c => c.order_count },
      { label: 'Added', render: c => formatDate(c.created_at) },
      { label: '', render: c => `
        <button class="btn btn-ghost btn-sm" onclick="showEditCustomer(${c.id})">Edit</button>
        <button class="btn btn-ghost btn-sm" onclick="viewCustomerOrders(${c.id})">Orders</button>
      `}
    ]);
  } catch (e) { document.getElementById('customers-list').innerHTML = `<div class="empty-state"><p>Error: ${esc(e.message)}</p></div>`; }
}

function showNewCustomer() {
  openModal('Add Customer', `
    <form id="customer-form" onsubmit="createCustomer(event)">
      <div class="form-row">
        <div class="form-group"><label>Name *</label><input name="name" required></div>
        <div class="form-group"><label>Phone *</label><input name="phone" required></div>
      </div>
      <div class="form-group"><label>Email</label><input name="email" type="email"></div>
      <div class="form-group"><label>Address</label><textarea name="address" rows="2"></textarea></div>
      <div class="form-actions">
        <button type="button" class="btn btn-ghost" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary">Save</button>
      </div>
    </form>
  `);
}

async function createCustomer(e) {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    await api('POST', '/customers', { name: fd.get('name'), phone: fd.get('phone'), email: fd.get('email'), address: fd.get('address') });
    closeModal();
    renderView(currentView);
  } catch (e) { alert(e.message); }
}

async function showEditCustomer(id) {
  const c = await api('GET', `/customers/${id}`);
  openModal('Edit Customer', `
    <form id="customer-form" onsubmit="updateCustomer(event, ${id})">
      <div class="form-row">
        <div class="form-group"><label>Name *</label><input name="name" value="${esc(c.name)}" required></div>
        <div class="form-group"><label>Phone *</label><input name="phone" value="${esc(c.phone)}" required></div>
      </div>
      <div class="form-group"><label>Email</label><input name="email" type="email" value="${esc(c.email || '')}"></div>
      <div class="form-group"><label>Address</label><textarea name="address" rows="2">${esc(c.address || '')}</textarea></div>
      <div class="form-actions">
        <button type="button" class="btn btn-ghost" onclick="closeModal()">Cancel</button>
        <button type="submit" class="btn btn-primary">Update</button>
      </div>
    </form>
  `);
}

async function updateCustomer(e, id) {
  e.preventDefault();
  const fd = new FormData(e.target);
  try {
    await api('PUT', `/customers/${id}`, { name: fd.get('name'), phone: fd.get('phone'), email: fd.get('email'), address: fd.get('address') });
    closeModal();
    renderView(currentView);
  } catch (e) { alert(e.message); }
}

async function viewCustomerOrders(id) {
  const c = await api('GET', `/customers/${id}`);
  if (c.orders.length === 0) {
    alert('This customer has no orders yet.');
    return;
  }
  openModal(`Orders — ${esc(c.name)}`, `
    ${table(c.orders, [
      { label: 'Order #', render: o => `#${o.id}` },
      { label: 'Status', render: o => badge(o.status) },
      { label: 'Items', render: o => o.total_items },
      { label: 'Date', render: o => formatDate(o.order_date) },
      { label: '', render: o => `<button class="btn btn-ghost btn-sm" onclick="closeModal();viewOrder(${o.id})">View</button>` }
    ])}
  `);
}

/* ── Helpers ── */
function esc(s) { if (!s) return ''; return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }

function badge(status) {
  return `<span class="badge badge-${status}">${status}</span>`;
}

function formatDate(d) {
  if (!d) return '';
  const dt = new Date(d + (d.includes('T') ? '' : 'T00:00:00'));
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function table(data, cols) {
  return `<div class="table-wrap"><table><thead><tr>${cols.map(c => `<th>${c.label}</th>`).join('')}</tr></thead><tbody>${
    data.map(row => `<tr>${cols.map(c => `<td>${c.render(row)}</td>`).join('')}</tr>`).join('')
  }</tbody></table></div>`;
}

/* ── Init ── */
init();
