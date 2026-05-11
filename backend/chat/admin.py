from django.contrib import admin

from .models import Chat, Membership


class MembershipInline(admin.TabularInline):
    model = Membership
    extra = 0


@admin.register(Chat)
class ChatAdmin(admin.ModelAdmin):
    list_display = ("id", "title", "is_group", "created_at")
    inlines = [MembershipInline]


@admin.register(Membership)
class MembershipAdmin(admin.ModelAdmin):
    list_display = ("user", "chat", "role", "joined_at")
