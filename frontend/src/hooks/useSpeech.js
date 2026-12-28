import { useCallback, useEffect, useState } from "react";

export const canSpeak = typeof window !== "undefined" && "speechSynthesis" in window;
export const Recognition = typeof window !== "undefined" && (window.SpeechRecognition || window.webkitSpeechRecognition);

/** Strips Markdown and source markers, which sound wrong read aloud. */
const plain = (text) =>
  text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/(\[|【)\s*Source[^\]】]*(\]|】)/gi, "")
    .replace(/[#*_`>|]/g, "");

// Urdu and Arabic share a script; anything else is left to the browser's default voice
const language = (text) => (/[\u0600-\u06FF]/.test(text) ? "ur-PK" : "");

/** Reads text aloud with the browser's own voice. */
export default function useSpeech() {
  const [speaking, setSpeaking] = useState(false);

  const stop = useCallback(() => {
    if (canSpeak) window.speechSynthesis.cancel();
    setSpeaking(false);
  }, []);

  useEffect(() => stop, [stop]);

  const speak = (text) => {
    stop();
    // Chrome cuts off long utterances, so it is read a sentence at a time
    const sentences = plain(text).match(/[^.!?۔\n]+[.!?۔]*/g)?.map((s) => s.trim()).filter(Boolean) || [];
    if (!sentences.length) return;
    setSpeaking(true);
    sentences.forEach((sentence, i) => {
      const utterance = new SpeechSynthesisUtterance(sentence);
      const lang = language(sentence);
      if (lang) utterance.lang = lang;
      if (i === sentences.length - 1) utterance.onend = () => setSpeaking(false);
      window.speechSynthesis.speak(utterance);
    });
  };

  return { speaking, speak, stop };
}
