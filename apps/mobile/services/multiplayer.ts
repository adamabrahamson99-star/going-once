import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { openGuestSocket, type Listener } from './guest-socket.ts';

const credentials = new Map<string, Promise<string>>();
async function credential(origin: string) {
  // Scope each credential to the API origin that issued it.
  const key = 'going-once.' + Array.from(origin, (c) => c.charCodeAt(0).toString(16)).join('.');
  const stored = Platform.OS === 'web' ? sessionStorage.getItem(key) : await SecureStore.getItemAsync(key);
  if (stored) {
    const resume = await fetch(origin + '/sessions/resume', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + stored },
    });
    if (resume.ok) return stored;
    if (resume.status !== 401) throw new Error('Could not resume guest session');
  }
  const created = await fetch(origin + '/sessions', { method: 'POST' });
  if (!created.ok) throw new Error('Could not create guest session');
  const { token } = await created.json();
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token))
    throw new Error('Invalid guest credential');
  if (Platform.OS === 'web') sessionStorage.setItem(key, token);
  else await SecureStore.setItemAsync(key, token);
  return token;
}

export async function connectGuest(url: string, listener: Listener) {
  const api = new URL(url);
  if (api.protocol !== 'https:' && !(__DEV__ && api.protocol === 'http:'))
    throw new Error('HTTPS is required');
  const origin = api.origin;
  const pending = credentials.get(origin) ?? credential(origin);
  credentials.set(origin, pending);
  let token: string;
  try {
    token = await pending;
  } finally {
    if (credentials.get(origin) === pending) credentials.delete(origin);
  }
  return openGuestSocket(origin, token, listener, randomUUID);
}
