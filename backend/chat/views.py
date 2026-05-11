import logging
from uuid import UUID

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.contrib.auth import get_user_model
from django.db import transaction
from django.db.models import Count
from django.shortcuts import get_object_or_404
from rest_framework import generics, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.serializers import UserSerializer

from .mentions import parse_mention_handles
from .models import Chat, Membership
from .serializers import (
    ChatCreateSerializer,
    ChatSerializer,
    ChatUpdateSerializer,
    MembershipCreateSerializer,
    MembershipSerializer,
    MessageCreateSerializer,
)
from . import scylla_store

User = get_user_model()
logger = logging.getLogger(__name__)


class ChatListCreateView(generics.ListCreateAPIView):
    permission_classes = (IsAuthenticated,)

    def get_queryset(self):
        return (
            Chat.objects.filter(memberships__user=self.request.user)
            .distinct()
            .order_by("-created_at")
        )

    def get_serializer_class(self):
        if self.request.method == "POST":
            return ChatCreateSerializer
        return ChatSerializer

    def create(self, request, *args, **kwargs):
        ser = self.get_serializer(data=request.data)
        ser.is_valid(raise_exception=True)
        chat = ser.save()
        # Return the canonical Chat representation so clients have all fields.
        return Response(
            ChatSerializer(chat).data,
            status=status.HTTP_201_CREATED,
        )


class MessageListCreateView(APIView):
    permission_classes = (IsAuthenticated,)

    def get(self, request, chat_id):
        chat = get_object_or_404(Chat, pk=chat_id)
        if not Membership.objects.filter(user=request.user, chat=chat).exists():
            return Response(status=status.HTTP_403_FORBIDDEN)
        limit = min(int(request.query_params.get("limit", 50)), 200)
        before = request.query_params.get("before")
        before_uuid = UUID(before) if before else None
        try:
            rows = scylla_store.fetch_messages(chat.id, limit=limit, before_message_id=before_uuid)
        except Exception:
            return Response(
                {"detail": "Message store unavailable. Start Scylla and run init_scylla."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        return Response({"results": rows})

    def post(self, request, chat_id):
        chat = get_object_or_404(Chat, pk=chat_id)
        if not Membership.objects.filter(user=request.user, chat=chat).exists():
            return Response(status=status.HTTP_403_FORBIDDEN)
        ser = MessageCreateSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        body = ser.validated_data["body"]
        handles = parse_mention_handles(body)
        member_usernames = set(
            Membership.objects.filter(chat=chat).values_list("user__username", flat=True)
        )
        mentions_resolved = [h for h in handles if h in member_usernames]
        try:
            mid = scylla_store.insert_message(
                chat.id,
                request.user.id,
                body,
                mentions_resolved,
            )
        except Exception:
            return Response(
                {"detail": "Message store unavailable."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        payload = {
            "type": "new_message",
            "chat_id": str(chat.id),
            "message_id": str(mid),
            "user": UserSerializer(request.user).data,
            "body": body,
            "mentions": mentions_resolved,
        }
        channel_layer = get_channel_layer()
        async_to_sync(channel_layer.group_send)(
            f"chat_{chat.id}",
            {"type": "chat.message", "payload": payload},
        )
        return Response(payload, status=status.HTTP_201_CREATED)


def _broadcast_chat_event(chat_id, payload: dict) -> None:
    """Best-effort fan-out of a control event to a chat's WS group."""
    try:
        channel_layer = get_channel_layer()
        if channel_layer is None:
            return
        async_to_sync(channel_layer.group_send)(
            f"chat_{chat_id}",
            {"type": "chat.message", "payload": payload},
        )
    except Exception as exc:  # pragma: no cover - best-effort
        logger.warning("WS broadcast failed for chat=%s: %s", chat_id, exc)


class ChatDetailView(APIView):
    """GET / PATCH / DELETE on a single chat.

    - GET: any current member.
    - PATCH (owner/admin): update title / avatar_url.
    - DELETE: owner deletes the whole chat (group); other members "leave"
      their own membership; the last leaver also deletes the chat.
    """

    permission_classes = (IsAuthenticated,)

    def _get_chat(self, pk):
        return get_object_or_404(Chat, pk=pk)

    def get(self, request, pk):
        chat = self._get_chat(pk)
        if not Membership.objects.filter(chat=chat, user=request.user).exists():
            return Response(status=status.HTTP_404_NOT_FOUND)
        return Response(ChatSerializer(chat).data)

    def patch(self, request, pk):
        chat = self._get_chat(pk)
        actor = Membership.objects.filter(chat=chat, user=request.user).first()
        if not actor:
            return Response(status=status.HTTP_403_FORBIDDEN)
        if actor.role not in (Membership.Role.OWNER, Membership.Role.ADMIN):
            return Response(
                {"detail": "Только владелец/админ могут редактировать чат."},
                status=status.HTTP_403_FORBIDDEN,
            )
        if chat.is_saved:
            return Response(
                {"detail": "«Избранное» нельзя редактировать."},
                status=status.HTTP_403_FORBIDDEN,
            )
        ser = ChatUpdateSerializer(instance=chat, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        ser.save()
        return Response(ChatSerializer(chat).data)

    def delete(self, request, pk):
        chat = self._get_chat(pk)
        actor = Membership.objects.filter(chat=chat, user=request.user).first()
        if not actor:
            return Response(status=status.HTTP_403_FORBIDDEN)
        if chat.is_saved:
            return Response(
                {"detail": "Нельзя удалить «Избранное»."},
                status=status.HTTP_403_FORBIDDEN,
            )

        is_owner_of_group = chat.is_group and actor.role == Membership.Role.OWNER

        if is_owner_of_group:
            chat_id = chat.id
            with transaction.atomic():
                chat.delete()
            try:
                scylla_store.delete_chat_messages(chat_id)
            except Exception as exc:
                logger.warning("Scylla delete_chat_messages failed: %s", exc)
            _broadcast_chat_event(
                chat_id,
                {"type": "chat_deleted", "chat_id": str(chat_id)},
            )
            return Response(status=status.HTTP_204_NO_CONTENT)

        # Non-owner of group OR direct chat → leave & maybe purge.
        with transaction.atomic():
            actor.delete()
            remaining = Membership.objects.filter(chat=chat).count()
            if remaining == 0:
                chat_id = chat.id
                chat.delete()
                try:
                    scylla_store.delete_chat_messages(chat_id)
                except Exception as exc:
                    logger.warning("Scylla delete_chat_messages failed: %s", exc)
                _broadcast_chat_event(
                    chat_id,
                    {"type": "chat_deleted", "chat_id": str(chat_id)},
                )
            else:
                _broadcast_chat_event(
                    chat.id,
                    {
                        "type": "member_left",
                        "chat_id": str(chat.id),
                        "user_id": request.user.id,
                    },
                )
        return Response(status=status.HTTP_204_NO_CONTENT)


class SavedChatView(APIView):
    """GET /api/chats/saved/ — get-or-create the user's «Избранное» chat."""

    permission_classes = (IsAuthenticated,)

    def get(self, request):
        chat = (
            Chat.objects.filter(
                is_saved=True,
                memberships__user=request.user,
            )
            .distinct()
            .first()
        )
        if chat is None:
            with transaction.atomic():
                chat = Chat.objects.create(
                    title="Избранное",
                    is_group=False,
                    is_saved=True,
                    created_by=request.user,
                )
                Membership.objects.create(
                    user=request.user,
                    chat=chat,
                    role=Membership.Role.OWNER,
                )
            logger.info("Saved chat created for user=%s id=%s", request.user.id, chat.id)
        return Response(ChatSerializer(chat).data)


class MessageDeleteView(APIView):
    """DELETE /api/chats/<chat_id>/messages/<message_id>/ — author or owner/admin."""

    permission_classes = (IsAuthenticated,)

    def delete(self, request, chat_id, message_id: UUID):
        chat = get_object_or_404(Chat, pk=chat_id)
        actor = Membership.objects.filter(chat=chat, user=request.user).first()
        if not actor:
            return Response(status=status.HTTP_403_FORBIDDEN)
        try:
            row = scylla_store.fetch_message(chat.id, message_id)
        except Exception:
            return Response(
                {"detail": "Message store unavailable."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        if row is None:
            return Response(status=status.HTTP_404_NOT_FOUND)
        is_author = row.get("user_id") == request.user.id
        is_mod = actor.role in (Membership.Role.OWNER, Membership.Role.ADMIN)
        if not (is_author or is_mod):
            return Response(
                {"detail": "Можно удалять только свои сообщения."},
                status=status.HTTP_403_FORBIDDEN,
            )
        try:
            scylla_store.delete_message(chat.id, message_id)
        except Exception:
            return Response(
                {"detail": "Message store unavailable."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        _broadcast_chat_event(
            chat.id,
            {
                "type": "message_deleted",
                "chat_id": str(chat.id),
                "message_id": str(message_id),
            },
        )
        return Response(status=status.HTTP_204_NO_CONTENT)


def _ensure_member(chat: Chat, user):
    if not Membership.objects.filter(chat=chat, user=user).exists():
        return False
    return True


class ChatMembersView(APIView):
    """GET / POST /api/chats/<uuid>/members/."""

    permission_classes = (IsAuthenticated,)

    def get(self, request, chat_id):
        chat = get_object_or_404(Chat, pk=chat_id)
        if not _ensure_member(chat, request.user):
            return Response(status=status.HTTP_403_FORBIDDEN)
        rows = chat.memberships.select_related("user").order_by("joined_at")
        return Response(MembershipSerializer(rows, many=True).data)

    def post(self, request, chat_id):
        chat = get_object_or_404(Chat, pk=chat_id)
        actor = Membership.objects.filter(chat=chat, user=request.user).first()
        if not actor:
            return Response(status=status.HTTP_403_FORBIDDEN)
        if actor.role not in (Membership.Role.OWNER, Membership.Role.ADMIN):
            return Response(
                {"detail": "Только владелец/админ могут добавлять участников."},
                status=status.HTTP_403_FORBIDDEN,
            )
        ser = MembershipCreateSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        target = get_object_or_404(User, pk=ser.validated_data["user_id"])
        membership, created = Membership.objects.get_or_create(
            chat=chat,
            user=target,
            defaults={"role": ser.validated_data.get("role", Membership.Role.MEMBER)},
        )
        return Response(
            MembershipSerializer(membership).data,
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class ChatMemberDeleteView(APIView):
    """DELETE /api/chats/<uuid>/members/<user_id>/ — remove participant."""

    permission_classes = (IsAuthenticated,)

    def delete(self, request, chat_id, user_id: int):
        chat = get_object_or_404(Chat, pk=chat_id)
        actor = Membership.objects.filter(chat=chat, user=request.user).first()
        if not actor:
            return Response(status=status.HTTP_403_FORBIDDEN)
        target = Membership.objects.filter(chat=chat, user_id=user_id).first()
        if not target:
            return Response(status=status.HTTP_404_NOT_FOUND)
        if target.user_id != request.user.id and actor.role not in (
            Membership.Role.OWNER,
            Membership.Role.ADMIN,
        ):
            return Response(
                {"detail": "Только владелец/админ могут удалять других участников."},
                status=status.HTTP_403_FORBIDDEN,
            )
        if target.role == Membership.Role.OWNER:
            return Response(
                {"detail": "Нельзя удалить владельца чата."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        target.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class DirectChatView(APIView):
    """POST /api/chats/direct/ {user_id} — get-or-create personal 1:1 chat."""

    permission_classes = (IsAuthenticated,)

    def post(self, request):
        target_id = request.data.get("user_id")
        if target_id is None:
            return Response(
                {"user_id": "Обязательное поле."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            target_id = int(target_id)
        except (TypeError, ValueError):
            return Response(
                {"user_id": "Должно быть числом."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if target_id == request.user.id:
            return Response(
                {"detail": "Нельзя создать чат с самим собой."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        target = get_object_or_404(User, pk=target_id)

        existing = (
            Chat.objects.filter(is_group=False, memberships__user=request.user)
            .filter(memberships__user=target)
            .annotate(_mc=Count("memberships"))
            .filter(_mc=2)
            .first()
        )
        if existing:
            return Response(
                ChatSerializer(existing).data,
                status=status.HTTP_200_OK,
            )

        with transaction.atomic():
            chat = Chat.objects.create(
                title="",
                is_group=False,
                created_by=request.user,
            )
            Membership.objects.create(
                user=request.user, chat=chat, role=Membership.Role.OWNER,
            )
            Membership.objects.create(
                user=target, chat=chat, role=Membership.Role.MEMBER,
            )
        logger.info(
            "Direct chat created: %s between %s and %s",
            chat.id, request.user.id, target.id,
        )
        return Response(
            ChatSerializer(chat).data,
            status=status.HTTP_201_CREATED,
        )
