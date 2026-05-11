import type { ChatRow, PublicUser } from "../../api/types";
import type { UserMe } from "../../auth/AuthContext";

/** Returns a human title for a chat. For 1:1 chats we use the other member's name. */
export function chatDisplayTitle(
  chat: ChatRow,
  me: UserMe | null,
  membersByChatId?: Map<string, PublicUser[]>,
): string {
  if (chat.is_saved) return "Избранное";
  if (chat.title) return chat.title;
  if (!chat.is_group && me) {
    const list = membersByChatId?.get(chat.id);
    const other = list?.find((u) => u.id !== me.id);
    if (other) return other.display_name || other.username;
  }
  return chat.is_group ? "Группа" : "Диалог";
}

export function chatAvatarSeed(chat: ChatRow): string {
  return `chat:${chat.id}`;
}

export function formatRelativeTime(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  const now = Date.now();
  const diff = now - date.getTime();
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;
  if (diff < minute) return "сейчас";
  if (diff < hour) return `${Math.floor(diff / minute)} мин`;
  if (diff < day) return `${Math.floor(diff / hour)} ч`;
  if (diff < 7 * day) return `${Math.floor(diff / day)} д`;
  return date.toLocaleDateString();
}
