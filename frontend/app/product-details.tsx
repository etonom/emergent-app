import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  Image,
  Alert,
  ScrollView,
  SafeAreaView,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { databaseService, Product, StockMove } from '../services/database-storage';

export default function ProductDetailsScreen() {
  const params = useLocalSearchParams();
  const productId = parseInt(params.productId?.toString() || '0');
  
  const [product, setProduct] = useState<Product | null>(null);
  const [stockMoves, setStockMoves] = useState<StockMove[]>([]);
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [quantity, setQuantity] = useState('');
  const [image, setImage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [editMode, setEditMode] = useState(false);

  useEffect(() => {
    loadProduct();
  }, [productId]);

  const loadProduct = async () => {
    try {
      // For now, we'll get all products and find by ID
      // In a real app, we'd have a getProductById method
      const products = await databaseService.getAllProducts();
      const foundProduct = products.find(p => p.id === productId);
      
      if (foundProduct) {
        setProduct(foundProduct);
        setName(foundProduct.name);
        setPrice(foundProduct.price.toString());
        setQuantity(foundProduct.quantity.toString());
        setImage(foundProduct.image_uri || null);
        
        // Load stock moves
        const moves = await databaseService.getStockMoves(productId);
        setStockMoves(moves);
      } else {
        Alert.alert('Error', 'Product not found');
        router.back();
      }
    } catch (error) {
      console.error('Error loading product:', error);
      Alert.alert('Error', 'Failed to load product details');
    }
  };

  const pickImage = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.7,
        base64: true,
      });

      if (!result.canceled && result.assets[0].base64) {
        setImage(`data:image/jpeg;base64,${result.assets[0].base64}`);
      }
    } catch (error) {
      console.error('Error picking image:', error);
      Alert.alert('Error', 'Failed to pick image. Please try again.');
    }
  };

  const takePhoto = async () => {
    try {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Required', 'Please grant camera access to take photos.');
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.7,
        base64: true,
      });

      if (!result.canceled && result.assets[0].base64) {
        setImage(`data:image/jpeg;base64,${result.assets[0].base64}`);
      }
    } catch (error) {
      console.error('Error taking photo:', error);
      Alert.alert('Error', 'Failed to take photo. Please try again.');
    }
  };

  const showImageOptions = () => {
    Alert.alert(
      'Update Product Image',
      'Choose how you want to update the image',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Take Photo', onPress: takePhoto },
        { text: 'Choose from Gallery', onPress: pickImage },
      ]
    );
  };

  const updateStock = async (delta: number, note?: string) => {
    if (!product) return;

    try {
      await databaseService.addStockMove({
        product_id: product.id!,
        delta,
        note: note || `Stock ${delta > 0 ? 'added' : 'removed'} via product details`
      });
      
      await loadProduct(); // Reload to get updated data
      Alert.alert('Success', `Stock ${delta > 0 ? 'increased' : 'decreased'} successfully`);
    } catch (error) {
      console.error('Error updating stock:', error);
      Alert.alert('Error', 'Failed to update stock. Please try again.');
    }
  };

  const handleQuickStockChange = (delta: number) => {
    if (!product) return;

    if (delta < 0 && product.quantity + delta < 0) {
      Alert.alert(
        'Negative Stock',
        'This will result in negative stock. Do you want to continue?',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Continue', onPress: () => updateStock(delta) }
        ]
      );
    } else {
      updateStock(delta);
    }
  };

  const handleManualStockChange = () => {
    Alert.prompt(
      'Update Stock',
      'Enter quantity to add or remove (use negative numbers to remove):',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Update',
          onPress: (value) => {
            const delta = parseInt(value || '0');
            if (!isNaN(delta) && delta !== 0) {
              updateStock(delta);
            }
          }
        }
      ],
      'numeric'
    );
  };

  const saveChanges = async () => {
    if (!product) return;

    setLoading(true);
    try {
      await databaseService.updateProduct(product.id!, {
        name: name.trim(),
        price: parseFloat(price),
        image_uri: image || undefined,
      });

      setProduct({
        ...product,
        name: name.trim(),
        price: parseFloat(price),
        image_uri: image || undefined,
        updated_at: new Date().toISOString(),
      });

      setEditMode(false);
      Alert.alert('Success', 'Product updated successfully');
    } catch (error) {
      console.error('Error saving changes:', error);
      Alert.alert('Error', 'Failed to save changes. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const deleteProduct = () => {
    if (!product) return;

    Alert.alert(
      'Delete Product',
      'Are you sure you want to delete this product? This action cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await databaseService.deleteProduct(product.id!);
              Alert.alert('Success', 'Product deleted successfully');
              router.back();
            } catch (error) {
              console.error('Error deleting product:', error);
              Alert.alert('Error', 'Failed to delete product. Please try again.');
            }
          }
        }
      ]
    );
  };

  if (!product) {
    return (
      <SafeAreaView style={styles.container}>
        <Text style={styles.loadingText}>Loading...</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.container}
      >
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => router.back()}
          >
            <Ionicons name="arrow-back" size={24} color="white" />
          </TouchableOpacity>
          <Text style={styles.title}>Product Details</Text>
          <TouchableOpacity
            style={styles.editButton}
            onPress={() => setEditMode(!editMode)}
          >
            <Ionicons name={editMode ? "close" : "create"} size={24} color="white" />
          </TouchableOpacity>
        </View>

        <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
          <View style={styles.content}>
            {/* Product Image */}
            <View style={styles.imageSection}>
              <TouchableOpacity
                style={styles.imageContainer}
                onPress={editMode ? showImageOptions : undefined}
                disabled={!editMode}
              >
                {image ? (
                  <Image source={{ uri: image }} style={styles.productImage} />
                ) : (
                  <View style={styles.imagePlaceholder}>
                    <Ionicons name="image-outline" size={48} color="#666" />
                    <Text style={styles.imagePlaceholderText}>No image</Text>
                  </View>
                )}
                {editMode && (
                  <View style={styles.imageOverlay}>
                    <Ionicons name="camera" size={24} color="white" />
                  </View>
                )}
              </TouchableOpacity>
            </View>

            {/* Product Info */}
            <View style={styles.infoSection}>
              <View style={styles.fieldContainer}>
                <Text style={styles.label}>Product Name</Text>
                {editMode ? (
                  <TextInput
                    style={styles.input}
                    value={name}
                    onChangeText={setName}
                    placeholder="Enter product name"
                    placeholderTextColor="#666"
                  />
                ) : (
                  <Text style={styles.valueText}>{product.name}</Text>
                )}
              </View>

              <View style={styles.fieldContainer}>
                <Text style={styles.label}>Barcode</Text>
                <Text style={styles.valueText}>{product.barcode}</Text>
              </View>

              <View style={styles.fieldContainer}>
                <Text style={styles.label}>Price</Text>
                {editMode ? (
                  <TextInput
                    style={styles.input}
                    value={price}
                    onChangeText={setPrice}
                    placeholder="0.00"
                    placeholderTextColor="#666"
                    keyboardType="decimal-pad"
                  />
                ) : (
                  <Text style={styles.priceText}>${product.price.toFixed(2)}</Text>
                )}
              </View>

              <View style={styles.fieldContainer}>
                <Text style={styles.label}>Current Stock</Text>
                <Text style={[
                  styles.stockText,
                  product.quantity <= 5 ? styles.lowStock : styles.inStock
                ]}>
                  {product.quantity} units
                </Text>
              </View>
            </View>

            {/* Stock Management */}
            {!editMode && (
              <View style={styles.stockSection}>
                <Text style={styles.sectionTitle}>Stock Management</Text>
                <View style={styles.stockControls}>
                  <TouchableOpacity
                    style={styles.stockButton}
                    onPress={() => handleQuickStockChange(-1)}
                  >
                    <Ionicons name="remove" size={24} color="white" />
                    <Text style={styles.stockButtonText}>-1</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.manualButton}
                    onPress={handleManualStockChange}
                  >
                    <Text style={styles.manualButtonText}>Manual Entry</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.stockButton}
                    onPress={() => handleQuickStockChange(1)}
                  >
                    <Ionicons name="add" size={24} color="white" />
                    <Text style={styles.stockButtonText}>+1</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* Action Buttons */}
            <View style={styles.actionSection}>
              {editMode ? (
                <TouchableOpacity
                  style={[styles.saveButton, loading && styles.saveButtonDisabled]}
                  onPress={saveChanges}
                  disabled={loading}
                >
                  <Text style={styles.saveButtonText}>
                    {loading ? 'Saving...' : 'Save Changes'}
                  </Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  style={styles.deleteButton}
                  onPress={deleteProduct}
                >
                  <Ionicons name="trash-outline" size={20} color="white" />
                  <Text style={styles.deleteButtonText}>Delete Product</Text>
                </TouchableOpacity>
              )}
            </View>

            {/* Recent Stock Moves */}
            {!editMode && stockMoves.length > 0 && (
              <View style={styles.historySection}>
                <Text style={styles.sectionTitle}>Recent Stock Moves</Text>
                {stockMoves.slice(0, 5).map((move, index) => (
                  <View key={index} style={styles.historyItem}>
                    <View style={styles.historyInfo}>
                      <Text style={[
                        styles.historyDelta,
                        move.delta > 0 ? styles.positiveChange : styles.negativeChange
                      ]}>
                        {move.delta > 0 ? '+' : ''}{move.delta}
                      </Text>
                      <Text style={styles.historyNote}>{move.note || 'Stock adjustment'}</Text>
                    </View>
                    <Text style={styles.historyDate}>
                      {new Date(move.created_at).toLocaleDateString()}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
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
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#333',
  },
  backButton: {
    padding: 5,
  },
  title: {
    color: 'white',
    fontSize: 20,
    fontWeight: 'bold',
  },
  editButton: {
    padding: 5,
  },
  scrollView: {
    flex: 1,
  },
  content: {
    padding: 20,
  },
  loadingText: {
    color: 'white',
    fontSize: 18,
    textAlign: 'center',
    marginTop: 50,
  },
  imageSection: {
    alignItems: 'center',
    marginBottom: 30,
  },
  imageContainer: {
    width: 150,
    height: 150,
    borderRadius: 12,
    overflow: 'hidden',
    position: 'relative',
  },
  productImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  imagePlaceholder: {
    width: '100%',
    height: '100%',
    backgroundColor: '#1a1a1a',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#333',
  },
  imagePlaceholderText: {
    color: '#666',
    fontSize: 14,
    marginTop: 8,
  },
  imageOverlay: {
    position: 'absolute',
    bottom: 10,
    right: 10,
    backgroundColor: 'rgba(0,0,0,0.7)',
    borderRadius: 20,
    padding: 8,
  },
  infoSection: {
    marginBottom: 30,
  },
  fieldContainer: {
    marginBottom: 20,
  },
  label: {
    color: '#888',
    fontSize: 14,
    marginBottom: 5,
  },
  input: {
    backgroundColor: '#1a1a1a',
    color: 'white',
    fontSize: 16,
    paddingHorizontal: 15,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#333',
  },
  valueText: {
    color: 'white',
    fontSize: 18,
    fontWeight: 'bold',
  },
  priceText: {
    color: '#00ff00',
    fontSize: 20,
    fontWeight: 'bold',
  },
  stockText: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  inStock: {
    color: '#00ff00',
  },
  lowStock: {
    color: '#ff6600',
  },
  stockSection: {
    marginBottom: 30,
  },
  sectionTitle: {
    color: 'white',
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 15,
  },
  stockControls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 15,
  },
  stockButton: {
    backgroundColor: '#007AFF',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 15,
    borderRadius: 10,
    flex: 1,
    justifyContent: 'center',
    gap: 8,
  },
  stockButtonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: 'bold',
  },
  manualButton: {
    backgroundColor: '#333',
    paddingHorizontal: 20,
    paddingVertical: 15,
    borderRadius: 10,
    flex: 1,
    alignItems: 'center',
  },
  manualButtonText: {
    color: 'white',
    fontSize: 14,
    fontWeight: 'bold',
  },
  actionSection: {
    marginBottom: 30,
  },
  saveButton: {
    backgroundColor: '#28a745',
    paddingVertical: 15,
    borderRadius: 10,
    alignItems: 'center',
  },
  saveButtonDisabled: {
    backgroundColor: '#666',
    opacity: 0.7,
  },
  saveButtonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: 'bold',
  },
  deleteButton: {
    backgroundColor: '#dc3545',
    paddingVertical: 15,
    borderRadius: 10,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  deleteButtonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: 'bold',
  },
  historySection: {
    marginBottom: 20,
  },
  historyItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#1a1a1a',
    padding: 15,
    borderRadius: 10,
    marginBottom: 10,
  },
  historyInfo: {
    flex: 1,
  },
  historyDelta: {
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 3,
  },
  positiveChange: {
    color: '#00ff00',
  },
  negativeChange: {
    color: '#ff4444',
  },
  historyNote: {
    color: '#888',
    fontSize: 14,
  },
  historyDate: {
    color: '#666',
    fontSize: 12,
  },
});