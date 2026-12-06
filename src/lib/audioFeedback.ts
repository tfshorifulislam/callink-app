import { Audio } from "expo-av";
import * as Haptics from "expo-haptics";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

const SOUND_MUTE_KEY = "callink_sounds_muted";

export async function getSoundsMutedPreference(): Promise<boolean> {
  try {
    if (Platform.OS === "web") {
      return typeof localStorage !== "undefined"
        ? localStorage.getItem(SOUND_MUTE_KEY) === "true"
        : false;
    }
    return (await SecureStore.getItemAsync(SOUND_MUTE_KEY)) === "true";
  } catch {
    return false;
  }
}

export async function setSoundsMutedPreference(muted: boolean): Promise<void> {
  try {
    const val = muted ? "true" : "false";
    if (Platform.OS === "web") {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(SOUND_MUTE_KEY, val);
      }
      return;
    }
    await SecureStore.setItemAsync(SOUND_MUTE_KEY, val);
  } catch {
    // Ignore storage errors
  }
}

export async function triggerHapticFeedback(
  kind: "light" | "medium" | "success" | "warning" = "light"
): Promise<void> {
  if (Platform.OS === "web") return;
  try {
    if (kind === "success") {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else if (kind === "warning") {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    } else if (kind === "medium") {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } else {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  } catch {
    // Ignore haptics errors on unsupported devices
  }
}

export async function configurePlaybackAudioMode(
  speakerEnabled = false
): Promise<void> {
  try {
    await Audio.setAudioModeAsync({
      allowsRecordingIOS: false,
      playsInSilentModeIOS: true,
      staysActiveInBackground: false,
      shouldDuckAndroid: true,
      playThroughEarpieceAndroid: !speakerEnabled,
    });
  } catch {
    // Ignore audio mode errors
  }
}

export async function configureRecordingAudioMode(): Promise<void> {
  try {
    await Audio.setAudioModeAsync({
      allowsRecordingIOS: true,
      playsInSilentModeIOS: true,
      staysActiveInBackground: false,
      shouldDuckAndroid: true,
      playThroughEarpieceAndroid: false,
    });
  } catch {
    // Ignore audio mode errors
  }
}
