import * as SecureStore from 'expo-secure-store';

// The only file that touches the keychain. Tokens never go in AsyncStorage.

const TOKEN_KEY = 'auth_token';

export const getToken = async (): Promise<string | null> => {
  return SecureStore.getItemAsync(TOKEN_KEY);
};

export const saveToken = async (token: string): Promise<void> => {
  await SecureStore.setItemAsync(TOKEN_KEY, token);
};

export const removeToken = async (): Promise<void> => {
  await SecureStore.deleteItemAsync(TOKEN_KEY);
};
