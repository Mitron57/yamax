from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView

from .views import (
    MeView,
    RegisterView,
    UserDetailView,
    UserSearchView,
    YamaxTokenObtainPairView,
)

# Mounted under /api/auth/ in config/urls.py — also re-exposed at /api/users/ there.
urlpatterns = [
    path("register/", RegisterView.as_view(), name="auth-register"),
    path("token/", YamaxTokenObtainPairView.as_view(), name="token_obtain_pair"),
    path("token/refresh/", TokenRefreshView.as_view(), name="token_refresh"),
    path("me/", MeView.as_view(), name="auth-me"),
]

# Standalone users endpoints (mounted at /api/users/).
users_urlpatterns = [
    path("", UserSearchView.as_view(), name="users-list"),
    path("<int:pk>/", UserDetailView.as_view(), name="users-detail"),
]
