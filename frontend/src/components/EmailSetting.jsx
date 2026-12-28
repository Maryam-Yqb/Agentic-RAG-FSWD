import React, { useEffect, useState } from "react";
import * as api from "../api/client.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { Badge, button, card, field } from "./ui.jsx";

/** Shown only when the server can send email. */
export default function EmailSetting() {
  const { profile, refreshProfile } = useAuth();
  const toast = useToast();
  const [enabled, setEnabled] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  useEffect(() => {
    api.getAuthOptions().then((o) => setEnabled(o.email), () => {});
  }, []);
  useEffect(() => setEmail(profile?.email || ""), [profile?.email]);

  if (!enabled || !profile) return null;

  const save = async (e) => {
    e.preventDefault();
    try {
      const me = await api.setEmail(email, password || undefined);
      setPassword("");
      await refreshProfile();
      toast(me.email_verified ? "Email saved" : "Check your inbox for the confirmation link");
    } catch (err) {
      toast(err.message, "error");
    }
  };

  return (
    <section className={card}>
      <div className="mb-3 flex items-center gap-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-neutral-400">Email</h2>
        {profile.email && (
          <Badge tone={profile.email_verified ? "emerald" : "amber"}>
            {profile.email_verified ? "Confirmed" : "Not confirmed"}
          </Badge>
        )}
      </div>
      <p className="mb-3 text-xs text-neutral-400">Used to reset a forgotten password.</p>
      <form onSubmit={save} className="space-y-2.5">
        <input type="email" required className={field} aria-label="Email address" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
        {profile.has_password && (
          <input type="password" required autoComplete="current-password" className={field} aria-label="Password to change email" placeholder="Your password" value={password} onChange={(e) => setPassword(e.target.value)} />
        )}
        <button type="submit" className={button}>Save email</button>
      </form>
    </section>
  );
}
