import { useEffect, useState } from "react";
import { Button, Input } from "@maxhub/max-ui";

import { api } from "../../api/client";
import type { ChatRow, Membership } from "../../api/types";
import { useAuth } from "../../auth/AuthContext";
import { Avatar, getAvatarSeed } from "../../components/Avatar";
import { IconClose, IconTrash } from "../../components/Icon";
import { formatApiError } from "../../utils/formatApiError";

type Props = {
  open: boolean;
  chat: ChatRow;
  onClose: () => void;
  onChatUpdated: (chat: ChatRow) => void;
  onChatRemoved: () => void;
};

export function ChatSettingsModal({
  open,
  chat,
  onClose,
  onChatUpdated,
  onChatRemoved,
}: Props) {
  const { user } = useAuth();
  const [members, setMembers] = useState<Membership[]>([]);
  const [title, setTitle] = useState(chat.title ?? "");
  const [avatarUrl, setAvatarUrl] = useState(chat.avatar_url ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<null | "delete" | "leave">(null);

  useEffect(() => {
    if (!open) return;
    setTitle(chat.title ?? "");
    setAvatarUrl(chat.avatar_url ?? "");
    setError(null);
    setConfirm(null);
    void api
      .get<Membership[]>(`/api/chats/${chat.id}/members/`)
      .then(({ data }) => setMembers(data))
      .catch(() => setMembers([]));
  }, [open, chat.id, chat.title, chat.avatar_url]);

  if (!open) return null;

  const me = members.find((m) => m.user.id === user?.id) ?? null;
  const isOwner = me?.role === "owner";
  const isAdmin = me?.role === "admin";
  const canEdit = (isOwner || isAdmin) && !chat.is_saved;
  const canRemoveMembers = (isOwner || isAdmin) && chat.is_group;
  const canDeleteChat = isOwner && chat.is_group && !chat.is_saved;
  const canLeave = chat.is_group && !chat.is_saved && !isOwner && me !== null;

  async function saveMeta() {
    if (!canEdit) return;
    setBusy(true);
    setError(null);
    try {
      const payload: Record<string, unknown> = {};
      if (title.trim() !== (chat.title ?? "")) payload.title = title.trim();
      const trimmedAvatar = avatarUrl.trim();
      if ((trimmedAvatar || null) !== (chat.avatar_url ?? null)) {
        payload.avatar_url = trimmedAvatar || null;
      }
      if (Object.keys(payload).length === 0) {
        setBusy(false);
        return;
      }
      const { data } = await api.patch<ChatRow>(`/api/chats/${chat.id}/`, payload);
      onChatUpdated(data);
    } catch (e) {
      setError(formatApiError(e));
    } finally {
      setBusy(false);
    }
  }

  async function removeMember(membershipUserId: number) {
    setError(null);
    try {
      await api.delete(`/api/chats/${chat.id}/members/${membershipUserId}/`);
      setMembers((prev) => prev.filter((m) => m.user.id !== membershipUserId));
    } catch (e) {
      setError(formatApiError(e));
    }
  }

  async function deleteChat() {
    setBusy(true);
    setError(null);
    try {
      await api.delete(`/api/chats/${chat.id}/`);
      onChatRemoved();
    } catch (e) {
      setError(formatApiError(e));
      setBusy(false);
    }
  }

  const heading = chat.is_saved
    ? "«Избранное»"
    : chat.is_group
      ? "Настройки группы"
      : "Настройки диалога";

  return (
    <div className="yx-modal-backdrop" onClick={onClose}>
      <div
        className="yx-modal"
        onClick={(e) => e.stopPropagation()}
        style={{ width: "min(520px, 100%)" }}
      >
        <div className="yx-row-flex">
          <div className="yx-modal__title">{heading}</div>
          <div className="yx-spacer" />
          <button
            type="button"
            className="yx-rail__btn"
            onClick={onClose}
            aria-label="Закрыть"
          >
            <IconClose size={18} />
          </button>
        </div>

        {chat.is_saved ? (
          <p style={{ color: "var(--yx-text-secondary)", margin: 0 }}>
            Это ваше личное пространство для заметок. Сообщения видите только вы.
            Чат нельзя удалить или переименовать.
          </p>
        ) : null}

        {chat.is_group && !chat.is_saved ? (
          <>
            <div>
              <div className="yx-section-title">Название</div>
              <div className="yx-field">
                <Input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  disabled={!canEdit}
                  placeholder="Название группы"
                />
              </div>
            </div>
            <div>
              <div className="yx-section-title">Ссылка на аватар (необязательно)</div>
              <div className="yx-field">
                <Input
                  value={avatarUrl}
                  onChange={(e) => setAvatarUrl(e.target.value)}
                  disabled={!canEdit}
                  placeholder="https://…"
                />
              </div>
            </div>
            {canEdit ? (
              <div className="yx-row-flex">
                <div className="yx-spacer" />
                <Button
                  mode="primary"
                  size="medium"
                  disabled={busy}
                  onClick={() => void saveMeta()}
                >
                  Сохранить
                </Button>
              </div>
            ) : null}
          </>
        ) : null}

        <div>
          <div className="yx-section-title">
            Участники {members.length ? `· ${members.length}` : ""}
          </div>
          <div
            style={{
              maxHeight: 220,
              overflow: "auto",
              display: "flex",
              flexDirection: "column",
              gap: 4,
            }}
          >
            {members.map((m) => {
              const isSelf = m.user.id === user?.id;
              const canKick =
                canRemoveMembers && !isSelf && m.role !== "owner";
              return (
                <div
                  key={m.id}
                  className="yx-row"
                  style={{ cursor: "default" }}
                >
                  <Avatar
                    seed={getAvatarSeed(m.user)}
                    name={m.user.display_name || m.user.username}
                    url={m.user.avatar_url ?? null}
                    size={36}
                  />
                  <div className="yx-row__body">
                    <div className="yx-row__title">
                      {m.user.display_name || m.user.username}
                      {isSelf ? " · вы" : ""}
                    </div>
                    <div className="yx-row__subtitle">
                      @{m.user.username} · {ROLE_LABEL[m.role]}
                    </div>
                  </div>
                  {canKick ? (
                    <button
                      type="button"
                      className="yx-icon-btn"
                      title="Удалить из группы"
                      onClick={() => void removeMember(m.user.id)}
                    >
                      <IconTrash size={18} />
                    </button>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>

        {error ? (
          <div className="yx-callout yx-callout--error">{error}</div>
        ) : null}

        {(canDeleteChat || canLeave) && confirm === null ? (
          <div className="yx-confirm__actions">
            {canLeave ? (
              <Button
                mode="secondary"
                size="medium"
                onClick={() => setConfirm("leave")}
              >
                Покинуть
              </Button>
            ) : null}
            {canDeleteChat ? (
              <Button
                mode="secondary"
                appearance="negative"
                size="medium"
                onClick={() => setConfirm("delete")}
              >
                Удалить чат
              </Button>
            ) : null}
          </div>
        ) : null}

        {confirm !== null ? (
          <div
            style={{
              border: "1px solid var(--yx-border)",
              borderRadius: "var(--yx-radius-md)",
              padding: 12,
              background: "var(--yx-surface-hover)",
            }}
          >
            <div style={{ marginBottom: 10 }}>
              {confirm === "delete"
                ? "Удалить чат для всех участников? Это действие необратимо."
                : "Покинуть чат? Вы перестанете получать сообщения."}
            </div>
            <div className="yx-confirm__actions">
              <Button
                mode="secondary"
                size="medium"
                onClick={() => setConfirm(null)}
              >
                Отмена
              </Button>
              <Button
                mode="primary"
                appearance={confirm === "delete" ? "negative" : "themed"}
                size="medium"
                disabled={busy}
                onClick={() => void deleteChat()}
              >
                {confirm === "delete" ? "Удалить" : "Покинуть"}
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

const ROLE_LABEL: Record<Membership["role"], string> = {
  owner: "владелец",
  admin: "админ",
  member: "участник",
};
