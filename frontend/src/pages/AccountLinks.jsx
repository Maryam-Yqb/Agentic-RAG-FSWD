import React, { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import * as api from "../api/client.js";
import AuthShell from "../components/AuthShell.jsx";
import { button, field } from "../components/ui.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { signupErrors } from "../validation.js";

/** One small form: submit, then show what happened. */
function LinkForm({ title, subtitle, action, submit, children }) {
  const { token } = useAuth();
  const [done, setDone] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      setDone(await submit());
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      title={title}
      subtitle={subtitle}
      footer={
        <Link to={token ? "/dashboard" : "/login"} className="font-medium text-indigo-400 hover:underline">
          {token ? "Back to the app" : "Back to sign in"}
        </Link>
      }
    >
      {error && <p role="alert" className="mb-4 text-sm text-red-400">{error}</p>}
      {done ? (
        <p role="status" className="text-sm text-neutral-200">{done}</p>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4">
          {children}
          <button type="submit" className={`${button} w-full py-2.5`} disabled={busy}>
            {busy ? "Please wait…" : action}
          </button>
        </form>
      )}
    </AuthShell>
  );
}

export function ForgotPassword() {
  const [email, setEmail] = useState("");
  return (
    <LinkForm
      title="Reset your password"
      subtitle="We email a link to the confirmed address on your account."
      action="Send link"
      submit={async () => {
        await api.forgotPassword(email);
        return "If an account has that confirmed email, a link is on its way. It works for one hour.";
      }}
    >
      <input type="email" required className={field} aria-label="Email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
    </LinkForm>
  );
}

export function ResetPassword() {
  const [params] = useSearchParams();
  const { logout } = useAuth();
  const [password, setPassword] = useState("");
  return (
    <LinkForm
      title="Choose a new password"
      subtitle="At least 8 characters, with a letter and a number."
      action="Change password"
      submit={async () => {
        const problem = signupErrors("valid_name", password).password;
        if (problem) throw new Error(problem);
        const { username } = await api.resetPassword(params.get("token"), password);
        logout();
        return `Password changed. Sign in as ${username}.`;
      }}
    >
      <input type="password" required autoComplete="new-password" className={field} aria-label="New password" value={password} onChange={(e) => setPassword(e.target.value)} />
    </LinkForm>
  );
}

export function VerifyEmail() {
  const [params] = useSearchParams();
  // a button, not an automatic call: mail scanners open links and would use them up
  return (
    <LinkForm
      title="Confirm your email"
      subtitle="Press the button to confirm this address belongs to you."
      action="Confirm email"
      submit={async () => {
        await api.verifyEmail(params.get("token"));
        return "Your email is confirmed.";
      }}
    />
  );
}
