const express = require('express');
const router = express.Router();
const { getDb } = require('../database/schema');

router.get('/', (req, res) => {
  const db = getDb();
  const search = req.query.search || '';
  let customers;
  if (search) {
    customers = db.prepare(
      'SELECT * FROM customers WHERE name LIKE ? OR phone LIKE ? ORDER BY created_at DESC'
    ).all(`%${search}%`, `%${search}%`);
  } else {
    customers = db.prepare('SELECT * FROM customers ORDER BY created_at DESC').all();
  }

  const customersWithOrders = customers.map(c => {
    const orderCount = db.prepare('SELECT COUNT(*) as count FROM orders WHERE customer_id = ?').get(c.id);
    return { ...c, order_count: orderCount.count };
  });

  res.json(customersWithOrders);
});

router.get('/:id', (req, res) => {
  const db = getDb();
  const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(req.params.id);
  if (!customer) return res.status(404).json({ error: 'Customer not found' });
  const orders = db.prepare('SELECT * FROM orders WHERE customer_id = ? ORDER BY created_at DESC').all(req.params.id);
  res.json({ ...customer, orders });
});

router.post('/', (req, res) => {
  const db = getDb();
  const { name, phone, email, address } = req.body;
  if (!name || !phone) return res.status(400).json({ error: 'Name and phone are required' });

  const result = db.prepare(
    'INSERT INTO customers (name, phone, email, address) VALUES (?, ?, ?, ?)'
  ).run(name, phone, email || null, address || null);

  const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json(customer);
});

router.put('/:id', (req, res) => {
  const db = getDb();
  const { name, phone, email, address } = req.body;
  const existing = db.prepare('SELECT * FROM customers WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Customer not found' });

  db.prepare(
    'UPDATE customers SET name = ?, phone = ?, email = ?, address = ? WHERE id = ?'
  ).run(
    name || existing.name,
    phone || existing.phone,
    email !== undefined ? email : existing.email,
    address !== undefined ? address : existing.address,
    req.params.id
  );

  const updated = db.prepare('SELECT * FROM customers WHERE id = ?').get(req.params.id);
  res.json(updated);
});

router.delete('/:id', (req, res) => {
  const db = getDb();
  const existing = db.prepare('SELECT * FROM customers WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Customer not found' });

  db.prepare('DELETE FROM customers WHERE id = ?').run(req.params.id);
  res.json({ message: 'Customer deleted' });
});

module.exports = router;
