import React from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import Login from "./pages/Login.jsx";
import Signup from "./pages/Signup.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import Documents from "./pages/Documents.jsx";
import DocumentForm from "./pages/DocumentForm.jsx";
import DocumentDetails from "./pages/DocumentDetails.jsx";
import ChatPage from "./pages/ChatPage.jsx";
import Profile from "./pages/Profile.jsx";
import AdminUsers from "./pages/AdminUsers.jsx";
import ActivityLog from "./pages/ActivityLog.jsx";
import { Loading } from "./components/ui.jsx";
import Layout from "./components/Layout.jsx";
import { useAuth } from "./context/AuthContext.jsx";
import { ToastProvider } from "./context/ToastContext.jsx";

function Protected({ children }) {
  const { token } = useAuth();
  return token ? children : <Navigate to="/login" />;
}

/** Hides admin screens from others; the API checks the role again on every call. */
function AdminOnly({ children }) {
  const { profile } = useAuth();
  if (!profile) return <div className="p-6"><Loading /></div>;
  return profile.role === "admin" ? children : <Navigate to="/dashboard" />;
}

export default function App() {
  return (
    <ToastProvider>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />
        <Route element={<Protected><Layout /></Protected>}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/documents" element={<Documents />} />
          <Route path="/documents/new" element={<DocumentForm key="new" />} />
          <Route path="/documents/:id" element={<DocumentDetails />} />
          <Route path="/documents/:id/edit" element={<DocumentForm key="edit" />} />
          <Route path="/chat" element={<ChatPage />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/admin/users" element={<AdminOnly><AdminUsers /></AdminOnly>} />
          <Route path="/admin/activity" element={<AdminOnly><ActivityLog /></AdminOnly>} />
        </Route>
        <Route path="*" element={<Navigate to="/dashboard" />} />
      </Routes>
    </ToastProvider>
  );
}
