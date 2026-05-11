from django.urls import path

from .views import (
    FriendDeleteView,
    FriendRequestAcceptView,
    FriendRequestDeclineView,
    FriendRequestsListCreateView,
    FriendsListView,
)

urlpatterns = [
    path("friends/", FriendsListView.as_view(), name="friends-list"),
    path("friends/requests/", FriendRequestsListCreateView.as_view(), name="friend-requests"),
    path(
        "friends/requests/<int:pk>/accept/",
        FriendRequestAcceptView.as_view(),
        name="friend-request-accept",
    ),
    path(
        "friends/requests/<int:pk>/decline/",
        FriendRequestDeclineView.as_view(),
        name="friend-request-decline",
    ),
    path("friends/<int:pk>/", FriendDeleteView.as_view(), name="friend-delete"),
]
