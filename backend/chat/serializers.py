from django.contrib.auth import get_user_model
from rest_framework import serializers

from accounts.serializers import UserPublicSerializer

from .models import Chat, Membership

User = get_user_model()


class ChatSerializer(serializers.ModelSerializer):
    members_count = serializers.SerializerMethodField()

    class Meta:
        model = Chat
        fields = (
            "id",
            "title",
            "is_group",
            "is_saved",
            "avatar_url",
            "created_at",
            "created_by",
            "members_count",
        )

    def get_members_count(self, obj: Chat) -> int:
        return obj.memberships.count()


class ChatCreateSerializer(serializers.ModelSerializer):
    member_ids = serializers.ListField(
        child=serializers.IntegerField(),
        required=False,
        write_only=True,
    )

    class Meta:
        model = Chat
        fields = ("title", "is_group", "avatar_url", "member_ids")

    def validate(self, attrs):
        is_group = attrs.get("is_group", False)
        member_ids = attrs.get("member_ids") or []
        if member_ids and not is_group:
            raise serializers.ValidationError(
                {"member_ids": "member_ids разрешён только для групповых чатов."}
            )
        return attrs

    def create(self, validated_data):
        request = self.context["request"]
        member_ids = validated_data.pop("member_ids", []) or []
        chat = Chat.objects.create(created_by=request.user, **validated_data)
        Membership.objects.create(
            user=request.user,
            chat=chat,
            role=Membership.Role.OWNER,
        )
        if member_ids:
            seen = {request.user.id}
            for uid in member_ids:
                if uid in seen:
                    continue
                seen.add(uid)
                if User.objects.filter(pk=uid).exists():
                    Membership.objects.get_or_create(
                        chat=chat,
                        user_id=uid,
                        defaults={"role": Membership.Role.MEMBER},
                    )
        return chat


class ChatUpdateSerializer(serializers.ModelSerializer):
    """PATCH /api/chats/<uuid>/ — owner/admin can rename or change avatar.

    Only `title` and `avatar_url` are mutable. `is_group`, `is_saved`, etc. are
    fixed for the lifetime of a chat.
    """

    class Meta:
        model = Chat
        fields = ("title", "avatar_url")
        extra_kwargs = {
            "title": {"required": False, "allow_blank": True},
            "avatar_url": {"required": False, "allow_blank": True, "allow_null": True},
        }


class MembershipSerializer(serializers.ModelSerializer):
    user = UserPublicSerializer(read_only=True)

    class Meta:
        model = Membership
        fields = ("id", "user", "role", "joined_at")


class MembershipCreateSerializer(serializers.Serializer):
    user_id = serializers.IntegerField()
    role = serializers.ChoiceField(
        choices=Membership.Role.choices,
        required=False,
        default=Membership.Role.MEMBER,
    )


class MessageCreateSerializer(serializers.Serializer):
    body = serializers.CharField(max_length=8000)
