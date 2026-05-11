import { StrictMode, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";

import "@maxhub/max-ui/dist/styles.css";
import "./index.css";
import "./theme/tokens.css";
/* Map MAX UI vars onto --yx-* tokens. Loaded last so it wins specificity. */
import "./theme/max-overrides.css";

import App from "./App.tsx";
import { AuthProvider, useAuth } from "./auth/AuthContext";
import { ThemeProvider } from "./theme/ThemeContext";
import { setAuthHeader } from "./api/client";

function Bootstrap() {
  const { token, refreshMe } = useAuth();
  useEffect(() => {
    if (token) {
      setAuthHeader(token);
      void refreshMe();
    }
  }, [token, refreshMe]);
  return <App />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <ThemeProvider>
        <AuthProvider>
          <Bootstrap />
        </AuthProvider>
      </ThemeProvider>
    </BrowserRouter>
  </StrictMode>,
);
