# Интерфейс по визуальному референсу

Обновлены сетка обзора (календарь / привычки / пейзаж, затем планы / адаптация), компактная навигация, зелёный акцент, приглушённые границы, приветственный баннер и карточки новостей с превью. Баннер можно закрыть до перезагрузки; профиль остаётся доступен в настройках. Тёмная тема сохраняет графитовую основу.

Проценты на картинке не подменяют данные: в панели по-прежнему показаны настоящие веса −5…+5. Изображения новостей берутся только из RSS издателя (HTTPS); при отсутствии или ошибке используется значок категории. HTML из RSS не вставляется в интерфейс. Деморежим по-прежнему явно отмечен.

## Пейзаж

Файл: `client/public/images/misty-mountains.png`.
Создан встроенным инструментом imagegen для декоративного фона; это не новостная фотография. Оригинальный результат скопирован в проект. Для тёмной темы поверх изображения используется затемняющий градиент.

Финальный промпт:

> Create one photorealistic quiet landscape background for a personal dashboard card. Wide 3:2 composition. Misty layered mountain ridges and evergreen forest at dawn, muted sage green, grey blue haze, warm ivory overcast sky. Forest ridges occupy only the bottom 45 percent, highest trees at lower right. Top 55 percent is almost empty pale warm grey sky, smooth and low contrast, for overlaying dark UI text later. Natural atmospheric photograph, subtle film grain, understated soft light. No text, no typography, no frame, no people, no interface elements.

## Проверки

`npm run build`, `npm test` (9/9) и браузерные сценарии проходят. Дополнительный тест проверяет безопасное извлечение URL изображения из RSS. Основные пять разделов проверяются в светлой и тёмной теме, включая мобильные размеры 320 и 390 px. Снимки сохраняются в `docs/screenshots`.
