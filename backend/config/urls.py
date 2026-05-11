from django.contrib import admin
from django.urls import include, path

from accounts.urls import users_urlpatterns

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/auth/", include("accounts.urls")),
    path("api/users/", include((users_urlpatterns, "users"))),
    path("api/", include("chat.urls")),
    path("api/", include("social.urls")),
]
