from django.contrib.auth.models import AbstractUser
from django.db import models


class User(AbstractUser):
    display_name = models.CharField(max_length=150, blank=True)
    # Avatar is just a URL pointer; clients render initials when blank.
    avatar_url = models.CharField(max_length=500, blank=True, null=True)

    def __str__(self) -> str:
        return self.display_name or self.username
