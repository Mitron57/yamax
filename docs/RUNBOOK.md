# Приложение: инструкция запуска (Runbook)

## 1. Зависимости

- Python 3.14 (или 3.12+), виртуальное окружение `course/venv`.
- Node.js 20+.
- Docker Desktop (опционально, для Compose).

## 2. Python backend

```bash
cd /path/to/course
source venv/bin/activate
pip install -r yamax/backend/requirements.txt
cd yamax/backend
cp ../../.env.example .env
# Укажите DATABASE_URL, REDIS_URL, SCYLLA_HOSTS при необходимости
python manage.py migrate
python manage.py init_scylla   # когда Scylla доступна
daphne -b 127.0.0.1 -p 8000 config.asgi:application
```

Проверка: `python manage.py check`.

## 3. Frontend

```bash
cd yamax/frontend
npm ci --legacy-peer-deps
npm run dev
```

Откройте `http://localhost:5173`. Запросы к `/api` и `/ws` проксируются на `127.0.0.1:8000`.

## 4. Docker Compose

Файл размещён в **корне workspace** (`docker-compose.yml`). В каталоге `yamax/` лежит симлинк на него для совместимости со старыми путями.

```bash
cd /path/to/course
docker compose up --build
```

API: `http://localhost:8000`. Статический фронтенд из Compose: `http://localhost:5174` (сервис `frontend`, см. корневой `docker-compose.yml`).

Переменные окружения см. **`.env.example`** в корне курса (`yamax/.env.example` — симлинк на тот же файл). Раздел ниже.

### Переменные окружения (кратко)

| Переменная | Назначение |
|------------|------------|
| `DJANGO_SECRET_KEY` | Секрет Django |
| `DATABASE_URL` | PostgreSQL DSN |
| `REDIS_URL` | Redis для Django Channels |
| `SCYLLA_HOSTS`, `SCYLLA_PORT`, `SCYLLA_KEYSPACE` | Подключение к Scylla для сообщений |
| `CORS_ALLOWED_ORIGINS` | Список через запятую для SPA (например `http://localhost:5173`) |

Scylla может подниматься дольше минуты: команда `init_scylla` в entrypoint повторяется несколько раз.

### WebSocket и JWT

Клиент передаёт access-токен в **query string**: `/ws/chat/<uuid>/?token=<jwt>` (см. `chat/consumers.py`).

### Блокеры

- **Нет Docker / не стартует Scylla:** поднимите Scylla вручную или используйте только SQLite + проверку ORM; REST сообщений вернёт `503` без Scylla.
- **Apple Silicon:** при ошибках образа Scylla см. документацию ScyllaDB для ARM64 или запускайте Scylla на удалённом хосте, указав `SCYLLA_HOSTS`.

## 5. Минимальная проверка сценария

1. Регистрация пользователя через UI.
2. Создание чата «Новый чат».
3. Отправка сообщения; при втором пользователе — упоминание `@username` в тексте.
4. В другой вкладке (второй пользователь) — вход и проверка списка чатов (при общей модели данных потребуется API добавления участника или использование админки для связей).

## 6. Ключевые листинги (ориентиры путей)

- Настройки: `yamax/backend/config/settings.py`
- Модели чата: `yamax/backend/chat/models.py`
- Scylla-слой: `yamax/backend/chat/scylla_store.py`
- WebSocket: `yamax/backend/chat/consumers.py`
- Клиент чата: `yamax/frontend/src/pages/chat/`

## 7. Демо-пользователи

Команда `seed_demo_users` создаёт/обновляет тестовый набор:

```bash
podman compose exec web python manage.py seed_demo_users
```

Создаются пользователи **alice / bob / carol** (display name на русском),
дружба `alice ↔ bob` (accepted) и группа «Демо» с тремя участниками.
Скрипт идемпотентный — пароль перезаписывается при каждом запуске.

Пароль по умолчанию: `demo-pass-1234`. Переопределить можно через переменную
окружения:

```bash
DEMO_USER_PASSWORD='другой-пароль' podman compose exec -e DEMO_USER_PASSWORD web \
  python manage.py seed_demo_users
```

Переменная также присутствует в `.env.example` (root) — Compose подхватит её,
если файл подмонтирован/экспортирован.

## 8. Избранное (Saved Messages)

«Избранное» — это персональный чат, в котором у пользователя единственное
membership с ролью `owner` и моделью `Chat.is_saved=True`.

- Endpoint: `GET /api/chats/saved/` — возвращает существующий чат или создаёт новый.
- Чат прикрепляется в начало списка во фронте, рисуется отдельной плиткой-закладкой.
- Удаление и переименование запрещены (`PATCH`/`DELETE` отвечают 403
  `Нельзя удалить «Избранное».`).
- WebSocket работает как у любого чата: пользователь — единственный участник,
  поэтому broadcast гарантированно доходит только до него.

## 9. Удаление чатов и сообщений в UI

- **Чат** — наведите курсор на строку в списке чатов → появится «⋯» (или
  правый клик по строке) → «Удалить чат». Подтвердите модалкой.
  - Владелец группы — чат удаляется полностью + сообщения в Scylla.
  - Не-владелец / личный чат — пользователь покидает чат; если участников не
    осталось, бэкенд удаляет чат и сообщения.
  - Остальным участникам прилетает WS-payload `{type:"chat_deleted",chat_id}` или
    `{type:"member_left", chat_id, user_id}` для рефреша списка.
- **Сообщение** — наведите на свой пузырь, нажмите «⋯» → «Удалить».
  - Endpoint `DELETE /api/chats/<chat_id>/messages/<message_id>/`.
  - Доступно автору сообщения ИЛИ owner/admin чата.
  - WS broadcast: `{type:"message_deleted", chat_id, message_id}` — клиенты
    убирают сообщение из state без перезагрузки.

## 10. Контракт WebSocket (расширение)

`chat.consumers.ChatConsumer` форвардит произвольный payload группе
`chat_<uuid>`. Известные `type` теперь:

| `type` | Поля | Кто отправляет |
|--------|------|----------------|
| `new_message` | `chat_id`, `message_id`, `user`, `body`, `mentions` | `MessageListCreateView.post` |
| `message_deleted` | `chat_id`, `message_id` | `MessageDeleteView.delete` |
| `chat_deleted` | `chat_id` | `ChatDetailView.delete` (owner/last leaver) |
| `member_left` | `chat_id`, `user_id` | `ChatDetailView.delete` (leave path) |

Контракт аддитивный: старые клиенты игнорируют незнакомые `type`.
