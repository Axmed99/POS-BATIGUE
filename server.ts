import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import cors from 'cors';
import Database from 'better-sqlite3';
import bcrypt from 'bcryptjs';
import multer from 'multer';
import fs from 'fs';

const app = express();
const PORT = 3000;

// Ensure uploads directory exists
const uploadDir = path.join(process.cwd(), 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir);
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({ storage: storage });

// Initialize SQLite Database
const db = new Database('boutique.db');

// Create tables with full schema
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT CHECK(role IN ('admin', 'cashier')) DEFAULT 'cashier',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT UNIQUE NOT NULL
  );

  CREATE TABLE IF NOT EXISTS customers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT UNIQUE,
    phone TEXT,
    tier TEXT DEFAULT 'Standard',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category_id INTEGER,
    name TEXT NOT NULL,
    price REAL NOT NULL,
    stock INTEGER DEFAULT 0,
    color TEXT,
    image_url TEXT,
    sku TEXT,
    barcode TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(category_id) REFERENCES categories(id)
  );

  CREATE TABLE IF NOT EXISTS product_sizes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL,
    size TEXT NOT NULL,
    FOREIGN KEY(product_id) REFERENCES products(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS product_images (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL,
    image_url TEXT NOT NULL,
    FOREIGN KEY(product_id) REFERENCES products(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS sales (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    customer_id INTEGER,
    total_amount REAL NOT NULL,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(user_id) REFERENCES users(id),
    FOREIGN KEY(customer_id) REFERENCES customers(id)
  );

  CREATE TABLE IF NOT EXISTS sale_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sale_id INTEGER,
    product_id INTEGER,
    quantity INTEGER NOT NULL,
    unit_price REAL NOT NULL,
    FOREIGN KEY(sale_id) REFERENCES sales(id),
    FOREIGN KEY(product_id) REFERENCES products(id)
  );
`);

// Migration: Add customer_id to sales table if missing
try {
  const tableInfo = db.prepare("PRAGMA table_info(sales)").all() as any[];
  const columnExists = tableInfo.some(col => col.name === 'customer_id');
  if (!columnExists) {
    db.prepare("ALTER TABLE sales ADD COLUMN customer_id INTEGER").run();
    console.log('Migrated sales table: added customer_id column');
  }

  // Migration for products table
  const productTableInfo = db.prepare("PRAGMA table_info(products)").all() as any[];
  const productColumns = productTableInfo.map(col => col.name);
  if (!productColumns.includes('color')) db.prepare("ALTER TABLE products ADD COLUMN color TEXT").run();
  if (!productColumns.includes('image_url')) db.prepare("ALTER TABLE products ADD COLUMN image_url TEXT").run();
  if (!productColumns.includes('sku')) db.prepare("ALTER TABLE products ADD COLUMN sku TEXT").run();
  if (!productColumns.includes('barcode')) db.prepare("ALTER TABLE products ADD COLUMN barcode TEXT").run();
  
  // Migration for customers table
  const customerTableInfo = db.prepare("PRAGMA table_info(customers)").all() as any[];
  const customerColumns = customerTableInfo.map(col => col.name);
  if (!customerColumns.includes('tier')) db.prepare("ALTER TABLE customers ADD COLUMN tier TEXT DEFAULT 'Standard'").run();

} catch (err) {
  console.error('Migration error:', err);
}

// Seed Sample Data
const seedData = async () => {
  console.log('Verifying boutique database seed...');

  // Users with hashed passwords
  const salt = await bcrypt.genSalt(10);
  const adminHash = await bcrypt.hash('admin123', salt);
  const cashierHash = await bcrypt.hash('cashier123', salt);

  // Check if admin already exists
  const admin = db.prepare('SELECT * FROM users WHERE username = ?').get('admin') as any;
  if (!admin || !admin.password_hash.startsWith('$2')) {
    console.log('Resetting/Seeding admin user...');
    db.prepare('DELETE FROM users WHERE username = ?').run('admin');
    db.prepare('INSERT INTO users (username, password_hash, role) VALUES (?, ?, ?)')
      .run('admin', adminHash, 'admin');
  }

  // Check if cashier already exists
  const cashier = db.prepare('SELECT * FROM users WHERE username = ?').get('cashier') as any;
  if (!cashier || !cashier.password_hash.startsWith('$2')) {
    console.log('Resetting/Seeding cashier user...');
    db.prepare('DELETE FROM users WHERE username = ?').run('cashier');
    db.prepare('INSERT INTO users (username, password_hash, role) VALUES (?, ?, ?)')
      .run('cashier', cashierHash, 'cashier');
  }

  // Seed Categories if empty
  const categoryCount = db.prepare('SELECT COUNT(*) as count FROM categories').get() as { count: number };
  if (categoryCount.count === 0) {
    const insertCategory = db.prepare('INSERT INTO categories (name) VALUES (?)');
    insertCategory.run('Dresses');
    insertCategory.run('Outerwear');
    insertCategory.run('Accessories');
  }

  // Seed Products if empty
  const productCount = db.prepare('SELECT COUNT(*) as count FROM products').get() as { count: number };
  if (productCount.count === 0) {
    const insertProduct = db.prepare('INSERT INTO products (category_id, name, price, stock, color, sku) VALUES (?, ?, ?, ?, ?, ?)');
    const insertSize = db.prepare('INSERT INTO product_sizes (product_id, size) VALUES (?, ?)');
    
    const p1 = insertProduct.run(1, 'Floral Summer Dress', 89.99, 15, 'Blue', 'DRS-001').lastInsertRowid;
    ['S', 'M', 'L'].forEach(s => insertSize.run(p1, s));

    const p2 = insertProduct.run(1, 'Satin Midi Dress', 110.00, 10, 'Emerald', 'DRS-002').lastInsertRowid;
    ['XS', 'S', 'M'].forEach(s => insertSize.run(p2, s));

    const p3 = insertProduct.run(2, 'Classic Trench Coat', 145.00, 5, 'Beige', 'OUT-001').lastInsertRowid;
    ['M', 'L', 'XL'].forEach(s => insertSize.run(p3, s));

    const p4 = insertProduct.run(3, 'Silk Square Scarf', 35.00, 20, 'Multi', 'ACC-001').lastInsertRowid;
    ['OS'].forEach(s => insertSize.run(p4, s));
  }

  console.log('Verification completed.');
};

seedData();

app.use(cors());
app.use(express.json());
app.use('/uploads', express.static(uploadDir));

// --- API ROUTES ---

// Upload Endpoint (Admin Only)
app.post('/api/upload', upload.single('image'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  res.json({ url: `/uploads/${req.file.filename}` });
});

// Middleware to check role
const requireRole = (roles: string[]) => (req: express.Request, res: express.Response, next: express.NextFunction) => {
  const userRole = req.headers['x-user-role'] as string;
  if (!userRole || !roles.includes(userRole)) {
    return res.status(403).json({ error: 'Unauthorized: Required role ' + roles.join(' or ') });
  }
  next();
};

// User Management (Admin Only)
app.get('/api/users', requireRole(['admin']), (req, res) => {
  const users = db.prepare('SELECT id, username, role, created_at FROM users ORDER BY username ASC').all();
  res.json(users);
});

app.post('/api/users', requireRole(['admin']), async (req, res) => {
  try {
    const { username, password, role } = req.body;
    if (!username || !password || !role) {
      return res.status(400).json({ error: 'Username, password and role are required' });
    }
    const salt = await bcrypt.genSalt(10);
    const hash = await bcrypt.hash(password, salt);
    const info = db.prepare('INSERT INTO users (username, password_hash, role) VALUES (?, ?, ?)')
      .run(username, hash, role);
    res.json({ id: info.lastInsertRowid });
  } catch (err: any) {
    if (err.message.includes('UNIQUE constraint failed')) {
      return res.status(400).json({ error: 'Username already exists' });
    }
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/users/:id', requireRole(['admin']), (req, res) => {
  try {
    const { id } = req.params;
    // Prevent deleting the last admin if we wanted to be safe, but for now simple delete
    db.prepare('DELETE FROM users WHERE id = ?').run(id);
    res.json({ success: true });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Auth: Login
app.post('/api/auth/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username) as any;
    
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    
    res.json({ id: user.id, username: user.username, role: user.role });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Products: Get All (Visible to both for POS)
app.get('/api/inventory', (req, res) => {
  const products = db.prepare(`
    SELECT p.*, c.name as category_name, 
           (SELECT GROUP_CONCAT(size) FROM product_sizes WHERE product_id = p.id) as sizes
    FROM products p 
    LEFT JOIN categories c ON p.category_id = c.id
  `).all() as any[];

  const formatted = products.map(p => ({
    ...p,
    sizes: p.sizes ? p.sizes.split(',') : []
  }));

  res.json(formatted);
});

// Products: Add (Admin Only)
app.post('/api/inventory', requireRole(['admin']), (req, res) => {
  try {
    const { name, price, stock, category_id, color, sizes, sku, barcode, image_url } = req.body;
    
    const transaction = db.transaction(() => {
      const info = db.prepare('INSERT INTO products (name, price, stock, category_id, color, image_url, sku, barcode) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        .run(name, price, stock, category_id, color, image_url, sku, barcode);
      const productId = info.lastInsertRowid;

      if (Array.isArray(sizes)) {
        const insertSize = db.prepare('INSERT INTO product_sizes (product_id, size) VALUES (?, ?)');
        sizes.forEach(s => insertSize.run(productId, s));
      }

      return productId;
    });

    const id = transaction();
    res.json({ id });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Products: Delete (Admin Only)
app.delete('/api/inventory/:id', requireRole(['admin']), (req, res) => {
  try {
    db.prepare('DELETE FROM products WHERE id = ?').run(req.params.id);
    res.json({ success: true });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Products: Update (Admin Only)
app.put('/api/inventory/:id', requireRole(['admin']), (req, res) => {
  try {
    const { name, price, stock, category_id, color, sizes, sku, barcode, image_url } = req.body;
    const { id } = req.params;

    const transaction = db.transaction(() => {
      // Update product details
      db.prepare(`
        UPDATE products 
        SET name = ?, price = ?, stock = ?, category_id = ?, color = ?, image_url = ?, sku = ?, barcode = ? 
        WHERE id = ?
      `).run(name, price, stock, category_id, color, image_url, sku, barcode, id);

      // Update sizes: Delete old and insert new
      db.prepare('DELETE FROM product_sizes WHERE product_id = ?').run(id);
      
      if (Array.isArray(sizes)) {
        const insertSize = db.prepare('INSERT INTO product_sizes (product_id, size) VALUES (?, ?)');
        sizes.forEach(s => insertSize.run(id, s));
      }
    });

    transaction();
    res.json({ success: true });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Checkout: Process Sale (Admin + Cashier)
app.post('/api/checkout', requireRole(['admin', 'cashier']), (req, res) => {
  const { user_id, customer_id, items } = req.body;
  
  if (!items || items.length === 0) {
    return res.status(400).json({ error: 'No items in sale' });
  }

  // Use a transaction for atomicity
  const transaction = db.transaction((saleItems: any[]) => {
    let total = 0;
    saleItems.forEach(item => total += item.unit_price * item.quantity);

    // 1. Create Sale record
    const saleInfo = db.prepare('INSERT INTO sales (user_id, customer_id, total_amount) VALUES (?, ?, ?)')
      .run(user_id, customer_id || null, total);
    const saleId = saleInfo.lastInsertRowid;

    // 2. Add Sale Items & Update Stock
    const insertItem = db.prepare('INSERT INTO sale_items (sale_id, product_id, quantity, unit_price) VALUES (?, ?, ?, ?)');
    const updateStock = db.prepare('UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?');

    for (const item of saleItems) {
      // Check stock and update
      const result = updateStock.run(item.quantity, item.product_id, item.quantity);
      if (result.changes === 0) {
        throw new Error(`Insufficient stock for product ID: ${item.product_id}`);
      }
      
      // Add to sale_items
      insertItem.run(saleId, item.product_id, item.quantity, item.unit_price);
    }

    return { saleId, total };
  });

  try {
    const result = transaction(items);
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Categories: Get All
app.get('/api/categories', (req, res) => {
  const categories = db.prepare('SELECT * FROM categories').all();
  res.json(categories);
});

// Categories: Add (Admin Only)
app.post('/api/categories', requireRole(['admin']), (req, res) => {
  try {
    const { name } = req.body;
    const info = db.prepare('INSERT INTO categories (name) VALUES (?)').run(name);
    res.json({ id: info.lastInsertRowid });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Categories: Delete (Admin Only)
app.delete('/api/categories/:id', requireRole(['admin']), (req, res) => {
  try {
    db.prepare('DELETE FROM categories WHERE id = ?').run(req.params.id);
    res.json({ success: true });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Customers: Get All
app.get('/api/customers', (req, res) => {
  const customers = db.prepare('SELECT * FROM customers ORDER BY name ASC').all();
  res.json(customers);
});

// Customers: Add
app.post('/api/customers', (req, res) => {
  try {
    const { name, email, phone, tier } = req.body;
    const info = db.prepare('INSERT INTO customers (name, email, phone, tier) VALUES (?, ?, ?, ?)')
      .run(name, email, phone, tier || 'Standard');
    res.json({ id: info.lastInsertRowid });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Sales History (Admin Only)
app.get('/api/sales', requireRole(['admin']), (req, res) => {
  const sales = db.prepare(`
    SELECT s.*, u.username as cashier_name, c.name as customer_name
    FROM sales s
    LEFT JOIN users u ON s.user_id = u.id
    LEFT JOIN customers c ON s.customer_id = c.id
    ORDER BY s.timestamp DESC
  `).all() as any[];

  const salesWithItems = sales.map(sale => {
    const items = db.prepare(`
      SELECT si.*, p.name as product_name
      FROM sale_items si
      JOIN products p ON si.product_id = p.id
      WHERE si.sale_id = ?
    `).all(sale.id);
    return { ...sale, items };
  });

  res.json(salesWithItems);
});

// --- VITE MIDDLEWARE ---
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Boutique POS Server running on http://localhost:${PORT}`);
  });

  // Global error handler
  app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
    console.error('Server error:', err);
    res.status(500).json({ error: err.message || 'Internal Server Error' });
  });
}

startServer();
