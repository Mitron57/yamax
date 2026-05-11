from django.urls import path

from .views import (
    ChatDetailView,
    ChatListCreateView,
    ChatMemberDeleteView,
    ChatMembersView,
    DirectChatView,
    MessageDeleteView,
    MessageListCreateView,
    SavedChatView,
)

urlpatterns = [
    path("chats/", ChatListCreateView.as_view(), name="chat-list"),
    path("chats/saved/", SavedChatView.as_view(), name="chat-saved"),
    path("chats/direct/", DirectChatView.as_view(), name="chat-direct"),
    path("chats/<uuid:pk>/", ChatDetailView.as_view(), name="chat-detail"),
    path("chats/<uuid:chat_id>/messages/", MessageListCreateView.as_view(), name="chat-messages"),
    path(
        "chats/<uuid:chat_id>/messages/<uuid:message_id>/",
        MessageDeleteView.as_view(),
        name="chat-message-delete",
    ),
    path("chats/<uuid:chat_id>/members/", ChatMembersView.as_view(), name="chat-members"),
    path(
        "chats/<uuid:chat_id>/members/<int:user_id>/",
        ChatMemberDeleteView.as_view(),
        name="chat-member-delete",
    ),
]
