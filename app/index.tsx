import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

export default function VaultScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Dead Drop Vault</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#0a0a0a',
  },
  title: {
    color: '#ffffff',
    fontSize: 20,
    fontWeight: 'bold',
  },
});
