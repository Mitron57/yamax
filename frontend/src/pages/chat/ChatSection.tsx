import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import { api } from "../../api/client";
import type { ChatRow } from "../../api/types";
import { ChatListColumn } from "./ChatListColumn";
import { Conversation } from "./Conversation";

export function ChatSection() {
  const { chatId } = useParams();
  const navigate = useNavigate();
  const [chats, setChats] = useState<ChatRow[]>([]);
  const [loaded, setLoaded] = useState(false);

  const loadChats = useCallback(async () => {
    const { data } = await api.get<ChatRow[]>("/api/chats/");
    setChats(data);
    setLoaded(true);
  }, []);

  useEffect(() => {
    void loadChats();
  }, [loadChats]);

  // Ensure the user's «Избранное» chat exists; merge into the list.
  useEffect(() => {
    let cancelled = false;
    void api
      .get<ChatRow>("/api/chats/saved/")
      .then(({ data }) => {
        if (cancelled) return;
        setChats((prev) => {
          if (prev.find((c) => c.id === data.id)) return prev;
          return [data, ...prev];
        });
      })
      .catch(() => {
        /* ignore — saved is best-effort and shouldn't block the list */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleChatUpdated = useCallback((updated: ChatRow) => {
    setChats((prev) => prev.map((c) => (c.id === updated.id ? { ...c, ...updated } : c)));
  }, []);

  const handleChatRemoved = useCallback(
    (removedId: string) => {
      setChats((prev) => prev.filter((c) => c.id !== removedId));
      if (chatId === removedId) {
        navigate("/app/chats");
      }
    },
    [chatId, navigate],
  );

  const activeChat = chatId ? chats.find((c) => c.id === chatId) ?? null : null;

  return (
    <div className="yx-pane">
      <ChatListColumn
        chats={chats}
        onChatsChange={setChats}
        onChatRemoved={handleChatRemoved}
      />
      {activeChat ? (
        <Conversation
          key={activeChat.id}
          chat={activeChat}
          onChatUpdated={handleChatUpdated}
          onChatRemoved={handleChatRemoved}
        />
      ) : (
        <div className="yx-pane__detail">
          <div className="yx-chat-empty">
            {loaded
              ? "Выберите чат слева или создайте новый."
              : "Загрузка чатов…"}
          </div>
        </div>
      )}
    </div>
  );
}
