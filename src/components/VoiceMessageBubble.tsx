import { Audio, type AVPlaybackStatus } from "expo-av";
import * as FileSystem from "expo-file-system";
import { Mic, Pause, Play } from "lucide-react-native";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import {
  getAuthorizedMediaHeaders,
  resolveAuthorizedMediaUrl,
} from "../lib/api/messagesApi";
import { configurePlaybackAudioMode } from "../lib/audioFeedback";
import {
  buildFallbackWaveform,
  formatVoiceDuration,
} from "../lib/helpers/voiceHelpers";
import { useTheme } from "../providers/ThemeProvider";

const RATES = [1, 1.5, 2] as const;

type VoiceMessageBubbleProps = {
  messageId: string;
  voiceUrl?: string | null;
  localUri?: string;
  durationMs: number;
  waveform?: number[];
  isMine: boolean;
  isSending?: boolean;
};

export function VoiceMessageBubble({
  messageId,
  voiceUrl,
  localUri,
  durationMs,
  waveform,
  isMine,
  isSending = false,
}: VoiceMessageBubbleProps) {
  const { colors, resolvedTheme } = useTheme();
  const [isPlaying, setIsPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [positionMs, setPositionMs] = useState(0);
  const [rateIdx, setRateIdx] = useState(0);
  const [errorText, setErrorText] = useState<string | null>(null);

  const soundRef = useRef<Audio.Sound | null>(null);
  const cachedLocalUriRef = useRef<string | null>(localUri ?? null);

  const bars = useMemo(() => {
    if (waveform && waveform.length > 0) return waveform;
    return buildFallbackWaveform(messageId);
  }, [messageId, waveform]);

  useEffect(() => {
    if (localUri) {
      cachedLocalUriRef.current = localUri;
    }
  }, [localUri]);

  useEffect(() => {
    return () => {
      if (soundRef.current) {
        void soundRef.current.unloadAsync().catch(() => {});
        soundRef.current = null;
      }
    };
  }, []);

  const rate = RATES[rateIdx] ?? 1;
  const totalMs = Math.max(durationMs, positionMs, 100);
  const progress = Math.min(1, Math.max(0, positionMs / totalMs));

  const ensureSound = async (): Promise<Audio.Sound> => {
    if (soundRef.current) {
      return soundRef.current;
    }

    let playUri = cachedLocalUriRef.current;
    if (!playUri && voiceUrl) {
      const targetFile = `${FileSystem.cacheDirectory}voice_${messageId}.m4a`;
      const headers = await getAuthorizedMediaHeaders();
      const dl = await FileSystem.downloadAsync(
        resolveAuthorizedMediaUrl(voiceUrl),
        targetFile,
        { headers }
      );
      if (dl.status < 200 || dl.status >= 300) {
        throw new Error(`Unable to load voice message (${dl.status})`);
      }
      playUri = dl.uri;
      cachedLocalUriRef.current = playUri;
    }

    if (!playUri) {
      throw new Error("Voice recording unavailable");
    }

    await configurePlaybackAudioMode(true);
    const { sound } = await Audio.Sound.createAsync(
      { uri: playUri },
      { shouldPlay: false, rate },
      (status: AVPlaybackStatus) => {
        if (!status.isLoaded) return;
        setPositionMs(status.positionMillis ?? 0);
        setIsPlaying(status.isPlaying);
        if (status.didJustFinish) {
          setIsPlaying(false);
          setPositionMs(0);
          void sound.setPositionAsync(0).catch(() => {});
        }
      }
    );

    soundRef.current = sound;
    return sound;
  };

  const handleTogglePlay = async () => {
    if (loading) return;
    setErrorText(null);

    try {
      if (isPlaying && soundRef.current) {
        await soundRef.current.pauseAsync();
        return;
      }
      setLoading(true);
      const sound = await ensureSound();
      await sound.setRateAsync(rate, true);
      await sound.playAsync();
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : "Playback failed");
    } finally {
      setLoading(false);
    }
  };

  const handleCycleRate = async () => {
    const nextIdx = (rateIdx + 1) % RATES.length;
    setRateIdx(nextIdx);
    if (soundRef.current) {
      await soundRef.current.setRateAsync(RATES[nextIdx] ?? 1, true).catch(() => {});
    }
  };

  const barActiveColor = isMine
    ? resolvedTheme === "dark"
      ? "#ffffff"
      : colors.foreground
    : colors.primary;
  const barMutedColor = isMine
    ? resolvedTheme === "dark"
      ? "rgba(255,255,255,0.28)"
      : "rgba(39,58,72,0.25)"
    : "rgba(100,116,139,0.32)";

  return (
    <View style={styles.container}>
      <View style={styles.row}>
        <Pressable
          onPress={() => void handleTogglePlay()}
          disabled={loading || (!voiceUrl && !localUri)}
          accessibilityRole="button"
          accessibilityLabel={isPlaying ? "Pause voice note" : "Play voice note"}
          style={[
            styles.playBtn,
            {
              backgroundColor: isMine ? colors.primary : colors.brandSoft,
            },
          ]}
        >
          {loading || isSending ? (
            <ActivityIndicator size="small" color={colors.primaryForeground} />
          ) : isPlaying ? (
            <Pause size={16} color={colors.primaryForeground} />
          ) : (
            <Play size={16} color={colors.primaryForeground} />
          )}
        </Pressable>

        <View style={styles.waveWrap}>
          <View style={styles.barsRow}>
            {bars.map((peak, index) => {
              const filled = progress >= (index + 1) / bars.length;
              return (
                <View
                  key={index}
                  style={[
                    styles.bar,
                    {
                      height: Math.max(4, Math.round(peak * 22)),
                      backgroundColor: filled ? barActiveColor : barMutedColor,
                    },
                  ]}
                />
              );
            })}
          </View>

          <View style={styles.metaRow}>
            <View style={styles.timeRow}>
              <Mic size={11} color={colors.mutedForeground} />
              <Text style={[styles.timeText, { color: colors.mutedForeground }]}>
                {formatVoiceDuration(
                  isPlaying || positionMs > 0 ? positionMs : durationMs
                )}
              </Text>
            </View>

            <Pressable
              onPress={() => void handleCycleRate()}
              style={[styles.ratePill, { backgroundColor: colors.muted }]}
            >
              <Text style={[styles.rateText, { color: colors.foreground }]}>
                {rate}x
              </Text>
            </Pressable>
          </View>
        </View>
      </View>

      {errorText ? (
        <Text style={[styles.errorText, { color: colors.destructive }]}>
          {errorText}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: 224,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  playBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  waveWrap: {
    flex: 1,
    gap: 4,
  },
  barsRow: {
    height: 24,
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  bar: {
    flex: 1,
    borderRadius: 2,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  timeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  timeText: {
    fontSize: 10,
    fontWeight: "600",
  },
  ratePill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
  },
  rateText: {
    fontSize: 10,
    fontWeight: "700",
  },
  errorText: {
    marginTop: 4,
    fontSize: 10,
  },
});
