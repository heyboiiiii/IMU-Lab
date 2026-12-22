import { useSyncExternalStore } from 'react'
import type { DeviceClient } from '../services/device-client'

export function useConnectionSnapshot(client: DeviceClient) {
  return useSyncExternalStore(
    client.subscribeConnection,
    client.getConnectionSnapshot,
    client.getConnectionSnapshot,
  )
}

export function useTelemetrySnapshot(client: DeviceClient) {
  return useSyncExternalStore(
    client.subscribeTelemetry,
    client.getTelemetrySnapshot,
    client.getTelemetrySnapshot,
  )
}
