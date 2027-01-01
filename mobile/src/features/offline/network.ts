import { addNetworkStateListener, getNetworkStateAsync, type NetworkState } from "expo-network";

/** Without any network, the phone knows by itself that nothing can be sent. With one, only the next request shows it. */
let isConnected = true;
const listeners = new Set<() => void>();

function take({ isConnected: isNow = true }: NetworkState): void {
  if (isNow === isConnected) return;
  isConnected = isNow;
  for (const listener of listeners) listener();
}

export const network = {
  isConnected: (): boolean => isConnected,
  subscribe: (listener: () => void): (() => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  /** From now on it knows. Gives back how to stop that. */
  start(): () => void {
    const subscription = addNetworkStateListener(take);
    getNetworkStateAsync().then(take, (error: unknown) => console.warn("The phone does not say if it has internet", error));
    return () => subscription.remove();
  },
};
