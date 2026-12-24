// Hudini help in four languages. Used by help.html and by the help drawer in the panel (❓ → Справка).
// Each section: [id, title, html]. Keep the same ids and order in every language.
// The "connect" section is built from shared/connect-guides.js (load that file first); without it the section is left out.
window.HUDINI_HELP = {
ru: {
  title: 'Справка Hudini', search: 'Поиск по справке…', empty: 'Ничего не нашлось',
  sections: [
['about', 'Что такое Hudini', `
<p>Hudini — оверлей для стрима, которым управляет модератор. Ты показываешь на экране стримера текст, картинки, GIF, видео, сайты, таймеры, голосования, кейсы и эффекты, а стример ничего не нажимает.</p>
<p>Приложение <b>одно</b>, оно ставится на оба компьютера. При первом запуске выбираешь, кто ты:</p>
<ul>
<li><b>Вкладка «Стример»</b>: Hudini на ПК стримера хранит файлы, принимает модераторов и отдаёт оверлей в OBS.</li>
<li><b>Вкладка «Модератор»</b>: Hudini на твоём ПК с пультом. Вставляешь код от стримера и управляешь его экраном.</li>
<li><b>Виджет</b> — источник «Браузер» в OBS, который рисует оверлей поверх стрима.</li>
</ul>
<p>Модератор подключается <b>напрямую</b> к ПК стримера, сервера Hudini посередине нет. Работает с Twitch, YouTube и любой платформой, где стримят через OBS.</p>`],
['streamer', 'Стример: первый запуск', `
<ol>
<li>Скачай Hudini для своей системы со страницы <a href="https://github.com/niko-ua-designer/hudini/releases/latest" target="_blank" rel="noopener">Releases</a>, распакуй и запусти.</li>
<li>Выбери вкладку <b>Стример</b> и нажми «Запустить». Переключатель «Запоминать роль» пропустит этот экран в следующий раз.</li>
<li>Откроется пульт. На вкладке «Комната» слева в карточке <b>«Ссылка для OBS»</b> нажми «Копировать». В OBS: Источники → <b>+</b> → <b>Браузер</b>, вставь ссылку, ширина <b>1920</b>, высота <b>1080</b>, затем выдели источник и нажми <kbd>Ctrl+F</kbd>.</li>
<li>Выберите с модератором способ связи (раздел «Как подключиться» ниже). Windows при первом запуске спросит про брандмауэр: разреши для частных сетей.</li>
<li>В карточке <b>«🔑 Код для модератора»</b> там же нажми «Скопировать» и отправь его модератору в личку.</li>
<li>На вкладке <b>«Чат»</b> укажи свой канал Twitch: он сам подставится в чат у всех модераторов.</li>
</ol>
<p><b>Код — это ключ доступа</b>: в нём пароль, ключи комнаты, отпечаток сертификата и адреса. Отдавай его только тем, кому доверяешь. «Новый код» отключает всех модераторов, и старый код перестаёт работать.</p>
<p><b>Панель в OBS (по желанию):</b> на вкладке «Комната» карточка «Панель в OBS (по желанию)» подскажет, как добавить маленькую панель со статусом и кнопками «Спрятать оверлей», «Остановить звуки», «Пауза модераторов».</p>
<p>Не выходи из Hudini, пока идёт стрим (крестик только прячет окно в трей). Вернуться к выбору роли можно через значок в трее («Сменить роль»).</p>`],
['mod', 'Модератор: первый запуск', `
<ol>
<li>Скачай Hudini, запусти и выбери вкладку <b>Модератор</b>.</li>
<li>Стример присылает тебе код. Вставь его в строку вверху и нажми <b>➕ Добавить</b>. Если нажать <kbd>Ctrl+V</kbd> вне строки или перетащить код в окно, он добавится сам. Затем нажми <b>Войти</b> у этого стримера.</li>
<li>Стример добавится в список. В меню ⋯ его можно закрепить 📌, переименовать или удалить, а в следующий раз просто нажать «Войти».</li>
<li>Когда капсула вверху покажет сеть и пинг, связь есть (зелёная: быстрая, жёлтая и красная: медленнее). Надпись «OBS: виден» значит, что виджет у стримера работает.</li>
</ol>
<p>Второму модератору стример отправляет тот же код. Он даёт полное управление, поэтому отправляй его только доверенным людям.</p>`],
['connect', '', ``],
['panel', 'Пульт: что где', `
<ul>
<li><b>Шапка</b>: капсула связи (сеть, <b>пинг</b>, состояние OBS), общая громкость, стрелки ↶ ↷ (отменить и вернуть), «Скрыть всё», ❓ и меню <b>⋯ Ещё</b> (рамка, пароль, моё имя, очистить всё).</li>
<li><b>Имя.</b> При первом входе пульт спрашивает модератора, как его назвать. Имя видят стример и другие модераторы, в том числе возле курсора. Поменять: <b>⋯ Ещё → Моё имя</b>.</li>
<li><b>Слева рейка вкладок</b>: ➕ Добавить (текст, картинки, видео, сайты, виджеты, эффекты), 🎞 Сцены и библиотека, 💬 Чат, ⚡ Сценарии, 🎁 Розыгрыш, 🎯 CS2, 🔊 Звук, ⚙ Настройки.</li>
<li><b>В центре холст</b> — экран стримера. Тащи элемент, меняй размер за угол, <b>растягивай картинку за боковые маркеры</b>, крути за кружок. Над холстом выравнивание, группировка 🔗 (выделена группа: та же кнопка разгруппирует), показать/скрыть, копия и удаление; кнопка <b>Вид</b> включает сетку и курсоры модераторов. Картинку можно перетащить из папки или вставить через <kbd>Ctrl+V</kbd>.</li>
<li><b>Справа слои</b> и настройки выбранного элемента: шрифт, цвет, анимации, «показать на N секунд». Глазик 👁 прячет со стрима, не удаляя.</li>
<li><b>Папки в слоях.</b> Выдели несколько элементов (Shift+клик по слоям выделяет диапазон, Ctrl+клик добавляет один) и нажми Ctrl+G: они станут папкой «Группа 1», которая двигается вместе. Двойной клик по имени или F2 переименует папку, ▸ сворачивает её. 👁 и ⚡ папки действуют на всё внутри. Чтобы скрыть сразу много слоёв, зажми 👁 и проведи по строкам.</li>
<li><b>Сцены</b> запоминают весь экран, а <b>библиотека</b> хранит отдельные элементы.</li>
<li><b>Ctrl+C / Ctrl+V</b> копируют элементы, в том числе в другую комнату. Подробнее о клавишах в конце справки.</li>
<li><b>Слои.</b> Строки слоёв тащатся мышью: так меняется порядок. Элемент, брошенный на папку, входит в неё, вытащенный из папки выходит. У строки есть кнопка удаления.</li>
<li><b>Скрыть всё</b> в шапке закрывает глазки у видимых элементов и запоминает их. «Показать всё» открывает ровно их, а то, что ты открыл вручную в промежутке, остаётся открытым.</li>
<li><b>Боковые панели.</b> Две кнопки в шапке прячут левую и правую панель, холст растягивается. Выбор запоминается.</li>
<li><b>Отмена по элементам.</b> <kbd>Ctrl+Z</kbd> отменяет последнее действие, <kbd>Ctrl+Y</kbd> или <kbd>Ctrl+Shift+Z</kbd> возвращает. Отмена касается только твоих правок: если другой модератор в это время менял другой элемент, его работа не откатится.</li>
</ul>`],
['stream', 'Камера, экран и микрофон', `
<p>В пульте вкладка ➕ Добавить, блок <b>Трансляция</b>: кнопки <b>Камера</b>, <b>Экран</b> и <b>Микрофон</b>. Нажми кнопку, выбери устройство (для экрана или окна откроется системный выбор), и на холсте появится слой. Это обычный слой: двигай, меняй размер, обрезай (Alt + край), прячь глазком. Кнопка ещё раз или ■ в списке останавливает трансляцию.</p>
<ul>
<li><b>Стример</b> показывает свои камеру, экран и микрофон без разрешений. Картинка идёт <b>прямо</b> в виджет OBS на этом же ПК.</li>
<li><b>Модератор</b> может делиться камерой, экраном и микрофоном, только если стример включил это переключателями на вкладке «Комната» (по умолчанию всё выключено). Без разрешения кнопки неактивны. Стример подтверждает каждую трансляцию в пульте или в доке OBS и в любой момент может выключить её, тогда слой на стриме гаснет сразу.</li>
<li><b>Микрофон</b> появляется слоем без картинки: у него громкость и мьют, он есть и во вкладке «Звук».</li>
<li><b>Фон под холстом.</b> В «Эфире» у стримера есть карточка <b>Показать модераторам</b>: выбери «Мой экран» или «Камера OBS» и нажми «Начать показ». Для камеры сначала нажми в OBS «Запустить виртуальную камеру». Картинка приходит быстрее, чем с Twitch; строка под кнопкой говорит, что сейчас видят модераторы. Каждый модератор может убрать эту картинку у себя переключателем «Экран от стримера» в разделе «Фон под холстом»; там же задаются канал Twitch или картинка, которые видны без неё. На стрим фон не попадает.</li>
</ul>
<p><b>Как это едет.</b> Сначала пробуется прямое соединение (WebRTC): с задержкой в десятки миллисекунд, без серверов посередине. Между разными ПК оно работает по адресам Tailscale и ZeroTier и в одной локальной сети. Если за 5 секунд прямая связь не поднялась (Radmin VPN, проброс порта, закрытый UDP), картинка идёт запасным путём через Hudini Host стримера, задержка около секунды. Там, где WebRTC нет (так бывает в программе на Linux), картинка сразу идёт через Host. Какой путь сейчас, видно в списке трансляций и на слое: «прямое · 40 мс» или «через Host · ~1 с».</p>
<p><b>Безопасность.</b> Всё зашифровано: договорённость о соединении запечатана ключом комнаты, видео идёт по DTLS-SRTP, а запасной путь шлёт куски, запечатанные ключом комнаты, а Hudini Host передаёт их дальше, не расшифровывая. Публичных серверов нет, публичные IP-адреса в договорённость не попадают.</p>
<p><b>Звук экрана.</b> В программе на Windows 11 и Linux перед выбором экрана спросят, чей звук отдавать: <b>Весь</b>, <b>Только эти</b>, <b>Все, кроме этих</b> или <b>Без звука</b>. Звук самой Hudini не передаётся. Чтобы программа появилась в списке, включи в ней звук. Выбор запоминается; чтобы сменить его, останови трансляцию и начни заново. На стриме звук слышно, когда у слоя включён «Звук на стриме»: если звук выбран, он включён сразу. На Linux нужен пакет <b>pulseaudio-utils</b>.</p>
<p>Если кнопка «Экран» не работает в приложении на Linux, системе нужны пакеты WebRTC и PipeWire.</p>`],
['draw', 'Рисование', `
<p>Добавить → <b>Рисунок</b> создаёт слой для рисования. Рисуешь прямо на холсте пульта, над холстом появляется полоса с инструментами.</p>
<ul>
<li><b>Кисти</b>: ручка, маркер, неон, фигуры и стрелки (прямая, стрелка, круг, прямоугольник) и ластик.</li>
<li><b>Кисть из фото</b>: выбери картинку и один из двух режимов. «Штамп» ставит копии картинки вдоль линии, «текстура» заливает линию фотографией.</li>
<li><b>Пипетка</b> берёт цвет с холста или из фото. <b>Палитра из фото</b> показывает 6–8 главных цветов картинки.</li>
<li><b>«Вживую»</b>: штрих виден на стриме сразу. <b>«По кнопке»</b>: стрим увидит рисунок после «Показать».</li>
<li><b>Штрихи тают</b>: по умолчанию выключено, линии остаются. Если включить переключатель, через заданное время (от 1 до 60 с) они начнут таять, а второй ползунок решает, за сколько растают: от сразу до 15 с.</li>
<li>Рисовать могут все модераторы сразу, штрихи не теряются. Готовый рисунок сохраняется в библиотеку, как любой элемент.</li>
</ul>`],
['files', 'Файлы и место', `
<p>Картинки, GIF и видео с компьютера хранятся у стримера в Hudini, <b>зашифрованными</b> ключом комнаты: открывают их виджет и пульты. Прямые ссылки на адреса локальной сети (картинки, видео, звуки) на стриме не загружаются: загрузи файл.</p>
<p>В пульте под кнопкой «Из файла» видно, сколько места осталось. Если место кончилось, загрузка не пройдёт, и пульт предложит <b>🧹 Удалить неиспользуемые файлы</b>: удалятся те, которых нет на экране, в сценах, библиотеке и сценариях (файлы других модераторов тоже учитываются, если они подключались после обновления). Та же кнопка есть во вкладке «Настройки». Сама программа ничего не удаляет.</p>
<p>Лимиты меняет стример на вкладке «Комната».</p>`],
['chat', 'Чат, голосования, счётчики', `
<p>Вкладка 💬 Чат читает чат Twitch без входа в аккаунт. Клик по сообщению показывает его на стриме.</p>
<p>Если стример указал канал в Hudini Host (карточка «Канал Twitch»), пульт берёт его оттуда и подключается сам: поля канала в чате, в слое «Чат на стриме» и в колонке браузера меняются только в Host. В «Фоне под холстом» вместо канала можно вставить ссылку на картинку.</p>
<p>Кнопка <b>💬 Чат на стриме</b> во вкладке «Добавить» выводит на стрим ленту всех сообщений канала сбоку. Тему оформления (стекло, пузыри, минимализм, неон, панель, карточки), исчезание сообщений через N секунд, порядок (новые снизу или сверху) и значки настраивают справа. Сообщение, которое модератор удалил, или зритель, которого забанили или отправили в таймаут, сразу пропадают и с экрана. Показ одного сообщения кликом работает как раньше.</p>
<p>Кнопка <b>🪟 Добавить панель</b> в шапке открывает и закрывает браузер справа. По умолчанию там чат Twitch подключённого канала: войди в свой аккаунт один раз, и все кнопки модератора (удалить, таймаут, бан) работают как на сайте. Кнопка «+» добавляет вкладки с любыми сайтами. Ширина колонки меняется за её левый край.</p>
<p><b>Голосование</b>: зрители пишут цифру варианта. Один зритель — один голос, засчитывается последний выбор. <b>Счётчик</b> в режиме «По сообщениям в чате» считает команду или слово (например, «F»), можно только от модераторов.</p>
<p><b>Команды в чате</b> (Чат → «Команды в чате», выбери, кому можно): <code>!опрос</code>, <code>!опрос 60</code> — закрыть само через 60 с, <code>!опрос стоп</code>; <code>!таймер 5м</code>, <code>!таймер стоп</code> / <code>старт</code> / <code>сброс</code>.</p>
<p><b>Смайлы 7TV, BTTV и FFZ.</b> В настройках чата три переключателя на каждую комнату, по умолчанию выключены. Включённые смайлы видны в ленте пульта, в чате и в сообщениях на стриме. Смайлы грузятся с внешних серверов, об этом напоминает подсказка «?» у заголовка. Если эти серверы не открываются, смайлы приходят через Hudini Host стримера. Свои смайлы стример добавляет в Host: карточка «Канал Twitch» → «Загрузить эмоуты вручную» (PNG, GIF или WebP до 1 МБ, всего до 500); они работают и при выключенных переключателях.</p>`],
['scenarios', 'Сценарии β', `
<p>«Если… → то…»: например, кто-то написал <code>!кринж</code> → показать картинку на 5 секунд и запустить конфетти. Условия: команда в чате, событие CS2, конец таймера, цель счётчика или кнопка.</p>
<p>Сценарий это не сцена: сцена хранит набор элементов на экране, а сценарий сам выполняет действия по условию (в том числе может показать сцену).</p>
<p>Сценарии выполняет открытый пульт. Если пульт открыт у двух модераторов, включи «Выполнять в этом пульте» только у одного.</p>`],
['giveaway', 'Розыгрыш', `
<p>Вкладка <b>🎁 Розыгрыш</b>: один розыгрыш, четыре вида. Четыре строки показывают, что настроено: <b>Что разыгрываем</b>, <b>Участники</b>, <b>Вид</b> и <b>Итог</b>. Нажми строку, чтобы изменить. Под ними участники и победители, внизу кнопка, что делать сейчас: <b>«Начать сбор»</b>, <b>«Крутить»</b> или <b>«Ещё победитель»</b>. Рядом <b>«Тест»</b>, <b>«Закрыть сбор»</b>, <b>«Скрыть итог»</b> или <b>«Новый розыгрыш»</b>. Если кнопка серая, над ней написано, чего не хватает.</p>
<ul>
<li><b>Что разыгрываем</b>: «Один приз» крутит ники участников и называет, кто его выиграл. «Несколько призов»: сначала лента выбирает зрителя, потом выбранный вид крутит ему приз. «Приз выбывает после выигрыша» не даёт выиграть его второй раз, «↩ Вернуть призы» возвращает все. «Дальше крутить»: по кнопке, приз сразу после зрителя или само до последнего приза («⏹ Остановить» прерывает). У приза есть название, шанс в процентах, цвет или редкость, а у ленты и кейса ещё картинка. Если вместе не 100%, шансы считаются пропорционально.</li>
<li><b>Участники</b>: <b>Из чата</b> (зрители пишут слово, сбор по времени, только подписчики, шанс x2), <b>Список</b> (один ник в строке, «ник x3» даёт тройной шанс, до 200 ников; выпавший может выбывать) или <b>Один ник</b>.</li>
<li><b>Вид</b>: <b>Лента</b>, <b>Кейс</b>, <b>Колесо</b> или <b>Капсулы</b>, «Показывать на стриме», заголовок; в «Ещё» шрифт, цвета, громкость и звуки кейса. Участники и призы при смене вида остаются. Размер и место меняются мышью на холсте.</li>
<li><b>Кейс</b> открывается четырьмя способами: <b>Обычный</b> (честная лента), <b>«Почти выпало»</b>, <b>Случайный</b> (пульт выбирает из этих двух, зрители не знают) и <b>Второй шанс</b> (выпала карточка «Перекрут», и лента крутится ещё раз).</li>
<li><b>Итог</b>: сколько держать на стриме («пока не скрою» или по времени), свой звук, видео (можно с гринскрином), конфетти, ник и шанс приза. Для ленты с одним призом и участниками из чата можно ждать ответа победителя в чате: не ответил вовремя, и лента крутится заново без него.</li>
<li><b>Победители</b>: вкладка под строками, кнопка 📋 копирует список. Hudini Host пишет их ещё и в файл winners.txt в папке с данными. Удаляется розыгрыш в слоях или клавишей Delete.</li>
<li><b>Команды в чате</b> для стримера и тех, кому разрешены команды: <code>!розыгрыш старт</code>, <code>!розыгрыш 90</code> (сбор на 90 секунд), <code>стоп</code>, <code>крути</code>, <code>сброс</code>. Если пульт открыт у двух модераторов, крутит один.</li>
<li><b>Запуск зрителями</b> («Участники» → «Ещё» при участниках из списка или одном нике, входить в Twitch не нужно): <b>команда в чате</b> (по умолчанию «!крутить», на другом языке надписей на стриме «!spin», «!крутити» или «!drehen»; слово меняется), «кто может»: стример и модераторы, сабы или все. Режим «добавить в участники» кладёт зрителя в список, «крутить сразу» крутит приз для его ника. «Пауза» не даёт запускать чаще, «лимит на зрителя» ограничивает число запусков одного человека (0 значит без лимита).</li>
<li><b>Награда за баллы</b>: создай награду в Twitch и включи ей <b>«Требовать от зрителя ввести текст»</b> (Панель управления → Награды за баллы канала → Добавить → «Требовать ввод текста»). Без ввода текста награда в чат не приходит. Потом в пульте нажми «🔍 Определить награду», попроси кого-нибудь (или сам) получить награду и выбери её в списке. Фильтр «только одно слово» (по умолчанию включён) отбрасывает длинные тексты, можно указать слово, которое обязательно ввести. Всё отброшенное видно в списке «Пропущено».</li>
</ul>`],
['sound', 'Звук', `
<p>Вкладка <b>🔊 Звук</b>: общая громкость (та же, что в шапке), громкость эффектов и отдельный ползунок на каждый звук.</p>
<p>У видео, сайтов, кейса, таймера и розыгрыша своя громкость, на стриме она умножается на общую. Значок 🔇 выключает звук элемента (у видео и сайтов это их собственный звук).</p>
<p><b>Что слышит модератор.</b> То же, что стрим: эффекты, розыгрыши, таймеры, видео и трансляции, кроме своей. Громкость и 🔇 только для себя: вкладка «Звук», строка «Звуки оверлея». Стример слышит оверлей из OBS.</p>`],
['cs2', 'CS2', `
<p>В пульте стримера на вкладке «CS2» нажми <b>🎯 Подключить CS2</b> и перезапусти игру. Это официальная функция Valve (Game State Integration): игра сама отправляет данные программе. Ничего не внедряется в игру, бана за это нет.</p>
<p>В пульте добавь виджет 🎯 CS2 и выбери вид: карточка игрока, K/D/A, HP, деньги, оружие, всплывашка DOUBLE / TRIPLE / ACE. Виды «наблюдатель» (α) работают, когда стример смотрит игру зрителем.</p>
<ul>
<li><b>Киллфид</b> Hudini по умолчанию выключен, на экране виден киллфид самой игры. Включается переключателем у элемента CS2.</li>
<li><b>K/D</b> показывается значками: прицел 12 · череп 5. Коэффициент 2.40 остался там, где был.</li>
<li><b>«Файт».</b> Над холстом пульта на 2–5 секунд появляется плашка вроде «Файт: 3 SaiYeah ↔ 7 gospoja». Она видна на любой вкладке и в доке, на стрим не идёт.</li>
<li><b>Серия карт</b>: формат BO1, BO3 или BO5. Host сам записывает итог каждой карты, счёт можно сбросить или поправить вручную. Серия видна в scorebar, hud_tour и в авто-табе.</li>
<li><b>Авто-таб</b>: анимированная таблица со всеми игроками (K/D, ADR, HS%, деньги, оружие, счёт, серия). Появляется сама на тактических таймаутах и паузе, при смене сторон и в конце карты с итогами и MVP. Тумблер и выбор моментов во вкладке CS2, есть четыре стиля.</li>
<li><b>Номера игроков.</b> В авто-табе есть переключатель: «как в игре» (клавиши наблюдателя CS2) или «по порядку в худе» (слева 1–5, справа 6–0).</li>
<li><b>Убрать из ников.</b> Приписки вроде Lite и Premium на Cybershoke вырезаются из ников на экране. Список слов через запятую (по умолчанию «Lite, Premium»), пустое поле ничего не убирает.</li>
<li><b>Радар</b>: где стоит каждый игрок, цвет команды, номер слота, мёртвые и бомба. Фирменные карты в трёх темах.</li>
<li><b>Гранаты на радаре</b>: молотов, HE, флешка и дым летят со следом и оставляют зону действия. Включается в настройках радара, типы и вид (значки со следом или точки) выбираются там же. Нужен файл CS2 из Hudini Host: после обновления нажми «Подключить CS2» и перезапусти игру. Работает, когда ты смотришь матч зрителем.</li>
</ul>`],
['perms', 'Права модераторов и док OBS', `
<p><b>Права.</b> На вкладке «Комната» стример выбирает, что разрешено модераторам: семь переключателей. Общий выключатель «Трансляции модераторов» стоит в «Эфире». Включены по умолчанию: звуки и видео; сайты и файлы; чат, рисование и эффекты; кейсы, розыгрыши, опросы и CS2. Выключены по умолчанию: камера, экран и микрофон модераторов. Выключенное пропадает из пульта и не проходит на стрим.</p>
<p><b>Быстрые выключатели</b> в доке OBS отключают на стриме прямо сейчас чат, CS2-HUD, звуки, рисунки, эффекты или авто-таб CS2.</p>
<p><b>Док OBS</b>: вкладки «Статус», «Элементы» (кнопка 📺 прячет элемент только на стриме), «Люди» (кто на связи, пинг, способ связи, кнопка «Отключить», трансляции) и «CS2» (счёт и наблюдаемый игрок). Крупная подсказка «файт» всплывает поверх любой вкладки.</p>
<p><b>Отключить модератора.</b> «Отключить» в доке или в меню «Кто на связи» вверху пульта не пускает его 10 минут, «Пустить снова» там же отменяет запрет. Если модератор подключён через туннель на своём ПК (адрес 127.0.0.1), запрет снимается и после перезапуска пульта. Чтобы убрать насовсем, выдай новый код. Переключатель «Пускать модераторов» в карточке кода закрывает вход всем.</p>
<p><b>Одно окно стримера.</b> Программа сразу открывает пульт на этом же ПК без кода и пароля. <b>«Эфир»</b>: всё нужное во время стрима, <b>«Холст»</b>: экран стрима, где двигают элементы. Модераторы могут работать параллельно. Если что-то в этом окне не работает, старое окно Hudini Host открывается через «Ещё» или значок в трее.</p>
<p><b>Журнал и «О программе».</b> На вкладке «Настройки» есть журнал подключений (адреса модераторов записаны частично, например <code>100.x.x.12 (Tailscale)</code>) и карточка «О программе» с версией и благодарностями тестерам.</p>`],
['updates', 'Обновления и уведомления', `
<ul>
<li><b>Обновления</b> (у стримера: раздел «Запуск и обновления»; у модератора: кнопка «Обновления» на первом экране или ⚙ Настройки → Вид пульта → «Обновления приложения»). Программа сама не перезапускается никогда: новую версию ставит только твой клик по кнопке обновления. Если в это время идёт стрим, отдельное окно переспросит.</li>
<li><b>Канал обновлений.</b> «Стабильная» получает готовые версии, «Бета» получает новое раньше, но в ней возможны ошибки. Если после бета-версии вернуться на стабильный канал, можно откатиться на последнюю стабильную или дождаться новой.</li>
<li><b>Обновляйтесь вместе.</b> Если версии у стримера и модератора разные, пульт подсказывает это, а в меню «Кто на связи» отставший модератор помечен «старая версия». После обновления стримера один раз обнови источник «Браузер» в OBS.</li>
<li><b>Уведомления</b> (раздел «Уведомления» у стримера): модераторы, OBS, CS2 и сама программа. Каждую группу можно раскрыть и выключить отдельные события. Пока окно на виду, системными уведомлениями приходят только запросы камеры, экрана и микрофона.</li>
<li><b>Звуки программы</b> включаются и выключаются в настройках. Виджет в OBS их не играет.</li>
</ul>`],
['labels', 'Что значат β и α', `
<p>Всё без меток стабильное. <b>β (бета)</b> работает, но мало проверено на разных компьютерах. <b>α (альфа)</b> — эксперимент, может ломаться и меняться. Нажми на метку в пульте, чтобы сообщить о проблеме.</p>`],
['layout', 'Вид пульта и обучение', `
<p>Настройки → 🎛 Вид пульта: готовые раскладки (Классика, Большой холст, Ноутбук, Свободные окна), размер текста, анимации, компактный режим. Колонки тянутся за край, вкладки перетаскиваются, разделы сворачиваются кликом по заголовку, и пульт это запоминает.</p>
<p>Вид хранится только в этом браузере. Его можно сохранить в файл и загрузить в другом браузере. Если сохранённый вид не загрузится, пульт вернёт прошлую версию или стандартный.</p>
<p>Кнопка <b>❓</b> вверху открывает меню: повторить обучение, эта справка и клавиши.</p>`],
['security', 'Безопасность и данные', `
<ul>
<li>Модератор подключается <b>напрямую</b> к ПК стримера по TLS. Отпечаток сертификата лежит в коде, и Hudini его проверяет: подмена по дороге не пройдёт.</li>
<li>Всё, что уходит на экран, <b>шифруется</b> (AES-256) и <b>подписывается</b> ключом модератора. Виджет отбрасывает всё, что не подписано.</li>
<li>У Hudini нет своих серверов и аккаунтов. Экран, файлы и данные CS2 идут только через ПК стримера.</li>
<li>Файлы хранятся у стримера зашифрованными ключом комнаты: открывают их виджет и пульты.</li>
<li>Файлы виджета, которые Hudini Host скачивает с сайта, принимаются только с верной подписью.</li>
<li>Пароль на пульт (⋯ Ещё → Защитить паролем) шифрует комнаты и ключи на ПК модератора. Бэкап всегда шифруется паролем (можно тем же).</li>
<li>Если код утёк, стример нажимает «Новый код» в окне Hudini: все отключаются, старый код не работает.</li>
</ul>`],
['trouble', 'Если что-то не работает', `
<ul>
<li><b>Капсула вверху пишет «сервер не отвечает» или «Ждём Hudini Host»</b>: нет связи со стримером. Проверь, что Hudini у стримера запущен, что вы в одной сети (VPN или проброс порта), что код свежий (если адреса менялись, нужен новый) и что Windows не блокирует программу. Подробнее в разделе «Как подключиться».</li>
<li><b>«Отпечаток не совпал: код устарел»</b>: у Hudini стримера другой сертификат (например, программу поставили заново без папки data). Попроси у него новый код.</li>
<li><b>«Неверный пароль»</b>: стример выдал новый код или пересоздал комнату. Попроси новый код.</li>
<li><b>«Стример поставил управление на паузу»</b>: стример нажал паузу или отключил тебя на 10 минут. Пульт вернётся сам, когда пустят.</li>
<li><b>«OBS: не видно»</b>: источник «Браузер» выключен, не в текущей сцене или в нём старая ссылка. В свойствах источника нажми «Обновить кэш текущей страницы».</li>
<li><b>«OBS: ⚠ не 16:9»</b>: в источнике стоит не тот размер (по умолчанию 800×600). Поставь 1920×1080 и нажми <kbd>Ctrl+F</kbd>.</li>
<li><b>Не грузится файл</b>: проверь место (под кнопкой «Из файла») и лимит на один файл.</li>
<li><b>Пропали комнаты, сцены или сценарии</b>: восстанови из бэкапа (⚙ Настройки → Бэкап → «Из бэкапа»). Стримера, пропавшего из списка сессий, добавь заново по коду.</li>
<li><b>Нужен журнал</b>: на первом экране Hudini кнопка «📁 Журналы», в пульте стримера «Настройки» → «Журнал». Приложи файл, когда пишешь о проблеме.</li>
</ul>
<p>Не помогло? <a href="https://niko-ua-designer.github.io/hudini/report.html?lang=ru" target="_blank" rel="noopener">Предложи идею или сообщи о проблеме</a>.</p>`],
['keys', 'Клавиши', `
<ul>
<li><kbd>Ctrl+Z</kbd> отменить · <kbd>Ctrl+Y</kbd> / <kbd>Ctrl+Shift+Z</kbd> вернуть · <kbd>Del</kbd> удалить · <kbd>Esc</kbd> снять выделение</li>
<li><kbd>Ctrl+C</kbd> / <kbd>Ctrl+V</kbd> копировать и вставить · <kbd>Ctrl+X</kbd> вырезать · <kbd>Ctrl+D</kbd> копия рядом</li>
<li><kbd>Shift</kbd>+клик или рамкой — выделить несколько · <kbd>Ctrl+A</kbd> всё · <kbd>Ctrl+G</kbd> группа · <kbd>Ctrl+Shift+G</kbd> разгруппировать · <kbd>F2</kbd> переименовать папку</li>
<li><kbd>H</kbd> скрыть/показать · <kbd>F</kbd> показать на N секунд · <kbd>1</kbd>…<kbd>9</kbd> то же для слоя с этим номером</li>
<li>Стрелки — сдвиг (<kbd>Shift</kbd> сильнее) · колёсико — размер · <kbd>Alt</kbd>+колёсико — поворот</li>
<li>Элемент прилипает к краям и центрам других (голубая линия) · <kbd>Ctrl</kbd> при перетаскивании отключает привязку</li>
<li><kbd>Пробел</kbd> таймер · <kbd>+</kbd>/<kbd>−</kbd> счётчик · <kbd>P</kbd> анимация</li>
</ul>`],
  ],
},
en: {
  title: 'Hudini help', search: 'Search help…', empty: 'Nothing found',
  sections: [
['about', 'What is Hudini', `
<p>Hudini is a stream overlay run by a moderator. You show text, pictures, GIFs, video, websites, timers, polls, cases and effects on the streamer's screen, and the streamer clicks nothing.</p>
<p>It is <b>one app</b>, installed on both computers. On the first start you choose who you are:</p>
<ul>
<li><b>Streamer tab</b>: Hudini on the streamer's PC stores the files, accepts moderators and feeds the overlay to OBS.</li>
<li><b>Moderator tab</b>: Hudini on your PC with the panel. You paste the streamer's code and run their screen.</li>
<li><b>The widget</b> is a Browser source in OBS that draws the overlay over the stream.</li>
</ul>
<p>The moderator connects <b>straight</b> to the streamer's PC, there is no Hudini server in the middle. It works with Twitch, YouTube and any platform you stream to through OBS.</p>`],
['streamer', 'Streamer: first start', `
<ol>
<li>Download Hudini for your system from <a href="https://github.com/niko-ua-designer/hudini/releases/latest" target="_blank" rel="noopener">Releases</a>, unpack it and run it.</li>
<li>Choose the <b>Streamer</b> tab and press Start. The “Remember my role” switch skips this screen next time.</li>
<li>The panel opens. On the “Room” tab on the left, in the card <b>“OBS link”</b>, press Copy. In OBS: Sources → <b>+</b> → <b>Browser</b>, paste the link, width <b>1920</b>, height <b>1080</b>, then select the source and press <kbd>Ctrl+F</kbd>.</li>
<li>Agree with your moderator on how to connect (the “How do we connect?” section below). On the first start Windows asks about the firewall: allow private networks.</li>
<li>In the card <b>“🔑 Moderator code”</b> on the same tab press Copy and send it to the moderator in a private message.</li>
<li>On the <b>“Chat”</b> tab enter your Twitch channel: it fills into the chat of every moderator.</li>
</ol>
<p><b>The code is an access key</b>: it holds the password, the room keys, the certificate fingerprint and the addresses. Give it only to people you trust. “New code” disconnects every moderator and the old code stops working.</p>
<p><b>Dock in OBS (optional):</b> on the “Room” tab the card “Dock in OBS (optional)” shows how to add a small panel with the status and the buttons “Hide overlay”, “Stop sounds” and “Pause moderators”.</p>
<p>Do not quit Hudini while you stream (the close button only hides the window to the tray). To get back to the role choice use the tray icon (“Switch role”).</p>`],
['mod', 'Moderator: first start', `
<ol>
<li>Download Hudini, run it and choose the <b>Moderator</b> tab.</li>
<li>The streamer sends you a code. Paste it into the line at the top and press <b>➕ Add</b>. If you press <kbd>Ctrl+V</kbd> outside that line or drag the code into the window, it is added by itself. Then press the <b>Join</b> button next to that streamer.</li>
<li>The streamer is added to the list. In the ⋯ menu you can pin 📌, rename or delete them, and next time just press the “Join” button.</li>
<li>When the capsule at the top shows the network and the ping, you are connected (green is fast, yellow and red are slower). “OBS: visible” means the widget works on the streamer's side.</li>
</ol>
<p>The streamer sends a second moderator the same code. It gives full control, so share it only with people you trust.</p>`],
['connect', '', ``],
['panel', 'The panel: what is where', `
<ul>
<li><b>Header</b>: the connection capsule (network, <b>ping</b>, OBS state), overall volume, the ↶ ↷ arrows (undo and redo), “Hide all”, ❓ and the <b>⋯ More</b> menu (frame, password, my name, clear all).</li>
<li><b>Name.</b> On the first visit the panel asks a moderator what to call them. The streamer and other moderators see the name, also next to the cursor. Change it in <b>⋯ More → My name</b>.</li>
<li><b>Tab rail on the left</b>: ➕ Add (text, pictures, video, websites, widgets, effects), 🎞 Scenes and library, 💬 Chat, ⚡ Scenarios, 🎁 Giveaway, 🎯 CS2, 🔊 Sound, ⚙ Settings.</li>
<li><b>The canvas in the middle</b> is the streamer's screen. Drag an element, resize it by a corner, <b>stretch a picture by the side handles</b>, rotate it by the circle. Above the canvas: align, group 🔗 (with a group selected the same button ungroups it), show/hide, copy and delete; the <b>View</b> button turns on the grid and the moderator cursors. Drag a picture in from a folder or paste it with <kbd>Ctrl+V</kbd>.</li>
<li><b>Layers on the right</b> and the settings of the selected element: font, color, animations, “show for N seconds”. The eye 👁 hides it from the stream without deleting it.</li>
<li><b>Folders in layers.</b> Select several elements (Shift+click selects a range of layers, Ctrl+click adds one) and press Ctrl+G: they become a folder called “Group 1” that moves together. Double-click the name or press F2 to rename it, ▸ folds it. The folder's 👁 and ⚡ act on everything inside. To hide many layers at once, hold 👁 and drag over the rows.</li>
<li><b>Scenes</b> remember the whole screen, the <b>library</b> keeps single elements.</li>
<li><b>Ctrl+C / Ctrl+V</b> copy elements, also into another room. Keys are listed at the end of this help.</li>
<li><b>Layers.</b> Drag layer rows to change the order. An element dropped on a folder goes inside, one pulled out of a folder leaves it. Every row has a delete button.</li>
<li><b>Hide all</b> in the header closes the eyes of the visible elements and remembers them. “Show all” opens exactly those, and anything you opened by hand in between stays open.</li>
<li><b>Side panels.</b> Two buttons in the header hide the left and the right panel, and the canvas stretches. The choice is remembered.</li>
<li><b>Undo per element.</b> <kbd>Ctrl+Z</kbd> undoes your last action, <kbd>Ctrl+Y</kbd> or <kbd>Ctrl+Shift+Z</kbd> redoes it. It only touches your own edits: if another moderator changed a different element meanwhile, their work is not rolled back.</li>
</ul>`],
['stream', 'Camera, screen and microphone', `
<p>In the panel open ➕ Add, block <b>Broadcast</b>: buttons <b>Camera</b>, <b>Screen</b> and <b>Microphone</b>. Press one, pick a device (for a screen or a window the system picker opens) and a layer appears on the canvas. It is a normal layer: move it, resize, crop (Alt + edge), hide it with the eye. Press the button again, or ■ in the list, to stop.</p>
<ul>
<li>The <b>streamer</b> shows their own camera, screen and microphone without any permission. The picture goes <b>straight</b> to the OBS widget on the same PC.</li>
<li>A <b>moderator</b> can share a camera, screen or microphone only if the streamer switched it on with the switches on the “Room” tab (everything is off by default). Without permission the buttons are disabled. The streamer confirms every broadcast in the panel or in the OBS dock and can cut it at any moment: the layer disappears from the stream at once.</li>
<li>The <b>microphone</b> is a layer without a picture: it has a volume and a mute, and it is in the Sound tab too.</li>
<li><b>Backdrop under the canvas.</b> In “Live” the streamer has the <b>Show to moderators</b> section: pick “My screen” or “OBS camera” and press “Start showing”. For the camera, press “Start Virtual Camera” in OBS first. The picture arrives faster than from Twitch; the line under the button says what the moderators see now. Each moderator can switch this picture off with “The streamer's screen” in the “Backdrop under the canvas” section; the Twitch channel or picture shown without it is set there too. The backdrop never reaches the stream.</li>
</ul>
<p><b>How it travels.</b> First a direct connection (WebRTC) is tried: tens of milliseconds, no server in between. Between different PCs it works over Tailscale and ZeroTier addresses and inside one local network. If the direct link does not come up in 5 seconds (Radmin VPN, a forwarded port, blocked UDP), the picture takes the fallback road through the streamer's Hudini Host, about a second of delay. Where there is no WebRTC (this happens in the app on Linux), the picture goes through Host right away. The current road shows in the broadcast list and on the layer: “direct · 40 ms” or “via Host · ~1 s”.</p>
<p><b>Security.</b> Everything is encrypted: the connection set-up is sealed with the room key, video runs over DTLS-SRTP, and the fallback sends pieces sealed with the room key, and Hudini Host passes them on without decrypting. No public servers, and public IP addresses never go into the connection set-up.</p>
<p><b>Screen sound.</b> In the program on Windows 11 and Linux, before the screen choice you are asked whose sound to send: <b>All</b>, <b>Only these</b>, <b>All except these</b> or <b>No sound</b>. Hudini's own sound is not sent. A program appears in the list once it plays a sound. The choice is remembered; to change it, stop sharing and start again. The stream hears it when "Sound on stream" is on for the layer: if you chose a sound, it is on from the start. Linux needs the <b>pulseaudio-utils</b> package.</p>
<p>If the Screen button does not work in the app on Linux, the system needs the WebRTC and PipeWire packages.</p>`],
['draw', 'Drawing', `
<p>Add → <b>Drawing</b> creates a layer to draw on. You draw right on the panel canvas, and a toolbar appears above it.</p>
<ul>
<li><b>Brushes</b>: pen, marker, neon, shapes and arrows (line, arrow, circle, rectangle) and an eraser.</li>
<li><b>Photo brush</b>: pick a picture and one of two modes. “Stamp” puts copies of the picture along the line, “texture” fills the line with the photo.</li>
<li><b>Eyedropper</b> picks a colour from the canvas or from a photo. <b>Palette from a photo</b> shows the 6-8 main colours of the picture.</li>
<li><b>“Live”</b>: a stroke shows on stream at once. <b>“On button”</b>: the stream sees the drawing after you press Show.</li>
<li><b>Fading strokes</b>: off by default, lines stay. With the switch on they start to fade after a set time (1 to 60 s), and the second slider sets how long the fading takes: from at once to 15 s.</li>
<li>All moderators can draw at the same time and no strokes get lost. A finished drawing goes to the library like any element.</li>
</ul>`],
['files', 'Files and storage', `
<p>Pictures, GIFs and videos from your computer are stored on the streamer's PC in Hudini, <b>encrypted</b> with the room key: the widget and the panels open them. Links that point straight at your local network (pictures, video, sounds) are not loaded on stream: upload the file instead.</p>
<p>Under the “From file” button the panel shows how much space is left. When it's full, the upload is refused and the panel offers <b>🧹 Delete unused files</b>: files that aren't on screen, in scenes, the library or scenarios are removed (files of other moderators count too if they have connected since the update). The same button is in the Settings tab. The app itself never deletes anything.</p>
<p>The streamer changes the limits on the “Room” tab.</p>`],
['chat', 'Chat, polls, counters', `
<p>The 💬 Chat tab reads Twitch chat without logging in. Click a message to show it on stream.</p>
<p>If the streamer has set a channel in Hudini Host (the “Twitch channel” card), the panel takes it from there and connects by itself: the channel fields in the chat, in the “Chat on stream” layer and in the browser column are changed only in Host. In “Backdrop under the canvas” you can still put a picture link instead of the channel.</p>
<p>The <b>💬 Chat on stream</b> button in the Add tab puts a feed of all channel messages on the side of the stream. Set the theme (glass, bubbles, minimal, neon, panel, cards), how long a message stays, the order (new at the bottom or on top) and the badges on the right. A message a moderator deletes, or a viewer who is banned or timed out, disappears from the screen right away. Showing a single message by click works as before.</p>
<p>The <b>🪟 Add panel</b> button in the header opens and closes a browser on the right. By default it shows the Twitch chat of the connected channel: log in once and all moderator buttons (delete, timeout, ban) work like on the site. The “+” button adds tabs with any website. Drag the column's left edge to resize it.</p>
<p><b>Poll</b>: viewers type the number of an option. One viewer, one vote; the last choice counts. The <b>counter</b> in “From chat messages” mode counts a command or a word (for example “F”), optionally from moderators only.</p>
<p><b>Chat commands</b> (Chat → “Chat commands”, choose who may use them): <code>!poll</code>, <code>!poll 60</code> to close by itself in 60 s, <code>!poll stop</code>; <code>!timer 5m</code>, <code>!timer stop</code> / <code>start</code> / <code>reset</code>.</p>
<p><b>7TV, BTTV and FFZ emotes.</b> In the chat settings there are three switches per room, off by default. Emotes you turn on show in the panel feed, in the chat and in messages on stream. They load from outside servers, and the “?” hint next to the heading says so. If those servers do not open, the emotes come through the streamer's Hudini Host. The streamer can add their own emotes in Host: the “Twitch channel” card → “Upload emotes by hand” (PNG, GIF or WebP up to 1 MB, 500 in all); they work even with the switches off.</p>`],
['scenarios', 'Scenarios β', `
<p>“If… → then…”: for example, someone types <code>!cringe</code> → show a picture for 5 seconds and fire confetti. Triggers: a chat command, a CS2 event, a timer ending, a counter goal or a button.</p>
<p>A scenario is not a scene: a scene keeps a set of elements on screen, while a scenario runs actions by itself when its condition is met (showing a scene can be one of them).</p>
<p>Scenarios run in an open panel. If two moderators have the panel open, turn on “Run in this panel” in only one of them.</p>`],
['giveaway', 'Giveaway', `
<p>The <b>🎁 Giveaway</b> tab: one giveaway, four looks. Four rows show what is set: <b>What is drawn</b>, <b>Participants</b>, <b>View</b> and <b>Result</b>. Click a row to change it. Below are the participants and winners, at the bottom the button for what to do now: <b>“Start entries”</b>, <b>“Spin”</b> or <b>“Next winner”</b>. Next to it <b>“Test”</b>, <b>“Close entries”</b>, <b>“Hide the result”</b> or <b>“New giveaway”</b>. If the button is grey, the line above says what is missing.</p>
<ul>
<li><b>What is drawn</b>: “One prize” spins the participants’ names and shows who won it. “Several prizes”: first the reel picks a viewer, then the chosen view spins a prize for them. “A won prize drops out” keeps a prize from being won twice, “↩ Bring prizes back” returns them all. “Next spin”: by the button, the prize right after the viewer, or by itself until the last prize (“⏹ Stop” ends it). Prizes have a name, a chance in percent and a colour or rarity; in the reel and the case also a picture. If the total is not 100%, chances are counted proportionally.</li>
<li><b>Participants</b>: <b>From chat</b> (viewers type a word, timed entries, subscribers only, x2 chance), a <b>List</b> (one name per line, “name x3” gives a triple chance, up to 200 names; the one who is picked can leave the list) or <b>One name</b>.</li>
<li><b>View</b>: <b>Reel</b>, <b>Case</b>, <b>Wheel</b> or <b>Capsules</b>, “Show on stream”, the title; in “More” the font, colours, volume and case sounds. Participants and prizes stay when you switch. Drag it on the canvas to move or resize it.</li>
<li><b>A case</b> opens in four ways: <b>Normal</b> (an honest reel), <b>“Near miss”</b>, <b>Random</b> (the panel picks one of these two and viewers cannot tell) and <b>Second chance</b> (the “Respin” card drops and the reel spins once more).</li>
<li><b>Result</b>: how long it stays on stream (“until I hide it” or a time), your own sound, a video (greenscreen is possible), confetti, name and chance of the prize. With one prize and participants from chat, the reel can wait for the winner to reply in chat: no reply in time, and it spins again without them.</li>
<li><b>Winners</b>: a tab below the rows, the 📋 button copies the list. Hudini Host also writes them to winners.txt in the data folder. A giveaway is deleted in the layers or with the Delete key.</li>
<li><b>Chat commands</b> for the streamer and those allowed to use commands: <code>!giveaway start</code>, <code>!giveaway 90</code> (entries for 90 seconds), <code>stop</code>, <code>spin</code>, <code>reset</code>. If two moderators have the panel open, only one of them spins.</li>
<li><b>Launch by viewers</b> (“Participants” → “More” with a list or one name, no Twitch login needed): a <b>chat command</b> (“!spin” by default; with another stream text language it is “!крутить”, “!крутити” or “!drehen”; the word is editable) with “who can”: streamer and moderators, subs or everyone. “Add to participants” puts the viewer on the list, “spin right away” spins a prize for their name. “Pause” stops it from starting too often, the “per-viewer limit” caps how many times one person can start it (0 means no limit).</li>
<li><b>Channel-points reward</b>: create a reward in Twitch and switch on <b>“Require viewer to enter text”</b> (Creator Dashboard → Viewer Rewards → Channel Points → Add New Custom Reward). A reward without text input does not reach the chat. Then press “🔍 Find the reward” in the panel, have someone (or yourself) redeem it and pick it from the list. The “only one word” filter (on by default) drops long texts, and you can set a word that must be typed. Everything dropped is listed under “Skipped”.</li>
</ul>`],
['sound', 'Sound', `
<p>The <b>🔊 Sound</b> tab: the overall volume (the same as in the header), the effects volume and a separate slider for every sound.</p>
<p>Videos, websites, the case, the timer and the giveaway have their own volume, which is multiplied by the overall one on stream. The 🔇 icon mutes an element (for videos and websites that is their own sound).</p>
<p><b>What a moderator hears.</b> The same as the stream: effects, giveaways, timers, videos and shared screens, except their own. Volume and 🔇 just for yourself: the “Sound” tab, the row “Overlay sounds”. The streamer hears the overlay from OBS.</p>`],
['cs2', 'CS2', `
<p>In the streamer's panel, on the “CS2” tab, press <b>🎯 Connect CS2</b> and restart the game. This is an official Valve feature (Game State Integration): the game itself sends data to the app. Nothing is injected into the game, so there's no ban risk.</p>
<p>In the panel add the 🎯 CS2 widget and pick a view: player card, K/D/A, HP, money, weapon, DOUBLE / TRIPLE / ACE popup. The “Spectator” views (α) work when the streamer watches a match as a spectator.</p>
<ul>
<li><b>Kill feed.</b> Hudini's own kill feed is off by default, so the game's kill feed shows on screen. Turn it on with the switch on the CS2 element.</li>
<li><b>K/D</b> uses icons: crosshair 12 · skull 5. The 2.40 ratio stays where it was.</li>
<li><b>“Fight”.</b> A strip like “Fight: 3 SaiYeah ↔ 7 gospoja” appears above the panel canvas for 2-5 seconds. It shows on any tab and in the dock, and does not go to the stream.</li>
<li><b>Map series</b>: format BO1, BO3 or BO5. Hudini records the result of each map itself, and you can reset the score or fix it by hand. The series shows in the scorebar, hud_tour and the auto tab.</li>
<li><b>Auto tab</b>: an animated table with all players (K/D, ADR, HS%, money, weapon, score, series). It appears on its own during tactical timeouts and pauses, at the side switch and at the end of the map with results and MVP. The switch and the choice of moments are in the CS2 tab, and there are four styles.</li>
<li><b>Player numbers.</b> The auto tab has a switch: “as in the game” (the CS2 spectator keys) or “in HUD order” (left 1–5, right 6–0).</li>
<li><b>Remove from nicks.</b> In the CS2 settings there is a list of words that are cut out of player nicknames on screen (for example the Lite and Premium tags). Words are separated by commas, the default is “Lite, Premium”, and an empty field strips nothing.</li>
<li><b>Radar</b>: where each player stands, team colour, slot number, the dead and the bomb. Branded maps in three themes.</li>
<li><b>Grenades on the radar</b>: molotovs, HE, flashes and smokes fly with a trail and leave their effect zone. Switch it on in the radar settings, where you also pick the types and the look (icons with a trail or plain dots). It needs the CS2 file from Hudini Host: after updating press “Connect CS2” and restart the game. It works while you watch a match as a spectator.</li>
</ul>`],
['perms', 'Moderator permissions and the OBS dock', `
<p><b>Permissions.</b> On the “Room” tab the streamer chooses what moderators may do: seven switches. The master switch, “Moderator broadcasts”, is in “Live”. On by default: sounds and video; websites and files; chat, drawing and effects; cases, giveaways, polls and CS2. Off by default: the moderators' camera, screen and microphone. Whatever is off disappears from the panel and does not reach the stream.</p>
<p><b>Quick switches</b> in the OBS dock turn off chat, the CS2 HUD, sounds, drawings, effects or the CS2 auto tab on the stream right now.</p>
<p><b>The OBS dock</b> has the tabs “Status”, “Elements” (the 📺 button hides an element on stream only), “People” (who is online, ping, connection method, the “Disconnect” button, broadcasts) and “CS2” (the score and the watched player). A big “fight” hint pops up over any tab.</p>
<p><b>Disconnecting a moderator.</b> “Disconnect” in the dock or in the “Who is online” menu at the top of the panel keeps them out for 10 minutes, and “Let back in” in the same menu undoes it. If they connect through a tunnel on their own PC (address 127.0.0.1), restarting their panel also lifts the block. To remove someone for good, issue a new code. The “Let moderators in” switch in the code card closes the entrance to everyone.</p>
<p><b>The streamer's one window.</b> The program opens the panel on the same PC at once, with no code and no password. <b>“Live”</b>: everything you need during a stream, <b>“Canvas”</b>: the stream screen where elements are moved. Moderators can work at the same time. If something in this window does not work, the old Hudini Host window opens from “More” or the tray icon.</p>
<p><b>Log and “About”.</b> The “Settings” tab has a connection log (moderator addresses are partly hidden, for example <code>100.x.x.12 (Tailscale)</code>) and the “About” card with the version and thanks to the testers.</p>`],
['updates', 'Updates and notifications', `
<ul>
<li><b>Updates</b> (for the streamer: the “Startup & updates” section; for a moderator: the “Updates” button on the first screen or ⚙ Settings → Panel look → “App updates”). The app never restarts by itself: a new version is installed only when you click the update button. If a stream is running, a separate window asks again.</li>
<li><b>Update channel.</b> “Stable” gets finished versions, “Beta” gets new things earlier but may have bugs. If you return from a beta to the stable channel, you can roll back to the latest stable version or wait for the next one.</li>
<li><b>Update together.</b> If the streamer and a moderator run different versions, the panel says so, and the “Who is online” menu marks a moderator who is behind as “old version”. After the streamer updates, refresh the OBS browser source once.</li>
<li><b>Notifications</b> (the streamer's “Notifications” section): moderators, OBS, CS2 and the app itself. Open a group to switch off single events. While the window is in sight, only camera, screen and microphone requests arrive as system notifications.</li>
<li><b>App sounds</b> are switched on and off in the settings. The OBS widget does not play them.</li>
</ul>`],
['labels', 'What β and α mean', `
<p>Everything without a mark is stable. <b>β (beta)</b> works but hasn't been tested on many computers yet. <b>α (alpha)</b> is an experiment and may break or change. Click a mark in the panel to report a problem.</p>`],
['layout', 'Panel look and tour', `
<p>Settings → 🎛 Panel look: ready layouts (Classic, Big canvas, Laptop, Free windows), text size, animations, compact mode. Drag the column edges, drag the tabs into another order, fold sections by clicking their headings.</p>
<p>The look is stored only in this browser. You can save it to a file and load it in another browser. If the saved look fails to load, the panel goes back to the previous version or the default.</p>
<p>The <b>❓</b> button at the top opens a menu: the tour again, this help and the shortcuts.</p>`],
['security', 'Security and data', `
<ul>
<li>The moderator connects <b>straight</b> to the streamer's PC over TLS. The certificate fingerprint is inside the code and Hudini checks it: nobody can swap the connection on the way.</li>
<li>Everything sent to the screen is <b>encrypted</b> (AES-256) and <b>signed</b> with the moderator's key. The widget drops anything unsigned.</li>
<li>Hudini has no servers or accounts of its own. The screen, files and CS2 data only pass through the streamer's PC.</li>
<li>Files are stored on the streamer's PC encrypted with the room key: the widget and the panels open them.</li>
<li>Widget files that Hudini Host downloads from the website are used only with a valid signature.</li>
<li>The panel password (⋯ More → Protect with a password) encrypts rooms and keys on the moderator's PC. A backup is always encrypted with a password (it can be the same one).</li>
<li>If the code leaks, the streamer presses “New code” in the Hudini window: everyone is disconnected and the old code stops working.</li>
</ul>`],
['trouble', 'If something does not work', `
<ul>
<li><b>The capsule at the top says “server not responding” or “Waiting for Hudini Host”</b>: there is no connection to the streamer. Check that Hudini runs on the streamer's side, that you are on one network (VPN or a forwarded port), that the code is fresh (if the addresses changed you need a new one) and that Windows is not blocking the program. See “How do we connect?”.</li>
<li><b>“Fingerprint mismatch: the code is outdated”</b>: the streamer's Hudini has another certificate (for example, it was installed anew without the data folder). Ask for a new code.</li>
<li><b>“Wrong password”</b>: the streamer issued a new code or re-created the room. Ask for a new code.</li>
<li><b>“The streamer paused control”</b>: the streamer pressed pause or disconnected you for 10 minutes. The panel comes back by itself once you are let in.</li>
<li><b>“OBS: not visible”</b>: the Browser source is off, not in the current scene or has an old link. In the source properties press “Refresh cache of current page”.</li>
<li><b>“OBS: ⚠ not 16:9”</b>: the source has the wrong size (800×600 by default). Set 1920×1080 and press <kbd>Ctrl+F</kbd>.</li>
<li><b>A file does not upload</b>: check the free space (under the “From file” button) and the single-file limit.</li>
<li><b>Rooms, scenes or scenarios are gone</b>: restore from a backup (⚙ Settings → Backup → “From backup”). A streamer missing from the session list is added again with the code.</li>
<li><b>You need a log</b>: the first Hudini screen has a “📁 Logs” button, and the streamer's panel has “Settings” → “Log”. Attach the file when you report a problem.</li>
</ul>
<p>Still stuck? <a href="https://niko-ua-designer.github.io/hudini/report.html?lang=en" target="_blank" rel="noopener">Suggest an idea or report a problem</a>.</p>`],
['keys', 'Shortcuts', `
<ul>
<li><kbd>Ctrl+Z</kbd> undo · <kbd>Ctrl+Y</kbd> / <kbd>Ctrl+Shift+Z</kbd> redo · <kbd>Del</kbd> delete · <kbd>Esc</kbd> deselect</li>
<li><kbd>Ctrl+C</kbd> / <kbd>Ctrl+V</kbd> copy and paste · <kbd>Ctrl+X</kbd> cut · <kbd>Ctrl+D</kbd> duplicate</li>
<li><kbd>Shift</kbd>+click or drag a box to select several · <kbd>Ctrl+A</kbd> all · <kbd>Ctrl+G</kbd> group · <kbd>Ctrl+Shift+G</kbd> ungroup · <kbd>F2</kbd> rename a folder</li>
<li><kbd>H</kbd> hide/show · <kbd>F</kbd> show for N seconds · <kbd>1</kbd>…<kbd>9</kbd> the same for the layer with that number</li>
<li>Arrows move (<kbd>Shift</kbd> more) · wheel resizes · <kbd>Alt</kbd>+wheel rotates</li>
<li>An element snaps to the edges and centers of others (blue line) · hold <kbd>Ctrl</kbd> while dragging to turn snapping off</li>
<li><kbd>Space</kbd> timer · <kbd>+</kbd>/<kbd>−</kbd> counter · <kbd>P</kbd> animation</li>
</ul>`],
  ],
},
uk: {
  title: 'Довідка Hudini', search: 'Пошук у довідці…', empty: 'Нічого не знайдено',
  sections: [
['about', 'Що таке Hudini', `
<p>Hudini — оверлей для стріму, яким керує модератор. Ти показуєш на екрані стрімера текст, картинки, GIF, відео, сайти, таймери, голосування, кейси й ефекти, а стрімер нічого не натискає.</p>
<p>Застосунок <b>один</b>, він ставиться на обидва комп'ютери. Під час першого запуску обираєш, хто ти:</p>
<ul>
<li><b>Вкладка «Стрімер»</b>: Hudini на ПК стрімера зберігає файли, приймає модераторів і віддає оверлей в OBS.</li>
<li><b>Вкладка «Модератор»</b>: Hudini на твоєму ПК з пультом. Вставляєш код від стрімера й керуєш його екраном.</li>
<li><b>Віджет</b> — джерело «Браузер» в OBS, що малює оверлей поверх стріму.</li>
</ul>
<p>Модератор підключається <b>напряму</b> до ПК стрімера, сервера Hudini посередині немає. Працює з Twitch, YouTube і будь-якою платформою, де стрімлять через OBS.</p>`],
['streamer', 'Стрімер: перший запуск', `
<ol>
<li>Завантаж Hudini для своєї системи зі сторінки <a href="https://github.com/niko-ua-designer/hudini/releases/latest" target="_blank" rel="noopener">Releases</a>, розпакуй і запусти.</li>
<li>Обери вкладку <b>Стрімер</b> і натисни «Запустити». Перемикач «Запам'ятовувати роль» пропустить цей екран наступного разу.</li>
<li>Відкриється пульт. На вкладці «Кімната» ліворуч у картці <b>«Посилання для OBS»</b> натисни «Копіювати». В OBS: Джерела → <b>+</b> → <b>Браузер</b>, встав посилання, ширина <b>1920</b>, висота <b>1080</b>, потім виділи джерело й натисни <kbd>Ctrl+F</kbd>.</li>
<li>Домовтеся з модератором про спосіб зв'язку (розділ «Як підключитися» нижче). Під час першого запуску Windows спитає про брандмауер: дозволь для приватних мереж.</li>
<li>У картці <b>«🔑 Код для модератора»</b> там само натисни «Скопіювати» і надішли його модератору в особисті.</li>
<li>На вкладці <b>«Чат»</b> укажи свій канал Twitch: він сам підставиться в чат у всіх модераторів.</li>
</ol>
<p><b>Код — це ключ доступу</b>: у ньому пароль, ключі кімнати, відбиток сертифіката й адреси. Віддавай його лише тим, кому довіряєш. «Новий код» відключає всіх модераторів, і старий код перестає працювати.</p>
<p><b>Панель в OBS (за бажанням):</b> на вкладці «Кімната» картка «Панель в OBS (за бажанням)» підкаже, як додати маленьку панель зі статусом і кнопками «Сховати оверлей», «Зупинити звуки», «Пауза модераторів».</p>
<p>Не виходь з Hudini, поки йде стрім (хрестик лише ховає вікно в трей). Повернутися до вибору ролі можна через значок у треї («Змінити роль»).</p>`],
['mod', 'Модератор: перший запуск', `
<ol>
<li>Завантаж Hudini, запусти й обери вкладку <b>Модератор</b>.</li>
<li>Стрімер надсилає тобі код. Встав його в рядок угорі й натисни <b>➕ Додати</b>. Якщо натиснути <kbd>Ctrl+V</kbd> поза рядком або перетягнути код у вікно, він додасться сам. Потім натисни <b>Увійти</b> біля цього стрімера.</li>
<li>Стрімер додасться до списку. У меню ⋯ його можна закріпити 📌, перейменувати або видалити, а наступного разу просто натиснути «Увійти».</li>
<li>Коли капсула вгорі покаже мережу й пінг, зв'язок є (зелена: швидкий, жовта й червона: повільніший). Напис «OBS: видно» означає, що віджет у стрімера працює.</li>
</ol>
<p>Другому модератору стрімер надсилає той самий код. Він дає повне керування, тому надсилай його лише довіреним людям.</p>`],
['connect', '', ``],
['panel', 'Пульт: що де', `
<ul>
<li><b>Шапка</b>: капсула зв'язку (мережа, <b>пінг</b>, стан OBS), загальна гучність, стрілки ↶ ↷ (скасувати й повернути), «Сховати все», ❓ і меню <b>⋯ Ще</b> (рамка, пароль, моє ім'я, очистити все).</li>
<li><b>Ім'я.</b> Під час першого входу пульт питає модератора, як його звати. Ім'я бачать стрімер та інші модератори, зокрема біля курсора. Змінити: <b>⋯ Ще → Моє ім'я</b>.</li>
<li><b>Ліворуч рейка вкладок</b>: ➕ Додати (текст, картинки, відео, сайти, віджети, ефекти), 🎞 Сцени й бібліотека, 💬 Чат, ⚡ Сценарії, 🎁 Розіграш, 🎯 CS2, 🔊 Звук, ⚙ Налаштування.</li>
<li><b>У центрі полотно</b> — екран стрімера. Тягни елемент, змінюй розмір за кут, <b>розтягуй картинку за бічні маркери</b>, крути за гурток. Над полотном вирівнювання, групування 🔗 (коли виділено групу, та сама кнопка розгруповує), показати/сховати, копія й видалення; кнопка <b>Вигляд</b> вмикає сітку та курсори модераторів. Картинку можна перетягнути з теки або вставити через <kbd>Ctrl+V</kbd>.</li>
<li><b>Праворуч шари</b> і налаштування вибраного елемента: шрифт, колір, анімації, «показати на N секунд». Око 👁 ховає зі стріму, не видаляючи.</li>
<li><b>Папки в шарах.</b> Виділи кілька елементів (Shift+клік по шарах виділяє діапазон, Ctrl+клік додає один) і натисни Ctrl+G: вони стануть папкою «Група 1», яка рухається разом. Подвійний клік по назві або F2 перейменує папку, ▸ згортає її. 👁 і ⚡ папки діють на все всередині. Щоб сховати одразу багато шарів, затисни 👁 і проведи по рядках.</li>
<li><b>Сцени</b> запам'ятовують весь екран, а <b>бібліотека</b> зберігає окремі елементи.</li>
<li><b>Ctrl+C / Ctrl+V</b> копіюють елементи, зокрема в іншу кімнату. Клавіші описані наприкінці довідки.</li>
<li><b>Шари.</b> Рядки шарів тягаються мишею: так змінюється порядок. Елемент, кинутий на папку, входить до неї, витягнутий з папки виходить. У рядка є кнопка видалення.</li>
<li><b>Сховати все</b> у шапці закриває очка видимих елементів і запам'ятовує їх. «Показати все» відкриває саме їх, а те, що ти відкрив вручну між цим, лишається відкритим.</li>
<li><b>Бокові панелі.</b> Дві кнопки в шапці ховають ліву й праву панель, полотно розтягується. Вибір запам'ятовується.</li>
<li><b>Скасування по елементах.</b> <kbd>Ctrl+Z</kbd> скасовує останню дію, <kbd>Ctrl+Y</kbd> або <kbd>Ctrl+Shift+Z</kbd> повертає. Скасування стосується лише твоїх правок: якщо інший модератор змінював інший елемент, його робота не відкотиться.</li>
</ul>`],
['stream', 'Камера, екран і мікрофон', `
<p>У пульті вкладка ➕ Додати, блок <b>Трансляція</b>: кнопки <b>Камера</b>, <b>Екран</b> і <b>Мікрофон</b>. Натисни кнопку, обери пристрій (для екрана чи вікна відкриється системний вибір), і на полотні з'явиться шар. Це звичайний шар: рухай, змінюй розмір, обрізай (Alt + край), ховай оком. Кнопка ще раз або ■ у списку зупиняє трансляцію.</p>
<ul>
<li><b>Стрімер</b> показує свої камеру, екран і мікрофон без дозволів. Картинка йде <b>напряму</b> у віджет OBS на цьому ж ПК.</li>
<li><b>Модератор</b> може ділитися камерою, екраном і мікрофоном, лише якщо стрімер увімкнув це перемикачами на вкладці «Кімната» (за замовчуванням усе вимкнено). Без дозволу кнопки неактивні. Стрімер підтверджує кожну трансляцію у пульті або в доці OBS і будь-коли може її вимкнути, тоді шар на стрімі гасне одразу.</li>
<li><b>Мікрофон</b> з'являється шаром без картинки: у нього є гучність і мʼют, він є і у вкладці «Звук».</li>
<li><b>Фон під полотном.</b> В «Ефірі» у стрімера є картка <b>Показати модераторам</b>: обери «Мій екран» або «Камера OBS» і натисни «Почати показ». Для камери спершу натисни в OBS «Запустити віртуальну камеру». Картинка приходить швидше, ніж із Twitch; рядок під кнопкою каже, що зараз бачать модератори. Кожен модератор може прибрати цю картинку в себе перемикачем «Екран від стрімера» у розділі «Фон під полотном»; там само задаються канал Twitch або картинка, які видно без неї. На стрім фон не потрапляє.</li>
</ul>
<p><b>Як це їде.</b> Спочатку пробується пряме зʼєднання (WebRTC): із затримкою в десятки мілісекунд, без серверів посередині. Між різними ПК воно працює за адресами Tailscale і ZeroTier та в одній локальній мережі. Якщо за 5 секунд прямий звʼязок не піднявся (Radmin VPN, прокинутий порт, закритий UDP), картинка йде запасним шляхом через Hudini Host стрімера, затримка близько секунди. Там, де WebRTC немає (так буває в програмі на Linux), картинка одразу йде через Host. Який шлях зараз, видно в списку трансляцій і на шарі: «пряме · 40 мс» або «через Host · ~1 с».</p>
<p><b>Безпека.</b> Усе зашифровано: домовленість про зʼєднання запечатана ключем кімнати, відео йде по DTLS-SRTP, а запасний шлях шле шматки, запечатані ключем кімнати, а Hudini Host передає їх далі, не розшифровуючи. Публічних серверів немає, публічні IP-адреси в домовленість не потрапляють.</p>
<p><b>Звук екрана.</b> У програмі на Windows 11 та Linux перед вибором екрана запитають, чий звук передавати: <b>Увесь</b>, <b>Лише ці</b>, <b>Усі, крім цих</b> або <b>Без звуку</b>. Звук самої Hudini не передається. Щоб програма зʼявилася в списку, увімкни в ній звук. Вибір запамʼятовується; щоб змінити його, зупини трансляцію й почни знову. На стрімі звук чути, коли в шару увімкнено «Звук на стрімі»: якщо звук вибрано, він увімкнений одразу. На Linux потрібен пакет <b>pulseaudio-utils</b>.</p>
<p>Якщо кнопка «Екран» не працює в застосунку на Linux, системі потрібні пакети WebRTC і PipeWire.</p>`],
['draw', 'Малювання', `
<p>Додати → <b>Малюнок</b> створює шар для малювання. Малюєш просто на полотні пульта, над полотном з'являється смуга з інструментами.</p>
<ul>
<li><b>Пензлі</b>: ручка, маркер, неон, фігури й стрілки (пряма, стрілка, коло, прямокутник) та гумка.</li>
<li><b>Пензель із фото</b>: вибери картинку й один із двох режимів. «Штамп» ставить копії картинки вздовж лінії, «текстура» заливає лінію фотографією.</li>
<li><b>Піпетка</b> бере колір з полотна або з фото. <b>Палітра з фото</b> показує 6–8 головних кольорів картинки.</li>
<li><b>«Наживо»</b>: штрих видно на стрімі одразу. <b>«За кнопкою»</b>: стрім побачить малюнок після «Показати».</li>
<li><b>Штрихи тануть</b>: за замовчуванням вимкнено, лінії залишаються. Якщо увімкнути перемикач, через заданий час (від 1 до 60 с) вони почнуть танути, а другий повзунок вирішує, за скільки розтануть: від одразу до 15 с.</li>
<li>Малювати можуть усі модератори одразу, штрихи не губляться. Готовий малюнок зберігається в бібліотеку, як будь-який елемент.</li>
</ul>`],
['files', 'Файли й місце', `
<p>Картинки, GIF і відео з комп'ютера зберігаються у стрімера в Hudini, <b>зашифрованими</b> ключем кімнати: відкривають їх віджет і пульти. Прямі посилання на адреси локальної мережі (картинки, відео, звуки) на стрімі не завантажуються: завантаж файл.</p>
<p>Під кнопкою «З файлу» видно, скільки місця лишилося. Якщо місце скінчилося, завантаження не пройде, і пульт запропонує <b>🧹 Видалити невикористані файли</b>: видаляться ті, яких немає на екрані, у сценах, бібліотеці й сценаріях (файли інших модераторів теж враховуються, якщо вони підключалися після оновлення). Та сама кнопка є на вкладці «Налаштування». Сама програма нічого не видаляє.</p>
<p>Ліміти змінює стрімер на вкладці «Кімната».</p>`],
['chat', 'Чат, голосування, лічильники', `
<p>Вкладка 💬 Чат читає чат Twitch без входу в акаунт. Клік по повідомленню показує його на стрімі.</p>
<p>Якщо стрімер указав канал у Hudini Host (картка «Канал Twitch»), пульт бере його звідти й підключається сам: поля каналу в чаті, у шарі «Чат на стрімі» та в колонці браузера змінюються лише в Host. У «Фоні під полотном» замість каналу можна вставити посилання на картинку.</p>
<p>Кнопка <b>💬 Чат на стрімі</b> на вкладці «Додати» виводить на стрім стрічку всіх повідомлень каналу збоку. Тему оформлення (скло, бульбашки, мінімалізм, неон, панель, картки), зникання повідомлень через N секунд, порядок (нові знизу або зверху) та значки налаштовують праворуч. Повідомлення, яке модератор видалив, або глядач, якого забанили чи відправили в таймаут, одразу зникають і з екрана. Показ одного повідомлення кліком працює як раніше.</p>
<p>Кнопка <b>🪟 Додати панель</b> у шапці відкриває й закриває браузер праворуч. За замовчуванням там чат Twitch підключеного каналу: увійди у свій акаунт один раз, і всі кнопки модератора (видалити, таймаут, бан) працюють як на сайті. Кнопка «+» додає вкладки з будь-якими сайтами. Ширина колонки змінюється за її лівий край.</p>
<p><b>Голосування</b>: глядачі пишуть цифру варіанта. Один глядач — один голос, зараховується останній вибір. <b>Лічильник</b> у режимі «За повідомленнями в чаті» рахує команду чи слово (наприклад, «F»), можна лише від модераторів.</p>
<p><b>Команди в чаті</b> (Чат → «Команди в чаті», вибери, кому можна): <code>!poll</code>, <code>!poll 60</code> — закрити саме через 60 с, <code>!poll stop</code>; <code>!timer 5m</code>, <code>!timer stop</code> / <code>start</code> / <code>reset</code>.</p>
<p><b>Смайли 7TV, BTTV і FFZ.</b> У налаштуваннях чату три перемикачі на кожну кімнату, за замовчуванням вимкнені. Увімкнені смайли видно в стрічці пульта, у чаті й у повідомленнях на стрімі. Смайли вантажаться із зовнішніх серверів, про це нагадує підказка «?» біля заголовка. Якщо ці сервери не відкриваються, смайли приходять через Hudini Host стрімера. Свої смайли стрімер додає в Host: картка «Канал Twitch» → «Завантажити емоути вручну» (PNG, GIF або WebP до 1 МБ, усього до 500); вони працюють і з вимкненими перемикачами.</p>`],
['scenarios', 'Сценарії β', `
<p>«Якщо… → то…»: наприклад, хтось написав <code>!крінж</code> → показати картинку на 5 секунд і запустити конфеті. Умови: команда в чаті, подія CS2, кінець таймера, мета лічильника або кнопка.</p>
<p>Сценарій це не сцена: сцена зберігає набір елементів на екрані, а сценарій сам виконує дії за умовою (зокрема може показати сцену).</p>
<p>Сценарії виконує відкритий пульт. Якщо пульт відкритий у двох модераторів, увімкни «Виконувати в цьому пульті» лише в одного.</p>`],
['giveaway', 'Розіграш', `
<p>Вкладка <b>🎁 Розіграш</b>: один розіграш, чотири вигляди. Чотири рядки показують, що налаштовано: <b>Що розігруємо</b>, <b>Учасники</b>, <b>Вигляд</b> і <b>Підсумок</b>. Натисни рядок, щоб змінити. Під ними учасники та переможці, внизу кнопка, що робити зараз: <b>«Почати збір»</b>, <b>«Крутити»</b> або <b>«Ще переможець»</b>. Поруч <b>«Тест»</b>, <b>«Закрити збір»</b>, <b>«Сховати підсумок»</b> або <b>«Новий розіграш»</b>. Якщо кнопка сіра, над нею написано, чого бракує.</p>
<ul>
<li><b>Що розігруємо</b>: «Один приз» крутить ніки учасників і називає, хто його виграв. «Кілька призів»: спочатку стрічка обирає глядача, потім обраний вигляд крутить йому приз. «Приз вибуває після виграшу» не дає виграти його вдруге, «↩ Повернути призи» повертає всі. «Далі крутити»: за кнопкою, приз одразу після глядача або саме до останнього призу («⏹ Зупинити» перериває). У призу є назва, шанс у відсотках, колір або рідкісність, а у стрічки й кейса ще картинка. Якщо разом не 100%, шанси рахуються пропорційно.</li>
<li><b>Учасники</b>: <b>З чату</b> (глядачі пишуть слово, збір на час, лише підписники, шанс x2), <b>Список</b> (один нік у рядку, «нік x3» дає потрійний шанс, до 200 ніків; той, кому випало, може вибувати) або <b>Один нік</b>.</li>
<li><b>Вигляд</b>: <b>Стрічка</b>, <b>Кейс</b>, <b>Колесо</b> або <b>Капсули</b>, «Показувати на стрімі», заголовок; у «Ще» шрифт, кольори, гучність і звуки кейса. Учасники й призи під час зміни вигляду залишаються. Розмір і місце змінюються мишею на полотні.</li>
<li><b>Кейс</b> відкривається чотирма способами: <b>Звичайний</b> (чесна стрічка), <b>«Майже випало»</b>, <b>Випадковий</b> (пульт обирає з цих двох, глядачі не знають) і <b>Другий шанс</b> (випала картка «Перекрут», і стрічка крутиться ще раз).</li>
<li><b>Підсумок</b>: скільки тримати на стрімі («доки не сховаю» або за часом), свій звук, відео (можна з гринскріном), конфеті, нік і шанс призу. Для стрічки з одним призом і учасниками з чату можна чекати відповіді переможця в чаті: не відповів вчасно, і стрічка крутиться заново без нього.</li>
<li><b>Переможці</b>: вкладка під рядками, кнопка 📋 копіює список. Hudini Host пише їх ще й у файл winners.txt у папці з даними. Видаляється розіграш у шарах або клавішею Delete.</li>
<li><b>Команди в чаті</b> для стрімера й тих, кому дозволені команди: <code>!giveaway start</code>, <code>!giveaway 90</code> (збір на 90 секунд), <code>stop</code>, <code>spin</code>, <code>reset</code>. Якщо пульт відкритий у двох модераторів, крутить один.</li>
<li><b>Запуск глядачами</b> («Учасники» → «Ще» зі списком або одним ніком, входити в Twitch не треба): <b>команда в чаті</b> (за замовчуванням «!крутити», з іншою мовою написів на стрімі «!крутить», «!spin» або «!drehen»; слово змінюється), «хто може»: стрімер і модератори, саби або всі. Режим «додати в учасники» кладе глядача в список, «крутити одразу» крутить приз для його ніка. «Пауза» не дає запускати частіше, «ліміт на глядача» обмежує кількість запусків однієї людини (0 означає без ліміту).</li>
<li><b>Нагорода за бали</b>: створи нагороду в Twitch і ввімкни їй <b>«Вимагати від глядача ввести текст»</b> (Панель керування → Нагороди за бали каналу → Додати → «Вимагати введення тексту»). Без введення тексту нагорода в чат не приходить. Потім у пульті натисни «🔍 Визначити нагороду», попроси когось (або зроби сам) отримати нагороду й обери її в списку. Фільтр «лише одне слово» (за замовчуванням увімкнено) відкидає довгі тексти, можна вказати слово, яке обов’язково ввести. Усе відкинуте видно в списку «Пропущено».</li>
</ul>`],
['sound', 'Звук', `
<p>Вкладка <b>🔊 Звук</b>: загальна гучність (та сама, що в шапці), гучність ефектів і окремий повзунок на кожен звук.</p>
<p>Відео, сайти, кейс, таймер і розіграш мають власну гучність, на стрімі вона множиться на загальну. Значок 🔇 вимикає звук елемента (у відео й сайтів це їхній власний звук).</p>
<p><b>Що чує модератор.</b> Те саме, що стрим: ефекти, розіграші, таймери, відео й трансляції, крім своєї. Гучність і 🔇 тільки для себе: вкладка «Звук», рядок «Звуки оверлею». Стример чує оверлей з OBS.</p>`],
['cs2', 'CS2', `
<p>У пульті стрімера на вкладці «CS2» натисни <b>🎯 Підключити CS2</b> і перезапусти гру. Це офіційна функція Valve (Game State Integration): гра сама надсилає дані програмі. Нічого не впроваджується в гру, бану за це немає.</p>
<p>У пульті додай віджет 🎯 CS2 і вибери вигляд: картка гравця, K/D/A, HP, гроші, зброя, спливашка DOUBLE / TRIPLE / ACE. Вигляди «спостерігач» (α) працюють, коли стрімер дивиться гру глядачем.</p>
<ul>
<li><b>Кілфід</b> Hudini за замовчуванням вимкнений, на екрані видно кілфід самої гри. Вмикається перемикачем в елемента CS2.</li>
<li><b>K/D</b> показується значками: приціл 12 · череп 5. Коефіцієнт 2.40 лишився там, де був.</li>
<li><b>«Файт».</b> Над полотном пульта на 2–5 секунд з'являється плашка на кшталт «Файт: 3 SaiYeah ↔ 7 gospoja». Вона видна на будь-якій вкладці й у доці, на стрім не йде.</li>
<li><b>Серія карт</b>: формат BO1, BO3 або BO5. Host сам записує підсумок кожної карти, рахунок можна скинути або поправити вручну. Серія видна в scorebar, hud_tour і в авто-табі.</li>
<li><b>Авто-таб</b>: анімована таблиця з усіма гравцями (K/D, ADR, HS%, гроші, зброя, рахунок, серія). З'являється сама на тактичних таймаутах і паузі, під час зміни сторін і в кінці карти з підсумками та MVP. Перемикач і вибір моментів на вкладці CS2, є чотири стилі.</li>
<li><b>Номери гравців.</b> В авто-табі є перемикач: «як у грі» (клавіші спостерігача CS2) або «за порядком у худі» (ліворуч 1–5, праворуч 6–0).</li>
<li><b>Прибрати з ніків.</b> У налаштуваннях CS2 є список слів, які вирізаються з ніків гравців на екрані (наприклад, приписки Lite і Premium). Слова через кому, за замовчуванням «Lite, Premium», порожнє поле нічого не прибирає.</li>
<li><b>Радар</b>: де стоїть кожен гравець, колір команди, номер слота, мертві й бомба. Фірмові карти в трьох темах.</li>
<li><b>Гранати на радарі</b>: молотов, HE, флешка й дим летять зі слідом і лишають зону дії. Вмикається в налаштуваннях радара, типи й вигляд (значки зі слідом або точки) обираються там же. Потрібен файл CS2 з Hudini Host: після оновлення натисни «Підключити CS2» і перезапусти гру. Працює, коли ти дивишся матч глядачем.</li>
</ul>`],
['perms', 'Права модераторів і док OBS', `
<p><b>Права.</b> На вкладці «Кімната» стрімер обирає, що дозволено модераторам: сім перемикачів. Загальний вимикач «Трансляції модераторів» стоїть в «Ефірі». Увімкнені за замовчуванням: звуки й відео; сайти й файли; чат, малювання й ефекти; кейси, розіграші, опитування й CS2. Вимкнені за замовчуванням: камера, екран і мікрофон модераторів. Вимкнене зникає з пульта й не проходить на стрім.</p>
<p><b>Швидкі вимикачі</b> в доці OBS вимикають на стрімі просто зараз чат, CS2-HUD, звуки, малюнки, ефекти або авто-таб CS2.</p>
<p><b>Док OBS</b>: вкладки «Статус», «Елементи» (кнопка 📺 ховає елемент лише на стрімі), «Люди» (хто на зв'язку, пінг, спосіб зв'язку, кнопка «Відключити», трансляції) і «CS2» (рахунок і гравець, за яким стежать). Велика підказка «файт» спливає поверх будь-якої вкладки.</p>
<p><b>Відключити модератора.</b> «Відключити» в доку або в меню «Хто на зв'язку» вгорі пульта не пускає його 10 хвилин, «Пустити знову» там само скасовує заборону. Якщо модератор підключений через тунель на своєму ПК (адреса 127.0.0.1), заборона знімається і після перезапуску пульта. Щоб прибрати назовсім, видай новий код. Перемикач «Пускати модераторів» у картці коду закриває вхід усім.</p>
<p><b>Одне вікно стрімера.</b> Програма одразу відкриває пульт на цьому ж ПК без коду й пароля. <b>«Ефір»</b>: усе потрібне під час стріму, <b>«Полотно»</b>: екран стріму, де рухають елементи. Модератори можуть працювати паралельно. Якщо щось у цьому вікні не працює, старе вікно Hudini Host відкривається через «Ще» або значок у треї.</p>
<p><b>Журнал і «Про програму».</b> На вкладці «Налаштування» є журнал підключень (адреси модераторів записано частково, наприклад <code>100.x.x.12 (Tailscale)</code>) і картка «Про програму» з версією та подяками тестерам.</p>`],
['updates', 'Оновлення та сповіщення', `
<ul>
<li><b>Оновлення</b> (у стрімера: розділ «Запуск і оновлення»; у модератора: кнопка «Оновлення» на першому екрані або ⚙ Налаштування → Вигляд пульта → «Оновлення застосунку»). Програма ніколи не перезапускається сама: нову версію ставить лише твій клік по кнопці оновлення. Якщо в цей час іде стрим, окреме вікно перепитає.</li>
<li><b>Канал оновлень.</b> «Стабільна» отримує готові версії, «Бета» отримує нове раніше, але в ній можливі помилки. Якщо після бета-версії повернутися на стабільний канал, можна відкотитися на останню стабільну або дочекатися нової.</li>
<li><b>Оновлюйтеся разом.</b> Якщо версії у стрімера й модератора різні, пульт підказує це, а в меню «Хто на зв'язку» модератор, який відстав, позначений «стара версія». Після оновлення стрімера один раз онови джерело «Браузер» в OBS.</li>
<li><b>Сповіщення</b> (розділ «Сповіщення» у стрімера): модератори, OBS, CS2 і сама програма. Кожну групу можна розгорнути й вимкнути окремі події. Поки вікно на видноті, системними сповіщеннями приходять лише запити камери, екрана та мікрофона.</li>
<li><b>Звуки програми</b> вмикаються й вимикаються в налаштуваннях. Віджет в OBS їх не грає.</li>
</ul>`],
['labels', 'Що означають β і α', `
<p>Усе без позначок стабільне. <b>β (бета)</b> працює, але мало перевірене на різних комп'ютерах. <b>α (альфа)</b> — експеримент, може ламатися й змінюватися. Натисни на позначку в пульті, щоб повідомити про проблему.</p>`],
['layout', 'Вигляд пульта й навчання', `
<p>Налаштування → 🎛 Вигляд пульта: готові розкладки (Класика, Велике полотно, Ноутбук, Вільні вікна), розмір тексту, анімації, компактний режим. Колонки тягнуться за край, вкладки перетягуються, розділи згортаються кліком по заголовку.</p>
<p>Вигляд зберігається лише в цьому браузері. Його можна зберегти у файл і завантажити в іншому браузері. Якщо збережений вигляд не завантажиться, пульт поверне попередню версію або стандартний.</p>
<p>Кнопка <b>❓</b> вгорі відкриває меню: повторити навчання, ця довідка та клавіші.</p>`],
['security', 'Безпека й дані', `
<ul>
<li>Модератор підключається <b>напряму</b> до ПК стрімера по TLS. Відбиток сертифіката лежить у коді, і Hudini його перевіряє: підміна по дорозі не пройде.</li>
<li>Усе, що йде на екран, <b>шифрується</b> (AES-256) і <b>підписується</b> ключем модератора. Віджет відкидає все, що не підписано.</li>
<li>У Hudini немає власних серверів і акаунтів. Екран, файли й дані CS2 ідуть лише через ПК стрімера.</li>
<li>Файли зберігаються у стрімера зашифрованими ключем кімнати: відкривають їх віджет і пульти.</li>
<li>Файли віджета, які Hudini Host завантажує із сайту, приймаються лише з правильним підписом.</li>
<li>Пароль на пульт (⋯ Ще → Захистити паролем) шифрує кімнати й ключі на ПК модератора. Бекап завжди шифрується паролем (можна тим самим).</li>
<li>Якщо код витік, стрімер натискає «Новий код» у вікні Hudini: усі відключаються, старий код не працює.</li>
</ul>`],
['trouble', 'Якщо щось не працює', `
<ul>
<li><b>Капсула вгорі пише «сервер не відповідає» або «Чекаємо Hudini Host»</b>: немає зв'язку зі стрімером. Перевір, що Hudini у стрімера запущений, що ви в одній мережі (VPN або прокинутий порт), що код свіжий (якщо адреси змінилися, потрібен новий) і що Windows не блокує програму. Докладніше в розділі «Як підключитися».</li>
<li><b>«Відбиток не збігся: код застарів»</b>: у Hudini стрімера інший сертифікат (наприклад, програму поставили заново без теки data). Попроси в нього новий код.</li>
<li><b>«Невірний пароль»</b>: стрімер видав новий код або перестворив кімнату. Попроси новий код.</li>
<li><b>«Стрімер поставив керування на паузу»</b>: стрімер натиснув паузу або відключив тебе на 10 хвилин. Пульт повернеться сам, коли пустять.</li>
<li><b>«OBS: не видно»</b>: джерело «Браузер» вимкнене, не в поточній сцені або в ньому старе посилання. У властивостях джерела натисни «Оновити кеш поточної сторінки».</li>
<li><b>«OBS: ⚠ не 16:9»</b>: у джерела не той розмір (типово 800×600). Постав 1920×1080 і натисни <kbd>Ctrl+F</kbd>.</li>
<li><b>Не вантажиться файл</b>: перевір місце (під кнопкою «З файлу») і ліміт на один файл.</li>
<li><b>Зникли кімнати, сцени чи сценарії</b>: віднови з бекапу (⚙ Налаштування → Бекап → «З бекапу»). Стрімера, який зник зі списку сесій, додай заново за кодом.</li>
<li><b>Потрібен журнал</b>: на першому екрані Hudini є кнопка «📁 Журнали», у пульті стрімера є «Налаштування» → «Журнал». Додай файл, коли пишеш про проблему.</li>
</ul>
<p>Не допомогло? <a href="https://niko-ua-designer.github.io/hudini/report.html?lang=uk" target="_blank" rel="noopener">Запропонуй ідею або повідом про проблему</a>.</p>`],
['keys', 'Клавіші', `
<ul>
<li><kbd>Ctrl+Z</kbd> скасувати · <kbd>Ctrl+Y</kbd> / <kbd>Ctrl+Shift+Z</kbd> повернути · <kbd>Del</kbd> видалити · <kbd>Esc</kbd> зняти виділення</li>
<li><kbd>Ctrl+C</kbd> / <kbd>Ctrl+V</kbd> копіювати й вставити · <kbd>Ctrl+X</kbd> вирізати · <kbd>Ctrl+D</kbd> копія поруч</li>
<li><kbd>Shift</kbd>+клік або рамкою — виділити кілька · <kbd>Ctrl+A</kbd> усе · <kbd>Ctrl+G</kbd> група · <kbd>Ctrl+Shift+G</kbd> розгрупувати · <kbd>F2</kbd> перейменувати папку</li>
<li><kbd>H</kbd> сховати/показати · <kbd>F</kbd> показати на N секунд · <kbd>1</kbd>…<kbd>9</kbd> те саме для шару з цим номером</li>
<li>Стрілки — зсув (<kbd>Shift</kbd> сильніше) · коліщатко — розмір · <kbd>Alt</kbd>+коліщатко — поворот</li>
<li>Елемент прилипає до країв і центрів інших (блакитна лінія) · <kbd>Ctrl</kbd> під час перетягування вимикає прилипання</li>
<li><kbd>Пробіл</kbd> таймер · <kbd>+</kbd>/<kbd>−</kbd> лічильник · <kbd>P</kbd> анімація</li>
</ul>`],
  ],
},
de: {
  title: 'Hudini-Hilfe', search: 'Hilfe durchsuchen…', empty: 'Nichts gefunden',
  sections: [
['about', 'Was ist Hudini', `
<p>Hudini ist ein Stream-Overlay, das ein Mod steuert. Du zeigst auf dem Bildschirm des Streamers Text, Bilder, GIFs, Videos, Websites, Timer, Umfragen, Cases und Effekte, und der Streamer klickt nichts.</p>
<p>Es ist <b>eine App</b>, die auf beiden Computern installiert wird. Beim ersten Start wählst du, wer du bist:</p>
<ul>
<li><b>Tab „Streamer“</b>: Hudini auf dem PC des Streamers speichert die Dateien, nimmt Mods auf und gibt das Overlay an OBS weiter.</li>
<li><b>Tab „Moderator“</b>: Hudini auf deinem PC mit dem Pult. Du fügst den Code des Streamers ein und steuerst seinen Bildschirm.</li>
<li><b>Das Widget</b> ist eine Browser-Quelle in OBS, die das Overlay über den Stream legt.</li>
</ul>
<p>Der Mod verbindet sich <b>direkt</b> mit dem PC des Streamers, ein Hudini-Server dazwischen existiert nicht. Funktioniert mit Twitch, YouTube und jeder Plattform, auf die du über OBS streamst.</p>`],
['streamer', 'Streamer: erster Start', `
<ol>
<li>Lade Hudini für dein System von <a href="https://github.com/niko-ua-designer/hudini/releases/latest" target="_blank" rel="noopener">Releases</a> herunter, entpacke es und starte es.</li>
<li>Wähle den Tab <b>Streamer</b> und drücke „Starten“. Der Schalter „Rolle merken“ überspringt diesen Bildschirm beim nächsten Mal.</li>
<li>Das Panel öffnet sich. Drücke links im Tab „Raum“ in der Karte <b>„OBS-Link“</b> auf Kopieren. In OBS: Quellen → <b>+</b> → <b>Browser</b>, Link einfügen, Breite <b>1920</b>, Höhe <b>1080</b>, dann die Quelle auswählen und <kbd>Strg+F</kbd> drücken.</li>
<li>Vereinbart mit deinem Mod, wie ihr euch verbindet (Abschnitt „Wie verbinden wir uns?“ unten). Beim ersten Start fragt Windows nach der Firewall: erlaube private Netzwerke.</li>
<li>Drücke in der Karte <b>„🔑 Moderator-Code“</b> im selben Tab auf Kopieren und schick ihn dem Mod privat.</li>
<li>Trage im Tab <b>„Chat“</b> deinen Twitch-Kanal ein: Er erscheint von selbst im Chat aller Mods.</li>
</ol>
<p><b>Der Code ist ein Zugangsschlüssel</b>: Er enthält Passwort, Raumschlüssel, Zertifikat-Fingerabdruck und Adressen. Gib ihn nur Leuten, denen du vertraust. „Neuer Code“ trennt alle Mods, und der alte Code funktioniert nicht mehr.</p>
<p><b>Dock in OBS (optional):</b> Im Tab „Raum“ zeigt die Karte „Dock in OBS (optional)“, wie du ein kleines Panel mit Status und den Knöpfen „Overlay verstecken“, „Töne stoppen“ und „Mods pausieren“ hinzufügst.</p>
<p>Beende Hudini nicht, solange du streamst (das Schließen-Kreuz versteckt das Fenster nur im Tray). Zur Rollenwahl kommst du über das Tray-Symbol („Rolle wechseln“) zurück.</p>`],
['mod', 'Mod: erster Start', `
<ol>
<li>Lade Hudini herunter, starte es und wähle den Tab <b>Moderator</b>.</li>
<li>Der Streamer schickt dir einen Code. Füge ihn in die Zeile oben ein und drücke <b>➕ Hinzufügen</b>. Drückst du <kbd>Strg+V</kbd> außerhalb der Zeile oder ziehst den Code ins Fenster, wird er von selbst hinzugefügt. Danach drücke bei diesem Streamer <b>Betreten</b>.</li>
<li>Der Streamer erscheint in der Liste. Im Menü ⋯ kannst du ihn anpinnen 📌, umbenennen oder löschen und beim nächsten Mal einfach „Betreten“ drücken.</li>
<li>Zeigt die Kapsel oben Netzwerk und Ping, steht die Verbindung (Grün ist schnell, Gelb und Rot sind langsamer). „OBS: sichtbar“ heißt, dass das Widget beim Streamer läuft.</li>
</ol>
<p>Einem zweiten Mod schickt der Streamer denselben Code. Er gibt volle Kontrolle, also teile ihn nur mit vertrauten Leuten.</p>`],
['connect', '', ``],
['panel', 'Das Pult: was wo ist', `
<ul>
<li><b>Kopfzeile</b>: Verbindungskapsel (Netzwerk, <b>Ping</b>, OBS-Status), Gesamtlautstärke, die Pfeile ↶ ↷ (rückgängig und wiederherstellen), „Alles ausblenden“, ❓ und das Menü <b>⋯ Mehr</b> (Rahmen, Passwort, mein Name, alles löschen).</li>
<li><b>Name.</b> Beim ersten Besuch fragt das Pult den Moderator nach seinem Namen. Streamer und andere Moderatoren sehen ihn, auch neben dem Cursor. Ändern unter <b>⋯ Mehr → Mein Name</b>.</li>
<li><b>Tab-Leiste links</b>: ➕ Hinzufügen (Text, Bilder, Video, Websites, Widgets, Effekte), 🎞 Szenen und Bibliothek, 💬 Chat, ⚡ Szenarien, 🎁 Gewinnspiel, 🎯 CS2, 🔊 Ton, ⚙ Einstellungen.</li>
<li><b>In der Mitte die Fläche</b> — der Bildschirm des Streamers. Element ziehen, an der Ecke skalieren, <b>ein Bild an den seitlichen Griffen strecken</b>, am Kreis drehen. Über der Fläche: ausrichten, gruppieren 🔗 (ist eine Gruppe markiert, löst derselbe Knopf sie auf), zeigen/verstecken, kopieren und löschen; der Knopf <b>Ansicht</b> schaltet Raster und Moderator-Cursor ein. Ein Bild lässt sich aus einem Ordner hineinziehen oder mit <kbd>Strg+V</kbd> einfügen.</li>
<li><b>Rechts die Ebenen</b> und die Einstellungen des gewählten Elements: Schrift, Farbe, Animationen, „für N Sekunden zeigen“. Das Auge 👁 versteckt es im Stream, ohne zu löschen.</li>
<li><b>Ordner in den Ebenen.</b> Wähle mehrere Elemente (Shift+Klick wählt einen Bereich von Ebenen, Strg+Klick fügt eine hinzu) und drücke Strg+G: Sie werden zu einem Ordner „Gruppe 1“, der sich gemeinsam bewegt. Doppelklick auf den Namen oder F2 benennt ihn um, ▸ klappt ihn zu. 👁 und ⚡ des Ordners wirken auf alles darin. Um viele Ebenen auf einmal zu verstecken, halte 👁 gedrückt und ziehe über die Zeilen.</li>
<li><b>Szenen</b> merken sich den ganzen Bildschirm, die <b>Bibliothek</b> einzelne Elemente.</li>
<li><b>Strg+C / Strg+V</b> kopieren Elemente, auch in einen anderen Raum. Die Tasten stehen am Ende dieser Hilfe.</li>
<li><b>Ebenen.</b> Ebenenzeilen lassen sich mit der Maus ziehen, so ändert sich die Reihenfolge. Ein Element, das auf einen Ordner fallen gelassen wird, kommt hinein, eines, das herausgezogen wird, verlässt ihn. Jede Zeile hat eine Löschtaste.</li>
<li><b>Alles ausblenden</b> in der Kopfzeile schließt die Augen der sichtbaren Elemente und merkt sie sich. „Alles einblenden“ öffnet genau diese, und was du zwischendurch von Hand geöffnet hast, bleibt offen.</li>
<li><b>Seitenleisten.</b> Zwei Tasten in der Kopfzeile blenden die linke und die rechte Leiste aus, die Fläche wird größer. Die Wahl wird gemerkt.</li>
<li><b>Rückgängig pro Element.</b> <kbd>Ctrl+Z</kbd> macht deine letzte Aktion rückgängig, <kbd>Ctrl+Y</kbd> oder <kbd>Ctrl+Shift+Z</kbd> stellt sie wieder her. Das betrifft nur deine eigenen Änderungen: Hat ein anderer Moderator inzwischen ein anderes Element geändert, wird seine Arbeit nicht zurückgedreht.</li>
</ul>`],
['stream', 'Kamera, Bildschirm und Mikrofon', `
<p>Im Pult: Tab ➕ Hinzufügen, Block <b>Übertragung</b> mit den Knöpfen <b>Kamera</b>, <b>Bildschirm</b> und <b>Mikrofon</b>. Knopf drücken, Gerät wählen (bei Bildschirm oder Fenster öffnet sich die Systemauswahl), und auf der Fläche erscheint eine Ebene. Das ist eine normale Ebene: verschieben, skalieren, zuschneiden (Alt + Kante), mit dem Auge ausblenden. Der Knopf noch einmal oder ■ in der Liste beendet die Übertragung.</p>
<ul>
<li>Der <b>Streamer</b> zeigt seine Kamera, seinen Bildschirm und sein Mikrofon ohne Erlaubnis. Das Bild geht <b>direkt</b> ins OBS-Widget auf demselben PC.</li>
<li>Ein <b>Moderator</b> darf Kamera, Bildschirm oder Mikrofon nur teilen, wenn der Streamer es mit den Schaltern im Tab „Raum“, eingeschaltet hat (standardmäßig ist alles aus). Ohne Erlaubnis sind die Knöpfe gesperrt. Der Streamer bestätigt jede Übertragung im Panel oder im OBS-Dock und kann sie jederzeit abschalten, dann verschwindet die Ebene sofort vom Stream.</li>
<li>Das <b>Mikrofon</b> ist eine Ebene ohne Bild, mit Lautstärke und Stummschaltung, auch im Tab „Ton“.</li>
<li><b>Hintergrund unter der Leinwand.</b> In „Live“ hat der Streamer den Abschnitt <b>Moderatoren zeigen</b>: „Mein Bildschirm“ oder „OBS-Kamera“ wählen und „Zeigen starten“ drücken. Für die Kamera zuerst in OBS „Virtuelle Kamera starten“ drücken. Das Bild kommt schneller an als über Twitch; die Zeile unter der Taste sagt, was die Moderatoren gerade sehen. Jeder Moderator kann dieses Bild mit dem Schalter „Bildschirm des Streamers“ im Abschnitt „Hintergrund unter der Leinwand“ bei sich ausblenden; dort stehen auch Twitch-Kanal oder Bild, die ohne es zu sehen sind. Der Hintergrund erscheint nie im Stream.</li>
</ul>
<p><b>Der Weg.</b> Zuerst wird eine direkte Verbindung (WebRTC) versucht: einige Dutzend Millisekunden, kein Server dazwischen. Zwischen verschiedenen PCs klappt das über Tailscale- und ZeroTier-Adressen und im selben lokalen Netz. Steht die direkte Verbindung nach 5 Sekunden nicht (Radmin VPN, weitergeleiteter Port, gesperrtes UDP), nimmt das Bild den Ersatzweg über das Hudini Host des Streamers, etwa eine Sekunde Verzögerung. Wo es kein WebRTC gibt (das kommt in der App unter Linux vor), geht das Bild gleich über Host. Der aktuelle Weg steht in der Liste und auf der Ebene: „direkt · 40 ms“ oder „über Host · ~1 s“.</p>
<p><b>Sicherheit.</b> Alles ist verschlüsselt: Der Verbindungsaufbau ist mit dem Raumschlüssel versiegelt, das Video läuft über DTLS-SRTP, und der Ersatzweg sendet mit dem Raumschlüssel versiegelte Stücke, die Hudini Host weitergibt, ohne sie zu entschlüsseln. Keine öffentlichen Server, und öffentliche IP-Adressen kommen nicht in den Verbindungsaufbau.</p>
<p><b>Ton zum Bildschirm.</b> Im Programm unter Windows 11 und Linux wirst du vor der Bildschirmwahl gefragt, wessen Ton mitgehen soll: <b>Alles</b>, <b>Nur diese</b>, <b>Alle außer diesen</b> oder <b>Ohne Ton</b>. Der Ton von Hudini selbst wird nicht übertragen. Ein Programm erscheint in der Liste, sobald es einen Ton abspielt. Die Wahl wird gemerkt; zum Ändern die Übertragung stoppen und neu starten. Im Stream ist der Ton zu hören, wenn an der Ebene „Ton im Stream“ eingeschaltet ist: Hast du einen Ton gewählt, ist er gleich an. Linux braucht das Paket <b>pulseaudio-utils</b>.</p>
<p>Funktioniert der Knopf „Bildschirm“ in der App unter Linux nicht, braucht das System die Pakete WebRTC und PipeWire.</p>`],
['draw', 'Zeichnen', `
<p>Hinzufügen → <b>Zeichnung</b> erstellt eine Ebene zum Zeichnen. Du zeichnest direkt auf der Fläche des Pults, über der Fläche erscheint eine Werkzeugleiste.</p>
<ul>
<li><b>Pinsel</b>: Stift, Marker, Neon, Formen und Pfeile (Linie, Pfeil, Kreis, Rechteck) und ein Radierer.</li>
<li><b>Fotopinsel</b>: Wähle ein Bild und einen von zwei Modi. „Stempel“ setzt Kopien des Bildes entlang der Linie, „Textur“ füllt die Linie mit dem Foto.</li>
<li><b>Pipette</b> nimmt eine Farbe von der Fläche oder aus einem Foto. Die <b>Palette aus einem Foto</b> zeigt die 6–8 Hauptfarben des Bildes.</li>
<li><b>„Live“</b>: Ein Strich ist sofort im Stream zu sehen. <b>„Per Button“</b>: Der Stream sieht die Zeichnung nach „Zeigen“.</li>
<li><b>Striche verblassen</b>: standardmäßig aus, Linien bleiben. Mit eingeschaltetem Schalter beginnen sie nach einer festen Zeit (1 bis 60 s) zu verblassen, und der zweite Regler bestimmt, wie lange das dauert: von sofort bis 15 s.</li>
<li>Alle Moderatoren können gleichzeitig zeichnen, Striche gehen nicht verloren. Eine fertige Zeichnung kommt wie jedes Element in die Bibliothek.</li>
</ul>`],
['files', 'Dateien und Speicherplatz', `
<p>Bilder, GIFs und Videos von deinem Computer liegen beim Streamer in Hudini, mit dem Raumschlüssel <b>verschlüsselt</b>: Geöffnet werden sie vom Widget und von den Pulten. Direkte Links ins lokale Netz (Bilder, Videos, Töne) werden im Stream nicht geladen: Lade die Datei hoch.</p>
<p>Unter dem Knopf „Aus Datei“ zeigt das Pult, wie viel Platz frei ist. Ist er voll, wird der Upload abgelehnt und das Panel bietet <b>🧹 Unbenutzte Dateien löschen</b> an: Gelöscht wird, was weder auf dem Bildschirm noch in Szenen, Bibliothek oder Szenarien vorkommt (Dateien anderer Mods zählen mit, wenn sie seit dem Update verbunden waren). Denselben Knopf gibt es im Tab „Einstellungen“. Das Programm selbst löscht nie etwas.</p>
<p>Die Limits ändert der Streamer im Tab „Raum“.</p>`],
['chat', 'Chat, Umfragen, Zähler', `
<p>Der Tab 💬 Chat liest den Twitch-Chat ohne Anmeldung. Ein Klick auf eine Nachricht zeigt sie im Stream.</p>
<p>Hat der Streamer in Hudini Host (Karte „Twitch-Kanal“) einen Kanal eingetragen, übernimmt das Pult ihn und verbindet sich selbst: Die Kanalfelder im Chat, in der Ebene „Chat im Stream“ und in der Browser-Spalte werden nur im Host geändert. Im „Hintergrund unter der Leinwand“ kannst du statt des Kanals einen Bild-Link einsetzen.</p>
<p>Die Schaltfläche <b>💬 Chat im Stream</b> im Tab „Hinzufügen“ zeigt am Rand des Streams einen Feed aller Kanalnachrichten. Design (Glas, Blasen, Minimal, Neon, Panel, Karten), wie lange eine Nachricht stehen bleibt, die Reihenfolge (neue unten oder oben) und die Abzeichen stellst du rechts ein. Eine vom Moderator gelöschte Nachricht oder ein gesperrter bzw. stummgeschalteter Zuschauer verschwindet sofort auch vom Bildschirm. Einzelne Nachrichten per Klick zeigen funktioniert wie bisher.</p>
<p>Die Schaltfläche <b>🪟 Panel hinzufügen</b> in der Kopfzeile öffnet und schließt rechts einen Browser. Standardmäßig zeigt er den Twitch-Chat des verbundenen Kanals: Melde dich einmal an, und alle Moderatorknöpfe (löschen, Timeout, Bann) funktionieren wie auf der Seite. Mit „+“ fügst du Tabs mit beliebigen Websites hinzu. Die Breite änderst du am linken Rand der Spalte.</p>
<p><b>Umfrage</b>: Zuschauer schreiben die Nummer einer Option. Ein Zuschauer, eine Stimme; die letzte Wahl zählt. Der <b>Zähler</b> im Modus „Nach Chatnachrichten“ zählt einen Befehl oder ein Wort (zum Beispiel „F“), wahlweise nur von Mods.</p>
<p><b>Chat-Befehle</b> (Chat → „Chat-Befehle“, wähle, wer sie nutzen darf): <code>!poll</code>, <code>!poll 60</code> schließt nach 60 s, <code>!poll stop</code>; <code>!timer 5m</code>, <code>!timer stop</code> / <code>start</code> / <code>reset</code>.</p>
<p><b>Emotes von 7TV, BTTV und FFZ.</b> In den Chat-Einstellungen gibt es drei Schalter pro Raum, standardmäßig aus. Eingeschaltete Emotes erscheinen im Feed des Pults, im Chat und in Nachrichten im Stream. Sie werden von externen Servern geladen, darauf weist der „?“-Hinweis an der Überschrift hin. Öffnen sich diese Server nicht, kommen die Emotes über das Hudini Host des Streamers. Eigene Emotes fügt der Streamer im Host hinzu: Karte „Twitch-Kanal“ → „Emotes von Hand hochladen“ (PNG, GIF oder WebP bis 1 MB, insgesamt bis zu 500); sie funktionieren auch bei ausgeschalteten Schaltern.</p>`],
['scenarios', 'Szenarien β', `
<p>„Wenn… → dann…“: Zum Beispiel schreibt jemand <code>!cringe</code> → ein Bild 5 Sekunden zeigen und Konfetti starten. Auslöser: ein Chat-Befehl, ein CS2-Ereignis, ein abgelaufener Timer, ein Zählerziel oder ein Knopf.</p>
<p>Ein Szenario ist keine Szene: Eine Szene speichert die Elemente auf dem Bildschirm, ein Szenario führt bei erfüllter Bedingung selbst Aktionen aus (auch eine Szene zeigen).</p>
<p>Szenarien laufen in einem offenen Pult. Haben zwei Mods das Pult offen, schalte „In diesem Pult ausführen“ nur bei einem ein.</p>`],
['giveaway', 'Gewinnspiel', `
<p>Der Tab <b>🎁 Gewinnspiel</b>: ein Gewinnspiel, vier Ansichten. Vier Zeilen zeigen, was eingestellt ist: <b>Was wird verlost</b>, <b>Teilnehmer</b>, <b>Ansicht</b> und <b>Ergebnis</b>. Klicke auf eine Zeile, um sie zu ändern. Darunter stehen Teilnehmer und Gewinner, unten der Knopf für den nächsten Schritt: <b>„Teilnahme starten“</b>, <b>„Drehen“</b> oder <b>„Nächster Gewinner“</b>. Daneben <b>„Test“</b>, <b>„Teilnahme schließen“</b>, <b>„Ergebnis ausblenden“</b> oder <b>„Neues Gewinnspiel“</b>. Ist der Knopf grau, steht darüber, was fehlt.</p>
<ul>
<li><b>Was wird verlost</b>: „Ein Preis“ dreht die Namen der Teilnehmer und zeigt, wer ihn gewonnen hat. „Mehrere Preise“: Zuerst wählt die Leiste einen Zuschauer, dann dreht die gewählte Ansicht seinen Preis. Mit „Gewonnener Preis scheidet aus“ wird kein Preis zweimal gewonnen, „↩ Preise zurückholen“ bringt alle zurück. „Weiter drehen“: per Knopf, Preis gleich nach dem Zuschauer oder von selbst bis zum letzten Preis („⏹ Anhalten“ beendet das). Preise haben Namen, Chance in Prozent und Farbe oder Seltenheit, in Leiste und Case auch ein Bild. Ergibt die Summe nicht 100 %, wird anteilig gerechnet.</li>
<li><b>Teilnehmer</b>: <b>Aus Chat</b> (Zuschauer schreiben ein Wort, Teilnahme auf Zeit, nur Abonnenten, x2-Chance), eine <b>Liste</b> (ein Name pro Zeile, „Name x3“ verdreifacht die Chance, bis zu 200 Namen; wer gezogen wurde, kann ausscheiden) oder <b>Ein Name</b>.</li>
<li><b>Ansicht</b>: <b>Leiste</b>, <b>Case</b>, <b>Rad</b> oder <b>Kapseln</b>, „Im Stream zeigen“, Titel; unter „Mehr“ Schrift, Farben, Lautstärke und Case-Sounds. Teilnehmer und Preise bleiben beim Wechsel. Ort und Größe änderst du mit der Maus auf der Fläche.</li>
<li><b>Ein Case</b> öffnet sich auf vier Arten: <b>Normal</b> (ehrliche Rolle), <b>„Knapp daneben“</b>, <b>Zufällig</b> (das Pult wählt eines der beiden, Zuschauer merken es nicht) und <b>Zweite Chance</b> (die Karte „Respin“ erscheint und die Rolle dreht erneut).</li>
<li><b>Ergebnis</b>: wie lange es im Stream bleibt („bis ich es ausblende“ oder nach Zeit), eigener Ton, Video (auch mit Greenscreen), Konfetti, Name und Chance des Preises. Bei einem Preis und Teilnehmern aus dem Chat kann die Leiste auf eine Antwort des Gewinners im Chat warten: Kommt keine, dreht sie ohne ihn neu.</li>
<li><b>Gewinner</b>: ein Reiter unter den Zeilen, der Knopf 📋 kopiert die Liste. Hudini Host schreibt sie auch in die Datei winners.txt im Datenordner. Ein Gewinnspiel löschst du in den Ebenen oder mit der Entf-Taste.</li>
<li><b>Chat-Befehle</b> für den Streamer und alle mit Befehlsrecht: <code>!giveaway start</code>, <code>!giveaway 90</code> (Teilnahme 90 Sekunden), <code>stop</code>, <code>spin</code>, <code>reset</code>. Haben zwei Mods das Pult offen, dreht nur eines.</li>
<li><b>Start durch Zuschauer</b> („Teilnehmer“ → „Mehr“ bei Liste oder einem Namen, ohne Twitch-Anmeldung): ein <b>Chat-Befehl</b> (standardmäßig „!drehen“, bei anderer Sprache der Stream-Texte „!крутить“, „!spin“ oder „!крутити“; das Wort lässt sich ändern) mit „Wer darf“: Streamer und Mods, Abos oder alle. „Zu den Teilnehmern hinzufügen“ setzt den Zuschauer auf die Liste, „sofort drehen“ dreht einen Preis für seinen Namen. „Pause“ verhindert zu häufige Starts, das „Limit pro Zuschauer“ begrenzt die Starts einer Person (0 heißt ohne Limit).</li>
<li><b>Kanalpunkte-Belohnung</b>: Lege in Twitch eine Belohnung an und schalte <b>„Texteingabe erforderlich“</b> ein (Creator-Dashboard → Zuschauerbelohnungen → Kanalpunkte → Eigene Belohnung hinzufügen). Eine Belohnung ohne Text erreicht den Chat nicht. Drücke dann im Pult „🔍 Belohnung erkennen“, lass sie einlösen (oder tu es selbst) und wähle sie aus der Liste. Der Filter „nur ein Wort“ (standardmäßig an) verwirft lange Texte, du kannst auch ein Pflichtwort festlegen. Alles Verworfene steht unter „Übersprungen“.</li>
</ul>`],
['sound', 'Ton', `
<p>Der Tab <b>🔊 Ton</b>: Gesamtlautstärke (dieselbe wie in der Kopfzeile), Effektlautstärke und ein eigener Regler für jeden Ton.</p>
<p>Videos, Websites, Case, Timer und Gewinnspiel haben eine eigene Lautstärke, die im Stream mit der Gesamtlautstärke multipliziert wird. Das Symbol 🔇 schaltet ein Element stumm (bei Videos und Websites ist das ihr eigener Ton).</p>
<p><b>Was Moderatoren hören.</b> Dasselbe wie der Stream: Effekte, Gewinnspiele, Timer, Videos und Übertragungen, außer der eigenen. Lautstärke und 🔇 nur für dich: Tab „Ton“, Zeile „Töne des Overlays“. Der Streamer hört das Overlay aus OBS.</p>`],
['cs2', 'CS2', `
<p>Klicke im Panel des Streamers im Tab „CS2“ auf <b>🎯 CS2 verbinden</b> und starte das Spiel neu. Das ist eine offizielle Valve-Funktion (Game State Integration): Das Spiel schickt die Daten selbst an das Programm. Es wird nichts ins Spiel eingeschleust, also kein Bann-Risiko.</p>
<p>Füge im Pult das Widget 🎯 CS2 hinzu und wähle eine Ansicht: Spielerkarte, K/D/A, HP, Geld, Waffe, DOUBLE / TRIPLE / ACE-Popup. Die „Zuschauer“-Ansichten (α) funktionieren, wenn der Streamer ein Match als Zuschauer verfolgt.</p>
<ul>
<li><b>Killfeed.</b> Der eigene Killfeed von Hudini ist standardmäßig aus, auf dem Bildschirm ist der Killfeed des Spiels zu sehen. Mit dem Schalter am CS2-Element schaltest du ihn ein.</li>
<li><b>K/D</b> erscheint mit Symbolen: Fadenkreuz 12 · Totenkopf 5. Das Verhältnis 2.40 bleibt, wo es war.</li>
<li><b>„Fight“.</b> Über der Fläche des Pults erscheint 2–5 Sekunden ein Streifen wie „Fight: 3 SaiYeah ↔ 7 gospoja“. Er ist auf jedem Tab und im Dock sichtbar und geht nicht in den Stream.</li>
<li><b>Kartenserie</b>: Format BO1, BO3 oder BO5. Host speichert das Ergebnis jeder Karte selbst, den Stand kannst du zurücksetzen oder von Hand korrigieren. Die Serie steht im Scorebar, im hud_tour und im Auto-Tab.</li>
<li><b>Auto-Tab</b>: eine animierte Tabelle mit allen Spielern (K/D, ADR, HS%, Geld, Waffe, Stand, Serie). Sie erscheint von selbst bei taktischen Auszeiten und Pausen, beim Seitenwechsel und am Kartenende mit Ergebnis und MVP. Schalter und Auswahl der Momente sind im CS2-Tab, es gibt vier Stile.</li>
<li><b>Spielernummern.</b> Der Auto-Tab hat einen Schalter: „wie im Spiel“ (die Zuschauertasten von CS2) oder „in HUD-Reihenfolge“ (links 1–5, rechts 6–0).</li>
<li><b>Aus Nicks entfernen.</b> In den CS2-Einstellungen gibt es eine Wortliste, die aus den Spielernamen auf dem Bildschirm herausgeschnitten wird (zum Beispiel die Zusätze Lite und Premium). Die Wörter stehen durch Kommas getrennt, standardmäßig „Lite, Premium“; ein leeres Feld entfernt nichts.</li>
<li><b>Radar</b>: wo jeder Spieler steht, Teamfarbe, Slot-Nummer, Tote und die Bombe. Eigene Karten in drei Themen.</li>
<li><b>Granaten auf dem Radar</b>: Molotow, HE, Flash und Rauch fliegen mit Spur und lassen ihre Wirkungszone zurück. Das schaltest du in den Radar-Einstellungen ein, dort wählst du auch Typen und Look (Symbole mit Spur oder einfache Punkte). Nötig ist die CS2-Datei aus Hudini Host: nach dem Update "CS2 verbinden" drücken und das Spiel neu starten. Funktioniert, wenn du ein Match als Zuschauer ansiehst.</li>
</ul>`],
['perms', 'Rechte der Moderatoren und das OBS-Dock', `
<p><b>Rechte.</b> Im Tab „Raum“ legt der Streamer fest, was Moderatoren dürfen: sieben Schalter. Der Hauptschalter „Moderator-Übertragungen“ steht in „Live“. Standardmäßig an: Sounds und Videos; Websites und Dateien; Chat, Zeichnen und Effekte; Cases, Gewinnspiele, Umfragen und CS2. Standardmäßig aus: Kamera, Bildschirm und Mikrofon der Moderatoren. Was aus ist, verschwindet aus dem Pult und gelangt nicht in den Stream.</p>
<p><b>Schnellschalter</b> im OBS-Dock schalten Chat, CS2-HUD, Sounds, Zeichnungen, Effekte oder den CS2-Auto-Tab im Stream sofort aus.</p>
<p><b>Das OBS-Dock</b> hat die Tabs „Status“, „Elemente“ (der Knopf 📺 versteckt ein Element nur im Stream), „Leute“ (wer ist online, Ping, Verbindungsart, Knopf „Trennen“, Übertragungen) und „CS2“ (Spielstand und beobachteter Spieler). Ein großer „Fight“-Hinweis erscheint über jedem Tab.</p>
<p><b>Moderator trennen.</b> „Trennen“ im Dock oder im Menü „Wer ist online“ oben im Panel sperrt die Person für 10 Minuten, „Wieder zulassen“ im selben Menü hebt das auf. Verbindet sich die Person über einen Tunnel auf ihrem eigenen PC (Adresse 127.0.0.1), hebt auch ein Neustart ihres Pults die Sperre auf. Zum dauerhaften Aussperren gib einen neuen Code aus. Der Schalter „Moderatoren hereinlassen“ in der Code-Karte schließt den Zugang für alle.</p>
<p><b>Ein Fenster für den Streamer.</b> Das Programm öffnet das Panel auf demselben PC sofort, ohne Code und Passwort. <b>„Live“</b>: alles, was du im Stream brauchst, <b>„Leinwand“</b>: das Streambild, auf dem man Elemente bewegt. Moderatoren können gleichzeitig arbeiten. Geht in diesem Fenster etwas nicht, öffnest du das alte Hudini-Host-Fenster über „Mehr“ oder das Tray-Symbol.</p>
<p><b>Protokoll und „Über das Programm“.</b> Im Tab „Einstellungen“ steht ein Verbindungsprotokoll (Moderator-Adressen sind teilweise verdeckt, zum Beispiel <code>100.x.x.12 (Tailscale)</code>) und die Karte „Über das Programm“ mit Version und Dank an die Tester.</p>`],
['updates', 'Updates und Mitteilungen', `
<ul>
<li><b>Updates</b> (beim Streamer: Bereich „Start & Updates“; beim Mod: Knopf „Updates“ auf dem ersten Bildschirm oder ⚙ Einstellungen → Aussehen des Pults → „App-Updates“). Die App startet nie von selbst neu: Eine neue Version wird erst installiert, wenn du auf den Update-Knopf klickst. Läuft gerade ein Stream, fragt ein eigenes Fenster noch einmal nach.</li>
<li><b>Update-Kanal.</b> „Stabil“ bekommt fertige Versionen, „Beta“ bekommt Neues früher, kann aber Fehler haben. Wer von einer Beta auf den stabilen Kanal zurückkehrt, kann auf die letzte stabile Version zurückgehen oder auf die nächste warten.</li>
<li><b>Gemeinsam aktualisieren.</b> Laufen bei Streamer und Mod verschiedene Versionen, sagt das Pult es, und im Menü „Wer ist online“ ist ein zurückliegender Mod als „alte Version“ markiert. Nach dem Update des Streamers einmal die Browser-Quelle in OBS aktualisieren.</li>
<li><b>Mitteilungen</b> (Bereich „Mitteilungen“ beim Streamer): Moderatoren, OBS, CS2 und die App selbst. Jede Gruppe lässt sich öffnen, einzelne Ereignisse lassen sich ausschalten. Solange das Fenster sichtbar ist, kommen nur Anfragen für Kamera, Bildschirm und Mikrofon als Systemmitteilungen.</li>
<li><b>Programm-Sounds</b> schaltest du in den Einstellungen ein und aus. Das Widget in OBS spielt sie nicht.</li>
</ul>`],
['labels', 'Was β und α bedeuten', `
<p>Alles ohne Markierung ist stabil. <b>β (Beta)</b> funktioniert, ist aber noch auf wenigen Computern getestet. <b>α (Alpha)</b> ist ein Experiment und kann kaputtgehen oder sich ändern. Klicke im Pult auf eine Markierung, um ein Problem zu melden.</p>`],
['layout', 'Aussehen des Pults und Tour', `
<p>Einstellungen → 🎛 Aussehen des Pults: fertige Layouts (Klassisch, Große Leinwand, Laptop, Freie Fenster), Textgröße, Animationen, Kompaktmodus. Spalten lassen sich am Rand ziehen, Tabs umsortieren, Abschnitte per Klick auf die Überschrift einklappen.</p>
<p>Das Aussehen wird nur in diesem Browser gespeichert. Du kannst es als Datei sichern und in einem anderen Browser laden. Lässt es sich nicht laden, nimmt das Pult die vorige Version oder den Standard.</p>
<p>Der Knopf <b>❓</b> oben öffnet ein Menü: die Tour noch einmal, diese Hilfe und die Tastenkürzel.</p>`],
['security', 'Sicherheit und Daten', `
<ul>
<li>Der Mod verbindet sich <b>direkt</b> per TLS mit dem PC des Streamers. Der Zertifikat-Fingerabdruck steckt im Code und Hudini prüft ihn: Auf dem Weg kann niemand die Verbindung austauschen.</li>
<li>Alles, was auf den Bildschirm geht, wird <b>verschlüsselt</b> (AES-256) und mit dem Schlüssel des Mods <b>signiert</b>. Das Widget verwirft alles Unsignierte.</li>
<li>Hudini hat keine eigenen Server oder Konten. Bildschirm, Dateien und CS2-Daten laufen nur über den PC des Streamers.</li>
<li>Dateien liegen beim Streamer, mit dem Raumschlüssel verschlüsselt: Geöffnet werden sie vom Widget und von den Pulten.</li>
<li>Widget-Dateien, die Hudini Host von der Website lädt, werden nur mit gültiger Signatur übernommen.</li>
<li>Das Pult-Passwort (⋯ Mehr → Mit Passwort schützen) verschlüsselt Räume und Schlüssel auf dem PC des Mods. Ein Backup wird immer mit einem Passwort verschlüsselt (es kann dasselbe sein).</li>
<li>Ist der Code durchgesickert, drückt der Streamer im Hudini-Fenster „Neuer Code“: Alle werden getrennt, der alte Code funktioniert nicht mehr.</li>
</ul>`],
['trouble', 'Wenn etwas nicht klappt', `
<ul>
<li><b>Die Kapsel oben sagt „Server antwortet nicht“ oder „Warte auf Hudini Host“</b>: keine Verbindung zum Streamer. Prüfe, ob Hudini beim Streamer läuft, ob ihr im selben Netzwerk seid (VPN oder Portweiterleitung), ob der Code aktuell ist (haben sich Adressen geändert, braucht ihr einen neuen) und ob Windows das Programm blockiert. Mehr unter „Wie verbinden wir uns?“.</li>
<li><b>„Fingerabdruck stimmt nicht: Code veraltet“</b>: Hudini beim Streamer hat ein anderes Zertifikat (zum Beispiel neu installiert ohne den Ordner data). Bitte um einen neuen Code.</li>
<li><b>„Falsches Passwort“</b>: Der Streamer hat einen neuen Code ausgegeben oder den Raum neu erstellt. Bitte um einen neuen Code.</li>
<li><b>„Der Streamer hat die Steuerung pausiert“</b>: Der Streamer hat pausiert oder dich für 10 Minuten getrennt. Das Pult kommt von selbst zurück, sobald du wieder hineindarfst.</li>
<li><b>„OBS: unsichtbar“</b>: Die Browser-Quelle ist aus, nicht in der aktuellen Szene oder hat einen alten Link. Drücke in den Quelleneigenschaften „Cache der aktuellen Seite aktualisieren“.</li>
<li><b>„OBS: ⚠ nicht 16:9“</b>: Die Quelle hat die falsche Größe (standardmäßig 800×600). Stelle 1920×1080 ein und drücke <kbd>Strg+F</kbd>.</li>
<li><b>Eine Datei lädt nicht hoch</b>: Prüfe den freien Platz (unter dem Knopf „Aus Datei“) und das Limit pro Datei.</li>
<li><b>Räume, Szenen oder Szenarien fehlen</b>: Stelle sie aus einem Backup wieder her (⚙ Einstellungen → Backup → „Aus Backup“). Einen Streamer, der in der Sitzungsliste fehlt, fügst du mit dem Code neu hinzu.</li>
<li><b>Du brauchst ein Protokoll</b>: Der erste Hudini-Bildschirm hat den Knopf „📁 Protokolle“, das Panel des Streamers „Einstellungen“ → „Protokoll“. Hänge die Datei an, wenn du ein Problem meldest.</li>
</ul>
<p>Weiter nichts? <a href="https://niko-ua-designer.github.io/hudini/report.html?lang=de" target="_blank" rel="noopener">Idee vorschlagen oder Problem melden</a>.</p>`],
['keys', 'Tastenkürzel', `
<ul>
<li><kbd>Strg+Z</kbd> rückgängig · <kbd>Strg+Y</kbd> / <kbd>Strg+Umschalt+Z</kbd> wiederholen · <kbd>Entf</kbd> löschen · <kbd>Esc</kbd> Auswahl aufheben</li>
<li><kbd>Strg+C</kbd> / <kbd>Strg+V</kbd> kopieren und einfügen · <kbd>Strg+X</kbd> ausschneiden · <kbd>Strg+D</kbd> duplizieren</li>
<li><kbd>Umschalt</kbd>+Klick oder Rahmen ziehen: mehrere wählen · <kbd>Strg+A</kbd> alle · <kbd>Strg+G</kbd> gruppieren · <kbd>Strg+Umschalt+G</kbd> Gruppe lösen · <kbd>F2</kbd> Ordner umbenennen</li>
<li><kbd>H</kbd> verstecken/zeigen · <kbd>F</kbd> für N Sekunden zeigen · <kbd>1</kbd>…<kbd>9</kbd> dasselbe für die Ebene mit dieser Nummer</li>
<li>Pfeiltasten verschieben (<kbd>Umschalt</kbd> weiter) · Mausrad ändert die Größe · <kbd>Alt</kbd>+Mausrad dreht</li>
<li>Ein Element rastet an Kanten und Mitten anderer ein (blaue Linie) · <kbd>Strg</kbd> beim Ziehen schaltet das Einrasten aus</li>
<li><kbd>Leertaste</kbd> Timer · <kbd>+</kbd>/<kbd>−</kbd> Zähler · <kbd>P</kbd> Animation</li>
</ul>`],
  ],
},
};

// Fill the "connect" section from the shared guides, in every language.
(function(){
  const C = window.HUDINI_CONNECT; if(!C) { for(const l in window.HUDINI_HELP) window.HUDINI_HELP[l].sections = window.HUDINI_HELP[l].sections.filter(s => s[0] !== 'connect'); return; }
  const list = a => '<ol>' + a.map(x => '<li>' + x + '</li>').join('') + '</ol>';
  for(const l in window.HUDINI_HELP){
    const g = C[l] || C.en, s = window.HUDINI_HELP[l].sections.find(x => x[0] === 'connect'); if(!s) continue;
    s[1] = g.title;
    s[2] = '<p>' + g.lead + '</p>' + ['radmin', 'tailscale', 'zerotier', 'port'].map(k => g.methods[k]).map(m =>
      '<h3>' + m.name + '</h3><p class="hint">' + m.tag + '</p><p>' + m.when + '</p>' +
      '<p><b>' + g.secS + '</b></p>' + list(m.s) + '<p><b>' + g.secM + '</b></p>' + list(m.m) +
      (m.warn ? '<p class="warnText">⚠ ' + m.warn + '</p>' : '') +
      '<p><b>' + g.secFix + '</b></p><ul>' + m.fix.map(x => '<li>' + x + '</li>').join('') + '</ul>').join('') +
      '<p>' + g.other + '</p><p>' + g.firewall + '</p><p><b>' + g.secCheck + '.</b> ' + g.check + '</p>';
  }
})();
