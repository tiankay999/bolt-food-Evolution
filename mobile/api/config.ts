import Constants from 'expo-constants';

const API_PORT = 4000;

/**
 * Where the API lives, in this order:
 * 1. EXPO_PUBLIC_API_URL from mobile/.env (e.g. http://192.168.1.20:4000). Needed for --tunnel or a deployed server.
 * 2. The laptop running `expo start`, on port 4000. Expo Go already knows its LAN IP, so this
 *    works on a real phone without any config as long as the phone and laptop share Wi-Fi.
 * 3. localhost (web / iOS simulator).
 */
function resolveApiUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL;
  if (fromEnv) return fromEnv.replace(/\/+$/, '');

  const hostUri = Constants.expoConfig?.hostUri; // e.g. "192.168.1.20:8081"
  const host = hostUri?.split(':')[0];
  if (host && !host.includes('exp.direct')) return `http://${host}:${API_PORT}`;

  return `http://localhost:${API_PORT}`;
}

export const API_URL = resolveApiUrl();
