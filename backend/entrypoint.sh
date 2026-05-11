#!/bin/sh
set -e
echo "Waiting for Postgres..."
for i in 1 2 3 4 5 6 7 8 9 10; do
  python -c "import socket; s=socket.socket(); s.settimeout(2); s.connect(('${DB_HOST:-db}',int('${DB_PORT:-5432}'))); s.close()" 2>/dev/null && break
  echo "  retry $i..."
  sleep 2
done
echo "Collecting static files..."
python manage.py collectstatic --noinput
echo "Migrations..."
python manage.py migrate --noinput
echo "Scylla schema (best effort, after short wait)..."
sleep 5
for i in 1 2 3 4 5 6 7 8 9 10; do
  python manage.py init_scylla && break
  echo "  init_scylla retry $i..."
  sleep 3
done
exec "$@"
