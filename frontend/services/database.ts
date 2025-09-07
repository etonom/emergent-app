import * as SQLite from 'expo-sqlite';

// Database models
export interface Product {
  id?: number;
  barcode: string;
  name: string;
  price: number;
  quantity: number;
  image_uri?: string;
  created_at: string;
  updated_at: string;
}

export interface StockMove {
  id?: number;
  product_id: number;
  delta: number;
  note?: string;
  created_at: string;
}

export interface CustomerRequest {
  id?: number;
  customer_name: string;
  note: string;
  created_at: string;
}

class DatabaseService {
  private db: SQLite.SQLiteDatabase | null = null;

  async init() {
    try {
      this.db = await SQLite.openDatabaseAsync('inventory.db');
      await this.createTables();
      await this.createIndexes();
      console.log('Database initialized successfully');
    } catch (error) {
      console.error('Database initialization error:', error);
      throw error;
    }
  }

  private async createTables() {
    if (!this.db) throw new Error('Database not initialized');

    // Products table
    await this.db.execAsync(`
      CREATE TABLE IF NOT EXISTS products (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        barcode TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        price REAL DEFAULT 0,
        quantity INTEGER DEFAULT 0,
        image_uri TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);

    // Stock moves table
    await this.db.execAsync(`
      CREATE TABLE IF NOT EXISTS stock_moves (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        product_id INTEGER NOT NULL,
        delta INTEGER NOT NULL,
        note TEXT,
        created_at TEXT NOT NULL,
        FOREIGN KEY (product_id) REFERENCES products (id)
      );
    `);

    // Customer requests table
    await this.db.execAsync(`
      CREATE TABLE IF NOT EXISTS customer_requests (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        customer_name TEXT NOT NULL,
        note TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
    `);
  }

  private async createIndexes() {
    if (!this.db) throw new Error('Database not initialized');

    await this.db.execAsync(`
      CREATE INDEX IF NOT EXISTS idx_products_barcode ON products(barcode);
    `);

    await this.db.execAsync(`
      CREATE INDEX IF NOT EXISTS idx_products_name ON products(name);
    `);

    await this.db.execAsync(`
      CREATE INDEX IF NOT EXISTS idx_stock_moves_product ON stock_moves(product_id);
    `);

    await this.db.execAsync(`
      CREATE INDEX IF NOT EXISTS idx_stock_moves_created ON stock_moves(created_at);
    `);
  }

  // Product methods
  async createProduct(product: Omit<Product, 'id' | 'created_at' | 'updated_at'>): Promise<Product> {
    if (!this.db) throw new Error('Database not initialized');

    const now = new Date().toISOString();
    const result = await this.db.runAsync(
      `INSERT INTO products (barcode, name, price, quantity, image_uri, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [product.barcode, product.name, product.price, product.quantity, product.image_uri || null, now, now]
    );

    return {
      id: result.lastInsertRowId,
      ...product,
      created_at: now,
      updated_at: now
    };
  }

  async getProductByBarcode(barcode: string): Promise<Product | null> {
    if (!this.db) throw new Error('Database not initialized');

    const result = await this.db.getFirstAsync<Product>(
      'SELECT * FROM products WHERE barcode = ?',
      [barcode]
    );

    return result || null;
  }

  async getAllProducts(search?: string, limit = 50, offset = 0): Promise<Product[]> {
    if (!this.db) throw new Error('Database not initialized');

    let query = 'SELECT * FROM products';
    let params: any[] = [];

    if (search) {
      query += ' WHERE name LIKE ? OR barcode LIKE ?';
      params = [`%${search}%`, `%${search}%`];
    }

    query += ' ORDER BY updated_at DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);

    const result = await this.db.getAllAsync<Product>(query, params);
    return result;
  }

  async updateProduct(id: number, updates: Partial<Product>): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    const fields = Object.keys(updates).filter(key => key !== 'id');
    const setClause = fields.map(field => `${field} = ?`).join(', ');
    const values = fields.map(field => (updates as any)[field]);

    await this.db.runAsync(
      `UPDATE products SET ${setClause}, updated_at = ? WHERE id = ?`,
      [...values, new Date().toISOString(), id]
    );
  }

  async deleteProduct(id: number): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    await this.db.runAsync('DELETE FROM products WHERE id = ?', [id]);
    await this.db.runAsync('DELETE FROM stock_moves WHERE product_id = ?', [id]);
  }

  // Stock movement methods
  async addStockMove(move: Omit<StockMove, 'id' | 'created_at'>): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    const now = new Date().toISOString();
    
    // Add stock move record
    await this.db.runAsync(
      'INSERT INTO stock_moves (product_id, delta, note, created_at) VALUES (?, ?, ?, ?)',
      [move.product_id, move.delta, move.note || null, now]
    );

    // Update product quantity
    await this.db.runAsync(
      'UPDATE products SET quantity = quantity + ?, updated_at = ? WHERE id = ?',
      [move.delta, now, move.product_id]
    );
  }

  async getStockMoves(productId?: number, limit = 100): Promise<StockMove[]> {
    if (!this.db) throw new Error('Database not initialized');

    let query = 'SELECT * FROM stock_moves';
    let params: any[] = [];

    if (productId) {
      query += ' WHERE product_id = ?';
      params.push(productId);
    }

    query += ' ORDER BY created_at DESC LIMIT ?';
    params.push(limit);

    return await this.db.getAllAsync<StockMove>(query, params);
  }

  // Analytics methods
  async getBestSellers(limit = 10): Promise<Array<Product & { sales_count: number }>> {
    if (!this.db) throw new Error('Database not initialized');

    const result = await this.db.getAllAsync<Product & { sales_count: number }>(`
      SELECT p.*, COALESCE(SUM(CASE WHEN sm.delta < 0 THEN ABS(sm.delta) ELSE 0 END), 0) as sales_count
      FROM products p
      LEFT JOIN stock_moves sm ON p.id = sm.product_id
      GROUP BY p.id
      ORDER BY sales_count DESC
      LIMIT ?
    `, [limit]);

    return result;
  }

  async getTotalSales(): Promise<{ total_value: number; total_count: number }> {
    if (!this.db) throw new Error('Database not initialized');

    const result = await this.db.getFirstAsync<{ total_value: number; total_count: number }>(`
      SELECT 
        COALESCE(SUM(p.price * ABS(sm.delta)), 0) as total_value,
        COALESCE(SUM(ABS(sm.delta)), 0) as total_count
      FROM stock_moves sm
      JOIN products p ON sm.product_id = p.id
      WHERE sm.delta < 0
    `);

    return result || { total_value: 0, total_count: 0 };
  }

  async getLowStockProducts(threshold = 5): Promise<Product[]> {
    if (!this.db) throw new Error('Database not initialized');

    return await this.db.getAllAsync<Product>(
      'SELECT * FROM products WHERE quantity <= ? ORDER BY quantity ASC',
      [threshold]
    );
  }

  async getDailySales(days = 7): Promise<Array<{ date: string; value: number; count: number }>> {
    if (!this.db) throw new Error('Database not initialized');

    const result = await this.db.getAllAsync<{ date: string; value: number; count: number }>(`
      SELECT 
        DATE(sm.created_at) as date,
        COALESCE(SUM(p.price * ABS(sm.delta)), 0) as value,
        COALESCE(SUM(ABS(sm.delta)), 0) as count
      FROM stock_moves sm
      JOIN products p ON sm.product_id = p.id
      WHERE sm.delta < 0 AND DATE(sm.created_at) >= DATE('now', '-${days} days')
      GROUP BY DATE(sm.created_at)
      ORDER BY date ASC
    `);

    return result;
  }

  // Customer request methods
  async createCustomerRequest(request: Omit<CustomerRequest, 'id' | 'created_at'>): Promise<CustomerRequest> {
    if (!this.db) throw new Error('Database not initialized');

    const now = new Date().toISOString();
    const result = await this.db.runAsync(
      'INSERT INTO customer_requests (customer_name, note, created_at) VALUES (?, ?, ?)',
      [request.customer_name, request.note, now]
    );

    return {
      id: result.lastInsertRowId,
      ...request,
      created_at: now
    };
  }

  async getAllCustomerRequests(): Promise<CustomerRequest[]> {
    if (!this.db) throw new Error('Database not initialized');

    return await this.db.getAllAsync<CustomerRequest>(
      'SELECT * FROM customer_requests ORDER BY created_at DESC'
    );
  }

  async updateCustomerRequest(id: number, updates: Partial<CustomerRequest>): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    const fields = Object.keys(updates).filter(key => key !== 'id');
    const setClause = fields.map(field => `${field} = ?`).join(', ');
    const values = fields.map(field => (updates as any)[field]);

    await this.db.runAsync(
      `UPDATE customer_requests SET ${setClause} WHERE id = ?`,
      [...values, id]
    );
  }

  async deleteCustomerRequest(id: number): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    await this.db.runAsync('DELETE FROM customer_requests WHERE id = ?', [id]);
  }

  // Maintenance methods
  async trimStockMoves(keepLast = 50000): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    await this.db.runAsync(`
      DELETE FROM stock_moves 
      WHERE id NOT IN (
        SELECT id FROM stock_moves 
        ORDER BY created_at DESC 
        LIMIT ?
      )
    `, [keepLast]);
  }
}

export const databaseService = new DatabaseService();