from django.conf import settings
from django.db import models


class Friendship(models.Model):
    """Directed row representing the friendship between `user` (requester) and `friend`.

    Statuses:
      - pending:  user sent a friend request to friend (not yet accepted).
      - accepted: friendship is confirmed; this row is canonical.
    Reverse direction is not stored separately; helpers accept lookups by either side.
    """

    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        ACCEPTED = "accepted", "Accepted"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="friendships_initiated",
    )
    friend = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="friendships_received",
    )
    status = models.CharField(
        max_length=16,
        choices=Status.choices,
        default=Status.PENDING,
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=("user", "friend"),
                name="uniq_friendship_user_friend",
            ),
        ]
        indexes = [
            models.Index(fields=("friend", "status")),
            models.Index(fields=("user", "status")),
        ]

    def __str__(self) -> str:
        return f"{self.user_id}->{self.friend_id} ({self.status})"
