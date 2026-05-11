import { animate, stagger } from "animejs";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Button, Input, MaxUI } from "@maxhub/max-ui";

import { useAuth } from "../auth/AuthContext";
import { useTheme } from "../theme/ThemeContext";
import { formatApiError } from "../utils/formatApiError";

export function LoginPage() {
  const { login, register } = useAuth();
  const { theme } = useTheme();
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [mode, setMode] = useState<"login" | "register">("login");
  const [error, setError] = useState<string | null>(null);

  const shellRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const registerExtraRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const shell = shellRef.current;
    const card = cardRef.current;
    if (!shell || !card) return;

    animate(shell.querySelectorAll(".login-bg-orb"), {
      opacity: [0.35, 0.55],
      scale: [1, 1.06],
      duration: 4200,
      ease: "inOutSine",
      loop: true,
      alternate: true,
    });

    animate(card, {
      opacity: [0, 1],
      y: [36, 0],
      duration: 720,
      ease: "outExpo",
    });

    const reveals = card.querySelectorAll<HTMLElement>("[data-login-reveal]");
    animate(reveals, {
      opacity: [0, 1],
      y: [18, 0],
      duration: 520,
      delay: stagger(85, { start: 120 }),
      ease: "out(3)",
    });
  }, []);

  useEffect(() => {
    const el = registerExtraRef.current;
    if (mode !== "register" || !el) return;

    animate(el, {
      opacity: [0, 1],
      y: [-14, 0],
      duration: 400,
      ease: "outQuad",
    });
  }, [mode]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      if (mode === "login") {
        await login(username, password);
      } else {
        await register(username, password, displayName);
      }
      navigate("/app");
    } catch (err) {
      setError(formatApiError(err));
      const card = cardRef.current;
      if (card) {
        animate(card, {
          x: [0, -10, 10, -8, 8, -4, 4, 0],
          duration: 520,
          ease: "linear",
        });
      }
    }
  }

  return (
    <MaxUI colorScheme={theme} platform="android">
      <div
        ref={shellRef}
        style={{
          position: "relative",
          minHeight: "100vh",
          overflow: "hidden",
          background:
            "linear-gradient(165deg, var(--yx-accent-soft) 0%, var(--yx-bg) 45%, var(--yx-bg-elevated) 100%)",
          padding: 24,
        }}
      >
        <div
          className="login-bg-orb"
          aria-hidden
          style={{
            position: "absolute",
            width: 420,
            height: 420,
            borderRadius: "50%",
            background:
              "radial-gradient(circle at 30% 30%, var(--yx-accent-soft), transparent 60%)",
            top: "-12%",
            right: "-8%",
            pointerEvents: "none",
          }}
        />
        <div
          className="login-bg-orb"
          aria-hidden
          style={{
            position: "absolute",
            width: 320,
            height: 320,
            borderRadius: "50%",
            background:
              "radial-gradient(circle at 70% 70%, var(--yx-bg-elevated), transparent 60%)",
            bottom: "-10%",
            left: "-6%",
            pointerEvents: "none",
          }}
        />

        <div
          ref={cardRef}
          className="yx-card"
          style={{
            position: "relative",
            zIndex: 1,
            maxWidth: 420,
            margin: "48px auto",
            padding: "24px 28px",
            borderRadius: "var(--yx-radius-lg)",
            boxShadow: "var(--yx-shadow-md)",
            opacity: 0,
          }}
        >
          <h1
            data-login-reveal
            style={{
              marginTop: 0,
              marginBottom: 16,
              fontSize: "1.5rem",
              fontWeight: 600,
              lineHeight: 1.3,
              color: "var(--yx-text)",
              opacity: 0,
            }}
          >
            Yamax
          </h1>
          <div
            data-login-reveal
            style={{ display: "flex", gap: 8, marginBottom: 16, opacity: 0 }}
          >
            <Button
              mode={mode === "login" ? "primary" : "secondary"}
              size="medium"
              onClick={() => setMode("login")}
            >
              Вход
            </Button>
            <Button
              mode={mode === "register" ? "primary" : "secondary"}
              size="medium"
              onClick={() => setMode("register")}
            >
              Регистрация
            </Button>
          </div>
          <p
            data-login-reveal
            style={{
              margin: "0 0 16px",
              fontSize: 13,
              color: "var(--yx-text-secondary)",
              opacity: 0,
            }}
          >
            {mode === "login"
              ? "Войдите, чтобы продолжить переписку."
              : "Создайте аккаунт — это займёт меньше минуты."}
          </p>
          <form data-login-reveal onSubmit={onSubmit} style={{ opacity: 0 }}>
            <div className="yx-field">
              <Input
                placeholder="Имя пользователя"
                value={username}
                onChange={(ev) => setUsername(ev.target.value)}
                autoComplete="username"
              />
            </div>
            {mode === "register" ? (
              <div ref={registerExtraRef} className="yx-field" style={{ opacity: 0 }}>
                <Input
                  placeholder="Отображаемое имя"
                  value={displayName}
                  onChange={(ev) => setDisplayName(ev.target.value)}
                />
              </div>
            ) : null}
            <div className="yx-field">
              <Input
                type="password"
                placeholder="Пароль"
                value={password}
                onChange={(ev) => setPassword(ev.target.value)}
                autoComplete="current-password"
              />
            </div>
            {error ? (
              <div
                className="yx-callout yx-callout--error"
                style={{ margin: "12px 0" }}
              >
                {error}
              </div>
            ) : null}
            <Button
              mode="primary"
              size="medium"
              stretched
              type="submit"
              style={{ marginTop: 12 }}
            >
              {mode === "login" ? "Войти" : "Создать аккаунт"}
            </Button>
          </form>
        </div>
      </div>
    </MaxUI>
  );
}
