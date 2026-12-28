import React, { useEffect, useRef, useState } from "react";
import { useToast } from "../context/ToastContext.jsx";
import { Recognition } from "../hooks/useSpeech.js";
import { secondaryButton } from "./ui.jsx";

/** Dictates a question. Hidden where the browser has no speech recognition. */
export default function MicButton({ onText, disabled }) {
  const toast = useToast();
  const [listening, setListening] = useState(false);
  const recognition = useRef(null);

  useEffect(() => () => recognition.current?.abort(), []);

  if (!Recognition) return null;

  const toggle = () => {
    if (listening) return recognition.current?.stop();
    const next = new Recognition();
    next.lang = navigator.language;
    next.onresult = (e) => onText(Array.from(e.results, (r) => r[0].transcript).join(" "));
    next.onerror = (e) => e.error !== "aborted" && toast("Could not hear you. Check the microphone permission.", "error");
    next.onend = () => setListening(false);
    recognition.current = next;
    setListening(true);
    return next.start();
  };

  return (
    <button type="button" onClick={toggle} disabled={disabled} aria-pressed={listening} className={`${secondaryButton} shrink-0`}>
      {listening ? "Listening…" : "Speak"}
    </button>
  );
}
