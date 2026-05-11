from rest_framework import serializers

from accounts.serializers import UserPublicSerializer

from .models import Friendship


class FriendRequestSerializer(serializers.ModelSerializer):
    """Used for pending request listings; exposes the `from_user` (the requester)."""

    from_user = UserPublicSerializer(source="user", read_only=True)
    to_user = UserPublicSerializer(source="friend", read_only=True)

    class Meta:
        model = Friendship
        fields = ("id", "from_user", "to_user", "status", "created_at")


class FriendSerializer(serializers.Serializer):
    """Resolved 'friend' record from the perspective of the current user."""

    friendship_id = serializers.IntegerField()
    user = UserPublicSerializer()
    created_at = serializers.DateTimeField()


class FriendRequestCreateSerializer(serializers.Serializer):
    user_id = serializers.IntegerField()
