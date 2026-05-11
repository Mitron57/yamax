import axios from "axios";

const FIELD_LABELS: Record<string, string> = {
  username: "Логин",
  password: "Пароль",
  email: "Email",
  display_name: "Отображаемое имя",
};

function flattenDetail(data: unknown): string {
  if (data == null) return "";
  if (typeof data === "string") return data;
  if (Array.isArray(data)) {
    return data.map(flattenDetail).filter(Boolean).join(" ");
  }
  if (typeof data === "object") {
    const o = data as Record<string, unknown>;
    if ("detail" in o) return flattenDetail(o.detail);
    if ("non_field_errors" in o) return flattenDetail(o.non_field_errors);
    const parts: string[] = [];
    for (const [key, val] of Object.entries(o)) {
      const label = FIELD_LABELS[key] ?? key;
      const msg = flattenDetail(val);
      if (msg) parts.push(`${label}: ${msg}`);
    }
    return parts.join(". ");
  }
  return String(data);
}

/** Разбор ответа DRF / SimpleJWT для показа пользователю */
export function formatApiError(err: unknown): string {
  if (!axios.isAxiosError(err)) {
    return err instanceof Error ? err.message : "Не удалось выполнить запрос.";
  }
  if (err.code === "ERR_NETWORK" || !err.response) {
    return "Нет связи с сервером. Проверьте, что API запущен и адрес верный.";
  }
  const body = err.response.data;
  const text = flattenDetail(body);
  if (text) return text;
  return `Ошибка ${err.response.status}`;
}
