import React, { useEffect, useRef } from "react";

const SCRIPT = "https://accounts.google.com/gsi/client";

/** Google's own button; it hands back a signed ID token that the server checks. */
export default function GoogleButton({ clientId, onCredential }) {
  const box = useRef(null);
  const handler = useRef(onCredential);
  handler.current = onCredential;

  useEffect(() => {
    let script = document.querySelector(`script[src="${SCRIPT}"]`);
    if (!script) {
      script = Object.assign(document.createElement("script"), { src: SCRIPT, async: true });
      document.head.appendChild(script);
    }
    const render = () => {
      if (!window.google || !box.current) return;
      window.google.accounts.id.initialize({ client_id: clientId, callback: (r) => handler.current(r.credential) });
      window.google.accounts.id.renderButton(box.current, { theme: "filled_black", size: "large", width: 320 });
    };
    render();
    script.addEventListener("load", render);
    return () => script.removeEventListener("load", render);
  }, [clientId]);

  return <div ref={box} className="flex justify-center" />;
}
