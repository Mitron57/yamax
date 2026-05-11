import { useEffect, useRef } from "react";
import { animate, stagger } from "animejs";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";

import { Avatar, getAvatarSeed } from "../components/Avatar";
import {
  IconChats,
  IconContacts,
  IconLogout,
  IconSettings,
} from "../components/Icon";
import { useAuth } from "../auth/AuthContext";

export function AppShell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const railRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const rail = railRef.current;
    if (!rail) return;
    const items = rail.querySelectorAll<HTMLElement>("[data-rail-item]");
    animate(items, {
      opacity: [0, 1],
      x: [-12, 0],
      duration: 360,
      delay: stagger(60, { start: 60 }),
      ease: "out(2)",
    });
  }, []);

  return (
    <div className="yx-shell">
      <nav className="yx-rail" ref={railRef} aria-label="Главная навигация">
        <div className="yx-rail__brand" data-rail-item title="Yamax">
          Y
        </div>
        <NavLink
          to="/app/chats"
          className={({ isActive }) =>
            isActive || location.pathname.startsWith("/app/chats")
              ? "yx-rail__btn yx-rail__btn--active"
              : "yx-rail__btn"
          }
          data-rail-item
          title="Чаты"
        >
          <IconChats />
        </NavLink>
        <NavLink
          to="/app/contacts"
          className={({ isActive }) =>
            isActive ? "yx-rail__btn yx-rail__btn--active" : "yx-rail__btn"
          }
          data-rail-item
          title="Контакты"
        >
          <IconContacts />
        </NavLink>
        <NavLink
          to="/app/settings"
          className={({ isActive }) =>
            isActive || location.pathname.startsWith("/app/settings")
              ? "yx-rail__btn yx-rail__btn--active"
              : "yx-rail__btn"
          }
          data-rail-item
          title="Настройки"
        >
          <IconSettings />
        </NavLink>

        <div className="yx-rail__spacer" />

        <button
          type="button"
          className="yx-rail__btn"
          title="Выйти"
          data-rail-item
          onClick={() => {
            logout();
            navigate("/login", { replace: true });
          }}
        >
          <IconLogout />
        </button>

        {user ? (
          <div
            className="yx-rail__avatar"
            data-rail-item
            title={user.display_name || user.username}
          >
            <Avatar
              seed={getAvatarSeed(user)}
              name={user.display_name || user.username}
              url={user.avatar_url ?? null}
              size={38}
            />
          </div>
        ) : null}
      </nav>

      <Outlet />
    </div>
  );
}
