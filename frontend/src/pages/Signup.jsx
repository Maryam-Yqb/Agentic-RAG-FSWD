import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import AuthShell from "../components/AuthShell.jsx";
import { EyeIcon, EyeOffIcon, LockIcon, UserIcon } from "../components/Icons.jsx";
import { button } from "../components/ui.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { signupErrors } from "../validation.js";

export default function Signup() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const { doSignup } = useAuth();
  const navigate = useNavigate();

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    const found = signupErrors(username, password);
    setFieldErrors(found);
    if (Object.keys(found).length) return;
    setLoading(true);
    try {
      await doSignup(username, password);
      navigate("/dashboard");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Create account"
      subtitle="Get started with Study Chat for free"
      footer={
        <>
          Already have an account?{" "}
          <Link to="/login" className="font-medium text-indigo-400 hover:text-indigo-300 hover:underline">
            Log in
          </Link>
        </>
      }
    >
      {error && (
        <div role="alert" className="mb-4 rounded-lg border border-red-800/70 bg-red-950/60 px-3.5 py-2.5 text-sm text-red-200">
          {error}
        </div>
      )}

      <form onSubmit={submit} className="space-y-4" noValidate>
        <div>
          <label htmlFor="signup-username" className="mb-1.5 block text-sm font-medium text-neutral-300">
            Username
          </label>
          <div className="relative flex items-center">
            <span className="pointer-events-none absolute left-3.5 text-neutral-500">
              <UserIcon />
            </span>
            <input
              id="signup-username"
              className="w-full rounded-lg border border-neutral-800 bg-neutral-950/70 py-2.5 pl-10 pr-3.5 text-sm text-neutral-100 placeholder:text-neutral-500 outline-none transition-colors focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500/40"
              placeholder="Choose a username"
              aria-label="Username"
              aria-invalid={!!fieldErrors.username}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
            />
          </div>
          {fieldErrors.username && (
            <p role="alert" className="mt-1.5 text-xs text-red-400">{fieldErrors.username}</p>
          )}
        </div>

        <div>
          <label htmlFor="signup-password" className="mb-1.5 block text-sm font-medium text-neutral-300">
            Password
          </label>
          <div className="relative flex items-center">
            <span className="pointer-events-none absolute left-3.5 text-neutral-500">
              <LockIcon />
            </span>
            <input
              id="signup-password"
              className="w-full rounded-lg border border-neutral-800 bg-neutral-950/70 py-2.5 pl-10 pr-10 text-sm text-neutral-100 placeholder:text-neutral-500 outline-none transition-colors focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500/40"
              placeholder="Create a password"
              aria-label="Password"
              aria-invalid={!!fieldErrors.password}
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-3 rounded p-1 text-neutral-500 transition-colors hover:text-neutral-200"
            >
              {showPassword ? <EyeOffIcon /> : <EyeIcon />}
            </button>
          </div>
          {fieldErrors.password && (
            <p role="alert" className="mt-1.5 text-xs text-red-400">{fieldErrors.password}</p>
          )}
        </div>

        <button type="submit" className={`${button} w-full py-2.5`} disabled={loading}>
          {loading && (
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
          )}
          {loading ? "Creating account..." : "Sign Up"}
        </button>
      </form>
    </AuthShell>
  );
}
