import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { animate } from "animejs";
import { useNavigate } from "react-router-dom";

import { api } from "../../api/client";
import { useAuth } from "../../auth/AuthContext";
import type { ChatRow, Membership, Msg } from "../../api/types";
import { Avatar } from "../../components/Avatar";
import {
  IconBookmark,
  IconKebab,
  IconSend,
  IconSettings,
  IconTrash,
} from "../../components/Icon";
import { chatAvatarSeed, chatDisplayTitle } from "./utils";
import { ChatSettingsModal } from "./ChatSettingsModal";

type Props = {
  chat: ChatRow;
  onChatUpdated: (chat: ChatRow) => void;
  onChatRemoved: (chatId: string) => void;
};

type WsPayload = {
  type?: string;
  body?: string;
  message_id?: string;
  chat_id?: string;
  user?: { id: number; username: string };
  user_id?: number;
};

export function Conversation({ chat, onChatUpdated, onChatRemoved }: Props) {
  const { user, token } = useAuth();
  const navigate = useNavigate();
  const [messages, setMessages] = useState<Msg[]>([]);
  const [members, setMembers] = useState<Membership[]>([]);
  const [draft, setDraft] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [openSettings, setOpenSettings] = useState(false);
  const [openMenuFor, setOpenMenuFor] = useState<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const seenIds = useRef<Set<string>>(new Set());
  const listRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);

  const memberById = useMemo(() => {
    const map = new Map<number, Membership["user"]>();
    for (const m of members) map.set(m.user.id, m.user);
    return map;
  }, [members]);

  const title = useMemo(
    () =>
      chatDisplayTitle(
        chat,
        user,
        new Map([[chat.id, members.map((m) => m.user)]]),
      ),
    [chat, user, members],
  );

  const loadMessages = useCallback(async () => {
    setLoaded(false);
    const { data } = await api.get<{ results: Msg[] }>(`/api/chats/${chat.id}/messages/`);
    const ordered = data.results.slice().reverse();
    seenIds.current = new Set(ordered.map((m) => m.message_id));
    setMessages(ordered);
    setLoaded(true);
  }, [chat.id]);

  const loadMembers = useCallback(async () => {
    try {
      const { data } = await api.get<Membership[]>(`/api/chats/${chat.id}/members/`);
      setMembers(data);
    } catch {
      setMembers([]);
    }
  }, [chat.id]);

  useEffect(() => {
    void loadMessages();
    void loadMembers();
  }, [loadMessages, loadMembers]);

  useEffect(() => {
    if (!loaded) return;
    const list = listRef.current;
    if (!list) return;
    animate(list, {
      opacity: [0, 1],
      x: [12, 0],
      duration: 280,
      ease: "out(2)",
    });
  }, [loaded, chat.id]);

  useEffect(() => {
    if (!token) return;
    const proto = window.location.protocol === "https:" ? "wss" : "ws";
    const host = window.location.host;
    const base = import.meta.env.VITE_API_BASE;
    const wsUrl = base
      ? `${proto}://${new URL(base).host}/ws/chat/${chat.id}/?token=${encodeURIComponent(token)}`
      : `${proto}://${host}/ws/chat/${chat.id}/?token=${encodeURIComponent(token)}`;
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;
    ws.onmessage = (ev) => {
      try {
        const payload = JSON.parse(ev.data as string) as WsPayload;
        if (payload.type === "new_message" && payload.message_id) {
          if (seenIds.current.has(payload.message_id)) return;
          seenIds.current.add(payload.message_id);
          setMessages((prev) => [
            ...prev,
            {
              message_id: payload.message_id!,
              user_id: payload.user?.id ?? 0,
              body: payload.body ?? "",
              mentions: [],
              created_at: new Date().toISOString(),
            },
          ]);
        } else if (payload.type === "message_deleted" && payload.message_id) {
          const mid = payload.message_id;
          seenIds.current.delete(mid);
          setMessages((prev) => prev.filter((m) => m.message_id !== mid));
        } else if (payload.type === "chat_deleted") {
          onChatRemoved(chat.id);
        }
      } catch {
        /* ignore */
      }
    };
    return () => {
      ws.close();
      wsRef.current = null;
    };
  }, [chat.id, token, onChatRemoved]);

  useEffect(() => {
    const sc = scrollerRef.current;
    if (!sc) return;
    sc.scrollTop = sc.scrollHeight;
  }, [messages]);

  // Close any open per-message menu when clicking outside.
  useEffect(() => {
    if (openMenuFor === null) return;
    function onDocClick() {
      setOpenMenuFor(null);
    }
    document.addEventListener("click", onDocClick);
    return () => document.removeEventListener("click", onDocClick);
  }, [openMenuFor]);

  async function sendMessage() {
    if (!draft.trim()) return;
    const body = draft;
    setDraft("");
    try {
      const { data } = await api.post<{
        message_id: string;
        body: string;
        user: { id: number; username: string };
        type: string;
      }>(`/api/chats/${chat.id}/messages/`, { body });
      if (!seenIds.current.has(data.message_id)) {
        seenIds.current.add(data.message_id);
        setMessages((prev) => [
          ...prev,
          {
            message_id: data.message_id,
            user_id: data.user.id,
            body: data.body,
            mentions: [],
            created_at: new Date().toISOString(),
          },
        ]);
      }
    } catch {
      setDraft(body);
    }
  }

  async function deleteMessage(messageId: string) {
    setOpenMenuFor(null);
    try {
      await api.delete(`/api/chats/${chat.id}/messages/${messageId}/`);
      // Optimistic removal — the WS broadcast will reach other clients.
      seenIds.current.delete(messageId);
      setMessages((prev) => prev.filter((m) => m.message_id !== messageId));
    } catch {
      // Reload as a fallback if the delete failed.
      void loadMessages();
    }
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void sendMessage();
    }
  }

  const headerAvatar = chat.is_saved ? (
    <span
      className="yx-saved-tile"
      style={{ width: 40, height: 40 }}
      aria-label="Избранное"
    >
      <IconBookmark size={22} />
    </span>
  ) : (
    <Avatar
      seed={chatAvatarSeed(chat)}
      name={title}
      url={chat.avatar_url ?? null}
      size={40}
    />
  );

  const subtitle = chat.is_saved
    ? "Заметки только для вас"
    : chat.is_group
      ? `${members.length || chat.members_count || 0} участников`
      : "Личный чат";

  return (
    <div className="yx-pane__detail" ref={listRef}>
      <header className="yx-chat-header">
        {headerAvatar}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="yx-chat-header__title">{title}</div>
          <div className="yx-chat-header__subtitle">{subtitle}</div>
        </div>
        <button
          type="button"
          className="yx-icon-btn"
          aria-label="Настройки чата"
          title="Настройки чата"
          onClick={() => setOpenSettings(true)}
        >
          <IconSettings size={20} />
        </button>
      </header>

      <div className="yx-msg-list" ref={scrollerRef}>
        {messages.length === 0 ? (
          <div className="yx-chat-empty">
            {chat.is_saved
              ? "Это пространство только для вас. Запишите идею — она останется здесь."
              : "Здесь пока тихо — отправьте первое сообщение."}
          </div>
        ) : (
          messages.map((m) => {
            const isOwn = user?.id === m.user_id;
            const author = memberById.get(m.user_id);
            const menuOpen = openMenuFor === m.message_id;
            return (
              <div
                key={m.message_id}
                data-message
                className={isOwn ? "yx-bubble yx-bubble--own" : "yx-bubble yx-bubble--other"}
              >
                {!isOwn && chat.is_group && author ? (
                  <span className="yx-bubble__meta" style={{ fontWeight: 600 }}>
                    {author.display_name || author.username}
                  </span>
                ) : null}
                <span>{m.body}</span>
                {isOwn ? (
                  <>
                    <button
                      type="button"
                      className="yx-bubble__menu-btn"
                      aria-label="Действия с сообщением"
                      aria-expanded={menuOpen}
                      onClick={(e) => {
                        e.stopPropagation();
                        setOpenMenuFor(menuOpen ? null : m.message_id);
                      }}
                    >
                      <IconKebab size={14} />
                    </button>
                    {menuOpen ? (
                      <div
                        className="yx-menu"
                        style={isOwn ? { top: 28, right: -4 } : { top: 28, left: -4 }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          className="yx-menu__item yx-menu__item--danger"
                          onClick={() => void deleteMessage(m.message_id)}
                        >
                          <IconTrash size={16} /> Удалить
                        </button>
                      </div>
                    ) : null}
                  </>
                ) : null}
              </div>
            );
          })
        )}
      </div>

      <div className="yx-composer">
        <div className="yx-composer__field">
          <textarea
            rows={1}
            placeholder={
              chat.is_saved
                ? "Запишите для себя…"
                : "Сообщение… Используйте @username для упоминания"
            }
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onKeyDown}
          />
        </div>
        <button
          type="button"
          className="yx-send"
          onClick={() => void sendMessage()}
          disabled={!draft.trim()}
          aria-label="Отправить"
        >
          <IconSend size={18} />
        </button>
      </div>

      <ChatSettingsModal
        open={openSettings}
        chat={chat}
        onClose={() => setOpenSettings(false)}
        onChatUpdated={(updated) => {
          onChatUpdated(updated);
        }}
        onChatRemoved={() => {
          setOpenSettings(false);
          onChatRemoved(chat.id);
          navigate("/app/chats");
        }}
      />
    </div>
  );
}
