import { useEffect, useState } from "react";
import { Button, Input, Switch } from "@maxhub/max-ui";

import { api } from "../../api/client";
import type { ChatRow, FriendEntry } from "../../api/types";
import { Avatar, getAvatarSeed } from "../../components/Avatar";
import { IconClose } from "../../components/Icon";
import { formatApiError } from "../../utils/formatApiError";

type Props = {
  open: boolean;
  onClose: () => void;
  onCreated: (chat: ChatRow) => void;
};

export function CreateChatModal({ open, onClose, onCreated }: Props) {
  const [kind, setKind] = useState<"direct" | "group">("direct");
  const [title, setTitle] = useState("");
  const [friends, setFriends] = useState<FriendEntry[]>([]);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setKind("direct");
    setTitle("");
    setSelected(new Set());
    setError(null);
    void api
      .get<FriendEntry[]>("/api/friends/")
      .then(({ data }) => setFriends(data))
      .catch(() => setFriends([]));
  }, [open]);

  if (!open) return null;

  function toggle(id: number) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      if (kind === "direct") {
        const ids = Array.from(selected);
        if (ids.length !== 1) {
          setError("Выберите одного собеседника.");
          setBusy(false);
          return;
        }
        const { data } = await api.post<ChatRow>("/api/chats/direct/", { user_id: ids[0] });
        onCreated(data);
        onClose();
      } else {
        if (!title.trim()) {
          setError("Введите название группы.");
          setBusy(false);
          return;
        }
        const { data } = await api.post<ChatRow>("/api/chats/", {
          title: title.trim(),
          is_group: true,
          member_ids: Array.from(selected),
        });
        onCreated(data);
        onClose();
      }
    } catch (e) {
      setError(formatApiError(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="yx-modal-backdrop" onClick={onClose}>
      <div className="yx-modal" onClick={(e) => e.stopPropagation()}>
        <div className="yx-row-flex">
          <div className="yx-modal__title">Новый чат</div>
          <div className="yx-spacer" />
          <button type="button" className="yx-rail__btn" onClick={onClose} aria-label="Закрыть">
            <IconClose size={18} />
          </button>
        </div>
        <div className="yx-tabs" style={{ borderBottom: "none", padding: 0 }}>
          <button
            type="button"
            className={kind === "direct" ? "yx-tabs__btn yx-tabs__btn--active" : "yx-tabs__btn"}
            onClick={() => setKind("direct")}
          >
            Личный
          </button>
          <button
            type="button"
            className={kind === "group" ? "yx-tabs__btn yx-tabs__btn--active" : "yx-tabs__btn"}
            onClick={() => setKind("group")}
          >
            Группа
          </button>
        </div>

        {kind === "group" ? (
          <div className="yx-field">
            <Input
              placeholder="Название группы"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
        ) : null}

        <div className="yx-section-title" style={{ margin: 0 }}>
          {kind === "direct" ? "Выберите собеседника" : "Добавить участников"}
        </div>
        <div style={{ maxHeight: 280, overflow: "auto", display: "flex", flexDirection: "column", gap: 4 }}>
          {friends.length === 0 ? (
            <div className="yx-row__subtitle" style={{ padding: 12 }}>
              Сначала добавьте друзей во вкладке «Контакты».
            </div>
          ) : (
            friends.map((f) => {
              const checked = selected.has(f.user.id);
              return (
                <button
                  type="button"
                  key={f.friendship_id}
                  onClick={() => {
                    if (kind === "direct") {
                      setSelected(new Set([f.user.id]));
                    } else {
                      toggle(f.user.id);
                    }
                  }}
                  className={checked ? "yx-row yx-row--active" : "yx-row"}
                  style={{ width: "100%", border: "none", background: "transparent", textAlign: "left" }}
                >
                  <Avatar
                    seed={getAvatarSeed(f.user)}
                    name={f.user.display_name || f.user.username}
                    url={f.user.avatar_url ?? null}
                    size={36}
                  />
                  <div className="yx-row__body">
                    <div className="yx-row__title">{f.user.display_name || f.user.username}</div>
                    <div className="yx-row__subtitle">@{f.user.username}</div>
                  </div>
                  <Switch
                    checked={checked}
                    onChange={() => {
                      /* parent handles via outer button click */
                    }}
                    onClick={(e) => e.stopPropagation()}
                  />
                </button>
              );
            })
          )}
        </div>

        {error ? (
          <div className="yx-callout yx-callout--error">{error}</div>
        ) : null}

        <div className="yx-row-flex">
          <div className="yx-spacer" />
          <Button mode="secondary" size="medium" onClick={onClose}>
            Отмена
          </Button>
          <Button
            mode="primary"
            size="medium"
            disabled={busy}
            onClick={() => void submit()}
          >
            {busy ? "Создание…" : "Создать"}
          </Button>
        </div>
      </div>
    </div>
  );
}
