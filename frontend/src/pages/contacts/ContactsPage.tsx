import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { animate, stagger } from "animejs";
import { useNavigate } from "react-router-dom";
import { Button, Input } from "@maxhub/max-ui";

import { api } from "../../api/client";
import type {
  ChatRow,
  FriendEntry,
  Friendship,
  Paginated,
  PublicUser,
} from "../../api/types";
import { Avatar, getAvatarSeed } from "../../components/Avatar";
import { IconCheck, IconClose } from "../../components/Icon";
import { formatApiError } from "../../utils/formatApiError";

type TabKey = "friends" | "requests" | "search";

export function ContactsPage() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<TabKey>("friends");
  const [friends, setFriends] = useState<FriendEntry[]>([]);
  const [requests, setRequests] = useState<Friendship[]>([]);
  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState<PublicUser[]>([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<Set<number>>(new Set());
  const detailRef = useRef<HTMLDivElement>(null);

  const friendIds = useMemo(() => new Set(friends.map((f) => f.user.id)), [friends]);

  const refreshFriends = useCallback(async () => {
    const { data } = await api.get<FriendEntry[]>("/api/friends/");
    setFriends(data);
  }, []);

  const refreshRequests = useCallback(async () => {
    const { data } = await api.get<Friendship[]>("/api/friends/requests/");
    setRequests(data);
  }, []);

  useEffect(() => {
    void refreshFriends();
    void refreshRequests();
  }, [refreshFriends, refreshRequests]);

  // Mount animation for the section detail panel.
  useEffect(() => {
    const el = detailRef.current;
    if (!el) return;
    animate(el, { opacity: [0, 1], y: [12, 0], duration: 320, ease: "out(2)" });
  }, [tab]);

  // Debounced user search.
  useEffect(() => {
    if (tab !== "search") return;
    const handle = window.setTimeout(async () => {
      setSearching(true);
      try {
        const { data } = await api.get<Paginated<PublicUser> | PublicUser[]>(
          "/api/users/",
          { params: { q: query } },
        );
        const rows = Array.isArray(data) ? data : data.results;
        setSearchResults(rows);
        const el = detailRef.current;
        const cards = el?.querySelectorAll<HTMLElement>("[data-search-row]");
        if (cards && cards.length > 0) {
          animate(cards, {
            opacity: [0, 1],
            y: [8, 0],
            duration: 240,
            delay: stagger(25),
            ease: "out(2)",
          });
        }
      } catch (e) {
        setError(formatApiError(e));
      } finally {
        setSearching(false);
      }
    }, 220);
    return () => window.clearTimeout(handle);
  }, [query, tab]);

  async function sendRequest(u: PublicUser) {
    setError(null);
    try {
      await api.post("/api/friends/requests/", { user_id: u.id });
      setSentTo((prev) => new Set(prev).add(u.id));
      await refreshFriends();
      await refreshRequests();
    } catch (e) {
      setError(formatApiError(e));
    }
  }

  async function acceptRequest(id: number) {
    await api.post(`/api/friends/requests/${id}/accept/`);
    await refreshRequests();
    await refreshFriends();
  }

  async function declineRequest(id: number) {
    await api.post(`/api/friends/requests/${id}/decline/`);
    await refreshRequests();
  }

  async function removeFriend(id: number) {
    await api.delete(`/api/friends/${id}/`);
    await refreshFriends();
  }

  async function openDirectChat(u: PublicUser) {
    setError(null);
    try {
      const { data } = await api.post<ChatRow>("/api/chats/direct/", { user_id: u.id });
      navigate(`/app/chats/${data.id}`);
    } catch (e) {
      setError(formatApiError(e));
    }
  }

  return (
    <div className="yx-pane">
      <aside className="yx-pane__list">
        <div className="yx-list__header">
          <div className="yx-list__title">Контакты</div>
        </div>
        <div className="yx-tabs">
          <button
            type="button"
            className={tab === "friends" ? "yx-tabs__btn yx-tabs__btn--active" : "yx-tabs__btn"}
            onClick={() => setTab("friends")}
          >
            Друзья
          </button>
          <button
            type="button"
            className={tab === "requests" ? "yx-tabs__btn yx-tabs__btn--active" : "yx-tabs__btn"}
            onClick={() => setTab("requests")}
          >
            Запросы{requests.length ? ` · ${requests.length}` : ""}
          </button>
          <button
            type="button"
            className={tab === "search" ? "yx-tabs__btn yx-tabs__btn--active" : "yx-tabs__btn"}
            onClick={() => setTab("search")}
          >
            Поиск
          </button>
        </div>
        <div className="yx-list__scroller">
          {tab === "friends" &&
            (friends.length === 0 ? (
              <div className="yx-row__subtitle" style={{ padding: 16, textAlign: "center" }}>
                Пока никого. Найдите кого-нибудь во вкладке «Поиск».
              </div>
            ) : (
              friends.map((f) => (
                <div key={f.friendship_id} className="yx-row" style={{ cursor: "default" }}>
                  <Avatar
                    seed={getAvatarSeed(f.user)}
                    name={f.user.display_name || f.user.username}
                    url={f.user.avatar_url ?? null}
                    size={42}
                  />
                  <div className="yx-row__body">
                    <div className="yx-row__title">{f.user.display_name || f.user.username}</div>
                    <div className="yx-row__subtitle">@{f.user.username}</div>
                  </div>
                </div>
              ))
            ))}
          {tab === "requests" &&
            (requests.length === 0 ? (
              <div className="yx-row__subtitle" style={{ padding: 16, textAlign: "center" }}>
                Нет входящих запросов.
              </div>
            ) : (
              requests.map((r) => (
                <div key={r.id} className="yx-row" style={{ cursor: "default" }}>
                  <Avatar
                    seed={getAvatarSeed(r.from_user)}
                    name={r.from_user.display_name || r.from_user.username}
                    url={r.from_user.avatar_url ?? null}
                    size={42}
                  />
                  <div className="yx-row__body">
                    <div className="yx-row__title">
                      {r.from_user.display_name || r.from_user.username}
                    </div>
                    <div className="yx-row__subtitle">хочет добавить вас в друзья</div>
                  </div>
                  <button
                    type="button"
                    className="yx-rail__btn"
                    onClick={() => void acceptRequest(r.id)}
                    title="Принять"
                  >
                    <IconCheck size={18} />
                  </button>
                  <button
                    type="button"
                    className="yx-rail__btn"
                    onClick={() => void declineRequest(r.id)}
                    title="Отклонить"
                  >
                    <IconClose size={18} />
                  </button>
                </div>
              ))
            ))}
          {tab === "search" && (
            <>
              <div style={{ padding: "8px 12px" }}>
                <div className="yx-field">
                  <Input
                    type="search"
                    placeholder="Найти пользователя"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    autoFocus
                  />
                </div>
              </div>
              {searching ? (
                <div className="yx-row__subtitle" style={{ padding: 16 }}>
                  Поиск…
                </div>
              ) : searchResults.length === 0 ? (
                <div className="yx-row__subtitle" style={{ padding: 16, textAlign: "center" }}>
                  {query ? "Ничего не найдено." : "Введите имя или логин."}
                </div>
              ) : (
                searchResults.map((u) => {
                  const isFriend = friendIds.has(u.id);
                  const sent = sentTo.has(u.id);
                  return (
                    <div key={u.id} data-search-row className="yx-row" style={{ cursor: "default" }}>
                      <Avatar
                        seed={getAvatarSeed(u)}
                        name={u.display_name || u.username}
                        url={u.avatar_url ?? null}
                        size={42}
                      />
                      <div className="yx-row__body">
                        <div className="yx-row__title">{u.display_name || u.username}</div>
                        <div className="yx-row__subtitle">@{u.username}</div>
                      </div>
                      {isFriend ? (
                        <Button
                          mode="secondary"
                          size="small"
                          onClick={() => void openDirectChat(u)}
                        >
                          Написать
                        </Button>
                      ) : sent ? (
                        <span className="yx-row__subtitle">Запрос отправлен</span>
                      ) : (
                        <Button
                          mode="primary"
                          size="small"
                          onClick={() => void sendRequest(u)}
                        >
                          Добавить
                        </Button>
                      )}
                    </div>
                  );
                })
              )}
            </>
          )}
        </div>
      </aside>

      <section className="yx-pane__detail" ref={detailRef}>
        <header className="yx-chat-header">
          <div>
            <div className="yx-chat-header__title">
              {tab === "friends" && "Ваши друзья"}
              {tab === "requests" && "Входящие запросы"}
              {tab === "search" && "Поиск пользователей"}
            </div>
            <div className="yx-chat-header__subtitle">
              {tab === "friends" && `Всего: ${friends.length}`}
              {tab === "requests" && `Ожидают ответа: ${requests.length}`}
              {tab === "search" && "Найдите коллег и добавьте в друзья"}
            </div>
          </div>
        </header>
        <div className="yx-settings-body">
          {error ? (
            <div className="yx-callout yx-callout--error" style={{ marginBottom: 16 }}>
              {error}
            </div>
          ) : null}
          {tab === "friends" && friends.length > 0 && (
            <div className="yx-stack">
              {friends.map((f) => (
                <div key={f.friendship_id} className="yx-card yx-row-flex" style={{ padding: 14 }}>
                  <Avatar
                    seed={getAvatarSeed(f.user)}
                    name={f.user.display_name || f.user.username}
                    url={f.user.avatar_url ?? null}
                    size={48}
                  />
                  <div style={{ flex: 1 }}>
                    <div className="yx-row__title">{f.user.display_name || f.user.username}</div>
                    <div className="yx-row__subtitle">@{f.user.username}</div>
                  </div>
                  <Button
                    mode="primary"
                    size="medium"
                    onClick={() => void openDirectChat(f.user)}
                  >
                    Написать
                  </Button>
                  <Button
                    mode="secondary"
                    size="medium"
                    onClick={() => void removeFriend(f.friendship_id)}
                  >
                    Удалить
                  </Button>
                </div>
              ))}
            </div>
          )}
          {tab === "friends" && friends.length === 0 && (
            <div className="yx-card">
              <h2 className="yx-section-title">Здесь будут ваши друзья</h2>
              <p style={{ color: "var(--yx-text-secondary)" }}>
                Перейдите во вкладку «Поиск», чтобы найти пользователей и отправить им запросы дружбы.
              </p>
            </div>
          )}
          {tab === "requests" && (
            <div className="yx-card">
              <h2 className="yx-section-title">Подтверждайте запросы слева</h2>
              <p style={{ color: "var(--yx-text-secondary)" }}>
                После принятия запроса собеседник появится во вкладке «Друзья» и его можно будет позвать в личный чат.
              </p>
            </div>
          )}
          {tab === "search" && (
            <div className="yx-card">
              <h2 className="yx-section-title">Подсказка</h2>
              <p style={{ color: "var(--yx-text-secondary)" }}>
                Введите фрагмент имени или логина в поле слева. Когда другой пользователь примет ваш запрос, появится кнопка «Написать».
              </p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
