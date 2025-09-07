import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  SafeAreaView,
  RefreshControl,
  FlatList,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
// Charts temporarily disabled
import { router } from 'expo-router';
import { databaseService, Product, CustomerRequest } from '../../services/database-storage';

interface SalesData {
  value: number;
  label?: string;
}

export default function AnalyticsScreen() {
  const [bestSellers, setBestSellers] = useState<Array<Product & { sales_count: number }>>([]);
  const [totalSales, setTotalSales] = useState({ total_value: 0, total_count: 0 });
  const [lowStockProducts, setLowStockProducts] = useState<Product[]>([]);
  const [dailySales, setDailySales] = useState<SalesData[]>([]);
  const [customerRequests, setCustomerRequests] = useState<CustomerRequest[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<'analytics' | 'requests'>('analytics');

  const loadAnalytics = async () => {
    try {
      const [sellers, sales, lowStock, daily] = await Promise.all([
        databaseService.getBestSellers(10),
        databaseService.getTotalSales(),
        databaseService.getLowStockProducts(5),
        databaseService.getDailySales(7)
      ]);

      setBestSellers(sellers);
      setTotalSales(sales);
      setLowStockProducts(lowStock);
      
      // Format daily sales data for chart
      const formattedDaily = daily.map((item, index) => ({
        value: item.value,
        label: new Date(item.date).toLocaleDateString('en-US', { weekday: 'short' })
      }));
      setDailySales(formattedDaily);
    } catch (error) {
      console.error('Error loading analytics:', error);
      Alert.alert('Error', 'Failed to load analytics data');
    }
  };

  const loadCustomerRequests = async () => {
    try {
      const requests = await databaseService.getAllCustomerRequests();
      setCustomerRequests(requests);
    } catch (error) {
      console.error('Error loading customer requests:', error);
      Alert.alert('Error', 'Failed to load customer requests');
    }
  };

  useEffect(() => {
    loadAnalytics();
    loadCustomerRequests();
  }, []);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([loadAnalytics(), loadCustomerRequests()]);
    setRefreshing(false);
  }, []);

  const addCustomerRequest = () => {
    Alert.prompt(
      'Add Customer Request',
      'Enter customer name:',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Next',
          onPress: (customerName) => {
            if (customerName?.trim()) {
              Alert.prompt(
                'Add Customer Request',
                'Enter request details:',
                [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Save',
                    onPress: async (note) => {
                      if (note?.trim()) {
                        try {
                          await databaseService.createCustomerRequest({
                            customer_name: customerName.trim(),
                            note: note.trim()
                          });
                          loadCustomerRequests();
                          Alert.alert('Success', 'Customer request added successfully');
                        } catch (error) {
                          console.error('Error adding customer request:', error);
                          Alert.alert('Error', 'Failed to add customer request');
                        }
                      }
                    }
                  }
                ],
                'plain-text'
              );
            }
          }
        }
      ],
      'plain-text'
    );
  };

  const editCustomerRequest = (request: CustomerRequest) => {
    Alert.prompt(
      'Edit Customer Request',
      'Update request details:',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Save',
          onPress: async (note) => {
            if (note?.trim()) {
              try {
                await databaseService.updateCustomerRequest(request.id!, {
                  note: note.trim()
                });
                loadCustomerRequests();
                Alert.alert('Success', 'Customer request updated successfully');
              } catch (error) {
                console.error('Error updating customer request:', error);
                Alert.alert('Error', 'Failed to update customer request');
              }
            }
          }
        }
      ],
      'plain-text',
      request.note
    );
  };

  const deleteCustomerRequest = (request: CustomerRequest) => {
    Alert.alert(
      'Delete Request',
      'Are you sure you want to delete this customer request?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await databaseService.deleteCustomerRequest(request.id!);
              loadCustomerRequests();
              Alert.alert('Success', 'Customer request deleted successfully');
            } catch (error) {
              console.error('Error deleting customer request:', error);
              Alert.alert('Error', 'Failed to delete customer request');
            }
          }
        }
      ]
    );
  };

  const renderBestSeller = ({ item, index }: { item: Product & { sales_count: number }, index: number }) => (
    <View style={styles.bestSellerItem}>
      <View style={styles.rankBadge}>
        <Text style={styles.rankText}>#{index + 1}</Text>
      </View>
      <View style={styles.bestSellerInfo}>
        <Text style={styles.bestSellerName} numberOfLines={1}>
          {item.name}
        </Text>
        <Text style={styles.bestSellerDetails}>
          {item.sales_count} sold • ${item.price.toFixed(2)}
        </Text>
      </View>
    </View>
  );

  const renderLowStock = ({ item }: { item: Product }) => (
    <TouchableOpacity
      style={styles.lowStockItem}
      onPress={() => router.push({
        pathname: '/product-details',
        params: { productId: item.id!.toString() }
      })}
    >
      <View style={styles.lowStockInfo}>
        <Text style={styles.lowStockName} numberOfLines={1}>
          {item.name}
        </Text>
        <Text style={styles.lowStockQuantity}>
          Only {item.quantity} left
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color="#ff6600" />
    </TouchableOpacity>
  );

  const renderCustomerRequest = ({ item }: { item: CustomerRequest }) => (
    <View style={styles.requestItem}>
      <View style={styles.requestHeader}>
        <Text style={styles.requestCustomer}>{item.customer_name}</Text>
        <Text style={styles.requestDate}>
          {new Date(item.created_at).toLocaleDateString()}
        </Text>
      </View>
      <Text style={styles.requestNote}>{item.note}</Text>
      <View style={styles.requestActions}>
        <TouchableOpacity
          style={styles.requestActionButton}
          onPress={() => editCustomerRequest(item)}
        >
          <Ionicons name="create-outline" size={16} color="#007AFF" />
          <Text style={styles.requestActionText}>Edit</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.requestActionButton}
          onPress={() => deleteCustomerRequest(item)}
        >
          <Ionicons name="trash-outline" size={16} color="#ff4444" />
          <Text style={[styles.requestActionText, { color: '#ff4444' }]}>Delete</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  if (activeTab === 'requests') {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.tabButton}
            onPress={() => setActiveTab('analytics')}
          >
            <Text style={styles.tabButtonText}>Analytics</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tabButton, styles.activeTab]}
            onPress={() => setActiveTab('requests')}
          >
            <Text style={[styles.tabButtonText, styles.activeTabText]}>Requests</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.addRequestButton}
            onPress={addCustomerRequest}
          >
            <Ionicons name="add" size={24} color="white" />
          </TouchableOpacity>
        </View>

        <FlatList
          data={customerRequests}
          renderItem={renderCustomerRequest}
          keyExtractor={(item) => item.id!.toString()}
          style={styles.list}
          contentContainerStyle={styles.requestsList}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Ionicons name="clipboard-outline" size={64} color="#666" />
              <Text style={styles.emptyText}>No customer requests</Text>
              <Text style={styles.emptySubText}>
                Add your first customer request to keep track of special orders
              </Text>
              <TouchableOpacity
                style={styles.addFirstButton}
                onPress={addCustomerRequest}
              >
                <Text style={styles.addFirstButtonText}>Add Request</Text>
              </TouchableOpacity>
            </View>
          }
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          style={[styles.tabButton, styles.activeTab]}
          onPress={() => setActiveTab('analytics')}
        >
          <Text style={[styles.tabButtonText, styles.activeTabText]}>Analytics</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.tabButton}
          onPress={() => setActiveTab('requests')}
        >
          <Text style={styles.tabButtonText}>Requests</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scrollView}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        {/* Sales Summary */}
        <View style={styles.summaryCard}>
          <Text style={styles.cardTitle}>Total Sales</Text>
          <Text style={styles.totalSalesValue}>
            ${totalSales.total_value.toFixed(2)}
          </Text>
          <Text style={styles.totalSalesCount}>
            {totalSales.total_count} items sold
          </Text>
        </View>

        {/* Sales Chart */}
        {dailySales.length > 0 && (
          <View style={styles.chartCard}>
            <Text style={styles.cardTitle}>Daily Sales (Last 7 Days)</Text>
            <View style={styles.chartPlaceholder}>
              <Text style={styles.chartPlaceholderText}>
                Sales data available for {dailySales.length} days
              </Text>
              {dailySales.map((item, index) => (
                <Text key={index} style={styles.salesItem}>
                  {item.label}: ${item.value.toFixed(2)}
                </Text>
              ))}
            </View>
          </View>
        )}

        {/* Best Sellers */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Best Sellers</Text>
          {bestSellers.length > 0 ? (
            <FlatList
              data={bestSellers.slice(0, 5)}
              renderItem={renderBestSeller}
              keyExtractor={(item) => item.id!.toString()}
              scrollEnabled={false}
            />
          ) : (
            <Text style={styles.noDataText}>No sales data available</Text>
          )}
        </View>

        {/* Low Stock Alert */}
        {lowStockProducts.length > 0 && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Low Stock Alert</Text>
            <FlatList
              data={lowStockProducts}
              renderItem={renderLowStock}
              keyExtractor={(item) => item.id!.toString()}
              scrollEnabled={false}
            />
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#333',
  },
  tabButton: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 20,
    backgroundColor: '#1a1a1a',
    borderRadius: 8,
    marginRight: 10,
    alignItems: 'center',
  },
  activeTab: {
    backgroundColor: '#007AFF',
  },
  tabButtonText: {
    color: '#888',
    fontSize: 16,
    fontWeight: 'bold',
  },
  activeTabText: {
    color: 'white',
  },
  addRequestButton: {
    backgroundColor: '#007AFF',
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scrollView: {
    flex: 1,
  },
  summaryCard: {
    backgroundColor: '#1a1a1a',
    margin: 20,
    padding: 20,
    borderRadius: 12,
    alignItems: 'center',
  },
  cardTitle: {
    color: 'white',
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 15,
  },
  totalSalesValue: {
    color: '#00ff00',
    fontSize: 32,
    fontWeight: 'bold',
    marginBottom: 5,
  },
  totalSalesCount: {
    color: '#888',
    fontSize: 14,
  },
  chartCard: {
    backgroundColor: '#1a1a1a',
    marginHorizontal: 20,
    marginBottom: 20,
    padding: 20,
    borderRadius: 12,
    alignItems: 'center',
  },
  card: {
    backgroundColor: '#1a1a1a',
    marginHorizontal: 20,
    marginBottom: 20,
    padding: 20,
    borderRadius: 12,
  },
  bestSellerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#333',
  },
  rankBadge: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#007AFF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 15,
  },
  rankText: {
    color: 'white',
    fontSize: 12,
    fontWeight: 'bold',
  },
  bestSellerInfo: {
    flex: 1,
  },
  bestSellerName: {
    color: 'white',
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 3,
  },
  bestSellerDetails: {
    color: '#888',
    fontSize: 14,
  },
  lowStockItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#333',
  },
  lowStockInfo: {
    flex: 1,
  },
  lowStockName: {
    color: 'white',
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 3,
  },
  lowStockQuantity: {
    color: '#ff6600',
    fontSize: 14,
    fontWeight: 'bold',
  },
  noDataText: {
    color: '#888',
    fontSize: 14,
    textAlign: 'center',
    paddingVertical: 20,
  },
  list: {
    flex: 1,
  },
  requestsList: {
    padding: 20,
  },
  requestItem: {
    backgroundColor: '#1a1a1a',
    padding: 15,
    borderRadius: 12,
    marginBottom: 15,
  },
  requestHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  requestCustomer: {
    color: 'white',
    fontSize: 16,
    fontWeight: 'bold',
  },
  requestDate: {
    color: '#888',
    fontSize: 12,
  },
  requestNote: {
    color: '#ccc',
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 15,
  },
  requestActions: {
    flexDirection: 'row',
    gap: 15,
  },
  requestActionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  requestActionText: {
    color: '#007AFF',
    fontSize: 14,
    fontWeight: 'bold',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 60,
  },
  emptyText: {
    color: 'white',
    fontSize: 18,
    fontWeight: 'bold',
    marginTop: 15,
    marginBottom: 5,
  },
  emptySubText: {
    color: '#888',
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 20,
    paddingHorizontal: 20,
  },
  addFirstButton: {
    backgroundColor: '#007AFF',
    paddingHorizontal: 30,
    paddingVertical: 15,
    borderRadius: 10,
  },
  addFirstButtonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: 'bold',
  },
  chartPlaceholder: {
    padding: 20,
    alignItems: 'center',
  },
  chartPlaceholderText: {
    color: '#888',
    fontSize: 14,
    marginBottom: 15,
  },
  salesItem: {
    color: 'white',
    fontSize: 14,
    marginBottom: 5,
  },
});