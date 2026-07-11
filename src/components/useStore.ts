import { useSyncExternalStore } from 'react';
import { store } from '../lib/store';

/** Subscribe a React component to the data store. */
export function useStore() {
  return useSyncExternalStore(
    (cb) => store.subscribe(cb),
    () => store.getState(),
    () => store.getState()
  );
}
