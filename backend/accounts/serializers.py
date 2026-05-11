from django.contrib.auth import get_user_model
from rest_framework import serializers

User = get_user_model()


class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ("id", "username", "email", "display_name", "avatar_url")
        read_only_fields = ("id", "username", "email")


class UserPublicSerializer(serializers.ModelSerializer):
    """Trimmed view exposed in search / contact lists."""

    class Meta:
        model = User
        fields = ("id", "username", "display_name", "avatar_url")


class UserMeUpdateSerializer(serializers.ModelSerializer):
    """Only mutable fields; email/username are immutable for now."""

    class Meta:
        model = User
        fields = ("display_name", "avatar_url")
        extra_kwargs = {
            "display_name": {"required": False, "allow_blank": True},
            "avatar_url": {"required": False, "allow_blank": True, "allow_null": True},
        }


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=8)
    email = serializers.EmailField(required=False, allow_blank=True, default="")

    class Meta:
        model = User
        fields = ("username", "password", "email", "display_name")

    def create(self, validated_data):
        password = validated_data.pop("password")
        user = User(**validated_data)
        user.set_password(password)
        user.save()
        return user
