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
      this.db = SQLite.openDatabase('inventory.db');
      await this.createTables();
      await this.createIndexes();
      console.log('Database initialized successfully');
    } catch (error) {
      console.error('Database initialization error:', error);
      throw error;
    }
  }

  private createTables(): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error('Database not initialized'));
        return;
      }

      this.db.transaction(
        (tx) => {
          // Products table
          tx.executeSql(`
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
          tx.executeSql(`
            CREATE TABLE IF NOT EXISTS stock_moves (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              product_id INTEGER NOT NULL,
              delta INTEGER NOT NULL,
              note TEXT,
              created_at TEXT NOT NULL
            );
          `);

          // Customer requests table
          tx.executeSql(`
            CREATE TABLE IF NOT EXISTS customer_requests (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              customer_name TEXT NOT NULL,
              note TEXT NOT NULL,
              created_at TEXT NOT NULL
            );
          `);
        },
        (error) => {
          console.error('Error creating tables:', error);
          reject(error);
        },
        () => {
          console.log('Tables created successfully');
          resolve();
        }
      );
    });
  }

  private createIndexes(): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error('Database not initialized'));
        return;
      }

      this.db.transaction(
        (tx) => {
          tx.executeSql(`CREATE INDEX IF NOT EXISTS idx_products_barcode ON products(barcode);`);
          tx.executeSql(`CREATE INDEX IF NOT EXISTS idx_products_name ON products(name);`);
          tx.executeSql(`CREATE INDEX IF NOT EXISTS idx_stock_moves_product ON stock_moves(product_id);`);
          tx.executeSql(`CREATE INDEX IF NOT EXISTS idx_stock_moves_created ON stock_moves(created_at);`);
        },
        (error) => {
          console.error('Error creating indexes:', error);
          reject(error);
        },
        () => {
          console.log('Indexes created successfully');
          resolve();
        }
      );
    });
  }

  // Product methods
  async createProduct(product: Omit<Product, 'id' | 'created_at' | 'updated_at'>): Promise<Product> {
    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error('Database not initialized'));
        return;
      }

      const now = new Date().toISOString();
      this.db.transaction((tx) => {
        tx.executeSql(
          `INSERT INTO products (barcode, name, price, quantity, image_uri, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [product.barcode, product.name, product.price, product.quantity, product.image_uri || null, now, now],
          (_, result) => {
            resolve({
              id: result.insertId,
              ...product,
              created_at: now,
              updated_at: now
            });
          },
          (_, error) => {
            console.error('Error creating product:', error);
            reject(error);
            return false;
          }
        );
      });
    });
  }

  async getProductByBarcode(barcode: string): Promise<Product | null> {
    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error('Database not initialized'));
        return;
      }

      this.db.transaction((tx) => {
        tx.executeSql(
          'SELECT * FROM products WHERE barcode = ?',
          [barcode],
          (_, result) => {
            if (result.rows.length > 0) {
              resolve(result.rows.item(0) as Product);
            } else {
              resolve(null);
            }
          },
          (_, error) => {
            console.error('Error getting product by barcode:', error);
            reject(error);
            return false;
          }
        );
      });
    });
  }

  async getAllProducts(search?: string, limit = 50, offset = 0): Promise<Product[]> {
    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error('Database not initialized'));
        return;
      }

      let query = 'SELECT * FROM products';
      let params: any[] = [];

      if (search) {
        query += ' WHERE name LIKE ? OR barcode LIKE ?';
        params = [`%${search}%`, `%${search}%`];
      }

      query += ' ORDER BY updated_at DESC LIMIT ? OFFSET ?';
      params.push(limit, offset);

      this.db.transaction((tx) => {
        tx.executeSql(
          query,
          params,
          (_, result) => {
            const products: Product[] = [];
            for (let i = 0; i < result.rows.length; i++) {
              products.push(result.rows.item(i) as Product);
            }
            resolve(products);
          },
          (_, error) => {
            console.error('Error getting all products:', error);
            reject(error);
            return false;
          }
        );
      });
    });
  }

  async updateProduct(id: number, updates: Partial<Product>): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error('Database not initialized'));
        return;
      }

      const fields = Object.keys(updates).filter(key => key !== 'id');
      const setClause = fields.map(field => `${field} = ?`).join(', ');
      const values = fields.map(field => (updates as any)[field]);

      this.db.transaction((tx) => {
        tx.executeSql(
          `UPDATE products SET ${setClause}, updated_at = ? WHERE id = ?`,
          [...values, new Date().toISOString(), id],
          () => resolve(),
          (_, error) => {
            console.error('Error updating product:', error);
            reject(error);
            return false;
          }
        );
      });
    });
  }

  async deleteProduct(id: number): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error('Database not initialized'));
        return;
      }

      this.db.transaction((tx) => {
        tx.executeSql('DELETE FROM products WHERE id = ?', [id]);
        tx.executeSql('DELETE FROM stock_moves WHERE product_id = ?', [id]);
      }, (error) => {
        console.error('Error deleting product:', error);
        reject(error);
      }, () => {
        resolve();
      });
    });
  }

  // Stock movement methods
  async addStockMove(move: Omit<StockMove, 'id' | 'created_at'>): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error('Database not initialized'));
        return;
      }

      const now = new Date().toISOString();
      
      this.db.transaction((tx) => {
        // Add stock move record
        tx.executeSql(
          'INSERT INTO stock_moves (product_id, delta, note, created_at) VALUES (?, ?, ?, ?)',
          [move.product_id, move.delta, move.note || null, now]
        );

        // Update product quantity
        tx.executeSql(
          'UPDATE products SET quantity = quantity + ?, updated_at = ? WHERE id = ?',
          [move.delta, now, move.product_id]
        );
      }, (error) => {
        console.error('Error adding stock move:', error);
        reject(error);
      }, () => {
        resolve();
      });
    });
  }

  async getStockMoves(productId?: number, limit = 100): Promise<StockMove[]> {
    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error('Database not initialized'));
        return;
      }

      let query = 'SELECT * FROM stock_moves';
      let params: any[] = [];

      if (productId) {
        query += ' WHERE product_id = ?';
        params.push(productId);
      }

      query += ' ORDER BY created_at DESC LIMIT ?';
      params.push(limit);

      this.db.transaction((tx) => {
        tx.executeSql(
          query,
          params,
          (_, result) => {
            const moves: StockMove[] = [];
            for (let i = 0; i < result.rows.length; i++) {
              moves.push(result.rows.item(i) as StockMove);
            }
            resolve(moves);
          },
          (_, error) => {
            console.error('Error getting stock moves:', error);
            reject(error);
            return false;
          }
        );
      });
    });
  }

  // Analytics methods
  async getBestSellers(limit = 10): Promise<Array<Product & { sales_count: number }>> {
    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error('Database not initialized'));
        return;
      }

      this.db.transaction((tx) => {
        tx.executeSql(`
          SELECT p.*, COALESCE(SUM(CASE WHEN sm.delta < 0 THEN ABS(sm.delta) ELSE 0 END), 0) as sales_count
          FROM products p
          LEFT JOIN stock_moves sm ON p.id = sm.product_id
          GROUP BY p.id
          ORDER BY sales_count DESC
          LIMIT ?
        `, [limit], (_, result) => {
          const sellers: Array<Product & { sales_count: number }> = [];
          for (let i = 0; i < result.rows.length; i++) {
            sellers.push(result.rows.item(i) as Product & { sales_count: number });
          }
          resolve(sellers);
        }, (_, error) => {
          console.error('Error getting best sellers:', error);
          reject(error);
          return false;
        });
      });
    });
  }

  async getTotalSales(): Promise<{ total_value: number; total_count: number }> {
    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error('Database not initialized'));
        return;
      }

      this.db.transaction((tx) => {
        tx.executeSql(`
          SELECT 
            COALESCE(SUM(p.price * ABS(sm.delta)), 0) as total_value,
            COALESCE(SUM(ABS(sm.delta)), 0) as total_count
          FROM stock_moves sm
          JOIN products p ON sm.product_id = p.id
          WHERE sm.delta < 0
        `, [], (_, result) => {
          if (result.rows.length > 0) {
            resolve(result.rows.item(0) as { total_value: number; total_count: number });
          } else {
            resolve({ total_value: 0, total_count: 0 });
          }
        }, (_, error) => {
          console.error('Error getting total sales:', error);
          reject(error);
          return false;
        });
      });
    });
  }

  async getLowStockProducts(threshold = 5): Promise<Product[]> {
    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error('Database not initialized'));
        return;
      }

      this.db.transaction((tx) => {
        tx.executeSql(
          'SELECT * FROM products WHERE quantity <= ? ORDER BY quantity ASC',
          [threshold],
          (_, result) => {
            const products: Product[] = [];
            for (let i = 0; i < result.rows.length; i++) {
              products.push(result.rows.item(i) as Product);
            }
            resolve(products);
          },
          (_, error) => {
            console.error('Error getting low stock products:', error);
            reject(error);
            return false;
          }
        );
      });
    });
  }

  async getDailySales(days = 7): Promise<Array<{ date: string; value: number; count: number }>> {
    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error('Database not initialized'));
        return;
      }

      this.db.transaction((tx) => {
        tx.executeSql(`
          SELECT 
            DATE(sm.created_at) as date,
            COALESCE(SUM(p.price * ABS(sm.delta)), 0) as value,
            COALESCE(SUM(ABS(sm.delta)), 0) as count
          FROM stock_moves sm
          JOIN products p ON sm.product_id = p.id
          WHERE sm.delta < 0 AND DATE(sm.created_at) >= DATE('now', '-${days} days')
          GROUP BY DATE(sm.created_at)
          ORDER BY date ASC
        `, [], (_, result) => {
          const sales: Array<{ date: string; value: number; count: number }> = [];
          for (let i = 0; i < result.rows.length; i++) {
            sales.push(result.rows.item(i) as { date: string; value: number; count: number });
          }
          resolve(sales);
        }, (_, error) => {
          console.error('Error getting daily sales:', error);
          reject(error);
          return false;
        });
      });
    });
  }

  // Customer request methods
  async createCustomerRequest(request: Omit<CustomerRequest, 'id' | 'created_at'>): Promise<CustomerRequest> {
    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error('Database not initialized'));
        return;
      }

      const now = new Date().toISOString();
      this.db.transaction((tx) => {
        tx.executeSql(
          'INSERT INTO customer_requests (customer_name, note, created_at) VALUES (?, ?, ?)',
          [request.customer_name, request.note, now],
          (_, result) => {
            resolve({
              id: result.insertId,
              ...request,
              created_at: now
            });
          },
          (_, error) => {
            console.error('Error creating customer request:', error);
            reject(error);
            return false;
          }
        );
      });
    });
  }

  async getAllCustomerRequests(): Promise<CustomerRequest[]> {
    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error('Database not initialized'));
        return;
      }

      this.db.transaction((tx) => {
        tx.executeSql(
          'SELECT * FROM customer_requests ORDER BY created_at DESC',
          [],
          (_, result) => {
            const requests: CustomerRequest[] = [];
            for (let i = 0; i < result.rows.length; i++) {
              requests.push(result.rows.item(i) as CustomerRequest);
            }
            resolve(requests);
          },
          (_, error) => {
            console.error('Error getting customer requests:', error);
            reject(error);
            return false;
          }
        );
      });
    });
  }

  async updateCustomerRequest(id: number, updates: Partial<CustomerRequest>): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error('Database not initialized'));
        return;
      }

      const fields = Object.keys(updates).filter(key => key !== 'id');
      const setClause = fields.map(field => `${field} = ?`).join(', ');
      const values = fields.map(field => (updates as any)[field]);

      this.db.transaction((tx) => {
        tx.executeSql(
          `UPDATE customer_requests SET ${setClause} WHERE id = ?`,
          [...values, id],
          () => resolve(),
          (_, error) => {
            console.error('Error updating customer request:', error);
            reject(error);
            return false;
          }
        );
      });
    });
  }

  async deleteCustomerRequest(id: number): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error('Database not initialized'));
        return;
      }

      this.db.transaction((tx) => {
        tx.executeSql(
          'DELETE FROM customer_requests WHERE id = ?',
          [id],
          () => resolve(),
          (_, error) => {
            console.error('Error deleting customer request:', error);
            reject(error);
            return false;
          }
        );
      });
    });
  }

  // Maintenance methods
  async trimStockMoves(keepLast = 50000): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error('Database not initialized'));
        return;
      }

      this.db.transaction((tx) => {
        tx.executeSql(`
          DELETE FROM stock_moves 
          WHERE id NOT IN (
            SELECT id FROM stock_moves 
            ORDER BY created_at DESC 
            LIMIT ?
          )
        `, [keepLast], () => resolve(), (_, error) => {
          console.error('Error trimming stock moves:', error);
          reject(error);
          return false;
        });
      });
    });
  }
}

export const databaseService = new DatabaseService();