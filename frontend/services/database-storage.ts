import AsyncStorage from '@react-native-async-storage/async-storage';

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
  private nextProductId = 1;
  private nextStockMoveId = 1;
  private nextCustomerRequestId = 1;

  async init() {
    try {
      // Initialize ID counters
      const products = await this.getAllProducts();
      const stockMoves = await this.getStockMoves();
      const customerRequests = await this.getAllCustomerRequests();

      this.nextProductId = Math.max(0, ...products.map(p => p.id || 0)) + 1;
      this.nextStockMoveId = Math.max(0, ...stockMoves.map(m => m.id || 0)) + 1;
      this.nextCustomerRequestId = Math.max(0, ...customerRequests.map(r => r.id || 0)) + 1;

      console.log('Database initialized successfully');
    } catch (error) {
      console.error('Database initialization error:', error);
      throw error;
    }
  }

  // Product methods
  async createProduct(product: Omit<Product, 'id' | 'created_at' | 'updated_at'>): Promise<Product> {
    try {
      const now = new Date().toISOString();
      const newProduct: Product = {
        id: this.nextProductId++,
        ...product,
        created_at: now,
        updated_at: now
      };

      const products = await this.getAllProducts();
      products.push(newProduct);
      await AsyncStorage.setItem('products', JSON.stringify(products));

      return newProduct;
    } catch (error) {
      console.error('Error creating product:', error);
      throw error;
    }
  }

  async getProductByBarcode(barcode: string): Promise<Product | null> {
    try {
      const products = await this.getAllProducts();
      return products.find(p => p.barcode === barcode) || null;
    } catch (error) {
      console.error('Error getting product by barcode:', error);
      throw error;
    }
  }

  async getAllProducts(search?: string, limit = 50, offset = 0): Promise<Product[]> {
    try {
      const productsJson = await AsyncStorage.getItem('products');
      let products: Product[] = productsJson ? JSON.parse(productsJson) : [];

      if (search) {
        const searchLower = search.toLowerCase();
        products = products.filter(p => 
          p.name.toLowerCase().includes(searchLower) || 
          p.barcode.toLowerCase().includes(searchLower)
        );
      }

      // Sort by updated_at desc
      products.sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime());

      // Apply pagination
      return products.slice(offset, offset + limit);
    } catch (error) {
      console.error('Error getting all products:', error);
      return [];
    }
  }

  async updateProduct(id: number, updates: Partial<Product>): Promise<void> {
    try {
      const products = await this.getAllProducts();
      const productIndex = products.findIndex(p => p.id === id);
      
      if (productIndex === -1) {
        throw new Error('Product not found');
      }

      products[productIndex] = {
        ...products[productIndex],
        ...updates,
        updated_at: new Date().toISOString()
      };

      await AsyncStorage.setItem('products', JSON.stringify(products));
    } catch (error) {
      console.error('Error updating product:', error);
      throw error;
    }
  }

  async deleteProduct(id: number): Promise<void> {
    try {
      const products = await this.getAllProducts();
      const filteredProducts = products.filter(p => p.id !== id);
      await AsyncStorage.setItem('products', JSON.stringify(filteredProducts));

      // Also remove related stock moves
      const stockMoves = await this.getStockMoves();
      const filteredStockMoves = stockMoves.filter(m => m.product_id !== id);
      await AsyncStorage.setItem('stockMoves', JSON.stringify(filteredStockMoves));
    } catch (error) {
      console.error('Error deleting product:', error);
      throw error;
    }
  }

  // Stock movement methods
  async addStockMove(move: Omit<StockMove, 'id' | 'created_at'>): Promise<void> {
    try {
      const now = new Date().toISOString();
      const newMove: StockMove = {
        id: this.nextStockMoveId++,
        ...move,
        created_at: now
      };

      // Add stock move record
      const stockMoves = await this.getStockMoves();
      stockMoves.push(newMove);
      await AsyncStorage.setItem('stockMoves', JSON.stringify(stockMoves));

      // Update product quantity
      const products = await this.getAllProducts();
      const productIndex = products.findIndex(p => p.id === move.product_id);
      if (productIndex !== -1) {
        products[productIndex].quantity += move.delta;
        products[productIndex].updated_at = now;
        await AsyncStorage.setItem('products', JSON.stringify(products));
      }
    } catch (error) {
      console.error('Error adding stock move:', error);
      throw error;
    }
  }

  async getStockMoves(productId?: number, limit = 100): Promise<StockMove[]> {
    try {
      const stockMovesJson = await AsyncStorage.getItem('stockMoves');
      let stockMoves: StockMove[] = stockMovesJson ? JSON.parse(stockMovesJson) : [];

      if (productId) {
        stockMoves = stockMoves.filter(m => m.product_id === productId);
      }

      // Sort by created_at desc
      stockMoves.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

      return stockMoves.slice(0, limit);
    } catch (error) {
      console.error('Error getting stock moves:', error);
      return [];
    }
  }

  // Analytics methods
  async getBestSellers(limit = 10): Promise<Array<Product & { sales_count: number }>> {
    try {
      const products = await this.getAllProducts();
      const stockMoves = await this.getStockMoves();

      const sellersMap = new Map<number, { product: Product; sales_count: number }>();

      products.forEach(product => {
        sellersMap.set(product.id!, { product, sales_count: 0 });
      });

      stockMoves.forEach(move => {
        if (move.delta < 0) { // Negative delta = sale
          const seller = sellersMap.get(move.product_id);
          if (seller) {
            seller.sales_count += Math.abs(move.delta);
          }
        }
      });

      const sellers = Array.from(sellersMap.values())
        .map(s => ({ ...s.product, sales_count: s.sales_count }))
        .sort((a, b) => b.sales_count - a.sales_count)
        .slice(0, limit);

      return sellers;
    } catch (error) {
      console.error('Error getting best sellers:', error);
      return [];
    }
  }

  async getTotalSales(): Promise<{ total_value: number; total_count: number }> {
    try {
      const products = await this.getAllProducts();
      const stockMoves = await this.getStockMoves();

      const productMap = new Map(products.map(p => [p.id!, p]));

      let total_value = 0;
      let total_count = 0;

      stockMoves.forEach(move => {
        if (move.delta < 0) { // Negative delta = sale
          const product = productMap.get(move.product_id);
          if (product) {
            const quantity = Math.abs(move.delta);
            total_value += product.price * quantity;
            total_count += quantity;
          }
        }
      });

      return { total_value, total_count };
    } catch (error) {
      console.error('Error getting total sales:', error);
      return { total_value: 0, total_count: 0 };
    }
  }

  async getLowStockProducts(threshold = 5): Promise<Product[]> {
    try {
      const products = await this.getAllProducts();
      return products
        .filter(p => p.quantity <= threshold)
        .sort((a, b) => a.quantity - b.quantity);
    } catch (error) {
      console.error('Error getting low stock products:', error);
      return [];
    }
  }

  async getDailySales(days = 7): Promise<Array<{ date: string; value: number; count: number }>> {
    try {
      const products = await this.getAllProducts();
      const stockMoves = await this.getStockMoves();

      const productMap = new Map(products.map(p => [p.id!, p]));
      const salesByDate = new Map<string, { value: number; count: number }>();

      const startDate = new Date();
      startDate.setDate(startDate.getDate() - days);

      stockMoves.forEach(move => {
        if (move.delta < 0) { // Negative delta = sale
          const moveDate = new Date(move.created_at);
          if (moveDate >= startDate) {
            const dateStr = moveDate.toISOString().split('T')[0];
            const product = productMap.get(move.product_id);
            
            if (product) {
              const quantity = Math.abs(move.delta);
              const value = product.price * quantity;
              
              const existing = salesByDate.get(dateStr) || { value: 0, count: 0 };
              existing.value += value;
              existing.count += quantity;
              salesByDate.set(dateStr, existing);
            }
          }
        }
      });

      const result = Array.from(salesByDate.entries())
        .map(([date, data]) => ({ date, ...data }))
        .sort((a, b) => a.date.localeCompare(b.date));

      return result;
    } catch (error) {
      console.error('Error getting daily sales:', error);
      return [];
    }
  }

  // Customer request methods
  async createCustomerRequest(request: Omit<CustomerRequest, 'id' | 'created_at'>): Promise<CustomerRequest> {
    try {
      const now = new Date().toISOString();
      const newRequest: CustomerRequest = {
        id: this.nextCustomerRequestId++,
        ...request,
        created_at: now
      };

      const requests = await this.getAllCustomerRequests();
      requests.push(newRequest);
      await AsyncStorage.setItem('customerRequests', JSON.stringify(requests));

      return newRequest;
    } catch (error) {
      console.error('Error creating customer request:', error);
      throw error;
    }
  }

  async getAllCustomerRequests(): Promise<CustomerRequest[]> {
    try {
      const requestsJson = await AsyncStorage.getItem('customerRequests');
      const requests: CustomerRequest[] = requestsJson ? JSON.parse(requestsJson) : [];
      
      // Sort by created_at desc
      requests.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      
      return requests;
    } catch (error) {
      console.error('Error getting customer requests:', error);
      return [];
    }
  }

  async updateCustomerRequest(id: number, updates: Partial<CustomerRequest>): Promise<void> {
    try {
      const requests = await this.getAllCustomerRequests();
      const requestIndex = requests.findIndex(r => r.id === id);
      
      if (requestIndex === -1) {
        throw new Error('Customer request not found');
      }

      requests[requestIndex] = {
        ...requests[requestIndex],
        ...updates
      };

      await AsyncStorage.setItem('customerRequests', JSON.stringify(requests));
    } catch (error) {
      console.error('Error updating customer request:', error);
      throw error;
    }
  }

  async deleteCustomerRequest(id: number): Promise<void> {
    try {
      const requests = await this.getAllCustomerRequests();
      const filteredRequests = requests.filter(r => r.id !== id);
      await AsyncStorage.setItem('customerRequests', JSON.stringify(filteredRequests));
    } catch (error) {
      console.error('Error deleting customer request:', error);
      throw error;
    }
  }

  // Maintenance methods
  async trimStockMoves(keepLast = 50000): Promise<void> {
    try {
      const stockMoves = await this.getStockMoves();
      if (stockMoves.length > keepLast) {
        const trimmedMoves = stockMoves
          .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
          .slice(0, keepLast);
        await AsyncStorage.setItem('stockMoves', JSON.stringify(trimmedMoves));
      }
    } catch (error) {
      console.error('Error trimming stock moves:', error);
      throw error;
    }
  }
}

export const databaseService = new DatabaseService();