import NetInfo from '@react-native-community/netinfo';
import { onlineManager } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

type NetworkListener = (isOnline: boolean) => void;

const listeners = new Set<NetworkListener>();
let currentOnline = true;
let initialized = false;

function computeOnline(state: {
  isConnected: boolean | null;
  isInternetReachable: boolean | null;
}): boolean {
  if (state.isConnected === false) {
    return false;
  }
  if (state.isInternetReachable === false) {
    return false;
  }
  return true;
}

export function setNetworkOnlineOverride(nextOnline: boolean): void {
  if (currentOnline === nextOnline) {
    return;
  }
  currentOnline = nextOnline;
  onlineManager.setOnline(nextOnline);
  for (const listener of listeners) {
    listener(nextOnline);
  }
}

export function getIsOnline(): boolean {
  if (
    Platform.OS === 'web' &&
    typeof navigator !== 'undefined' &&
    typeof navigator.onLine === 'boolean'
  ) {
    return navigator.onLine && currentOnline;
  }
  return currentOnline;
}

export function initNetworkMonitoring(): () => void {
  if (initialized) {
    return () => {};
  }
  initialized = true;

  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    currentOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
    onlineManager.setOnline(currentOnline);

    const handleOnline = () => setNetworkOnlineOverride(true);
    const handleOffline = () => setNetworkOnlineOverride(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      initialized = false;
    };
  }

  const unsubscribe = NetInfo.addEventListener((state) => {
    const online = computeOnline(state);
    setNetworkOnlineOverride(online);
  });

  void NetInfo.fetch()
    .then((state) => {
      setNetworkOnlineOverride(computeOnline(state));
    })
    .catch(() => {});

  return () => {
    unsubscribe();
    initialized = false;
  };
}

export function subscribeNetworkStatus(listener: NetworkListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useIsOnline(): boolean {
  const [online, setOnline] = useState<boolean>(() => getIsOnline());

  useEffect(() => subscribeNetworkStatus(setOnline), []);

  return online;
}
