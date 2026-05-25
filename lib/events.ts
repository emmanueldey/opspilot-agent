import { EventEmitter } from 'node:events';
import type { RunEvent } from './types';

// In-process pubsub for streaming run events to SSE clients.
//
// Scope: single-process demo. In a multi-replica deploy this would be backed
// by Redis pubsub or Postgres LISTEN/NOTIFY — the interface here (publish /
// subscribe) is shaped to make that swap straightforward.
declare global {
  // eslint-disable-next-line no-var
  var __opspilotBus: EventEmitter | undefined;
}

function getBus(): EventEmitter {
  if (!global.__opspilotBus) {
    const bus = new EventEmitter();
    // Each SSE connection adds a listener; 0 disables the leak-warning since
    // we manage cleanup ourselves on stream close.
    bus.setMaxListeners(0);
    global.__opspilotBus = bus;
  }
  return global.__opspilotBus;
}

function channel(runId: string): string {
  return `run:${runId}`;
}

export function publish(runId: string, event: RunEvent): void {
  getBus().emit(channel(runId), event);
  getBus().emit('run:*', { runId, event });
}

export function subscribe(
  runId: string,
  handler: (event: RunEvent) => void,
): () => void {
  const bus = getBus();
  bus.on(channel(runId), handler);
  return () => bus.off(channel(runId), handler);
}

export function subscribeAll(
  handler: (payload: { runId: string; event: RunEvent }) => void,
): () => void {
  const bus = getBus();
  bus.on('run:*', handler);
  return () => bus.off('run:*', handler);
}
