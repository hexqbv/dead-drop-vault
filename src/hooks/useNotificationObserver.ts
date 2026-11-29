import { useEffect, useRef } from 'react';
import { useRouter } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { useLock } from './LockContext';
import { extractNoteIdFromResponse } from '../services/notifications';

export function useNotificationObserver(): void {
  const router = useRouter();
  const { isUnlocked, pendingNoteId, setPendingNoteId } = useLock();
  const lastProcessedIdRef = useRef<string | null>(null);

  // Cold start notification response handler
  useEffect(() => {
    let isMounted = true;
    Notifications.getLastNotificationResponseAsync()
      .then((response) => {
        if (!isMounted || !response) return;
        const responseId = response.notification.request.identifier;
        if (lastProcessedIdRef.current === responseId) return;
        lastProcessedIdRef.current = responseId;

        const noteId = extractNoteIdFromResponse(response);
        if (!noteId) return;

        if (isUnlocked) {
          router.push({ pathname: '/compose', params: { id: noteId } });
        } else {
          setPendingNoteId(noteId);
        }
      })
      .catch((err) => {
        console.warn('Failed to retrieve last notification response:', err);
      });

    return () => {
      isMounted = false;
    };
  }, [isUnlocked, router, setPendingNoteId]);

  // Foreground and background notification tap listener
  useEffect(() => {
    const subscription = Notifications.addNotificationResponseReceivedListener(
      (response) => {
        const responseId = response.notification.request.identifier;
        if (lastProcessedIdRef.current === responseId) return;
        lastProcessedIdRef.current = responseId;

        const noteId = extractNoteIdFromResponse(response);
        if (!noteId) return;

        if (isUnlocked) {
          router.push({ pathname: '/compose', params: { id: noteId } });
        } else {
          setPendingNoteId(noteId);
        }
      }
    );

    return () => {
      subscription.remove();
    };
  }, [isUnlocked, router, setPendingNoteId]);

  // When vault transitions to unlocked, navigate to the pending note requested via notification
  useEffect(() => {
    if (isUnlocked && pendingNoteId) {
      const targetNoteId = pendingNoteId;
      setPendingNoteId(null);
      const timer = setTimeout(() => {
        router.push({ pathname: '/compose', params: { id: targetNoteId } });
      }, 150);

      return () => clearTimeout(timer);
    }
  }, [isUnlocked, pendingNoteId, router, setPendingNoteId]);
}
