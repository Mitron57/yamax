import logging

from django.contrib.auth import get_user_model
from django.db import IntegrityError
from django.db.models import Q
from django.shortcuts import get_object_or_404
from rest_framework import generics, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Friendship
from .serializers import (
    FriendRequestCreateSerializer,
    FriendRequestSerializer,
    FriendSerializer,
)

User = get_user_model()
logger = logging.getLogger(__name__)


def _friend_row_for(viewer, friendship: Friendship):
    """Return the 'other side' user of a friendship row from viewer's perspective."""

    other = friendship.friend if friendship.user_id == viewer.id else friendship.user
    return {
        "friendship_id": friendship.id,
        "user": other,
        "created_at": friendship.created_at,
    }


class FriendsListView(APIView):
    """GET /api/friends/ — list accepted friends for current user."""

    permission_classes = (IsAuthenticated,)

    def get(self, request):
        u = request.user
        rows = (
            Friendship.objects.filter(status=Friendship.Status.ACCEPTED)
            .filter(Q(user=u) | Q(friend=u))
            .select_related("user", "friend")
            .order_by("-created_at")
        )
        data = [_friend_row_for(u, f) for f in rows]
        return Response(FriendSerializer(data, many=True).data)


class FriendRequestsListCreateView(APIView):
    """GET/POST /api/friends/requests/.

    GET  — pending requests *incoming* to current user.
    POST — body {"user_id": <int>} create new pending request.
    """

    permission_classes = (IsAuthenticated,)

    def get(self, request):
        rows = (
            Friendship.objects.filter(
                friend=request.user,
                status=Friendship.Status.PENDING,
            )
            .select_related("user", "friend")
            .order_by("-created_at")
        )
        return Response(FriendRequestSerializer(rows, many=True).data)

    def post(self, request):
        ser = FriendRequestCreateSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        target_id = ser.validated_data["user_id"]
        if target_id == request.user.id:
            return Response(
                {"detail": "Нельзя отправить запрос самому себе."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        target = get_object_or_404(User, pk=target_id)

        # Already friends?
        existing_accepted = Friendship.objects.filter(
            status=Friendship.Status.ACCEPTED,
        ).filter(
            Q(user=request.user, friend=target) | Q(user=target, friend=request.user),
        ).first()
        if existing_accepted:
            return Response(
                FriendRequestSerializer(existing_accepted).data,
                status=status.HTTP_200_OK,
            )

        # If target previously requested current user — accept that one instead.
        reverse_pending = Friendship.objects.filter(
            user=target, friend=request.user, status=Friendship.Status.PENDING,
        ).first()
        if reverse_pending:
            reverse_pending.status = Friendship.Status.ACCEPTED
            reverse_pending.save(update_fields=["status"])
            logger.info(
                "Friendship auto-accepted via reverse request: %s",
                reverse_pending.id,
            )
            return Response(
                FriendRequestSerializer(reverse_pending).data,
                status=status.HTTP_200_OK,
            )

        try:
            fr = Friendship.objects.create(
                user=request.user,
                friend=target,
                status=Friendship.Status.PENDING,
            )
        except IntegrityError:
            existing = Friendship.objects.filter(
                user=request.user, friend=target,
            ).first()
            if existing:
                return Response(
                    FriendRequestSerializer(existing).data,
                    status=status.HTTP_200_OK,
                )
            raise
        logger.info("Friend request created: %s -> %s", request.user.id, target.id)
        return Response(
            FriendRequestSerializer(fr).data,
            status=status.HTTP_201_CREATED,
        )


class FriendRequestAcceptView(APIView):
    """POST /api/friends/requests/<id>/accept/"""

    permission_classes = (IsAuthenticated,)

    def post(self, request, pk: int):
        fr = get_object_or_404(Friendship, pk=pk, friend=request.user)
        if fr.status != Friendship.Status.PENDING:
            return Response(
                {"detail": "Запрос уже обработан."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        fr.status = Friendship.Status.ACCEPTED
        fr.save(update_fields=["status"])
        return Response(FriendRequestSerializer(fr).data)


class FriendRequestDeclineView(APIView):
    """POST /api/friends/requests/<id>/decline/"""

    permission_classes = (IsAuthenticated,)

    def post(self, request, pk: int):
        fr = get_object_or_404(Friendship, pk=pk, friend=request.user)
        if fr.status != Friendship.Status.PENDING:
            return Response(
                {"detail": "Запрос уже обработан."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        fr.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class FriendDeleteView(generics.DestroyAPIView):
    """DELETE /api/friends/<id>/ — remove friend by friendship id (any side)."""

    permission_classes = (IsAuthenticated,)
    lookup_field = "pk"

    def get_queryset(self):
        u = self.request.user
        return Friendship.objects.filter(Q(user=u) | Q(friend=u))
