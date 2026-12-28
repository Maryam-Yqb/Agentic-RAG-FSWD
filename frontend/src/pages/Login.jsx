import React, { useEffect, useState } from "react";
import * as api from "../api/client.js";
import GoogleButton from "../components/GoogleButton.jsx";
import { Link, useNavigate } from "react-router-dom";
import AuthShell from "../components/AuthShell.jsx";
import { EyeIcon, EyeOffIcon, LockIcon, UserIcon } from "../components/Icons.jsx";
import { button, secondaryButton } from "../components/ui.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { loginErrors } from "../validation.js";

const IS_DEV = import.meta.env.DEV;

export default function Login() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const { doLogin, doGoogle } = useAuth();
  const [options, setOptions] = useState({});
  useEffect(() => {
    api.getAuthOptions().then(setOptions, () => {});
  }, []);
  const navigate = useNavigate();

  const loginWith = async (u, p) => {
    setError("");
    setLoading(true);
    try {
      await doLogin(u, p);
      navigate("/dashboard");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    const found = loginErrors(username, password);
    setFieldErrors(found);
    if (Object.keys(found).length) return;
    await loginWith(username, password);
  };

  const google = async (credential) => {
    setError("");
    try {
      await doGoogle(credential);
      navigate("/dashboard");
    } catch (err) {
      setError(err.message);
    }
  };

  const demoLogin = (u, p) => {
    setUsername(u);
    setPassword(p);
    setFieldErrors({});
    loginWith(u, p);
  };

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to your Study Chat account"
      footer={
        <>
          Don&apos;t have an account?{" "}
          <Link to="/signup" className="font-medium text-indigo-400 hover:text-indigo-300 hover:underline">
            Sign up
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
          <label htmlFor="login-username" className="mb-1.5 block text-sm font-medium text-neutral-300">
            Username
          </label>
          <div className="relative flex items-center">
            <span className="pointer-events-none absolute left-3.5 text-neutral-500">
              <UserIcon />
            </span>
            <input
              id="login-username"
              className="w-full rounded-lg border border-neutral-800 bg-neutral-950/70 py-2.5 pl-10 pr-3.5 text-sm text-neutral-100 placeholder:text-neutral-500 outline-none transition-colors focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500/40"
              placeholder="Enter your username"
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
          <label htmlFor="login-password" className="mb-1.5 block text-sm font-medium text-neutral-300">
            Password
          </label>
          <div className="relative flex items-center">
            <span className="pointer-events-none absolute left-3.5 text-neutral-500">
              <LockIcon />
            </span>
            <input
              id="login-password"
              className="w-full rounded-lg border border-neutral-800 bg-neutral-950/70 py-2.5 pl-10 pr-10 text-sm text-neutral-100 placeholder:text-neutral-500 outline-none transition-colors focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500/40"
              placeholder="Enter your password"
              aria-label="Password"
              aria-invalid={!!fieldErrors.password}
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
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
          {loading ? "Signing in..." : "Sign In"}
        </button>
      </form>

      {options.email && (
        <p className="mt-3 text-center text-sm">
          <Link to="/forgot-password" className="text-indigo-400 hover:text-indigo-300 hover:underline">
            Forgot your password?
          </Link>
        </p>
      )}
      {options.google_client_id && (
        <div className="mt-4">
          <GoogleButton clientId={options.google_client_id} onCredential={google} />
        </div>
      )}

      {IS_DEV && (
        <div className="mt-5 border-t border-neutral-800 pt-4">
          <p className="mb-2.5 text-center text-xs text-neutral-500">Development quick login</p>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={loading}
              onClick={() => demoLogin("student", "Student1234")}
              className={secondaryButton}
            >
              Demo Student
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => demoLogin("admin", "Admin1234")}
              className={secondaryButton}
            >
              Demo Admin
            </button>
          </div>
        </div>
      )}
    </AuthShell>
  );
}
