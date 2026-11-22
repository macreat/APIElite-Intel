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

/** Must run inside a click: unlocks audio for the rest of the session and confirms it works. */
export function unlockSpeaker(): void {
  try {
    audio ??= new AudioContext();
    void audio.resume();
  } catch {
    // ignore
  }
  announce("Altavoz activado.");
}
