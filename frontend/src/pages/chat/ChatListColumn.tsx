import { useEffect, useMemo, useRef, useState } from "react";
import { animate, stagger } from "animejs";
import { useNavigate, useParams } from "react-router-dom";
import { Button, Input } from "@maxhub/max-ui";

import { api } from "../../api/client";
import { useAuth } from "../../auth/AuthContext";
import type { ChatRow, Membership } from "../../api/types";
import { Avatar } from "../../components/Avatar";
import {
  IconBookmark,
  IconKebab,
  IconPlus,
  IconTrash,
} from "../../components/Icon";
import { chatAvatarSeed, chatDisplayTitle, formatRelativeTime } from "./utils";
import { CreateChatModal } from "./CreateChatModal";

type Props = {
  chats: ChatRow[];
  onChatsChange: (chats: ChatRow[]) => void;
  onChatRemoved: (id: string) => void;
};

export function ChatListColumn({ chats, onChatsChange, onChatRemoved }: Props) {
  const { user } = useAuth();
  const { chatId } = useParams();
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [membersByChat, setMembersByChat] = useState<Map<string, Membership[]>>(new Map());
  const [openMenuFor, setOpenMenuFor] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const seenChatIds = useRef<Set<string>>(new Set());

  // Fetch members for direct chats so we can display the other user's name.
  useEffect(() => {
    const toFetch = chats.filter(
      (c) => !c.is_group && !c.is_saved && !membersByChat.has(c.id),
    );
    if (toFetch.length === 0) return;
    let cancelled = false;
    Promise.all(
      toFetch.map((c) =>
        api
          .get<Membership[]>(`/api/chats/${c.id}/members/`)
          .then(({ data }) => [c.id, data] as const)
          .catch(() => null),
      ),
    ).then((rows) => {
      if (cancelled) return;
      const next = new Map(membersByChat);
      for (const r of rows) {
        if (!r) continue;
        next.set(r[0], r[1]);
      }
      setMembersByChat(next);
    });
    return () => {
      cancelled = true;
    };
  }, [chats, membersByChat]);

  const usersByChat = useMemo(() => {
    const map = new Map<string, Membership["user"][]>();
    membersByChat.forEach((mems, id) => map.set(id, mems.map((m) => m.user)));
    return map;
  }, [membersByChat]);

  // Animate newly inserted chat rows.
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const newRows: HTMLElement[] = [];
    chats.forEach((c) => {
      if (seenChatIds.current.has(c.id)) return;
      seenChatIds.current.add(c.id);
      const el = list.querySelector<HTMLElement>(`[data-chat-row="${c.id}"]`);
      if (el) newRows.push(el);
    });
    if (newRows.length > 0) {
      animate(newRows, {
        opacity: [0, 1],
        y: [10, 0],
        duration: 380,
        delay: stagger(30),
        ease: "out(2)",
      });
    }
  }, [chats]);

  // Close any open menu when clicking elsewhere.
  useEffect(() => {
    if (openMenuFor === null) return;
    function onDocClick() {
      setOpenMenuFor(null);
    }
    document.addEventListener("click", onDocClick);
    return () => document.removeEventListener("click", onDocClick);
  }, [openMenuFor]);

  const ordered = useMemo(() => {
    const saved = chats.filter((c) => c.is_saved);
    const rest = chats.filter((c) => !c.is_saved);
    return [...saved, ...rest];
  }, [chats]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return ordered;
    return ordered.filter((c) => {
      const title = chatDisplayTitle(c, user, usersByChat).toLowerCase();
      return title.includes(q);
    });
  }, [ordered, query, user, usersByChat]);

  function handleCreated(chat: ChatRow) {
    if (!chats.find((c) => c.id === chat.id)) {
      onChatsChange([chat, ...chats]);
    }
    navigate(`/app/chats/${chat.id}`);
  }

  async function confirmDelete(id: string) {
    setDeleteError(null);
    try {
      await api.delete(`/api/chats/${id}/`);
      setPendingDelete(null);
      onChatRemoved(id);
    } catch (err: unknown) {
      const detail =
        err && typeof err === "object" && "response" in err
          ? (err as { response?: { data?: { detail?: string } } }).response?.data?.detail
          : null;
      setDeleteError(detail ?? "Не удалось удалить чат.");
    }
  }

  return (
    <div className="yx-pane__list">
      <div className="yx-list__header">
        <div className="yx-list__title">Чаты</div>
        <Button
          mode="primary"
          size="small"
          iconBefore={<IconPlus size={14} />}
          onClick={() => setShowModal(true)}
          aria-label="Новый чат"
          title="Новый чат"
        >
          Новый
        </Button>
      </div>
      <div style={{ padding: "8px 12px 4px" }}>
        <div className="yx-field">
          <Input
            type="search"
            placeholder="Поиск чатов"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>
      <div className="yx-list__scroller" ref={listRef}>
        {filtered.length === 0 ? (
          <div className="yx-row__subtitle" style={{ padding: 16, textAlign: "center" }}>
            {chats.length === 0
              ? "Создайте первый чат — нажмите +."
              : "Ничего не найдено."}
          </div>
        ) : (
          filtered.map((c) => {
            const isActive = c.id === chatId;
            const title = chatDisplayTitle(c, user, usersByChat);
            const isSaved = !!c.is_saved;
            const menuOpen = openMenuFor === c.id;
            const rowClass = [
              "yx-row",
              isActive ? "yx-row--active" : "",
              isSaved ? "yx-row--saved" : "",
            ]
              .filter(Boolean)
              .join(" ");
            const avatarNode = isSaved ? (
              <span
                className="yx-saved-tile"
                style={{ width: 42, height: 42 }}
                aria-label="Избранное"
              >
                <IconBookmark size={22} />
              </span>
            ) : (
              <Avatar
                seed={chatAvatarSeed(c)}
                name={title}
                url={c.avatar_url ?? null}
                size={42}
              />
            );
            const subtitle = isSaved
              ? "Заметки себе"
              : c.is_group
                ? `Группа · ${c.members_count ?? "?"} чел.`
                : "Личный чат";
            return (
              <div
                key={c.id}
                data-chat-row={c.id}
                className={rowClass}
                style={{ background: isActive ? "var(--yx-accent-soft)" : undefined }}
                onContextMenu={(e) => {
                  if (isSaved) return;
                  e.preventDefault();
                  setOpenMenuFor((prev) => (prev === c.id ? null : c.id));
                }}
              >
                <button
                  type="button"
                  onClick={() => navigate(`/app/chats/${c.id}`)}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    display: "flex",
                    alignItems: "center",
                    gap: 12,
                    border: "none",
                    background: "transparent",
                    color: "inherit",
                    textAlign: "left",
                    cursor: "pointer",
                    padding: 0,
                  }}
                >
                  {avatarNode}
                  <div className="yx-row__body">
                    <div className="yx-row__title">{title}</div>
                    <div className="yx-row__subtitle">{subtitle}</div>
                  </div>
                  <span className="yx-row__time">{formatRelativeTime(c.created_at)}</span>
                </button>
                {!isSaved ? (
                  <button
                    type="button"
                    className="yx-row__menu-btn"
                    aria-label="Действия"
                    aria-expanded={menuOpen}
                    title="Действия"
                    onClick={(e) => {
                      e.stopPropagation();
                      setOpenMenuFor((prev) => (prev === c.id ? null : c.id));
                    }}
                  >
                    <IconKebab size={16} />
                  </button>
                ) : null}
                {menuOpen ? (
                  <div
                    className="yx-menu"
                    style={{ top: 38, right: 8 }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      className="yx-menu__item yx-menu__item--danger"
                      onClick={() => {
                        setOpenMenuFor(null);
                        setPendingDelete(c.id);
                      }}
                    >
                      <IconTrash size={16} />
                      {c.is_group ? "Удалить чат" : "Удалить диалог"}
                    </button>
                  </div>
                ) : null}
              </div>
            );
          })
        )}
      </div>

      <CreateChatModal
        open={showModal}
        onClose={() => setShowModal(false)}
        onCreated={handleCreated}
      />

      {pendingDelete ? (
        <div
          className="yx-modal-backdrop"
          onClick={() => {
            setPendingDelete(null);
            setDeleteError(null);
          }}
        >
          <div
            className="yx-modal"
            onClick={(e) => e.stopPropagation()}
            style={{ width: "min(360px, 100%)" }}
          >
            <div className="yx-modal__title">Удалить чат?</div>
            <p style={{ margin: 0, color: "var(--yx-text-secondary)" }}>
              История переписки будет недоступна. Действие необратимо.
            </p>
            {deleteError ? (
              <div className="yx-callout yx-callout--error">{deleteError}</div>
            ) : null}
            <div className="yx-confirm__actions">
              <Button
                mode="secondary"
                size="medium"
                onClick={() => {
                  setPendingDelete(null);
                  setDeleteError(null);
                }}
              >
                Отмена
              </Button>
              <Button
                mode="primary"
                appearance="negative"
                size="medium"
                onClick={() => void confirmDelete(pendingDelete)}
              >
                Удалить
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
