import { Navigate, Outlet, Route, Routes } from "react-router-dom";
import { MaxUI } from "@maxhub/max-ui";

import { useAuth } from "./auth/AuthContext";
import { useTheme } from "./theme/ThemeContext";
import { AppShell } from "./pages/AppShell";
import { ChatSection } from "./pages/chat/ChatSection";
import { ContactsPage } from "./pages/contacts/ContactsPage";
import { SettingsPage } from "./pages/settings/SettingsPage";
import { AccountSettings } from "./pages/settings/AccountSettings";
import { AppearanceSettings } from "./pages/settings/AppearanceSettings";
import { NotificationsSettings } from "./pages/settings/NotificationsSettings";
import { LoginPage } from "./pages/LoginPage";

function ProtectedLayout() {
  const { token } = useAuth();
  const { theme } = useTheme();
  if (!token) {
    return <Navigate to="/login" replace />;
  }
  return (
    <MaxUI colorScheme={theme} platform="android">
      <Outlet />
    </MaxUI>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<ProtectedLayout />}>
        <Route path="/app" element={<AppShell />}>
          <Route index element={<Navigate to="chats" replace />} />
          <Route path="chats" element={<ChatSection />} />
          <Route path="chats/:chatId" element={<ChatSection />} />
          <Route path="contacts" element={<ContactsPage />} />
          <Route path="settings" element={<SettingsPage />}>
            <Route index element={<Navigate to="account" replace />} />
            <Route path="account" element={<AccountSettings />} />
            <Route path="appearance" element={<AppearanceSettings />} />
            <Route path="notifications" element={<NotificationsSettings />} />
          </Route>
        </Route>
      </Route>
      <Route path="/" element={<Navigate to="/app" replace />} />
    </Routes>
  );
}
