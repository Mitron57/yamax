import { useEffect, useRef, useState } from "react";
import { animate } from "animejs";
import { Switch } from "@maxhub/max-ui";

const NOTIF_KEY = "yamax_notif_prefs";

type NotifPrefs = {
  desktop: boolean;
  sounds: boolean;
  preview: boolean;
};

function readNotif(): NotifPrefs {
  try {
    const raw = localStorage.getItem(NOTIF_KEY);
    if (raw) return JSON.parse(raw) as NotifPrefs;
  } catch {
    /* ignore */
  }
  return { desktop: true, sounds: true, preview: true };
}

export function NotificationsSettings() {
  const [notif, setNotif] = useState<NotifPrefs>(() => readNotif());
  const card = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = card.current;
    if (!el) return;
    animate(el, { opacity: [0, 1], y: [12, 0], duration: 320, ease: "out(2)" });
  }, []);

  function updateNotif(patch: Partial<NotifPrefs>) {
    const next = { ...notif, ...patch };
    setNotif(next);
    try {
      localStorage.setItem(NOTIF_KEY, JSON.stringify(next));
    } catch {
      /* ignore */
    }
  }

  return (
    <div className="yx-settings-body">
      <div className="yx-card" ref={card}>
        <h2 className="yx-section-title">Уведомления</h2>
        <p style={{ color: "var(--yx-text-secondary)", marginTop: 0 }}>
          Переключатели пока сохраняются только локально (TODO: серверная синхронизация).
        </p>
        <div className="yx-stack">
          {(
            [
              ["desktop", "Системные уведомления"],
              ["sounds", "Звуки"],
              ["preview", "Показывать превью текста"],
            ] as const
          ).map(([key, label]) => (
            <label
              key={key}
              className="yx-row-flex"
              style={{ cursor: "pointer", gap: 12 }}
            >
              <span style={{ flex: 1, color: "var(--yx-text)" }}>{label}</span>
              <Switch
                checked={notif[key]}
                onChange={(e) =>
                  updateNotif({ [key]: e.target.checked } as Partial<NotifPrefs>)
                }
              />
            </label>
          ))}
        </div>
      </div>
    </div>
  );
}
