import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Alert,
  Vibration,
  Dimensions,
  SafeAreaView,
} from 'react-native';
import { BarCodeScanner, BarCodeEvent } from 'expo-barcode-scanner';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { databaseService, Product } from '../../services/database-storage';

const { width, height } = Dimensions.get('window');

export default function ScanScreen() {
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [scanned, setScanned] = useState(false);
  const [flashEnabled, setFlashEnabled] = useState(false);
  const [manualBarcode, setManualBarcode] = useState('');
  const [showManualInput, setShowManualInput] = useState(false);
  const [foundProduct, setFoundProduct] = useState<Product | null>(null);
  const [showProductDetails, setShowProductDetails] = useState(false);
  
  const lastScanRef = useRef<{ barcode: string; timestamp: number } | null>(null);
  const debounceMs = 800; // Configurable debounce time

  useEffect(() => {
    const getBarCodeScannerPermissions = async () => {
      const { status } = await BarCodeScanner.requestPermissionsAsync();
      setHasPermission(status === 'granted');
    };

    getBarCodeScannerPermissions();
  }, []);

  const handleBarCodeScanned = async ({ type, data }: BarCodeEvent) => {
    const now = Date.now();
    
    // Debounce protection
    if (lastScanRef.current && 
        lastScanRef.current.barcode === data && 
        now - lastScanRef.current.timestamp < debounceMs) {
      return;
    }

    lastScanRef.current = { barcode: data, timestamp: now };
    setScanned(true);
    
    // Haptic feedback
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    Vibration.vibrate(100);

    await processBarcode(data);
  };

  const processBarcode = async (barcode: string) => {
    try {
      const product = await databaseService.getProductByBarcode(barcode);
      
      if (product) {
        // Product found - show details
        setFoundProduct(product);
        setShowProductDetails(true);
      } else {
        // Product not found - navigate to add product screen
        router.push({
          pathname: '/add-product',
          params: { barcode }
        });
      }
    } catch (error) {
      console.error('Error processing barcode:', error);
      Alert.alert('Error', 'Failed to process barcode. Please try again.');
    }
  };

  const handleManualSubmit = () => {
    if (manualBarcode.trim()) {
      processBarcode(manualBarcode.trim());
      setManualBarcode('');
      setShowManualInput(false);
    }
  };

  const handleQuickSale = async () => {
    if (!foundProduct) return;

    try {
      if (foundProduct.quantity <= 0) {
        Alert.alert('Low Stock', 'This product is out of stock!');
        return;
      }

      await databaseService.addStockMove({
        product_id: foundProduct.id!,
        delta: -1,
        note: 'Quick sale from scan'
      });

      Alert.alert('Sale Recorded', `Sold 1 ${foundProduct.name}`);
      setShowProductDetails(false);
      setFoundProduct(null);
      setScanned(false);
    } catch (error) {
      console.error('Error recording sale:', error);
      Alert.alert('Error', 'Failed to record sale. Please try again.');
    }
  };

  const resetScan = () => {
    setScanned(false);
    setFoundProduct(null);
    setShowProductDetails(false);
  };

  if (hasPermission === null) {
    return (
      <SafeAreaView style={styles.container}>
        <Text style={styles.text}>Requesting camera permission...</Text>
      </SafeAreaView>
    );
  }

  if (hasPermission === false) {
    return (
      <SafeAreaView style={styles.container}>
        <Text style={styles.text}>No access to camera</Text>
        <Text style={styles.subText}>
          Please grant camera permission to scan barcodes
        </Text>
      </SafeAreaView>
    );
  }

  if (showProductDetails && foundProduct) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.productDetailsContainer}>
          <Text style={styles.productName}>{foundProduct.name}</Text>
          <Text style={styles.productBarcode}>Barcode: {foundProduct.barcode}</Text>
          <Text style={styles.productPrice}>${foundProduct.price.toFixed(2)}</Text>
          <Text style={[
            styles.stockText,
            foundProduct.quantity <= 5 ? styles.lowStock : styles.inStock
          ]}>
            Stock: {foundProduct.quantity} units
          </Text>
          
          {foundProduct.image_uri && (
            <View style={styles.productImageContainer}>
              <Text style={styles.subText}>Product Image Available</Text>
            </View>
          )}

          <View style={styles.actionButtons}>
            <TouchableOpacity
              style={[styles.actionButton, styles.saleButton]}
              onPress={handleQuickSale}
              disabled={foundProduct.quantity <= 0}
            >
              <Ionicons name="remove-circle" size={24} color="white" />
              <Text style={styles.actionButtonText}>Quick Sale (-1)</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.actionButton, styles.editButton]}
              onPress={() => router.push({
                pathname: '/product-details',
                params: { productId: foundProduct.id!.toString() }
              })}
            >
              <Ionicons name="create" size={24} color="white" />
              <Text style={styles.actionButtonText}>Edit Product</Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={styles.backButton}
            onPress={resetScan}
          >
            <Text style={styles.backButtonText}>Scan Another</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.scannerContainer}>
        <BarCodeScanner
          onBarCodeScanned={scanned ? undefined : handleBarCodeScanned}
          style={styles.scanner}
          flashMode={flashEnabled ? 'torch' : 'off'}
          barCodeTypes={[
            BarCodeScanner.Constants.BarCodeType.ean13,
            BarCodeScanner.Constants.BarCodeType.code128,
            BarCodeScanner.Constants.BarCodeType.qr,
          ]}
        />
        
        {/* Scan overlay */}
        <View style={styles.overlay}>
          <View style={styles.scanArea} />
          <Text style={styles.scanText}>
            Position barcode within the frame
          </Text>
        </View>

        {/* Control buttons */}
        <View style={styles.controls}>
          <TouchableOpacity
            style={[styles.controlButton, flashEnabled && styles.controlButtonActive]}
            onPress={() => setFlashEnabled(!flashEnabled)}
          >
            <Ionicons 
              name={flashEnabled ? "flash" : "flash-off"} 
              size={24} 
              color="white" 
            />
            <Text style={styles.controlButtonText}>
              {flashEnabled ? 'Flash On' : 'Flash Off'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.controlButton}
            onPress={() => setShowManualInput(!showManualInput)}
          >
            <Ionicons name="keypad" size={24} color="white" />
            <Text style={styles.controlButtonText}>Manual Input</Text>
          </TouchableOpacity>
        </View>

        {/* Manual input */}
        {showManualInput && (
          <View style={styles.manualInputContainer}>
            <TextInput
              style={styles.manualInput}
              placeholder="Type Barcode..."
              placeholderTextColor="#888"
              value={manualBarcode}
              onChangeText={setManualBarcode}
              autoCapitalize="none"
              autoCorrect={false}
            />
            <TouchableOpacity
              style={styles.submitButton}
              onPress={handleManualSubmit}
            >
              <Text style={styles.submitButtonText}>Submit</Text>
            </TouchableOpacity>
          </View>
        )}

        {scanned && (
          <TouchableOpacity
            style={styles.scanAgainButton}
            onPress={resetScan}
          >
            <Text style={styles.scanAgainText}>Tap to Scan Again</Text>
          </TouchableOpacity>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  scannerContainer: {
    flex: 1,
    position: 'relative',
  },
  scanner: {
    ...StyleSheet.absoluteFillObject,
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scanArea: {
    width: width * 0.8,
    height: width * 0.3,
    borderWidth: 2,
    borderColor: '#00ff00',
    borderRadius: 10,
    backgroundColor: 'transparent',
  },
  scanText: {
    color: 'white',
    fontSize: 16,
    marginTop: 20,
    textAlign: 'center',
    backgroundColor: 'rgba(0,0,0,0.7)',
    padding: 10,
    borderRadius: 5,
  },
  text: {
    color: 'white',
    fontSize: 18,
    textAlign: 'center',
    margin: 20,
  },
  subText: {
    color: '#888',
    fontSize: 14,
    textAlign: 'center',
    marginHorizontal: 20,
  },
  controls: {
    position: 'absolute',
    bottom: 120,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingHorizontal: 20,
  },
  controlButton: {
    backgroundColor: 'rgba(0,0,0,0.7)',
    padding: 15,
    borderRadius: 10,
    alignItems: 'center',
    minWidth: 100,
    borderWidth: 1,
    borderColor: '#333',
  },
  controlButtonActive: {
    backgroundColor: 'rgba(0,255,0,0.3)',
    borderColor: '#00ff00',
  },
  controlButtonText: {
    color: 'white',
    fontSize: 12,
    marginTop: 5,
  },
  manualInputContainer: {
    position: 'absolute',
    bottom: 60,
    left: 20,
    right: 20,
    flexDirection: 'row',
    backgroundColor: 'rgba(0,0,0,0.8)',
    borderRadius: 10,
    padding: 10,
  },
  manualInput: {
    flex: 1,
    backgroundColor: '#333',
    color: 'white',
    padding: 15,
    borderRadius: 8,
    fontSize: 16,
  },
  submitButton: {
    backgroundColor: '#007AFF',
    paddingHorizontal: 20,
    paddingVertical: 15,
    borderRadius: 8,
    marginLeft: 10,
    justifyContent: 'center',
  },
  submitButtonText: {
    color: 'white',
    fontWeight: 'bold',
  },
  scanAgainButton: {
    position: 'absolute',
    bottom: 30,
    alignSelf: 'center',
    backgroundColor: 'rgba(0,0,0,0.8)',
    padding: 15,
    borderRadius: 10,
  },
  scanAgainText: {
    color: 'white',
    fontSize: 16,
    fontWeight: 'bold',
  },
  productDetailsContainer: {
    flex: 1,
    padding: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  productName: {
    color: 'white',
    fontSize: 24,
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 10,
  },
  productBarcode: {
    color: '#888',
    fontSize: 16,
    marginBottom: 5,
  },
  productPrice: {
    color: '#00ff00',
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 10,
  },
  stockText: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 20,
  },
  inStock: {
    color: '#00ff00',
  },
  lowStock: {
    color: '#ff6600',
  },
  productImageContainer: {
    backgroundColor: '#333',
    padding: 20,
    borderRadius: 10,
    marginBottom: 20,
  },
  actionButtons: {
    flexDirection: 'row',
    gap: 15,
    marginBottom: 30,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 15,
    borderRadius: 10,
    minWidth: 140,
    justifyContent: 'center',
  },
  saleButton: {
    backgroundColor: '#ff4444',
  },
  editButton: {
    backgroundColor: '#007AFF',
  },
  actionButtonText: {
    color: 'white',
    fontWeight: 'bold',
    marginLeft: 8,
  },
  backButton: {
    backgroundColor: '#333',
    paddingHorizontal: 30,
    paddingVertical: 15,
    borderRadius: 10,
  },
  backButtonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: 'bold',
  },
});