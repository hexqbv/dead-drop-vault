import React, { useState, useCallback, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  ActivityIndicator,
  RefreshControl,
  Pressable,
  AppState,
  AppStateStatus,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import NetInfo from '@react-native-community/netinfo';
import { theme } from '../theme';
import { Note } from '../types/note';
import { getNotes, saveNote } from '../storage/notes';
import { StatusPill } from '../components/StatusPill';
import { NoteCard } from '../components/NoteCard';
import { CueCard } from '../components/CueCard';
import { useLock } from '../hooks/LockContext';
import { useDoubleShake } from '../hooks/useDoubleShake';
import { getSettings } from '../storage/settings';
import { tick, success } from '../services/haptics';
import { fetchCue, getCachedCue, CueData } from '../services/cue';

export default function VaultScreen() {
  const router = useRouter();
  const { isUnlocked, unlock, lock, remainingSeconds } = useLock();
  const [notes, setNotes] = useState<Note[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isFocused, setIsFocused] = useState(true);
  const [cue, setCue] = useState<CueData | null>(null);
  const [cueLoading, setCueLoading] = useState(true);
  const [cueError, setCueError] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState(false);

  const inFlightRef = useRef(false);
  const lastFetchedAtRef = useRef(0);
  const wasOfflineRef = useRef(false);

  const loadCue = useCallback(async () => {
    if (inFlightRef.current) {
      return;
    }
    inFlightRef.current = true;
    setCueError(null);

    try {
      const res = await fetchCue();
      if (res.ok) {
        setCue(res.cue);
        setCueError(null);
        setIsOffline(false);
        lastFetchedAtRef.current = Date.now();
      } else {
        if (res.cachedCue) {
          setCue(res.cachedCue);
          setIsOffline(true);
          setCueError(null);
        } else {
          setIsOffline(true);
          setCueError(res.error);
        }
      }
    } finally {
      inFlightRef.current = false;
      setCueLoading(false);
    }
  }, []);

  // On launch show cached cue immediately, then refresh
  useEffect(() => {
    getCachedCue().then((cached) => {
      if (cached) {
        setCue(cached.cue);
        setCueLoading(false);
      }
      loadCue();
    });
  }, [loadCue]);

  // Re-fetch when AppState becomes 'active' (at most once per 5 minutes)
  useEffect(() => {
    const subscription = AppState.addEventListener(
      'change',
      (nextState: AppStateStatus) => {
        if (nextState === 'active') {
          const now = Date.now();
          if (now - lastFetchedAtRef.current >= 5 * 60 * 1000) {
            loadCue();
          }
        }
      }
    );
    return () => {
      subscription.remove();
    };
  }, [loadCue]);

  // Re-fetch when connectivity returns after being offline
  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      const online = Boolean(state.isConnected && state.isInternetReachable !== false);
      if (!online) {
        wasOfflineRef.current = true;
        setIsOffline(true);
      } else if (wasOfflineRef.current) {
        wasOfflineRef.current = false;
        loadCue();
      }
    });

    return () => {
      unsubscribe();
    };
  }, [loadCue]);

  const loadVaultNotes = useCallback(async () => {
    try {
      const data = await getNotes();
      setNotes(data);
    } catch (err) {
      console.error('Failed to fetch notes for vault:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const handleSaveCueAsNote = useCallback(
    async (c: CueData) => {
      if (!isUnlocked) return;
      const now = Date.now();
      const newNote: Note = {
        id: `note-${now}-${Math.random().toString(36).substring(2, 9)}`,
        title: `Cue: ${c.author}`,
        tag: 'Field',
        body: `"${c.quote}"\n\n— ${c.author}`,
        createdAt: now,
        updatedAt: now,
      };
      try {
        await saveNote(newNote);
        await success();
        loadVaultNotes();
      } catch (err) {
        console.error('Failed to save cue as note:', err);
      }
    },
    [isUnlocked, loadVaultNotes]
  );

  useFocusEffect(
    useCallback(() => {
      setIsFocused(true);
      loadVaultNotes();
      return () => {
        setIsFocused(false);
      };
    }, [loadVaultNotes])
  );

  useDoubleShake({
    enabled: isFocused && !isUnlocked,
    onDoubleShake: async () => {
      try {
        const settings = await getSettings();
        if (settings.requireSecondFactor) {
          await tick();
          router.push('/unlock');
        } else {
          await success();
          unlock();
        }
      } catch (err) {
        console.error('Failed to read settings on double shake:', err);
        await tick();
        router.push('/unlock');
      }
    },
  });

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadVaultNotes();
    loadCue();
  }, [loadVaultNotes, loadCue]);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <View style={styles.container}>
        <View style={styles.header}>
          <View style={styles.headerTop}>
            <View>
              <Text style={styles.headerSubtitle}>SECURE FIELD REPOSITORY</Text>
              <Text style={styles.headerTitle}>Dead Drop Vault</Text>
            </View>
            <View style={styles.headerButtons}>
              <Pressable
                style={({ pressed }) => [
                  styles.securityButton,
                  pressed && styles.buttonPressed,
                ]}
                onPress={() => router.push('/security')}
                hitSlop={8}
              >
                <Text style={styles.securityButtonText}>Security</Text>
              </Pressable>

              {!isUnlocked ? (
                <Pressable
                  style={({ pressed }) => [
                    styles.unlockButton,
                    pressed && styles.buttonPressed,
                  ]}
                  onPress={() => router.push('/unlock')}
                  hitSlop={8}
                >
                  <Text style={styles.unlockButtonText}>Unlock</Text>
                </Pressable>
              ) : (
                <Pressable
                  style={({ pressed }) => [
                    styles.unlockButton,
                    pressed && styles.buttonPressed,
                  ]}
                  onPress={() => lock()}
                  hitSlop={8}
                >
                  <Text style={styles.unlockButtonText}>Lock</Text>
                </Pressable>
              )}
            </View>
          </View>

          <View style={styles.actionRow}>
            <View style={styles.statusWithCountdown}>
              <StatusPill locked={!isUnlocked} />
              {isUnlocked && remainingSeconds !== null && (
                <Text style={styles.countdownText}>{remainingSeconds}s</Text>
              )}
            </View>

            <Pressable
              style={({ pressed }) => [
                styles.composeButton,
                !isUnlocked ? styles.composeButtonDisabled : styles.composeButtonEnabled,
                pressed && isUnlocked && styles.buttonPressed,
              ]}
              onPress={() => {
                if (isUnlocked) {
                  router.push('/compose');
                }
              }}
              disabled={!isUnlocked}
              hitSlop={6}
            >
              <Text
                style={[
                  styles.composeButtonText,
                  !isUnlocked
                    ? styles.composeButtonTextDisabled
                    : styles.composeButtonTextEnabled,
                ]}
              >
                + New Note
              </Text>
            </Pressable>
          </View>

          {!isUnlocked && (
            <Text style={styles.lockHint}>
              Vault is locked. Unlock to create or view sensitive field notes.
            </Text>
          )}
        </View>

        {loading ? (
          <View style={styles.centerContainer}>
            <ActivityIndicator size="large" color={theme.colors.accent} />
          </View>
        ) : (
          <FlatList
            data={notes}
            keyExtractor={(item) => item.id}
            ListHeaderComponent={
              <CueCard
                cue={cue}
                loading={cueLoading}
                error={cueError}
                onRetry={() => {
                  setCueLoading(true);
                  loadCue();
                }}
                onSaveAsNote={handleSaveCueAsNote}
                isUnlocked={isUnlocked}
                isOffline={isOffline}
              />
            }
            renderItem={({ item }) => (
              <NoteCard
                note={item}
                locked={!isUnlocked}
                onPress={() => {
                  if (isUnlocked) {
                    router.push({
                      pathname: '/compose',
                      params: { id: item.id },
                    });
                  }
                }}
              />
            )}
            contentContainerStyle={[
              styles.listContent,
              notes.length === 0 && styles.listContentEmpty,
            ]}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                tintColor={theme.colors.accent}
              />
            }
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <View style={styles.emptyIconContainer}>
                  <Text style={styles.emptyIconSymbol}>🗄️</Text>
                </View>
                <Text style={styles.emptyTitle}>Vault is Empty</Text>
                <Text style={styles.emptyMessage}>
                  No field notes found in local storage. All records are clear.
                </Text>
                <View style={styles.emptyHintBox}>
                  <Text style={styles.emptyHintText}>
                    {isUnlocked
                      ? "Tip: Tap '+ New Note' to create your first encrypted record."
                      : 'Hint: Unlock the vault to compose and store sensitive notes.'}
                  </Text>
                </View>
                {isUnlocked && (
                  <Pressable
                    style={({ pressed }) => [
                      styles.emptyActionButton,
                      pressed && styles.buttonPressed,
                    ]}
                    onPress={() => router.push('/compose')}
                  >
                    <Text style={styles.emptyActionText}>+ Create Note</Text>
                  </Pressable>
                )}
              </View>
            }
          />
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  header: {
    paddingHorizontal: theme.spacing.md,
    paddingTop: theme.spacing.sm,
    paddingBottom: theme.spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
    gap: theme.spacing.sm,
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  headerSubtitle: {
    fontSize: theme.fontSizes.xs,
    letterSpacing: 1.5,
    fontWeight: '700',
    color: theme.colors.textMuted,
  },
  headerTitle: {
    fontSize: theme.fontSizes.xl,
    fontWeight: '800',
    color: theme.colors.text,
    letterSpacing: -0.5,
  },
  headerButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
  },
  securityButton: {
    backgroundColor: theme.colors.surface,
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderRadius: theme.radii.xs,
    paddingVertical: 6,
    paddingHorizontal: 10,
    alignSelf: 'flex-start',
  },
  securityButtonText: {
    color: theme.colors.textSubtle,
    fontSize: theme.fontSizes.xs,
    fontWeight: '600',
  },
  unlockButton: {
    backgroundColor: theme.colors.surfaceMuted,
    borderColor: theme.colors.accentMuted,
    borderWidth: 1,
    borderRadius: theme.radii.xs,
    paddingVertical: 6,
    paddingHorizontal: 12,
    alignSelf: 'flex-start',
  },
  unlockButtonText: {
    color: theme.colors.accent,
    fontSize: theme.fontSizes.xs,
    fontWeight: '600',
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  statusWithCountdown: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs + 2,
  },
  countdownText: {
    color: theme.colors.textSubtle,
    fontSize: theme.fontSizes.xs,
    fontVariant: ['tabular-nums'],
    fontWeight: '600',
    backgroundColor: theme.colors.surfaceMuted,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: theme.radii.xs,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  composeButton: {
    paddingVertical: theme.spacing.xs,
    paddingHorizontal: theme.spacing.md,
    borderRadius: theme.radii.full,
    borderWidth: 1,
  },
  composeButtonEnabled: {
    backgroundColor: '#0c4a6e',
    borderColor: theme.colors.accent,
  },
  composeButtonDisabled: {
    backgroundColor: theme.colors.surface,
    borderColor: theme.colors.border,
    opacity: 0.5,
  },
  composeButtonText: {
    fontSize: theme.fontSizes.xs,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  composeButtonTextEnabled: {
    color: theme.colors.accent,
  },
  composeButtonTextDisabled: {
    color: theme.colors.textMuted,
  },
  lockHint: {
    fontSize: theme.fontSizes.xs,
    color: theme.colors.textMuted,
    fontStyle: 'italic',
  },
  listContent: {
    padding: theme.spacing.md,
    paddingBottom: theme.spacing.xl,
  },
  listContentEmpty: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: theme.spacing.xl,
    paddingHorizontal: theme.spacing.lg,
    backgroundColor: theme.colors.surface,
    borderColor: theme.colors.border,
    borderWidth: 1,
    borderRadius: theme.radii.lg,
    marginVertical: theme.spacing.lg,
  },
  emptyIconContainer: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: theme.colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: theme.spacing.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  emptyIconSymbol: {
    fontSize: 22,
  },
  emptyTitle: {
    fontSize: theme.fontSizes.lg,
    fontWeight: '700',
    color: theme.colors.text,
    marginBottom: theme.spacing.xs,
    textAlign: 'center',
  },
  emptyMessage: {
    fontSize: theme.fontSizes.sm,
    color: theme.colors.textSubtle,
    textAlign: 'center',
    marginBottom: theme.spacing.md,
    lineHeight: 20,
  },
  emptyHintBox: {
    backgroundColor: theme.colors.surfaceMuted,
    paddingVertical: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
    borderRadius: theme.radii.sm,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginBottom: theme.spacing.md,
  },
  emptyHintText: {
    fontSize: theme.fontSizes.xs,
    color: theme.colors.textMuted,
    textAlign: 'center',
  },
  emptyActionButton: {
    backgroundColor: '#0c4a6e',
    borderColor: theme.colors.accent,
    borderWidth: 1,
    paddingVertical: theme.spacing.sm,
    paddingHorizontal: theme.spacing.lg,
    borderRadius: theme.radii.full,
    marginTop: theme.spacing.xs,
  },
  emptyActionText: {
    color: theme.colors.accent,
    fontSize: theme.fontSizes.xs,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  buttonPressed: {
    opacity: 0.7,
  },
});
