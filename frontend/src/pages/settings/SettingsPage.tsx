import { useEffect, useRef } from "react";
import { animate, stagger } from "animejs";
import { NavLink, Outlet } from "react-router-dom";

export function SettingsPage() {
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const items = list.querySelectorAll<HTMLElement>("[data-settings-item]");
    animate(items, {
      opacity: [0, 1],
      x: [-8, 0],
      duration: 280,
      delay: stagger(40),
      ease: "out(2)",
    });
  }, []);

  const itemClass = ({ isActive }: { isActive: boolean }) =>
    isActive
      ? "yx-settings-list__item yx-settings-list__item--active"
      : "yx-settings-list__item";

  return (
    <div className="yx-pane">
      <aside className="yx-pane__list">
        <div className="yx-list__header">
          <div className="yx-list__title">Настройки</div>
        </div>
        <div className="yx-settings-list" ref={listRef}>
          <NavLink to="/app/settings/account" data-settings-item className={itemClass}>
            Аккаунт
          </NavLink>
          <NavLink to="/app/settings/appearance" data-settings-item className={itemClass}>
            Внешний вид
          </NavLink>
          <NavLink to="/app/settings/notifications" data-settings-item className={itemClass}>
            Уведомления
          </NavLink>
        </div>
      </aside>
      <section className="yx-pane__detail">
        <Outlet />
      </section>
    </div>
  );
}
