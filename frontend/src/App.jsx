import React from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import Login from "./pages/Login.jsx";
import Signup from "./pages/Signup.jsx";
import { ForgotPassword, ResetPassword, VerifyEmail } from "./pages/AccountLinks.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import Documents from "./pages/Documents.jsx";
import DocumentForm from "./pages/DocumentForm.jsx";
import DocumentDetails from "./pages/DocumentDetails.jsx";
import ChatPage from "./pages/ChatPage.jsx";
import Flashcards from "./pages/Flashcards.jsx";
import Progress from "./pages/Progress.jsx";
import Planner from "./pages/Planner.jsx";
import Notifications from "./pages/Notifications.jsx";
import Classrooms from "./pages/Classrooms.jsx";
import ClassroomDetails from "./pages/ClassroomDetails.jsx";
import Assignment from "./pages/Assignment.jsx";
import SharedChat from "./pages/SharedChat.jsx";
import Courses from "./pages/Courses.jsx";
import CourseDetails from "./pages/CourseDetails.jsx";
import Profile from "./pages/Profile.jsx";
import Settings from "./pages/Settings.jsx";
import StudyTools from "./pages/StudyTools.jsx";
import AdminDashboard from "./pages/AdminDashboard.jsx";
import AdminFeedback from "./pages/AdminFeedback.jsx";
import AdminUsers from "./pages/AdminUsers.jsx";
import ActivityLog from "./pages/ActivityLog.jsx";
import { Loading } from "./components/ui.jsx";
import Layout from "./components/Layout.jsx";
import { useAuth } from "./context/AuthContext.jsx";
import { ConversationsProvider } from "./context/ConversationsContext.jsx";
import { ToastProvider } from "./context/ToastContext.jsx";

function Protected({ children }) {
  const { token } = useAuth();
  return token ? <ConversationsProvider>{children}</ConversationsProvider> : <Navigate to="/login" />;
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
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/verify-email" element={<VerifyEmail />} />
        <Route element={<Protected><Layout /></Protected>}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/documents" element={<Documents />} />
          <Route path="/documents/new" element={<DocumentForm key="new" />} />
          <Route path="/documents/:id" element={<DocumentDetails />} />
          <Route path="/documents/:id/edit" element={<DocumentForm key="edit" />} />
          <Route path="/courses" element={<Courses />} />
          <Route path="/courses/:id" element={<CourseDetails />} />
          <Route path="/chat" element={<ChatPage />} />
          <Route path="/flashcards" element={<Flashcards />} />
          <Route path="/planner" element={<Planner />} />
          <Route path="/progress" element={<Progress />} />
          <Route path="/notifications" element={<Notifications />} />
          <Route path="/classrooms" element={<Classrooms />} />
          <Route path="/classrooms/:id" element={<ClassroomDetails />} />
          <Route path="/assignments/:id" element={<Assignment />} />
          <Route path="/shared/:token" element={<SharedChat />} />
          <Route path="/study" element={<StudyTools />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/admin/dashboard" element={<AdminOnly><AdminDashboard /></AdminOnly>} />
          <Route path="/admin/users" element={<AdminOnly><AdminUsers /></AdminOnly>} />
          <Route path="/admin/feedback" element={<AdminOnly><AdminFeedback /></AdminOnly>} />
          <Route path="/admin/activity" element={<AdminOnly><ActivityLog /></AdminOnly>} />
        </Route>
        <Route path="*" element={<Navigate to="/dashboard" />} />
      </Routes>
    </ToastProvider>
  );
}
