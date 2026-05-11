# Yamax — учебный мессенджер (Django + React)

Монорепозиторий: **backend/** (Django 5, DRF, Channels, PostgreSQL, ScyllaDB, Redis), **frontend/** (Vite, React 18, `@maxhub/max-ui`, `@yandex/ui`).

## Требования

- Python 3.12+ и виртуальное окружение (в корне курса: `course/venv`).
- Node.js 20+ и npm.
- Локально или через Docker: PostgreSQL, Redis, ScyllaDB.

## Быстрый старт (локально, SQLite без Docker)

Только для проверки миграций и `manage.py check`:

```bash
cd backend
../../venv/bin/python manage.py migrate
../../venv/bin/python manage.py check
```

История сообщений хранится в ScyllaDB — без работающего Scylla REST вернёт `503` для сообщений.

## Backend

```bash
source ../../venv/bin/activate   # из каталога course
pip install -r backend/requirements.txt
cd backend
cp ../.env.example .env           # тот же файл, что и ../../.env.example в корне курса
export DATABASE_URL=postgresql://yamax:yamax@localhost:5432/yamax   # если есть Postgres
python manage.py migrate
python manage.py init_scylla      # после запуска Scylla
daphne -b 127.0.0.1 -p 8000 config.asgi:application
```

Альтернатива разработки: `python manage.py runserver` (ASGI через Django 5).

## Frontend

```bash
cd frontend
npm ci --legacy-peer-deps        # из-за peer-deps MAX/Yandex UI
npm run dev                      # http://localhost:5173 , proxy на API :8000
npm run build
```

Переменная `VITE_API_BASE` — если фронт открывается не через proxy (например статика на другом домене).

## Docker Compose

Конфигурация **одна** — файл [`docker-compose.yml`](../docker-compose.yml) в **корне курса** (`course/`). В каталоге `yamax/` лежит симлинк на него, поэтому команды равнозначны из `course/` и из `yamax/`:

```bash
# из yamax/ или из корня course/
docker compose up --build
```

Переменные см. **корневой** `.env.example` (в `yamax/.env.example` — симлинк на него, отдельная копия не поддерживается).

API: `http://localhost:8000`. Статический фронтенд из образа `frontend`: `http://localhost:5174` (переменная `FRONTEND_PORT`). При сборке образа в клиент подставляется `VITE_API_BASE` (по умолчанию `http://localhost:8000` — тот же хост, что и API у пользователя в браузере). На **Apple Silicon** образ Scylla иногда требует больше времени на `healthy`; при сбоях healthcheck см. `docs/RUNBOOK.md`.

**Блокер:** если Docker / Scylla на машине не запускаются, поднимайте Postgres + Redis + Scylla вручную или используйте только SQLite для отладки ORM (сообщения всё равно нужен Scylla).

## Маршруты API

- `POST /api/auth/register/` — регистрация.
- `POST /api/auth/token/` — JWT (поля `username`, `password`).
- `GET /api/auth/me/` — профиль (Bearer).
- `GET|POST /api/chats/` — список / создание чата.
- `GET|POST /api/chats/<uuid>/messages/` — история (Scylla) / отправка (`@упоминания` парсятся на сервере).
- WebSocket: `ws://.../ws/chat/<uuid>/?token=<access_jwt>` — рассылка новых сообщений в комнату.

## Структура документации курсовой

См. каталог [docs](./docs) (глава 1, диаграммы, презентация, runbook).
