const express = require('express');
const router = express.Router();
const { getDb } = require('../database/schema');

const STAGES = ['washing', 'drying', 'folding'];
const STAGE_ORDER = { pending: 0, washing: 1, drying: 2, folding: 3, ready: 4, delivered: 5, cancelled: -1 };

function recalcOrderStatus(db, orderId) {
  const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(orderId);
  if (items.length === 0) return;

  const allCompleted = items.every(i => i.status === 'completed');
  const allPending = items.every(i => i.status === 'pending');
  const anyCancelled = items.some(i => i.status === 'cancelled');

  if (allCompleted) {
    db.prepare("UPDATE orders SET status = 'ready', updated_at = datetime('now') WHERE id = ?").run(orderId);
  } else if (allPending) {
    db.prepare("UPDATE orders SET status = 'pending', updated_at = datetime('now') WHERE id = ?").run(orderId);
  } else {
    const activeStages = items
      .filter(i => i.status !== 'completed' && i.status !== 'pending')
      .map(i => STAGE_ORDER[i.status])
      .filter(s => s !== undefined);
    const maxStage = Math.max(...activeStages, 0);
    const stageName = Object.keys(STAGE_ORDER).find(k => STAGE_ORDER[k] === maxStage) || 'washing';
    db.prepare("UPDATE orders SET status = ?, updated_at = datetime('now') WHERE id = ?").run(stageName, orderId);
  }
}

router.get('/', (req, res) => {
  const db = getDb();
  const { status, customer_id, date_from, date_to } = req.query;
  let sql = 'SELECT o.*, c.name as customer_name, c.phone as customer_phone FROM orders o JOIN customers c ON o.customer_id = c.id WHERE 1=1';
  const params = [];

  if (status) { sql += ' AND o.status = ?'; params.push(status); }
  if (customer_id) { sql += ' AND o.customer_id = ?'; params.push(customer_id); }
  if (date_from) { sql += ' AND o.order_date >= ?'; params.push(date_from); }
  if (date_to) { sql += ' AND o.order_date <= ?'; params.push(date_to); }

  sql += ' ORDER BY o.created_at DESC';
  const orders = db.prepare(sql).all(...params);

  const result = orders.map(o => {
    const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(o.id);
    return { ...o, items };
  });

  res.json(result);
});

router.get('/:id', (req, res) => {
  const db = getDb();
  const order = db.prepare(
    'SELECT o.*, c.name as customer_name, c.phone as customer_phone FROM orders o JOIN customers c ON o.customer_id = c.id WHERE o.id = ?'
  ).get(req.params.id);
  if (!order) return res.status(404).json({ error: 'Order not found' });

  const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(req.params.id);
  const logs = db.prepare('SELECT * FROM processing_log WHERE order_id = ? ORDER BY timestamp DESC').all(req.params.id);

  res.json({ ...order, items, logs });
});

router.post('/', (req, res) => {
  const db = getDb();
  const { customer_id, items, notes, pickup_date } = req.body;

  if (!customer_id || !items || !items.length) {
    return res.status(400).json({ error: 'Customer and at least one item are required' });
  }

  const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(customer_id);
  if (!customer) return res.status(404).json({ error: 'Customer not found' });

  const totalItems = items.reduce((sum, i) => sum + (i.quantity || 1), 0);

  const result = db.prepare(
    'INSERT INTO orders (customer_id, total_items, notes, pickup_date) VALUES (?, ?, ?, ?)'
  ).run(customer_id, totalItems, notes || null, pickup_date || null);

  const orderId = result.lastInsertRowid;

  const insertItem = db.prepare(
    'INSERT INTO order_items (order_id, item_type, quantity, notes) VALUES (?, ?, ?, ?)'
  );

  const insertMany = db.transaction((items) => {
    for (const item of items) {
      insertItem.run(orderId, item.item_type, item.quantity || 1, item.notes || null);
    }
  });
  insertMany(items);

  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
  const orderItems = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(orderId);

  res.status(201).json({ ...order, items: orderItems });
});

router.put('/:id', (req, res) => {
  const db = getDb();
  const { notes, pickup_date, status } = req.body;
  const existing = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Order not found' });

  const updates = [];
  const params = [];
  if (notes !== undefined) { updates.push('notes = ?'); params.push(notes); }
  if (pickup_date !== undefined) { updates.push('pickup_date = ?'); params.push(pickup_date); }
  if (status !== undefined) { updates.push('status = ?'); params.push(status); }

  if (updates.length > 0) {
    updates.push("updated_at = datetime('now')");
    params.push(req.params.id);
    db.prepare(`UPDATE orders SET ${updates.join(', ')} WHERE id = ?`).run(...params);
  }

  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id);
  const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(req.params.id);
  res.json({ ...order, items });
});

router.delete('/:id', (req, res) => {
  const db = getDb();
  const existing = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Order not found' });

  db.prepare('DELETE FROM orders WHERE id = ?').run(req.params.id);
  res.json({ message: 'Order deleted' });
});

router.post('/:id/items', (req, res) => {
  const db = getDb();
  const { item_type, quantity, notes } = req.body;
  if (!item_type || !quantity) return res.status(400).json({ error: 'Item type and quantity required' });

  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id);
  if (!order) return res.status(404).json({ error: 'Order not found' });

  const result = db.prepare(
    'INSERT INTO order_items (order_id, item_type, quantity, notes) VALUES (?, ?, ?, ?)'
  ).run(req.params.id, item_type, quantity, notes || null);

  db.prepare("UPDATE orders SET total_items = total_items + ?, updated_at = datetime('now') WHERE id = ?").run(quantity, req.params.id);

  const item = db.prepare('SELECT * FROM order_items WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json(item);
});

router.put('/items/:itemId/stage', (req, res) => {
  const db = getDb();
  const { stage, action } = req.body; // stage: washing|drying|folding, action: start|complete

  if (!STAGES.includes(stage) || !['start', 'complete'].includes(action)) {
    return res.status(400).json({ error: 'Invalid stage or action' });
  }

  const item = db.prepare('SELECT * FROM order_items WHERE id = ?').get(req.params.itemId);
  if (!item) return res.status(404).json({ error: 'Item not found' });

  const newStatus = action === 'start' ? stage : (stage === 'folding' ? 'completed' : STAGES[STAGES.indexOf(stage) + 1] || 'completed');

  db.prepare('UPDATE order_items SET status = ?, notes = COALESCE(?, notes) WHERE id = ?').run(
    newStatus,
    req.body.notes || null,
    req.params.itemId
  );

  db.prepare(
    'INSERT INTO processing_log (order_id, item_id, stage, action, performed_by) VALUES (?, ?, ?, ?, ?)'
  ).run(item.order_id, item.id, stage, action, req.body.performed_by || 'staff');

  recalcOrderStatus(db, item.order_id);

  const updated = db.prepare('SELECT * FROM order_items WHERE id = ?').get(req.params.itemId);
  res.json(updated);
});

router.post('/:id/advance', (req, res) => {
  const db = getDb();
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id);
  if (!order) return res.status(404).json({ error: 'Order not found' });

  const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(req.params.id);
  const stageToAdvance = req.body.stage || order.status;

  if (!STAGES.includes(stageToAdvance) && stageToAdvance !== 'pending') {
    return res.status(400).json({ error: `Cannot advance from '${order.status}' stage` });
  }

  const nextStatus = stageToAdvance === 'folding' ? 'ready' : (stageToAdvance === 'pending' ? 'washing' : STAGES[STAGES.indexOf(stageToAdvance) + 1]);

  const updateAll = db.transaction(() => {
    for (const item of items) {
      if (item.status === stageToAdvance || item.status === 'pending') {
        const newStatus = stageToAdvance === 'pending' ? 'washing' : (stageToAdvance === 'folding' ? 'completed' : nextStatus);
        db.prepare('UPDATE order_items SET status = ? WHERE id = ?').run(newStatus === 'ready' ? 'completed' : newStatus, item.id);
        const logStage = stageToAdvance === 'pending' ? 'washing' : stageToAdvance;
        const logAction = stageToAdvance === 'pending' ? 'start' : 'complete';
        db.prepare(
          'INSERT INTO processing_log (order_id, item_id, stage, action, performed_by) VALUES (?, ?, ?, ?, ?)'
        ).run(req.params.id, item.id, logStage, logAction, req.body.performed_by || 'staff');
      }
    }
  });
  updateAll();

  recalcOrderStatus(db, req.params.id);

  const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id);
  const updatedItems = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(req.params.id);
  res.json({ ...updated, items: updatedItems });
});

router.get('/stats/summary', (req, res) => {
  const db = getDb();

  const totalOrders = db.prepare('SELECT COUNT(*) as count FROM orders').get();
  const pendingOrders = db.prepare("SELECT COUNT(*) as count FROM orders WHERE status != 'delivered' AND status != 'cancelled'").get();
  const readyForPickup = db.prepare("SELECT COUNT(*) as count FROM orders WHERE status = 'ready'").get();
  const deliveredToday = db.prepare(
    "SELECT COUNT(*) as count FROM orders WHERE status = 'delivered' AND date(updated_at) = date('now')"
  ).get();

  const statusBreakdown = db.prepare(
    'SELECT status, COUNT(*) as count FROM orders GROUP BY status'
  ).all();

  const upcomingPickups = db.prepare(
    "SELECT o.*, c.name as customer_name FROM orders o JOIN customers c ON o.customer_id = c.id WHERE o.pickup_date >= date('now') AND o.status != 'delivered' AND o.status != 'cancelled' ORDER BY o.pickup_date ASC LIMIT 10"
  ).all();

  res.json({
    totalOrders: totalOrders.count,
    pendingOrders: pendingOrders.count,
    readyForPickup: readyForPickup.count,
    deliveredToday: deliveredToday.count,
    statusBreakdown,
    upcomingPickups
  });
});

module.exports = router;
