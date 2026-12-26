import React, { createContext, useContext, useEffect, useState } from "react";
import * as api from "../api/client";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [username, setUsername] = useState(localStorage.getItem("username") || null);
  const [token, setToken] = useState(localStorage.getItem("token") || null);

  const [profile, setProfile] = useState(null);

  // the role comes from the server each time, never from browser storage
  useEffect(() => {
    setProfile(null);
    if (!token) return undefined;
    let stale = false;
    api.getProfile().then(
      (p) => !stale && setProfile(p),
      () => !stale && setProfile({ role: "user" })
    );
    return () => { stale = true; };
  }, [token]);

  const doLogin = async (u, p) => {
    const res = await api.login(u, p);
    localStorage.setItem("token", res.access_token);
    localStorage.setItem("username", res.username);
    setToken(res.access_token);
    setUsername(res.username);
  };

  const doSignup = async (u, p) => {
    const res = await api.signup(u, p);
    localStorage.setItem("token", res.access_token);
    localStorage.setItem("username", res.username);
    setToken(res.access_token);
    setUsername(res.username);
  };

  const logout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("username");
    setToken(null);
    setUsername(null);
  };

  return (
    <AuthContext.Provider value={{ username, token, profile, doLogin, doSignup, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
