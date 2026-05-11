"""Idempotently seed demo users (alice/bob/carol) plus a friendship and a group.

Use inside the container so it talks to the configured Postgres:

    podman compose exec web python manage.py seed_demo_users

Override password via env: ``DEMO_USER_PASSWORD=…``.
"""

from __future__ import annotations

import os

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from django.db import transaction

from chat.models import Chat, Membership
from social.models import Friendship

User = get_user_model()

DEMO_SPECS = [
    ("alice", "Алиса", "alice@example.com"),
    ("bob", "Боб", "bob@example.com"),
    ("carol", "Кэрол", "carol@example.com"),
]


class Command(BaseCommand):
    help = "Create demo users alice/bob/carol with a sample friendship and group chat."

    def handle(self, *args, **options):
        password = os.environ.get("DEMO_USER_PASSWORD", "demo-pass-1234")
        users: dict[str, User] = {}

        with transaction.atomic():
            for username, display, email in DEMO_SPECS:
                user, created = User.objects.get_or_create(
                    username=username,
                    defaults={"email": email, "display_name": display},
                )
                changed = False
                if not user.display_name:
                    user.display_name = display
                    changed = True
                if not user.email:
                    user.email = email
                    changed = True
                # Always (re)set password so seeds remain runnable.
                user.set_password(password)
                if changed:
                    user.save()
                else:
                    user.save(update_fields=["password"])
                users[username] = user
                self.stdout.write(
                    f"  user {'created' if created else 'updated'}: "
                    f"{username} ({display})"
                )

            self._ensure_friendship(users["alice"], users["bob"])
            self._ensure_demo_group(users)

        self.stdout.write(self.style.SUCCESS("Demo users ready."))
        self.stdout.write(f"  default password: {password}")
        self.stdout.write("  override via DEMO_USER_PASSWORD env var")

    def _ensure_friendship(self, a, b) -> None:
        existing = Friendship.objects.filter(user=a, friend=b).first() or Friendship.objects.filter(user=b, friend=a).first()
        if existing:
            if existing.status != Friendship.Status.ACCEPTED:
                existing.status = Friendship.Status.ACCEPTED
                existing.save(update_fields=["status"])
                self.stdout.write("  friendship alice<->bob: accepted (updated)")
            else:
                self.stdout.write("  friendship alice<->bob: already accepted")
            return
        Friendship.objects.create(
            user=a,
            friend=b,
            status=Friendship.Status.ACCEPTED,
        )
        self.stdout.write("  friendship alice<->bob: created (accepted)")

    def _ensure_demo_group(self, users: dict[str, User]) -> None:
        owner = users["alice"]
        chat = (
            Chat.objects.filter(
                title="Демо",
                is_group=True,
                created_by=owner,
            )
            .first()
        )
        if chat is None:
            chat = Chat.objects.create(
                title="Демо",
                is_group=True,
                created_by=owner,
            )
            Membership.objects.create(user=owner, chat=chat, role=Membership.Role.OWNER)
            self.stdout.write("  group «Демо»: created")
        else:
            self.stdout.write("  group «Демо»: already exists")

        for username in ("bob", "carol"):
            user = users[username]
            Membership.objects.get_or_create(
                chat=chat,
                user=user,
                defaults={"role": Membership.Role.MEMBER},
            )
