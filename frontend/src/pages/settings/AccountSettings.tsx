import { useEffect, useRef, useState } from "react";
import { animate } from "animejs";
import { Button, Input } from "@maxhub/max-ui";

import { api } from "../../api/client";
import { useAuth, type UserMe } from "../../auth/AuthContext";
import { Avatar, getAvatarSeed } from "../../components/Avatar";
import { formatApiError } from "../../utils/formatApiError";

export function AccountSettings() {
  const { user, setUser } = useAuth();
  const [displayName, setDisplayName] = useState(user?.display_name ?? "");
  const [avatarUrl, setAvatarUrl] = useState(user?.avatar_url ?? "");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDisplayName(user?.display_name ?? "");
    setAvatarUrl(user?.avatar_url ?? "");
  }, [user]);

  useEffect(() => {
    const card = cardRef.current;
    if (!card) return;
    animate(card, { opacity: [0, 1], y: [12, 0], duration: 340, ease: "out(2)" });
  }, []);

  async function save() {
    if (!user) return;
    setBusy(true);
    setMessage(null);
    try {
      const payload: Record<string, unknown> = {};
      if (displayName !== user.display_name) payload.display_name = displayName;
      const trimmed = avatarUrl.trim();
      if ((trimmed || null) !== (user.avatar_url ?? null)) {
        payload.avatar_url = trimmed || null;
      }
      if (Object.keys(payload).length === 0) {
        setMessage({ kind: "ok", text: "Изменений нет." });
        setBusy(false);
        return;
      }
      const { data } = await api.patch<UserMe>("/api/auth/me/", payload);
      setUser(data);
      setMessage({ kind: "ok", text: "Сохранено." });
    } catch (e) {
      setMessage({ kind: "err", text: formatApiError(e) });
    } finally {
      setBusy(false);
    }
  }

  if (!user) {
    return <div className="yx-settings-body">Загрузка профиля…</div>;
  }

  return (
    <div className="yx-settings-body">
      <div className="yx-card" ref={cardRef}>
        <h2 className="yx-section-title">Профиль</h2>
        <div className="yx-row-flex" style={{ marginBottom: 18 }}>
          <Avatar
            seed={getAvatarSeed(user)}
            name={displayName || user.username}
            url={avatarUrl || null}
            size={72}
          />
          <div>
            <div className="yx-row__title">{displayName || user.username}</div>
            <div className="yx-row__subtitle">@{user.username}</div>
          </div>
        </div>

        <div className="yx-stack">
          <div>
            <div className="yx-section-title">Имя в профиле</div>
            <div className="yx-field">
              <Input
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Как вас зовут?"
              />
            </div>
          </div>
          <div>
            <div className="yx-section-title">Ссылка на аватар (необязательно)</div>
            <div className="yx-field">
              <Input
                value={avatarUrl}
                onChange={(e) => setAvatarUrl(e.target.value)}
                placeholder="https://…"
              />
            </div>
          </div>
          <div>
            <div className="yx-section-title">Имя пользователя</div>
            <div className="yx-field">
              <Input value={user.username} disabled readOnly />
            </div>
          </div>
          <div>
            <div className="yx-section-title">Email</div>
            <div className="yx-field">
              <Input
                value={user.email ?? ""}
                disabled
                readOnly
                placeholder="—"
              />
            </div>
          </div>
        </div>

        {message ? (
          <div
            style={{
              marginTop: 14,
              color: message.kind === "ok" ? "var(--yx-text-secondary)" : "var(--yx-danger)",
              fontSize: 13,
            }}
          >
            {message.text}
          </div>
        ) : null}

        <div className="yx-row-flex" style={{ marginTop: 18 }}>
          <div className="yx-spacer" />
          <Button
            mode="primary"
            size="medium"
            disabled={busy}
            onClick={() => void save()}
          >
            {busy ? "Сохранение…" : "Сохранить"}
          </Button>
        </div>
      </div>

      <div className="yx-card" style={{ marginTop: 16 }}>
        <h2 className="yx-section-title">Безопасность</h2>
        <p style={{ color: "var(--yx-text-secondary)", marginTop: 0 }}>
          Смена пароля скоро будет доступна. Если нужно срочно — обратитесь к администратору.
        </p>
        <Button mode="secondary" size="medium" disabled title="TODO: смена пароля">
          Сменить пароль…
        </Button>
      </div>
    </div>
  );
}
