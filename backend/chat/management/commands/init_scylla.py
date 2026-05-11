from django.core.management.base import BaseCommand

from chat.scylla_store import bootstrap_schema


class Command(BaseCommand):
    help = "Create Scylla keyspace and messages table if they do not exist."

    def handle(self, *args, **options):
        self.stdout.write("Initializing Scylla schema...")
        bootstrap_schema()
        self.stdout.write(self.style.SUCCESS("Scylla schema OK."))
