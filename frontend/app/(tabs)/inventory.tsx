import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  TextInput,
  Image,
  Alert,
  SafeAreaView,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { databaseService, Product } from '../../services/database-storage';

export default function InventoryScreen() {
  const [products, setProducts] = useState<Product[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedProducts, setSelectedProducts] = useState<Set<number>>(new Set());
  const [selectionMode, setSelectionMode] = useState(false);

  const loadProducts = async (search?: string, refresh = false) => {
    try {
      if (refresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      const result = await databaseService.getAllProducts(search, 100, 0);
      setProducts(result);
    } catch (error) {
      console.error('Error loading products:', error);
      Alert.alert('Error', 'Failed to load products. Please try again.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadProducts();
  }, []);

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      loadProducts(searchQuery || undefined);
    }, 300);

    return () => clearTimeout(timeoutId);
  }, [searchQuery]);

  const onRefresh = useCallback(() => {
    loadProducts(searchQuery || undefined, true);
  }, [searchQuery]);

  const handleProductPress = (product: Product) => {
    if (selectionMode) {
      const newSelected = new Set(selectedProducts);
      if (newSelected.has(product.id!)) {
        newSelected.delete(product.id!);
      } else {
        newSelected.add(product.id!);
      }
      setSelectedProducts(newSelected);
    } else {
      router.push({
        pathname: '/product-details',
        params: { productId: product.id!.toString() }
      });
    }
  };

  const handleLongPress = (product: Product) => {
    setSelectionMode(true);
    const newSelected = new Set([product.id!]);
    setSelectedProducts(newSelected);
  };

  const exitSelectionMode = () => {
    setSelectionMode(false);
    setSelectedProducts(new Set());
  };

  const handleBulkDelete = async () => {
    Alert.alert(
      'Delete Products',
      `Are you sure you want to delete ${selectedProducts.size} products? This action cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              for (const productId of selectedProducts) {
                await databaseService.deleteProduct(productId);
              }
              exitSelectionMode();
              loadProducts(searchQuery || undefined);
              Alert.alert('Success', 'Products deleted successfully');
            } catch (error) {
              console.error('Error deleting products:', error);
              Alert.alert('Error', 'Failed to delete products. Please try again.');
            }
          }
        }
      ]
    );
  };

  const handleBulkExport = async () => {
    Alert.alert('Export', 'Export functionality will be implemented in the next phase');
  };

  const renderProduct = ({ item }: { item: Product }) => {
    const isSelected = selectedProducts.has(item.id!);
    
    return (
      <TouchableOpacity
        style={[
          styles.productItem,
          isSelected && styles.selectedProductItem
        ]}
        onPress={() => handleProductPress(item)}
        onLongPress={() => handleLongPress(item)}
      >
        <View style={styles.productContent}>
          {item.image_uri ? (
            <Image
              source={{ uri: item.image_uri }}
              style={styles.productImage}
              defaultSource={require('../../assets/images/icon.png')}
            />
          ) : (
            <View style={styles.placeholderImage}>
              <Ionicons name="image-outline" size={24} color="#666" />
            </View>
          )}

          <View style={styles.productInfo}>
            <Text style={styles.productName} numberOfLines={2}>
              {item.name}
            </Text>
            <Text style={styles.productBarcode}>
              {item.barcode}
            </Text>
            <View style={styles.productDetails}>
              <Text style={styles.productPrice}>
                ${item.price.toFixed(2)}
              </Text>
              <Text style={[
                styles.productStock,
                item.quantity <= 5 ? styles.lowStock : styles.inStock
              ]}>
                Stock: {item.quantity}
              </Text>
            </View>
          </View>

          {selectionMode ? (
            <View style={styles.selectionIndicator}>
              <Ionicons
                name={isSelected ? "checkmark-circle" : "ellipse-outline"}
                size={24}
                color={isSelected ? "#007AFF" : "#666"}
              />
            </View>
          ) : (
            <TouchableOpacity
              style={styles.editButton}
              onPress={() => router.push({
                pathname: '/product-details',
                params: { productId: item.id!.toString() }
              })}
            >
              <Ionicons name="chevron-forward" size={20} color="#666" />
            </TouchableOpacity>
          )}
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Inventory</Text>
        {selectionMode ? (
          <View style={styles.selectionHeader}>
            <Text style={styles.selectionCount}>
              {selectedProducts.size} selected
            </Text>
            <TouchableOpacity
              style={styles.headerButton}
              onPress={exitSelectionMode}
            >
              <Text style={styles.headerButtonText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <TouchableOpacity
            style={styles.addButton}
            onPress={() => router.push('/add-product')}
          >
            <Ionicons name="add" size={24} color="white" />
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.searchContainer}>
        <Ionicons name="search" size={20} color="#666" />
        <TextInput
          style={styles.searchInput}
          placeholder="Search products..."
          placeholderTextColor="#666"
          value={searchQuery}
          onChangeText={setSearchQuery}
          autoCapitalize="none"
          autoCorrect={false}
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity
            onPress={() => setSearchQuery('')}
          >
            <Ionicons name="close-circle" size={20} color="#666" />
          </TouchableOpacity>
        )}
      </View>

      {selectionMode && (
        <View style={styles.bulkActions}>
          <TouchableOpacity
            style={[styles.bulkButton, styles.exportButton]}
            onPress={handleBulkExport}
          >
            <Ionicons name="download-outline" size={20} color="white" />
            <Text style={styles.bulkButtonText}>Export</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.bulkButton, styles.deleteButton]}
            onPress={handleBulkDelete}
          >
            <Ionicons name="trash-outline" size={20} color="white" />
            <Text style={styles.bulkButtonText}>Delete</Text>
          </TouchableOpacity>
        </View>
      )}

      <FlatList
        data={products}
        renderItem={renderProduct}
        keyExtractor={(item) => item.id!.toString()}
        style={styles.list}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Ionicons name="cube-outline" size={64} color="#666" />
            <Text style={styles.emptyText}>No products found</Text>
            <Text style={styles.emptySubText}>
              {searchQuery
                ? 'Try adjusting your search'
                : 'Add your first product to get started'
              }
            </Text>
            {!searchQuery && (
              <TouchableOpacity
                style={styles.addFirstButton}
                onPress={() => router.push('/add-product')}
              >
                <Text style={styles.addFirstButtonText}>Add Product</Text>
              </TouchableOpacity>
            )}
          </View>
        }
      />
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
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#333',
  },
  title: {
    color: 'white',
    fontSize: 24,
    fontWeight: 'bold',
  },
  selectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 15,
  },
  selectionCount: {
    color: 'white',
    fontSize: 16,
  },
  headerButton: {
    paddingHorizontal: 15,
    paddingVertical: 8,
    backgroundColor: '#333',
    borderRadius: 8,
  },
  headerButtonText: {
    color: 'white',
    fontWeight: 'bold',
  },
  addButton: {
    backgroundColor: '#007AFF',
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1a1a1a',
    margin: 20,
    paddingHorizontal: 15,
    paddingVertical: 12,
    borderRadius: 12,
    gap: 10,
  },
  searchInput: {
    flex: 1,
    color: 'white',
    fontSize: 16,
  },
  bulkActions: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    paddingBottom: 10,
    gap: 10,
  },
  bulkButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 8,
    gap: 8,
  },
  exportButton: {
    backgroundColor: '#28a745',
  },
  deleteButton: {
    backgroundColor: '#dc3545',
  },
  bulkButtonText: {
    color: 'white',
    fontWeight: 'bold',
  },
  list: {
    flex: 1,
  },
  productItem: {
    backgroundColor: '#1a1a1a',
    marginHorizontal: 20,
    marginVertical: 5,
    borderRadius: 12,
    overflow: 'hidden',
  },
  selectedProductItem: {
    backgroundColor: '#2a2a3a',
    borderWidth: 2,
    borderColor: '#007AFF',
  },
  productContent: {
    flexDirection: 'row',
    padding: 15,
    alignItems: 'center',
  },
  productImage: {
    width: 60,
    height: 60,
    borderRadius: 8,
    backgroundColor: '#333',
  },
  placeholderImage: {
    width: 60,
    height: 60,
    borderRadius: 8,
    backgroundColor: '#333',
    justifyContent: 'center',
    alignItems: 'center',
  },
  productInfo: {
    flex: 1,
    marginLeft: 15,
  },
  productName: {
    color: 'white',
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 5,
  },
  productBarcode: {
    color: '#888',
    fontSize: 12,
    marginBottom: 8,
  },
  productDetails: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  productPrice: {
    color: '#00ff00',
    fontSize: 16,
    fontWeight: 'bold',
  },
  productStock: {
    fontSize: 14,
    fontWeight: 'bold',
  },
  inStock: {
    color: '#00ff00',
  },
  lowStock: {
    color: '#ff6600',
  },
  editButton: {
    padding: 10,
  },
  selectionIndicator: {
    padding: 10,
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
});