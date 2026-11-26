/**
 * The counter's loudspeaker: reads paid top-ups and confirmed orders aloud with the browser's
 * speech synthesis, after a short chime. Browsers only allow audio after a user gesture, so the
 * console's toggle calls `unlockSpeaker()` from its click.
 */

import { readString, writeString } from "./storage";

const KEY = "elite:admin:speaker";
let audio: AudioContext | null = null;

export function speakerEnabled(): boolean {
  return readString("local", KEY) === "on";
}

export function setSpeakerEnabled(on: boolean): void {
  writeString("local", KEY, on ? "on" : "off");
}

export function speechSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

function spanishVoice(): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis.getVoices();
  return (
    voices.find((v) => v.lang === "es-CO") ??
    voices.find((v) => v.lang.startsWith("es-419") || v.lang === "es-MX" || v.lang === "es-US") ??
    voices.find((v) => v.lang.startsWith("es")) ??
    null
  );
}

function chime(): void {
  try {
    audio ??= new AudioContext();
    const now = audio.currentTime;
    for (const [i, freq] of [880, 1320].entries()) {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, now + i * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.25, now + i * 0.16 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.16 + 0.3);
      osc.connect(gain).connect(audio.destination);
      osc.start(now + i * 0.16);
      osc.stop(now + i * 0.16 + 0.32);
    }
  } catch {
    // no audio device: the voice alone still works
  }
}

export function announce(text: string): void {
  if (!speechSupported()) return;
  chime();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "es-CO";
  utterance.rate = 0.95;
  const voice = spanishVoice();
  if (voice) utterance.voice = voice;
  // Let the chime ring first.
  setTimeout(() => window.speechSynthesis.speak(utterance), 450);
}

/** Whether the page may play sound now: the browser saw a click or key press in this tab. */
export function speakerUnlocked(): boolean {
  if (audio?.state === "running") return true;
  const activation = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
  return activation ? activation.hasBeenActive : false;
}

/**
 * Whether this browser lets the console play sound without a tap. True on the counter PC when
 * autoplay is allowed for the site (the "Consola Élité" shortcut, or the browser's site
 * setting); false in a normal browser after a reload, where the first touch unlocks it.
 */
export async function autoplayAllowed(): Promise<boolean> {
  try {
    audio ??= new AudioContext();
    if (audio.state === "running") return true;
    // A blocked resume() never settles: give it a moment, then read the state.
    await Promise.race([audio.resume().catch(() => undefined), new Promise((resolve) => setTimeout(resolve, 400))]);
    // resume() changes the state behind the type checker's back.
    return (audio.state as AudioContextState) === "running";
  } catch {
    return false;
  }
}

/**
 * Must run inside a click or key press: unlocks audio for the rest of the session. With `confirm`
 * it says so out loud (the toggle); without it, it stays quiet (the first touch after a reload).
 */
export function unlockSpeaker(confirm = true): void {
  try {
    audio ??= new AudioContext();
    void audio.resume();
  } catch {
    // ignore
  }
  if (confirm) announce("Altavoz activado.");
  else if (speechSupported()) window.speechSynthesis.speak(new SpeechSynthesisUtterance(""));
}
