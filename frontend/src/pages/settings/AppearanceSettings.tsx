import { useEffect, useRef } from "react";
import { animate } from "animejs";
import { Button } from "@maxhub/max-ui";

import { useTheme, type FontScale, type ThemeName } from "../../theme/ThemeContext";
import { IconMoon, IconSun } from "../../components/Icon";

const SCALE_LABELS: Record<FontScale, string> = {
  compact: "Компактный",
  comfortable: "Стандартный",
  large: "Крупный",
};

const SCALE_LABELS_RU: Record<FontScale, string> = {
  compact: "компактный",
  comfortable: "стандартный",
  large: "крупный",
};

const THEME_LABELS_RU: Record<ThemeName, string> = {
  light: "светлая",
  dark: "тёмная",
};

export function AppearanceSettings() {
  const { theme, setTheme, fontScale, setFontScale } = useTheme();
  const card1 = useRef<HTMLDivElement>(null);
  const card2 = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const cards = [card1.current, card2.current].filter(
      (c): c is HTMLDivElement => c !== null,
    );
    if (cards.length === 0) return;
    animate(cards, {
      opacity: [0, 1],
      y: [16, 0],
      duration: 360,
      delay: (_el: HTMLElement, i: number) => i * 80,
      ease: "out(2)",
    });
  }, []);

  return (
    <div className="yx-settings-body">
      <div className="yx-status-row" role="status">
        <span>
          Сейчас: <strong>{THEME_LABELS_RU[theme]}</strong> тема, размер —
          {" "}<strong>{SCALE_LABELS_RU[fontScale]}</strong>.
        </span>
      </div>

      <div className="yx-card" ref={card1}>
        <h2 className="yx-section-title">Тема оформления</h2>
        <div className="yx-row-flex" style={{ gap: 8, marginTop: 4, flexWrap: "wrap" }}>
          {(["light", "dark"] as ThemeName[]).map((t) => {
            const active = theme === t;
            return (
              <Button
                key={t}
                mode={active ? "primary" : "secondary"}
                size="medium"
                iconBefore={t === "light" ? <IconSun size={16} /> : <IconMoon size={16} />}
                onClick={() => setTheme(t)}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                  {t === "light" ? "Светлая" : "Тёмная"}
                  {active ? (
                    <span className="yx-chip yx-chip--active" aria-hidden>
                      Выбрано
                    </span>
                  ) : null}
                </span>
              </Button>
            );
          })}
        </div>
        <p style={{ color: "var(--yx-text-secondary)", marginTop: 12, marginBottom: 0 }}>
          Тема также передаётся в @maxhub/max-ui (colorScheme).
        </p>
      </div>

      <div className="yx-card" style={{ marginTop: 16 }} ref={card2}>
        <h2 className="yx-section-title">Размер интерфейса</h2>
        <div className="yx-row-flex" style={{ gap: 8, flexWrap: "wrap" }}>
          {(Object.keys(SCALE_LABELS) as FontScale[]).map((scale) => {
            const active = scale === fontScale;
            return (
              <Button
                key={scale}
                mode={active ? "primary" : "secondary"}
                size="medium"
                onClick={() => setFontScale(scale)}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                  {SCALE_LABELS[scale]}
                  {active ? (
                    <span className="yx-chip yx-chip--active" aria-hidden>
                      Выбрано
                    </span>
                  ) : null}
                </span>
              </Button>
            );
          })}
        </div>
        <p style={{ color: "var(--yx-text-secondary)", marginTop: 12, marginBottom: 0 }}>
          Влияет на основной размер шрифта в интерфейсе.
        </p>
      </div>
    </div>
  );
}
