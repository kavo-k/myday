import { NewsThumbnail } from "./components/NewsThumbnail";
import { DailyIntention } from "./components/DailyIntention";
import { Modal } from "./components/Modal";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  LayoutDashboard,
  CalendarDays,
  CheckCheck,
  Newspaper,
  Settings,
  Sun,
  Moon,
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
  Pencil,
  Check,
  Sparkles,
  Dices,
  RefreshCw,
  ExternalLink,
  SlidersHorizontal,
  Leaf,
  UserRound,
  X,
} from "lucide-react";
import {
  api,
  labels,
  type Category,
  type State,
  type EventItem,
  type News,
} from "./api";
import {
  dateKey,
  parseDate,
  shift,
  streak,
  hash,
  horoscopes,
  tarot,
  randomInt,
} from "./logic";
const sections = [
  ["overview", "Обзор", LayoutDashboard],
  ["calendar", "Календарь", CalendarDays],
  ["habits", "Привычки", CheckCheck],
  ["news", "Новости", Newspaper],
  ["settings", "Настройки", Settings],
] as const;
const categories = Object.keys(labels) as Category[];
const displayDate = (s: string) =>
  parseDate(s).toLocaleDateString("ru-RU", { day: "numeric", month: "long" });
export default function App() {
  const [welcomeDismissed, setWelcomeDismissed] = useState(false);
  const [section, setSection] = useState<string>("overview");
  const [selected, setSelected] = useState(dateKey());
  const [month, setMonth] = useState(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1, 12),
  );
  const [data, setData] = useState<State | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true),
    [notice, setNotice] = useState("");
  const [news, setNews] = useState<News | null>(null),
    [newsError, setNewsError] = useState(""),
    [newsLoading, setNewsLoading] = useState(false),
    [demo, setDemo] = useState(false),
    [filter, setFilter] = useState<Category | "all">("all");
  const [theme, setTheme] = useState(
    () => localStorage.getItem("myday-theme") ?? "light",
  );
  const [eventEdit, setEventEdit] = useState<Partial<EventItem> | null>(null),
    [habitEdit, setHabitEdit] = useState<{ id?: string; name: string } | null>(
      null,
    );
  const [card, setCard] = useState<number | null>(null),
    [dice, setDice] = useState<number | null>(null),
    [draws, setDraws] = useState(0),
    [rolls, setRolls] = useState(0);
  const newsRequest = useRef(0);
  async function load() {
    setLoading(true);
    try {
      setData(await api<State>("/state"));
      setError("");
    } catch (e) {
      setError(message(e));
    } finally {
      setLoading(false);
    }
  }
  async function loadNews() {
    const request = ++newsRequest.current;
    setNewsLoading(true);
    setNewsError("");
    try {
      const next = await api<News>("/news");
      if (request === newsRequest.current) setNews(next);
    } catch (e) {
      if (request === newsRequest.current) setNewsError(message(e));
    } finally {
      if (request === newsRequest.current) setNewsLoading(false);
    }
  }
  useEffect(() => {
    void load();
    void loadNews();
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute(
        "content",
        getComputedStyle(document.documentElement)
          .getPropertyValue("--background")
          .trim(),
      );
    localStorage.setItem("myday-theme", theme);
  }, [theme]);
  useEffect(() => {
    setCard(null);
    setDice(null);
    setDraws(0);
    setRolls(0);
  }, [selected]);
  async function mutate(
    url: string,
    method: string,
    body?: unknown,
    after?: () => void,
  ) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api(url, method, body);
      setData(await api<State>("/state"));
      after?.();
      setNotice("Сохранено");
      return true;
    } catch (e) {
      setError(message(e));
      return false;
    } finally {
      setBusy(false);
    }
  }
  const events = data?.events.filter((e) => e.date === selected) ?? [];
  const habits = data?.habits ?? [];
  const done = habits.filter((h) =>
    h.completions.some((c) => c.date === selected),
  ).length;
  const chooseDate = (d: string) => {
    setSelected(d);
    setMonth(
      new Date(parseDate(d).getFullYear(), parseDate(d).getMonth(), 1, 12),
    );
  };
  function Calendar() {
    const first = (month.getDay() + 6) % 7;
    const days = new Date(
      month.getFullYear(),
      month.getMonth() + 1,
      0,
    ).getDate();
    return (
      <section className="tile calendar">
        <div className="tile-head">
          <h2>Календарь</h2>
          <CalendarDays size={20} />
        </div>
        <div className="month">
          <button
            className="icon"
            aria-label="Предыдущий месяц"
            disabled={month.getFullYear() === 1900 && month.getMonth() === 0}
            onClick={() =>
              setMonth(
                new Date(month.getFullYear(), month.getMonth() - 1, 1, 12),
              )
            }
          >
            <ChevronLeft />
          </button>
          <strong>
            {month.toLocaleDateString("ru-RU", {
              month: "long",
              year: "numeric",
            })}
          </strong>
          <button
            className="icon"
            aria-label="Следующий месяц"
            disabled={month.getFullYear() === 2199 && month.getMonth() === 11}
            onClick={() =>
              setMonth(
                new Date(month.getFullYear(), month.getMonth() + 1, 1, 12),
              )
            }
          >
            <ChevronRight />
          </button>
        </div>
        <div className="calendar-grid">
          {["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"].map((d) => (
            <span className="weekday" key={d}>
              {d}
            </span>
          ))}
          {Array.from({ length: first }, (_, i) => (
            <span key={`empty${i}`} />
          ))}
          {Array.from({ length: days }, (_, i) => {
            const key = dateKey(
              new Date(month.getFullYear(), month.getMonth(), i + 1, 12),
            );
            return (
              <button
                key={key}
                aria-label={displayDate(key)}
                aria-pressed={selected === key}
                className={`${selected === key ? "selected" : ""} ${key === dateKey() ? "today" : ""}`}
                onClick={() => setSelected(key)}
              >
                {i + 1}
                {data?.events.some((e) => e.date === key) && <i />}
              </button>
            );
          })}
        </div>
        <div className="calendar-bottom">
          <span>• день с событиями</span>
          <button className="text-button" onClick={() => chooseDate(dateKey())}>
            Сегодня
          </button>
        </div>
      </section>
    );
  }
  function Events() {
    return (
      <section className="tile events">
        <div className="tile-head">
          <div>
            <p className="eyebrow">Ваши планы</p>
            <h2>{displayDate(selected)}</h2>
          </div>
          <button
            className="icon filled"
            aria-label="Добавить событие"
            disabled={busy}
            onClick={() =>
              setEventEdit({ date: selected, time: "09:00", title: "" })
            }
          >
            <Plus />
          </button>
        </div>
        {events.length === 0 ? (
          <div className="empty">
            <CalendarDays />
            <p>Пока никаких планов</p>
            <span>Оставьте день свободным или добавьте событие.</span>
            <button
              className="secondary"
              aria-label="Создать событие на выбранный день"
              disabled={busy}
              onClick={() =>
                setEventEdit({ date: selected, time: "09:00", title: "" })
              }
            >
              Добавить событие
            </button>
          </div>
        ) : (
          <div className="event-list">
            {events.map((e) => (
              <div className="event" key={e.id}>
                <time>{e.time}</time>
                <strong>{e.title}</strong>
                <button
                  className="icon"
                  aria-label={`Изменить ${e.title}`}
                  disabled={busy}
                  onClick={() => setEventEdit(e)}
                >
                  <Pencil size={16} />
                </button>
                <button
                  className="icon"
                  aria-label={`Удалить ${e.title}`}
                  disabled={busy}
                  onClick={() => {
                    if (confirm("Удалить событие?"))
                      void mutate(`/events/${e.id}`, "DELETE");
                  }}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    );
  }
  function Habits() {
    return (
      <section className="tile habits">
        <div className="tile-head">
          <div>
            <h2>Мои привычки</h2>
          </div>
          <button
            className="icon filled"
            aria-label="Создать привычку"
            disabled={busy}
            onClick={() => setHabitEdit({ name: "" })}
          >
            <Plus />
          </button>
        </div>
        <div className="progress-label">
          <span>{displayDate(selected)}</span>
          <strong>
            {done} из {habits.length}
          </strong>
        </div>
        <progress
          aria-label="Выполнение привычек за выбранный день"
          max={Math.max(1, habits.length)}
          value={done}
        />
        {habits.length === 0 ? (
          <div className="empty">
            <Leaf />
            <p>Привычек пока нет</p>
            <span>Создайте привычку, чтобы отмечать её выполнение.</span>
          </div>
        ) : (
          habits.map((h) => {
            const dates = h.completions.map((c) => c.date);
            return (
              <div className="habit" key={h.id}>
                <div className="habit-main">
                  <button
                    className={`check ${dates.includes(selected) ? "checked" : ""}`}
                    aria-label={`Выполнение: ${h.name}`}
                    aria-pressed={dates.includes(selected)}
                    disabled={busy}
                    onClick={() =>
                      void mutate(`/habits/${h.id}/completion`, "PUT", {
                        date: selected,
                        done: !dates.includes(selected),
                      })
                    }
                  >
                    {dates.includes(selected) && <Check size={18} />}
                  </button>
                  <div className="grow">
                    <strong>{h.name}</strong>
                    <small>
                      Серия к выбранной дате: {streak(dates, selected)} дн. ·
                      Всего: {dates.length}
                    </small>
                  </div>
                  <button
                    className="icon"
                    disabled={busy}
                    aria-label={`Изменить ${h.name}`}
                    onClick={() => setHabitEdit({ id: h.id, name: h.name })}
                  >
                    <Pencil size={15} />
                  </button>
                  <button
                    className="icon"
                    disabled={busy}
                    aria-label={`Удалить ${h.name}`}
                    onClick={() => {
                      if (confirm("Удалить привычку и её историю?"))
                        void mutate(`/habits/${h.id}`, "DELETE");
                    }}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
                <div className="history">
                  {Array.from({ length: 7 }, (_, i) =>
                    shift(selected, i - 6),
                  ).map((d) => (
                    <button
                      key={d}
                      title={displayDate(d)}
                      aria-label={`${h.name}, ${displayDate(d)}: ${dates.includes(d) ? "выполнено" : "не выполнено"}`}
                      className={dates.includes(d) ? "completed" : ""}
                      onClick={() => chooseDate(d)}
                    >
                      {parseDate(d).getDate()}
                    </button>
                  ))}
                </div>
                <details>
                  <summary>Вся история выполнения</summary>
                  <p>
                    {dates.length
                      ? dates.sort().join(", ")
                      : "Пока нет отметок"}
                  </p>
                </details>
              </div>
            );
          })
        )}
      </section>
    );
  }
  function Entertainment() {
    return (
      <>
        <section className="tile horoscope">
          <div className="tile-head">
            <h2>Гороскоп</h2>
            <Sparkles />
          </div>
          <p className="zodiac-name">
            {data?.profile.zodiac ?? "Ваш знак зодиака"}
          </p>
          <p>
            {data?.profile.zodiac
              ? horoscopes[
                  hash(selected + data.profile.zodiac) % horoscopes.length
                ]
              : "Добавьте дату рождения в настройках, чтобы открыть гороскоп."}
          </p>
          <p className="disclaimer">
            {displayDate(selected)} · Развлечение, не научный прогноз.
          </p>
        </section>
        <section className="tile tarot">
          <div className="tile-head">
            <h2>Таро</h2>
            <Sparkles size={20} />
          </div>
          <div className="card-art" aria-live="polite">
            <span>{card === null ? "✧" : tarot[card].symbol}</span>
            <strong>
              {card === null ? "Карта не выбрана" : tarot[card].name}
            </strong>
          </div>
          <p>
            {card === null
              ? "Нажмите кнопку, чтобы выбрать одну из шести карт."
              : tarot[card].text}
          </p>
          <button
            className="secondary"
            onClick={() => {
              setCard(randomInt(tarot.length));
              setDraws(draws + 1);
            }}
          >
            {card === null ? "Вытянуть карту" : "Вытянуть ещё раз"}
          </button>
          <p className="disclaimer">
            Развлечение. Случайно из 6 карт, повторы возможны. Попыток: {draws}.
          </p>
        </section>
        <section className="tile dice">
          <div className="tile-head">
            <h2>Кубик</h2>
            <Dices size={20} />
          </div>
          <div className="dice-face" aria-live="polite">
            {dice === null ? "?" : ["⚀", "⚁", "⚂", "⚃", "⚄", "⚅"][dice - 1]}
          </div>
          <p>
            {dice === null
              ? "Результат появится после броска."
              : `Выпало ${dice} из 6`}
          </p>
          <button
            className="secondary"
            onClick={() => {
              setDice(randomInt(6) + 1);
              setRolls(rolls + 1);
            }}
          >
            Бросить кубик
          </button>
          <p className="disclaimer">
            Каждый бросок независим. Без ограничений. Бросков: {rolls}.
          </p>
        </section>
      </>
    );
  }
  function Learning() {
    return (
      <section className="tile learning">
        <div className="tile-head">
          <h2>Подборка под вас</h2>
          <SlidersHorizontal size={20} />
        </div>
        <p className="muted">Оценки меняют приоритет категорий.</p>
        <div className="learning-weights">
          {categories.map((c) => (
            <div className="weight" key={c}>
              <span>{labels[c]}</span>
              <meter
                aria-label={`Вес категории ${labels[c]}`}
                min={-5}
                max={5}
                value={data?.weights[c] ?? 0}
              />
              <strong>
                {(data?.weights[c] ?? 0) > 0 ? "+" : ""}
                {data?.weights[c] ?? 0}
              </strong>
            </div>
          ))}
        </div>
        <div className="learning-tools">
          <details>
            <summary>Как устроена сортировка</summary>
            <p>
              Балл = 3 за выбранный интерес + вес категории (−5…+5) + свежесть
              (0…2). Свежесть = max(0, 2 − возраст новости в днях / 7). При
              равенстве выше более новая статья.
            </p>
            <p>
              Вес = ограниченная сумма текущих оценок: +1 за «Интересно», −1 за
              «Не интересно». Повторная оценка заменяет прежнюю. Начальные веса
              — 0.
            </p>
          </details>
          <details>
            <summary>Последние изменения ({data?.history.length ?? 0})</summary>
            {data?.history.length ? (
              data.history.map((h) => (
                <p key={h.id}>
                  {labels[h.category]}: {h.previous} → {h.value} ·{" "}
                  {new Date(h.createdAt).toLocaleString("ru-RU")}
                </p>
              ))
            ) : (
              <p>Оценок пока нет.</p>
            )}
          </details>
          <button
            className="text-button danger"
            disabled={busy}
            onClick={() => {
              if (
                confirm(
                  "Сбросить оценки, историю и веса? Профиль и привычки сохранятся.",
                )
              )
                void mutate(
                  "/adaptation",
                  "DELETE",
                  undefined,
                  () => void loadNews(),
                );
            }}
          >
            Сбросить адаптацию
          </button>
        </div>
      </section>
    );
  }
  function NewsFeed() {
    const articles = (news?.articles ?? []).filter(
      (a) => filter === "all" || a.category === filter,
    );
    return (
      <section className="news-section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">В мире и в ваших интересах</p>
            <h2>Ваша новостная лента</h2>
          </div>
          <button
            className="secondary"
            disabled={newsLoading}
            onClick={() => void loadNews()}
          >
            <RefreshCw size={16} className={newsLoading ? "spin" : ""} />
            {newsLoading ? "Загрузка…" : "Обновить"}
          </button>
        </div>
        <div className="news-controls">
          <div className="chips">
            {(["all", ...categories] as const).map((c) => (
              <button
                className={filter === c ? "active" : ""}
                aria-pressed={filter === c}
                key={c}
                onClick={() => setFilter(c)}
              >
                {c === "all" ? "Все новости" : labels[c]}
              </button>
            ))}
          </div>
          <label className="demo-toggle">
            <input
              type="checkbox"
              checked={demo}
              onChange={(e) => setDemo(e.target.checked)}
            />
            Деморежим
          </label>
        </div>
        {demo ? (
          <div className="demo-panel">
            <strong>Демонстрационные примеры — не реальные новости</strong>
            <p>Без ссылок, оценок и влияния на адаптацию.</p>
            <div className="news-grid">
              {categories.map((c) => (
                <article className="tile" key={c}>
                  <span className="tag">Пример · {labels[c]}</span>
                  <h3>Так выглядит карточка категории «{labels[c]}»</h3>
                  <p>
                    В обычном режиме здесь находятся заголовок из RSS, источник
                    и дата публикации.
                  </p>
                </article>
              ))}
            </div>
          </div>
        ) : (
          <>
            {newsError && (
              <div className="error" role="alert">
                {newsError}{" "}
                <button onClick={() => void loadNews()}>Повторить</button>
              </div>
            )}
            {newsLoading && !news && (
              <p role="status">Загружаем публичные RSS…</p>
            )}
            {!newsLoading && !articles.length && (
              <div className="tile empty">
                <Newspaper />
                <h3>Новости недоступны</h3>
                <p>
                  {filter === "all"
                    ? "Нет доступных новостей. Проверьте соединение или включите деморежим."
                    : "В этой категории пока нет доступных новостей."}
                </p>
                <button className="secondary" onClick={() => void loadNews()}>
                  Повторить загрузку
                </button>
              </div>
            )}
            <div className="news-grid">
              {articles.slice(0, section === "overview" ? 6 : 60).map((a) => (
                <article
                  className={`tile news-card cat-${a.category}`}
                  key={a.id}
                >
                  <NewsThumbnail src={a.image} category={a.category} />
                  <div className="news-content">
                    <div className="news-meta">
                      <span className="tag">{labels[a.category]}</span>
                      <span>{a.source}</span>
                    </div>
                    <h3>
                      <a href={a.url} target="_blank" rel="noreferrer">
                        {a.title}
                        <ExternalLink size={14} />
                      </a>
                    </h3>
                    <time>
                      {new Date(a.published).toLocaleString("ru-RU", {
                        day: "numeric",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </time>
                    <details>
                      <summary>
                        Почему в подборке · {a.score.total.toFixed(1)}
                      </summary>
                      <p>
                        Интерес: +{a.score.interest}; адаптация:{" "}
                        {a.score.adaptation}; свежесть: +
                        {a.score.freshness.toFixed(2)}. Всего:{" "}
                        {a.score.total.toFixed(2)}.
                      </p>
                    </details>
                    <div className="ratings">
                      <button
                        disabled={busy}
                        aria-pressed={data?.ratings[a.id] === 1}
                        onClick={() =>
                          void mutate(
                            `/ratings/${a.id}`,
                            "PUT",
                            { value: 1 },
                            () => void loadNews(),
                          )
                        }
                      >
                        + Интересно
                      </button>
                      <button
                        disabled={busy}
                        aria-pressed={data?.ratings[a.id] === -1}
                        onClick={() =>
                          void mutate(
                            `/ratings/${a.id}`,
                            "PUT",
                            { value: -1 },
                            () => void loadNews(),
                          )
                        }
                      >
                        − Не интересно
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
            {section === "overview" && articles.length > 6 && (
              <button
                className="text-button"
                onClick={() => setSection("news")}
              >
                Открыть всю ленту
              </button>
            )}
            <details className="source-status">
              <summary>
                Состояние источников
                {news
                  ? ` · проверено ${new Date(news.fetchedAt).toLocaleTimeString("ru-RU")}`
                  : ""}
              </summary>
              <p>
                Кэш успешной подборки — 10 минут; пустой — 30 секунд. Кнопка
                обновления повторно запрашивает сервер с учётом кэша.
              </p>
              {news?.statuses.map((s) => (
                <p key={s.category}>
                  {s.ok ? "✓" : "!"} {s.source} · {labels[s.category]} —{" "}
                  {s.message}
                </p>
              ))}
            </details>
          </>
        )}
      </section>
    );
  }
  return (
    <div className={`app-shell section-${section}`}>
      <aside className="sidebar">
        <a
          href="#"
          className="brand"
          onClick={(e) => {
            e.preventDefault();
            setSection("overview");
          }}
        >
          <span className="brand-icon">
            <Sun size={24} />
          </span>
          myday.
        </a>
        <p className="sidebar-caption">Личный кабинет</p>
        <nav aria-label="Разделы">
          {sections.map(([key, label, Icon]) => (
            <button
              key={key}
              className={section === key ? "active" : ""}
              aria-current={section === key ? "page" : undefined}
              aria-label={label}
              onClick={() => setSection(key)}
            >
              <Icon size={20} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="local-badge">
            <Leaf size={18} />
            <span>
              Локальный профиль
              <br />
              <small>Без облачной синхронизации</small>
            </span>
          </div>
          <button
            className="theme-toggle"
            onClick={() => setTheme(theme === "light" ? "dark" : "light")}
          >
            {theme === "light" ? <Moon size={18} /> : <Sun size={18} />}
            <span>{theme === "light" ? "Тёмная тема" : "Светлая тема"}</span>
          </button>
        </div>
      </aside>
      <main>
        <header className="topbar">
          <span>{sections.find((s) => s[0] === section)?.[1]}</span>
          <div>
            <button
              className="icon topbar-theme"
              aria-label="Переключить тему"
              onClick={() => setTheme(theme === "light" ? "dark" : "light")}
            >
              {theme === "light" ? <Moon size={18} /> : <Sun size={18} />}
            </button>
            <span className="today-label">
              {new Date().toLocaleDateString("ru-RU", {
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
            </span>
            <button
              className="avatar"
              aria-label="Открыть профиль"
              onClick={() => setSection("settings")}
            >
              {data?.profile.name.slice(0, 1).toUpperCase() || "Я"}
            </button>
          </div>
        </header>
        <div className="page">
          <div className="greeting">
            <div>
              <h1>
                {section === "overview"
                  ? `Хорошего дня${data?.profile.name ? `, ${data.profile.name}` : ""}.`
                  : sections.find((s) => s[0] === section)?.[1]}
              </h1>
              <p className="muted">
                {section === "overview"
                  ? "Немного порядка, немного вдохновения. Всё важное — рядом."
                  : {
                      calendar: "События и планы на выбранную дату.",
                      habits: "Отметки выполнения и история привычек.",
                      news: "Публикации из источников с учётом ваших интересов.",
                      settings: "Профиль, интересы и параметры ленты.",
                    }[section]}
              </p>
            </div>
            <label className="date-picker">
              <CalendarDays size={18} />
              <input
                aria-label="Выбранная дата"
                type="date"
                min="1900-01-01"
                max="2199-12-31"
                value={selected}
                onChange={(e) => {
                  if (
                    /^\d{4}-\d{2}-\d{2}$/.test(e.target.value) &&
                    e.target.value >= "1900-01-01" &&
                    e.target.value <= "2199-12-31"
                  )
                    chooseDate(e.target.value);
                }}
              />
            </label>
          </div>
          {error && (
            <div className="error" role="alert">
              {error}
              <button onClick={() => void load()}>Повторить загрузку</button>
            </div>
          )}
          <span className="save-status" role="status">
            {busy ? "Сохраняем…" : notice}
          </span>
          {loading && !data ? (
            <div className="tile empty">Загрузка данных…</div>
          ) : (
            data && (
              <>
                {!data.profile.name &&
                  !welcomeDismissed &&
                  section !== "settings" && (
                    <div className="welcome">
                      <span className="welcome-icon">
                        <UserRound size={22} />
                      </span>
                      <div className="grow">
                        <strong>Давайте познакомимся</strong>
                        <p>
                          Укажите имя, дату рождения и интересы — так MyDay
                          будет ещё полезнее для вас.
                        </p>
                      </div>
                      <button
                        className="primary"
                        onClick={() => setSection("settings")}
                      >
                        Заполнить профиль
                      </button>
                      <button
                        className="icon"
                        aria-label="Скрыть приглашение"
                        onClick={() => setWelcomeDismissed(true)}
                      >
                        <X size={16} />
                      </button>
                    </div>
                  )}
                {section === "overview" && (
                  <>
                    <div className="dashboard-grid">
                      <div className="overview-calendar">
                        <Calendar />
                      </div>
                      <div className="overview-habits">
                        <Habits />
                      </div>
                      <div className="overview-intention">
                        <DailyIntention
                          date={selected}
                          label={displayDate(selected)}
                        />
                      </div>
                      <div className="overview-events">
                        <Events />
                      </div>
                      <div className="overview-learning">
                        <Learning />
                      </div>
                    </div>
                    <NewsFeed />
                    <div className="widget-grid">
                      <Entertainment />
                    </div>
                  </>
                )}
                {section === "calendar" && (
                  <div className="two-columns">
                    <Calendar />
                    <Events />
                  </div>
                )}
                {section === "habits" && (
                  <div className="two-columns">
                    <Habits />
                    <Calendar />
                  </div>
                )}
                {section === "news" && (
                  <>
                    <Learning />
                    <NewsFeed />
                  </>
                )}
                {section === "settings" && (
                  <div className="two-columns">
                    <ProfileForm
                      data={data}
                      busy={busy}
                      save={(p) =>
                        mutate("/profile", "PUT", p, () => void loadNews())
                      }
                    />
                    <div className="column">
                      <Learning />
                      <section className="tile">
                        <h2>О приложении</h2>
                        <p>
                          Профиль, события, привычки и оценки хранятся в
                          PostgreSQL на вашем компьютере. Тема сохраняется в
                          браузере.
                        </p>
                        <p>
                          MyDay работает без аккаунта. Гороскоп, Таро и
                          установки — развлекательный контент, а не научные
                          прогнозы.
                        </p>
                        <p>
                          Новости загружаются из публичных RSS. Интересы и
                          оценки меняют порядок, а не содержание статей.
                        </p>
                      </section>
                    </div>
                  </div>
                )}
              </>
            )
          )}
          <footer>
            MyDay <span>Планы, привычки и новости</span>
            <span>Локальный личный кабинет</span>
          </footer>
        </div>
      </main>
      {eventEdit && (
        <Modal
          title={eventEdit.id ? "Изменить событие" : "Новое событие"}
          close={() => setEventEdit(null)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (
                await mutate(
                  `/events${eventEdit.id ? `/${eventEdit.id}` : ""}`,
                  eventEdit.id ? "PUT" : "POST",
                  {
                    title: eventEdit.title,
                    date: eventEdit.date,
                    time: eventEdit.time,
                  },
                )
              )
                setEventEdit(null);
            }}
          >
            <label>
              Название
              <input
                autoFocus
                required
                maxLength={120}
                value={eventEdit.title ?? ""}
                onChange={(e) =>
                  setEventEdit({ ...eventEdit, title: e.target.value })
                }
              />
            </label>
            <div className="form-row">
              <label>
                Дата
                <input
                  required
                  type="date"
                  min="1900-01-01"
                  max="2199-12-31"
                  value={eventEdit.date}
                  onChange={(e) =>
                    setEventEdit({ ...eventEdit, date: e.target.value })
                  }
                />
              </label>
              <label>
                Время
                <input
                  required
                  type="time"
                  value={eventEdit.time}
                  onChange={(e) =>
                    setEventEdit({ ...eventEdit, time: e.target.value })
                  }
                />
              </label>
            </div>
            {error && (
              <p role="alert" className="error">
                {error}
              </p>
            )}
            <button className="primary" disabled={busy}>
              Сохранить событие
            </button>
          </form>
        </Modal>
      )}
      {habitEdit && (
        <Modal
          title={habitEdit.id ? "Изменить привычку" : "Новая привычка"}
          close={() => setHabitEdit(null)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (
                await mutate(
                  `/habits${habitEdit.id ? `/${habitEdit.id}` : ""}`,
                  habitEdit.id ? "PUT" : "POST",
                  { name: habitEdit.name },
                )
              )
                setHabitEdit(null);
            }}
          >
            <label>
              Название
              <input
                autoFocus
                required
                maxLength={120}
                placeholder="Например, читать 20 минут"
                value={habitEdit.name}
                onChange={(e) =>
                  setHabitEdit({ ...habitEdit, name: e.target.value })
                }
              />
            </label>
            {error && (
              <p role="alert" className="error">
                {error}
              </p>
            )}
            <button className="primary" disabled={busy}>
              Сохранить привычку
            </button>
          </form>
        </Modal>
      )}
    </div>
  );
}
function message(e: unknown) {
  return e instanceof Error ? e.message : "Не удалось выполнить запрос";
}
function ProfileForm({
  data,
  busy,
  save,
}: {
  data: State;
  busy: boolean;
  save: (p: unknown) => Promise<boolean>;
}) {
  const [name, setName] = useState(data.profile.name),
    [birthday, setBirthday] = useState(data.profile.birthday ?? ""),
    [interests, setInterests] = useState(data.profile.interests);
  return (
    <section className="tile profile-form">
      <p className="eyebrow">Персональные данные</p>
      <h2>Ваш профиль</h2>
      <form
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          void save({ name, birthday, interests });
        }}
      >
        <label>
          Как вас зовут
          <input
            required
            maxLength={120}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ваше имя"
          />
        </label>
        <label>
          Дата рождения
          <input
            type="date"
            min="1900-01-01"
            max={dateKey()}
            required
            value={birthday}
            onChange={(e) => setBirthday(e.target.value)}
          />
        </label>
        {data.profile.age !== null && (
          <p className="profile-info">
            Возраст: {data.profile.age} · {data.profile.zodiac}
          </p>
        )}
        <fieldset>
          <legend>Что вам интересно</legend>
          <p className="muted">
            Добавляет +3 к баллу новостей выбранной категории.
          </p>
          <div className="interest-options">
            {categories.map((c) => (
              <label key={c}>
                <input
                  type="checkbox"
                  checked={interests.includes(c)}
                  onChange={(e) =>
                    setInterests(
                      e.target.checked
                        ? [...interests, c]
                        : interests.filter((i) => i !== c),
                    )
                  }
                />
                {labels[c]}
              </label>
            ))}
          </div>
        </fieldset>
        <button className="primary" disabled={busy}>
          Сохранить профиль
        </button>
      </form>
    </section>
  );
}
