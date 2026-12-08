'use client';

import { useEffect, useRef, useState } from 'react';
import { getSupabaseBrowserClient, isSupabaseConfigured } from '@/lib/supabase';

export type RealtimeStatus = 'connected' | 'connecting' | 'polling';

/**
 * Subscribes to live Supabase Postgres changes for a specific trip across
 * trips, members, stops, expenses, and expense_splits.
 * Falls back cleanly to manual/periodic refresh if Realtime isn't connected.
 */
export function useTripRealtime(
  tripId: string | null | undefined,
  onSync: () => void | Promise<void>
): { status: RealtimeStatus } {
  const configured = isSupabaseConfigured();
  const [channelState, setChannelState] = useState<RealtimeStatus>('connecting');
  const onSyncRef = useRef(onSync);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    onSyncRef.current = onSync;
  }, [onSync]);

  useEffect(() => {
    if (!tripId) {
      return;
    }

    const triggerDebouncedSync = () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
      timerRef.current = setTimeout(() => {
        void onSyncRef.current();
      }, 150);
    };

    const client = getSupabaseBrowserClient();
    const channel = client
      ? client
          .channel(`trip-sync-${tripId}`)
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'trips', filter: `id=eq.${tripId}` },
            triggerDebouncedSync
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'members', filter: `trip_id=eq.${tripId}` },
            triggerDebouncedSync
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'stops', filter: `trip_id=eq.${tripId}` },
            triggerDebouncedSync
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'expenses', filter: `trip_id=eq.${tripId}` },
            triggerDebouncedSync
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'expense_splits' },
            triggerDebouncedSync
          )
          .subscribe((channelStatus) => {
            if (channelStatus === 'SUBSCRIBED') {
              setChannelState('connected');
            } else if (
              channelStatus === 'CHANNEL_ERROR' ||
              channelStatus === 'TIMED_OUT' ||
              channelStatus === 'CLOSED'
            ) {
              setChannelState('polling');
            }
          })
      : null;

    // Safety fallback polling every 25s in case a firewall blocks WebSockets
    const fallbackInterval = setInterval(() => {
      void onSyncRef.current();
    }, 25000);

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
      clearInterval(fallbackInterval);
      if (client && channel) {
        void client.removeChannel(channel);
      }
    };
  }, [tripId]);

  const status: RealtimeStatus =
    !tripId || !configured ? 'polling' : channelState;

  return { status };
}
