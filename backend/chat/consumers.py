from urllib.parse import parse_qs
from uuid import UUID

from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncJsonWebsocketConsumer
from django.contrib.auth import get_user_model
from rest_framework_simplejwt.exceptions import InvalidToken, TokenError
from rest_framework_simplejwt.tokens import AccessToken

from chat.models import Membership

User = get_user_model()


@database_sync_to_async
def get_user_from_token(token_string: str):
    try:
        token = AccessToken(token_string)
        uid = token["user_id"]
        return User.objects.get(pk=uid)
    except (User.DoesNotExist, TokenError, InvalidToken, KeyError):
        return None


@database_sync_to_async
def user_in_chat(user, chat_id: str) -> bool:
    try:
        cid = UUID(chat_id)
    except ValueError:
        return False
    return Membership.objects.filter(user=user, chat_id=cid).exists()


class ChatConsumer(AsyncJsonWebsocketConsumer):
    async def connect(self):
        self.chat_id = self.scope["url_route"]["kwargs"]["chat_id"]
        raw_qs = self.scope.get("query_string") or b""
        qs = parse_qs(raw_qs.decode())
        token = (qs.get("token") or [None])[0]
        if not token:
            await self.close(code=4401)
            return
        user = await get_user_from_token(token)
        if not user:
            await self.close(code=4401)
            return
        if not await user_in_chat(user, self.chat_id):
            await self.close(code=4403)
            return
        self.group_name = f"chat_{self.chat_id}"
        await self.channel_layer.group_add(self.group_name, self.channel_name)
        await self.accept()

    async def disconnect(self, code):
        if hasattr(self, "group_name"):
            await self.channel_layer.group_discard(self.group_name, self.channel_name)

    async def chat_message(self, event):
        await self.send_json(event["payload"])
