import logging

from django.contrib.auth import get_user_model
from django.db.models import Q
from rest_framework import generics, permissions, status
from rest_framework.exceptions import ValidationError
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.views import TokenObtainPairView

from .serializers import (
    RegisterSerializer,
    UserMeUpdateSerializer,
    UserPublicSerializer,
    UserSerializer,
)

User = get_user_model()
logger = logging.getLogger(__name__)


class RegisterView(generics.CreateAPIView):
    queryset = User.objects.all()
    permission_classes = (permissions.AllowAny,)
    serializer_class = RegisterSerializer

    def create(self, request, *args, **kwargs):
        raw = request.data
        pwd = raw.get("password") or ""
        logger.info(
            "Register attempt: username=%r email=%r display_name=%r password_len=%s",
            raw.get("username"),
            raw.get("email"),
            raw.get("display_name"),
            len(pwd),
        )
        serializer = self.get_serializer(data=raw)
        try:
            serializer.is_valid(raise_exception=True)
        except ValidationError:
            logger.warning("Register validation failed: %s", serializer.errors)
            raise

        self.perform_create(serializer)
        user = serializer.instance
        logger.info(
            "Register success: id=%s username=%r",
            getattr(user, "pk", None),
            getattr(user, "username", None),
        )
        headers = self.get_success_headers(serializer.data)
        return Response(serializer.data, status=status.HTTP_201_CREATED, headers=headers)


class MeView(APIView):
    permission_classes = (IsAuthenticated,)

    def get(self, request):
        return Response(UserSerializer(request.user).data)

    def patch(self, request):
        serializer = UserMeUpdateSerializer(
            instance=request.user,
            data=request.data,
            partial=True,
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        logger.info(
            "User updated profile: id=%s fields=%s",
            request.user.id,
            list(serializer.validated_data.keys()),
        )
        return Response(UserSerializer(request.user).data)


class YamaxTokenObtainPairView(TokenObtainPairView):
    """JWT login — логируем попытки (без пароля)."""

    def post(self, request, *args, **kwargs):
        raw = request.data
        logger.info(
            "JWT login attempt: username=%r password_len=%s",
            raw.get("username"),
            len(raw.get("password") or ""),
        )
        response = super().post(request, *args, **kwargs)
        if response.status_code == status.HTTP_200_OK:
            logger.info("JWT login success: username=%r", raw.get("username"))
        else:
            logger.warning(
                "JWT login failed: status=%s body=%s",
                response.status_code,
                getattr(response, "data", None),
            )
        return response


class UsersPagination(PageNumberPagination):
    page_size = 20
    page_size_query_param = "page_size"
    max_page_size = 100


class UserSearchView(generics.ListAPIView):
    """GET /api/users/?q=<query> — search users by username/display_name."""

    serializer_class = UserPublicSerializer
    permission_classes = (IsAuthenticated,)
    pagination_class = UsersPagination

    def get_queryset(self):
        qs = User.objects.exclude(pk=self.request.user.pk).order_by("username")
        q = (self.request.query_params.get("q") or "").strip()
        if q:
            qs = qs.filter(
                Q(username__icontains=q) | Q(display_name__icontains=q)
            )
        return qs


class UserDetailView(generics.RetrieveAPIView):
    """GET /api/users/<id>/ — public profile."""

    queryset = User.objects.all()
    serializer_class = UserPublicSerializer
    permission_classes = (IsAuthenticated,)
