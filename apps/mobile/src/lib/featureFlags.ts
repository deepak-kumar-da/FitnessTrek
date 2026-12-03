export function isHealthConnectFeatureEnabled(): boolean {
  const raw = process.env.EXPO_PUBLIC_ENABLE_HEALTH_CONNECT;
  return typeof raw === 'string' && raw.trim().toLowerCase() === 'true';
}
