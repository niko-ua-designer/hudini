# Changelog

The release workflow copies the section for the tag version (the heading must be exactly `## <version>`) into the release notes.
Hudini Host shows this file too ("What's new"): keep the format described in `docs/RELEASING.md`.

## 1.2.0-rc.3

<!-- date: 2026-12-25 -->

**EN**

#### New

- Drawing: a melting line now disappears from where it was started, not all at once.
- "Add new elements hidden" is on by default.
- One window: the streamer's program opens the panel at once. "Live" holds everything for the stream (hide the overlay, stop sounds, pause, quick switches, requests), "Canvas" is there when you want it, and the code, the OBS link and permissions are in the "Room" tab. The old window is under "More" and in the tray.
- "Who is online": a button at the top shows how many people are in the room, who they are and who is showing what. The streamer also sees the network and delay and can disconnect a moderator.
- Giveaway: winners are written to winners.txt in the data folder.
- Giveaway: "One prize" or "Several prizes" in all four views. With several prizes the reel picks the viewer first, then their prize is spun.
- Giveaway: a won prize can drop out, and "Next spin" goes on by the button, with the prize right after the viewer, or by itself until the last prize.
- Giveaway: the result stays on stream until you hide it, unless you set "Keep result". Saved giveaways keep their time. Moderators should update together with the streamer.
- Giveaway: the winner stops exactly in the middle; a view that is waiting or showing a result no longer keeps the PC busy.
- Giveaway: a new look on stream. The reel, the case, the wheel and the capsules are one machine: how to join is printed below it, and the result is a ticket over the machine, which turns grey. The case is no longer 3D and is lighter on OBS. Long nicknames are not cut off.
- Giveaway: "3D (beta)" for every view: a drum onto which a ticket flies for every viewer who joins, a suitcase where the prizes ride on a rail, a wheel whose pegs bend the pointer, a machine with real capsules, a ticket that unfolds and a model for every prize, picked by its name or by you. Off by default; if the PC cannot keep up or the streamer's program is old, the usual look stays.
- Giveaway: a new menu of four rows (what is given away, participants, look, result), one main button for what to do now, participants and winners in one list with a copy button; the "Add new elements hidden" switch is remembered.
- "Show to moderators": the streamer sees who really gets the picture, and a moderator sees a line above the canvas while it is on. Direct links also work over Radmin VPN and Hamachi.
- The panel tells a moderator that they were disconnected or that moderators are not let in.
- The panel says when the clocks of two computers differ by more than 5 minutes, and how many elements with local links were left out.
- Porthole is no longer one of the described ways to connect; it can be downloaded there: https://porthole.sestudio.org/#download
- "Sound from the streamer" also has its own volume row for moderators in the Sound tab.
- "Moderator sound" slider in the OBS dock and in Hudini Host: how loud moderators' screens and microphones are on stream.
- A shared screen can carry sound: "Sound on stream" and volume on the layer, and a "Sound from the streamer" switch for moderators. Off until turned on; tick sound sharing in the system window.
- In the program on Windows 11 and Linux you choose whose sound goes with the shared screen: all, only the chosen programs, all but the chosen ones, or none. Hudini's own sound is not sent.
- The Linux program cannot capture the screen on NVIDIA graphics until WebKitGTK 2.55.1. The panel says when the screen gives no picture.
- "Add" opens the canvas: what you add is on screen at once, "Live" does not hide it.
- One "Pause moderators" button instead of two switches: "Let moderators in" is gone. If the entrance was closed, it is a pause after the update.
- Giveaway: "Delete giveaway" is back at the end of the tab.
- The streamer's panel has "Disconnect everyone" (for 10 minutes, under "Who is online"), "About" in the settings and the note that this is a beta.
- Drawing: a slider for how fast a line melts, from at once to 15 seconds.
- A chat message has two sliders side by side, "Size" and "Width": the text wraps at the width, the same as dragging the side of the frame.
- A moderator hears the sounds of the overlay too: effects, giveaways, timers, videos and shared screens, except his own. The volume is in the "Sound" tab and changes nothing on stream.
- The tour goes through the whole program, tab by tab, and shows the streamer what to give a moderator: the code, and what to keep: the OBS link.
- Giveaway in 3D: your own picture for a prize stands on stream in a frame; choose it among the models or drop it on the prize. The "Sub" model is a notepad with a star.
- Giveaway in 3D: while viewers join a draw for the capsules, a capsule drops into the machine for each of them.

#### Fixes and security

- Screen share through the Host: the sound no longer breaks off and the picture no longer stutters, also when the screen stands still or a second viewer joins. A direct share has stereo sound; app sound comes back by itself after a break and is on from the start on stream.
- OBS and the panel no longer go deaf for a minute or more when many messages arrive at once.
- Hudini Host no longer exits on a broken request or message, and recovers a damaged settings file from its copy.
- Pause, the hidden overlay and the screen itself stay after a restart of Hudini Host.
- Updates: the old program stops only after the new one has started; a stalled or oversized download is given up.
- Changes made while the connection was lost are kept when another moderator changed the screen.
- Hidden elements take no rendering work in OBS; Twitch chat reconnects when it goes silent.
- Stricter limits for connections that are waiting for login; unfinished uploads are removed at start.
- The panel loads on older WebKit (before 16.4).
- Giveaway: a series and entries do not go on by themselves after a long break or without a connection, two panels do not spin twice, and one of two prizes with the same name drops out correctly.
- A new poll in the panel is captioned in your language at once, not in the language of the moderator who changed the screen last.
- With two panels open, a scenario started by a CS2 event, a timer or a counter goal runs once.
- The canvas in the panel shows the same effects and CS2 tab as the stream; poll, "show for" and mute settings, the chosen camera and microphone and the log filter survive a restart.
- Before updating, save the screen as a scene. After the update, refresh the OBS browser source once. If a panel stays open during the update, wait a minute before changing anything.
- Giveaway: the balls and names in the window of the case are sharp and no longer flicker while they roll.

**RU**

#### Новое

- Рисование: тающая линия пропадает с того места, где её начали, а не вся разом.
- «Новые элементы скрытыми» включено по умолчанию.
- Одно окно: программа стримера сразу открывает пульт. В «Эфире» всё для стрима (спрятать оверлей, остановить звуки, пауза, быстрые выключатели, запросы), «Холст» открывается, когда он нужен, а код, ссылка для OBS и права лежат на вкладке «Комната». Старое окно есть в «Ещё» и в трее.
- «Кто на связи»: кнопка вверху показывает, сколько людей в комнате, кто они и кто что показывает. Стример видит ещё сеть и задержку и может отключить модератора.
- Розыгрыш: победители записываются в файл winners.txt в папке с данными.
- Розыгрыш: «Один приз» или «Несколько призов» во всех четырёх видах. Если призов несколько, сначала лента выбирает зрителя, потом крутится его приз.
- Розыгрыш: выигранный приз может выбывать, а «Дальше крутить» продолжает по кнопке, крутит приз сразу после зрителя или идёт само до последнего приза.
- Розыгрыш: итог стоит на стриме, пока не скроешь, если не задано «Держать итог». У сохранённых розыгрышей время остаётся прежним. Модераторам нужно обновиться вместе со стримером.
- Розыгрыш: победитель встаёт ровно посередине; вид, который ждёт или показывает итог, больше не нагружает ПК.
- Розыгрыш: новый вид на стриме. Лента, кейс, колесо и капсулы теперь одна машина: как войти, напечатано под ней, а итог это билет поверх машины, которая становится серой. Кейс больше не 3D и меньше нагружает OBS. Длинные ники не обрезаются.
- Розыгрыш: «3D (бета)» для всех видов: барабан, на который прилетает билет каждого нового зрителя, чемодан, где призы едут по рельсам, колесо, у которого штырьки отгибают стрелку, автомат с настоящими капсулами, билет, который раскрывается, и своя моделька у каждого приза: по названию или на твой выбор. По умолчанию выключено; если ПК не справляется или программа стримера старая, остаётся обычный вид.
- Розыгрыш: новое меню из четырёх строк (что разыгрываем, участники, вид, итог), одна главная кнопка по ситуации, участники и победители одним списком с кнопкой «Скопировать»; переключатель «Новые элементы скрытыми» запоминается.
- «Показать модераторам»: стример видит, кто на самом деле получает картинку, а модератор видит строку над холстом, пока идёт показ. Прямая связь работает и по Radmin VPN и Hamachi.
- Пульт сообщает модератору, что его отключили или что вход для модераторов закрыт.
- Пульт говорит, когда часы двух компьютеров расходятся больше чем на 5 минут и сколько элементов с локальными ссылками пропущено.
- Porthole больше не входит в описанные способы подключения; скачать можно там: https://porthole.sestudio.org/#download
- Трансляция экрана может идти со звуком: «Звук на стриме» и громкость у слоя, переключатель «Звук от стримера» у модератора. Выключено, пока не включишь; в системном окне отметь общий доступ к звуку.
- В программе на Windows 11 и Linux можно выбрать, чей звук уходит с экраном: весь, только выбранных программ, все, кроме выбранных, или без звука. Звук Hudini не передаётся.
- У «Звука от стримера» есть своя строка громкости на вкладке «Звук» у модератора.
- «Звук модераторов»: ползунок в доке OBS и в Hudini Host, насколько громко на стриме звучат экраны и микрофоны модераторов.
- Программа на Linux не может захватить экран на видеокартах NVIDIA до WebKitGTK 2.55.1. Пульт говорит, когда экран не даёт картинку.
- «Добавить» открывает холст: то, что добавляешь, сразу видно, «Эфир» его не закрывает.
- Одна кнопка «Пауза модераторов» вместо двух переключателей: «Пускать модераторов» больше нет. Если вход был закрыт, после обновления стоит пауза.
- Розыгрыш: «Удалить розыгрыш» снова есть, в конце вкладки.
- В пульте стримера есть «Отключить всех» (на 10 минут, в «Кто на связи»), «О программе» в настройках и плашка беты.
- Рисование: ползунок, за сколько тает линия: от сразу до 15 секунд.
- У сообщения из чата два ползунка рядом, «Размер» и «Ширина»: текст переносится по ширине, так же, как если тянуть за край рамки.
- Модератор тоже слышит звуки оверлея: эффекты, розыгрыши, таймеры, видео и трансляции, кроме своей. Громкость во вкладке «Звук», на стрим она не влияет.
- Обучение идёт по всей программе, вкладка за вкладкой, и показывает стримеру, что отдать модератору (код) и что оставить себе (ссылку для OBS).
- Розыгрыш в 3D: своя картинка приза стоит на стриме в рамке, её выбирают среди моделек или перетаскивают на приз. Моделька «Сабка» это блокнот со звездой.
- Розыгрыш в 3D: пока зрители вступают в розыгрыш под капсулы, за каждого в автомат падает капсула.

#### Исправления и безопасность

- Показ экрана через Host: звук больше не обрывается, а картинка не дёргается, даже когда экран неподвижен или подключился второй зритель. При прямой связи звук экрана стерео; звук программ сам возвращается после обрыва и на стриме включён сразу.
- OBS и пульт больше не «глохнут» на минуту и дольше, когда приходит много сообщений разом.
- Hudini Host больше не завершается от неверного запроса или сообщения и восстанавливает испорченный файл настроек из копии.
- Пауза, спрятанный оверлей и сам экран сохраняются после перезапуска Hudini Host.
- Обновление: старая программа останавливается, только когда новая запустилась; зависшее или слишком большое скачивание прерывается.
- Правки, сделанные без связи, не пропадают, если экран успел изменить другой модератор.
- Скрытые элементы не нагружают отрисовку в OBS; чат Twitch переподключается, если замолчал.
- Строже ограничены соединения, ожидающие входа; незаконченные загрузки удаляются при запуске.
- Пульт открывается на старом WebKit (до 16.4).
- Розыгрыш: серия и сбор не продолжаются сами после долгого перерыва или без связи, два пульта не крутят дважды, а из двух призов с одним названием выбывает тот, что выиграли.
- Новый опрос в пульте сразу подписан на твоём языке, а не на языке модератора, который менял экран последним.
- При двух открытых пультах сценарий по событию CS2, таймеру или цели счётчика запускается один раз.
- Холст пульта показывает те же эффекты и CS2-таб, что и стрим; время опроса и «показать на», громкость до заглушения, выбранные камера и микрофон и фильтр журнала переживают перезапуск.
- Перед обновлением сохрани экран как сцену. После обновления один раз обнови источник «Браузер» в OBS. Если пульт оставался открыт во время обновления, подожди минуту, прежде чем что-то менять.
- Розыгрыш: шарики и названия в окне кейса чёткие и больше не рябят, пока катятся.

**UK**

#### Нове

- Малювання: лінія, що тане, зникає з того місця, де її почали, а не вся разом.
- «Нові елементи прихованими» увімкнено за замовчуванням.
- Одне вікно: програма стримера одразу відкриває пульт. В «Ефірі» все для стріму (сховати оверлей, зупинити звуки, пауза, швидкі вимикачі, запити), «Полотно» відкривається, коли воно потрібне, а код, посилання для OBS і права лежать на вкладці «Кімната». Старе вікно є в «Ще» і в треї.
- «Хто на зв'язку»: кнопка вгорі показує, скільки людей у кімнаті, хто вони й хто що показує. Стример бачить ще мережу й затримку та може відключити модератора.
- Розіграш: переможці записуються у файл winners.txt у папці з даними.
- Розіграш: «Один приз» або «Кілька призів» в усіх чотирьох видах. Якщо призів кілька, спочатку стрічка обирає глядача, потім крутиться його приз.
- Розіграш: виграний приз може вибувати, а «Далі крутити» продовжує за кнопкою, крутить приз одразу після глядача або йде саме до останнього призу.
- Розіграш: підсумок стоїть на стрімі, доки не сховаєш, якщо не задано «Тримати підсумок». У збережених розіграшів час лишається як був. Модераторам треба оновитися разом зі стрімером.
- Розіграш: переможець стає рівно посередині; вид, який чекає або показує підсумок, більше не навантажує ПК.
- Розіграш: новий вигляд на стримі. Стрічка, кейс, колесо й капсули тепер одна машина: як увійти, надруковано під нею, а підсумок це квиток поверх машини, яка стає сірою. Кейс більше не 3D і менше навантажує OBS. Довгі ніки не обрізаються.
- Розіграш: «3D (бета)» для всіх виглядів: барабан, на який прилітає квиток кожного нового глядача, валіза, де призи їдуть рейками, колесо, у якого штирки відгинають стрілку, автомат зі справжніми капсулами, квиток, що розгортається, і своя моделька в кожного призу: за назвою або на твій вибір. За замовчуванням вимкнено; якщо ПК не встигає або програма стримера стара, залишається звичайний вигляд.
- Розіграш: нове меню з чотирьох рядків (що розігруємо, учасники, вигляд, підсумок), одна головна кнопка за ситуацією, учасники та переможці одним списком із кнопкою копіювання; перемикач «Нові елементи прихованими» запам’ятовується.
- «Показати модераторам»: стрімер бачить, хто насправді отримує картинку, а модератор бачить рядок над полотном, поки триває показ. Прямий зв’язок працює і через Radmin VPN та Hamachi.
- Пульт повідомляє модератору, що його відключили або що вхід для модераторів закрито.
- Пульт каже, коли годинники двох комп’ютерів розходяться більш ніж на 5 хвилин і скільки елементів з локальними посиланнями пропущено.
- Porthole більше не входить до описаних способів підключення; завантажити можна там: https://porthole.sestudio.org/#download
- Трансляція екрана може йти зі звуком: «Звук на стрімі» та гучність у шару, перемикач «Звук від стрімера» у модератора. Вимкнено, доки не увімкнеш; у системному вікні познач спільний доступ до звуку.
- У програмі на Windows 11 та Linux можна вибрати, чий звук іде з екраном: увесь, лише вибраних програм, усі, крім вибраних, або без звуку. Звук Hudini не передається.
- У «Звуку від стрімера» є свій рядок гучності на вкладці «Звук» у модератора.
- «Звук модераторів»: повзунок у доку OBS і в Hudini Host, наскільки гучно на стрімі звучать екрани та мікрофони модераторів.
- Програма на Linux не може захопити екран на відеокартах NVIDIA до WebKitGTK 2.55.1. Пульт каже, коли екран не дає картинку.
- «Додати» відкриває полотно: те, що додаєш, одразу видно, «Ефір» його не закриває.
- Одна кнопка «Пауза модераторів» замість двох перемикачів: «Пускати модераторів» більше немає. Якщо вхід був закритий, після оновлення стоїть пауза.
- Розіграш: «Видалити розіграш» знову є, у кінці вкладки.
- У пульті стримера є «Відключити всіх» (на 10 хвилин, у «Хто на зв'язку»), «Про програму» в налаштуваннях і плашка бети.
- Малювання: повзунок, за скільки тане лінія: від одразу до 15 секунд.
- У повідомлення з чату два повзунки поруч, «Розмір» і «Ширина»: текст переноситься за шириною, так само, як якщо тягнути за край рамки.
- Модератор теж чує звуки оверлею: ефекти, розіграші, таймери, відео й трансляції, крім своєї. Гучність у вкладці «Звук», на стрим вона не впливає.
- Навчання йде по всій програмі, вкладка за вкладкою, і показує стримеру, що віддати модератору (код) і що залишити собі (посилання для OBS).
- Розіграш у 3D: своя картинка призу стоїть на стримі в рамці, її вибирають серед моделек або перетягують на приз. Моделька «Сабка» це блокнот із зіркою.
- Розіграш у 3D: поки глядачі вступають у розіграш під капсули, за кожного в автомат падає капсула.

#### Виправлення та безпека

- Показ екрана через Host: звук більше не обривається, а картинка не смикається, навіть коли екран нерухомий або підключився другий глядач. За прямого звʼязку звук екрана стерео; звук програм сам повертається після обриву і на стрімі увімкнений одразу.
- OBS і пульт більше не «глухнуть» на хвилину й довше, коли приходить багато повідомлень разом.
- Hudini Host більше не завершується від хибного запиту чи повідомлення та відновлює пошкоджений файл налаштувань із копії.
- Пауза, схований оверлей і сам екран зберігаються після перезапуску Hudini Host.
- Оновлення: стара програма зупиняється, лише коли нова запустилася; зависле чи завелике завантаження переривається.
- Зміни, зроблені без зв’язку, не губляться, якщо екран устиг змінити інший модератор.
- Приховані елементи не навантажують відмальовування в OBS; чат Twitch перепідключається, якщо замовк.
- Суворіше обмежено з’єднання, що чекають на вхід; незавершені завантаження видаляються під час запуску.
- Пульт відкривається на старому WebKit (до 16.4).
- Розіграш: серія та збір не продовжуються самі після довгої перерви або без зв’язку, два пульти не крутять двічі, а з двох призів з однаковою назвою вибуває той, що виграли.
- Нове опитування в пульті одразу підписане твоєю мовою, а не мовою модератора, який змінював екран останнім.
- Із двома відкритими пультами сценарій за подією CS2, таймером чи ціллю лічильника запускається один раз.
- Полотно пульта показує ті самі ефекти та CS2-таб, що й стрім; час опитування й «показати на», гучність до заглушення, вибрані камера та мікрофон і фільтр журналу переживають перезапуск.
- Перед оновленням збережи екран як сцену. Після оновлення один раз онови джерело «Браузер» в OBS. Якщо пульт лишався відкритим під час оновлення, зачекай хвилину, перш ніж щось змінювати.
- Розіграш: кульки й назви у вікні кейса чіткі й більше не рябіють, поки котяться.

**DE**

#### Neu

- Zeichnen: Eine schmelzende Linie verschwindet von ihrem Anfang her, nicht auf einmal.
- „Neue Elemente versteckt“ ist standardmäßig an.
- Ein Fenster: Das Programm des Streamers öffnet gleich das Panel. „Live“ enthält alles für den Stream (Overlay verstecken, Sounds stoppen, Pause, Schnellschalter, Anfragen), die „Leinwand“ gibt es, wenn du sie brauchst, und Code, OBS-Link und Rechte stehen im Tab „Raum“. Das alte Fenster ist unter „Mehr“ und im Tray.
- „Wer ist online“: Ein Knopf oben zeigt, wie viele im Raum sind, wer sie sind und wer was zeigt. Der Streamer sieht auch Netzwerk und Verzögerung und kann einen Mod trennen.
- Verlosung: Gewinner werden in die Datei winners.txt im Datenordner geschrieben.
- Verlosung: „Ein Preis“ oder „Mehrere Preise“ in allen vier Ansichten. Bei mehreren Preisen wählt zuerst die Leiste einen Zuschauer, dann wird sein Preis gedreht.
- Verlosung: Ein gewonnener Preis kann ausscheiden, und „Weiter drehen“ geht per Knopf, mit dem Preis gleich nach dem Zuschauer oder von selbst bis zum letzten Preis.
- Verlosung: Das Ergebnis bleibt im Stream, bis du es ausblendest, außer „Ergebnis halten“ ist gesetzt. Gespeicherte Verlosungen behalten ihre Zeit. Mods sollten zusammen mit dem Streamer aktualisieren.
- Verlosung: Der Gewinner hält genau in der Mitte; eine wartende oder ein Ergebnis zeigende Ansicht belastet den PC nicht mehr.
- Verlosung: neues Aussehen im Stream. Leiste, Kiste, Rad und Kapseln sind jetzt ein Automat: Wie man mitmacht, steht darunter, und das Ergebnis ist ein Ticket über dem Automaten, der grau wird. Die Kiste ist nicht mehr 3D und belastet OBS weniger. Lange Namen werden nicht abgeschnitten.
- Verlosung: „3D (Beta)“ für alle Ansichten: eine Trommel, auf die für jeden neuen Zuschauer ein Ticket fliegt, ein Koffer, in dem die Preise auf Schienen fahren, ein Rad, dessen Stifte den Zeiger biegen, ein Automat mit echten Kapseln, ein Ticket, das sich entfaltet, und ein Modell für jeden Preis, nach dem Namen oder nach deiner Wahl. Standardmäßig aus; ist der PC zu langsam oder das Programm des Streamers alt, bleibt das normale Aussehen.
- Verlosung: neues Menü aus vier Zeilen (was verlost wird, Teilnehmer, Ansicht, Ergebnis), ein Hauptknopf je nach Lage, Teilnehmer und Gewinner in einer Liste mit Kopierknopf; der Schalter „Neue Elemente versteckt“ wird gemerkt.
- „Den Mods zeigen“: Der Streamer sieht, wer das Bild wirklich bekommt, und ein Mod sieht währenddessen eine Zeile über der Leinwand. Direkte Verbindungen gehen auch über Radmin VPN und Hamachi.
- Das Panel sagt einem Mod, dass er getrennt wurde oder dass keine Mods hereingelassen werden.
- Das Panel meldet, wenn die Uhren zweier Rechner um mehr als 5 Minuten abweichen, und wie viele Elemente mit lokalen Links ausgelassen wurden.
- Porthole gehört nicht mehr zu den beschriebenen Verbindungswegen; dort herunterladen: https://porthole.sestudio.org/#download
- Die Bildschirmfreigabe kann Ton mitbringen: "Ton im Stream" und Lautstärke an der Ebene, ein Schalter "Ton vom Streamer" für Moderatoren. Aus, bis man ihn einschaltet; im Systemfenster die Tonfreigabe ankreuzen.
- Im Programm unter Windows 11 und Linux wählst du, wessen Ton mit dem Bildschirm geht: alles, nur die gewählten Programme, alle außer den gewählten oder ohne Ton. Der Ton von Hudini wird nicht übertragen.
- „Ton vom Streamer“ hat für Moderatoren eine eigene Lautstärkezeile im Tab „Ton“.
- „Ton der Moderatoren“: ein Regler im OBS-Dock und in Hudini Host, wie laut Bildschirme und Mikrofone der Mods im Stream sind.
- Das Programm unter Linux kann den Bildschirm mit NVIDIA-Grafik erst ab WebKitGTK 2.55.1 aufnehmen. Das Panel meldet, wenn der Bildschirm kein Bild liefert.
- „Hinzufügen“ öffnet die Leinwand: Was du hinzufügst, ist sofort zu sehen, „Live“ verdeckt es nicht.
- Ein Knopf „Mods pausieren“ statt zweier Schalter: „Moderatoren hereinlassen“ gibt es nicht mehr. War der Zugang geschlossen, ist nach dem Update pausiert.
- Gewinnspiel: „Gewinnspiel löschen“ ist wieder da, am Ende des Tabs.
- Im Panel des Streamers gibt es „Alle trennen“ (für 10 Minuten, unter „Wer ist online“), „Über das Programm“ in den Einstellungen und den Hinweis auf die Beta.
- Zeichnen: ein Regler, wie schnell eine Linie verblasst, von sofort bis 15 Sekunden.
- Eine Chat-Nachricht hat zwei Regler nebeneinander, „Größe“ und „Breite“: Der Text bricht an der Breite um, genau wie beim Ziehen am Rahmenrand.
- Moderatoren hören die Töne des Overlays auch: Effekte, Gewinnspiele, Timer, Videos und Übertragungen, außer der eigenen. Die Lautstärke ist im Tab „Ton“ und ändert auf dem Stream nichts.
- Die Tour geht durch das ganze Programm, Tab für Tab, und zeigt dem Streamer, was er dem Moderator gibt (den Code) und was er behält (den OBS-Link).
- Verlosung in 3D: Dein eigenes Bild für einen Preis steht im Stream in einem Rahmen; wähle es bei den Modellen oder zieh es auf den Preis. Das Modell „Sub“ ist ein Notizblock mit Stern.
- Gewinnspiel in 3D: während Zuschauer für die Kapseln beitreten, fällt für jeden eine Kapsel in den Automaten.

#### Fehlerbehebungen und Sicherheit

- Bildschirm über den Host: Der Ton bricht nicht mehr ab und das Bild ruckelt nicht mehr, auch wenn der Bildschirm stillsteht oder ein zweiter Zuschauer dazukommt. Direkt ist der Ton stereo; App-Ton kommt nach einer Unterbrechung von selbst zurück und ist im Stream gleich an.
- OBS und Panel werden nicht mehr für eine Minute oder länger taub, wenn viele Nachrichten auf einmal ankommen.
- Hudini Host beendet sich nicht mehr bei einer fehlerhaften Anfrage oder Nachricht und stellt eine beschädigte Einstellungsdatei aus der Kopie wieder her.
- Pause, verstecktes Overlay und der Bildschirm selbst bleiben nach einem Neustart von Hudini Host erhalten.
- Updates: Das alte Programm stoppt erst, wenn das neue gestartet ist; ein hängender oder zu großer Download wird abgebrochen.
- Ohne Verbindung gemachte Änderungen bleiben erhalten, wenn ein anderer Mod inzwischen den Bildschirm geändert hat.
- Versteckte Elemente kosten in OBS keine Rechenzeit beim Zeichnen; der Twitch-Chat verbindet sich neu, wenn er verstummt.
- Strengere Grenzen für Verbindungen, die auf die Anmeldung warten; unfertige Uploads werden beim Start gelöscht.
- Das Panel lädt auch in älterem WebKit (vor 16.4).
- Verlosung: Eine Serie und die Teilnahme laufen nach einer langen Pause oder ohne Verbindung nicht von selbst weiter, zwei Panels drehen nicht doppelt, und von zwei gleichnamigen Preisen scheidet der gewonnene aus.
- Eine neue Umfrage im Panel ist sofort in deiner Sprache beschriftet, nicht in der des Mods, der den Bildschirm zuletzt geändert hat.
- Sind zwei Panels offen, läuft ein Szenario zu einem CS2-Ereignis, Timer oder Zählerziel nur einmal.
- Die Leinwand im Panel zeigt dieselben Effekte und den CS2-Tab wie der Stream; Umfragezeit, „zeigen für“, Lautstärke vor dem Stummschalten, gewählte Kamera und Mikrofon und der Log-Filter bleiben nach einem Neustart erhalten.
- Speichere vor dem Update den Bildschirm als Szene. Aktualisiere nach dem Update einmal die Browser-Quelle in OBS. Blieb ein Panel während des Updates offen, warte eine Minute, bevor du etwas änderst.
- Verlosung: Kugeln und Namen im Fenster der Kiste sind scharf und flimmern beim Rollen nicht mehr.

### Testing

**EN**
- Sound on a real stream: the streamer hears only OBS, a moderator hears the overlay in the panel, nobody hears their own shared screen.
- "3D (beta)" in every giveaway view: does OBS stay smooth, also on a weak PC.
- Screen sharing with video and sound.
- Updating from 1.1.3 and earlier betas: settings, scenes and saved giveaways are in place.
- Windows and macOS.

**RU**
- Звук на настоящем стриме: стример слышит только OBS, модератор слышит оверлей из пульта, свой показанный экран никто не слышит.
- «3D (бета)» во всех видах розыгрыша: не тормозит ли OBS, в том числе на слабом ПК.
- Показ экрана с видео и звуком.
- Обновление с 1.1.3 и прошлых бет: настройки, сцены и сохранённые розыгрыши на месте.
- Windows и macOS.

**UK**
- Звук на справжньому стримі: стрімер чує лише OBS, модератор чує оверлей з пульта, свій показаний екран ніхто не чує.
- «3D (бета)» в усіх видах розіграшу: чи не гальмує OBS, зокрема на слабкому ПК.
- Показ екрана з відео та звуком.
- Оновлення з 1.1.3 і попередніх бет: налаштування, сцени та збережені розіграші на місці.
- Windows і macOS.

**DE**
- Ton im echten Stream: der Streamer hört nur OBS, ein Moderator hört das Overlay im Pult, niemand hört seinen eigenen geteilten Bildschirm.
- „3D (Beta)“ in allen Gewinnspiel-Ansichten: bleibt OBS flüssig, auch auf einem schwachen PC.
- Bildschirmfreigabe mit Video und Ton.
- Update von 1.1.3 und früheren Betas: Einstellungen, Szenen und gespeicherte Gewinnspiele sind noch da.
- Windows und macOS.

## 1.2.0-rc.2

<!-- date: 2026-11-30 -->

**EN**

#### Update together

- Moderators should update together with the streamer. With an older panel in the room, a chat command or auto-spin in "Prizes" mode, or a chat entry for the case, wheel or capsules, would pick the wrong thing there; the panel warns about it.
- After the update, refresh the OBS browser source once. While an older widget is connected the reel keeps the old timing, and in "Prizes" mode an older widget shows a chest without prize pictures.

#### One look and one giveaway

- Every window now uses the same buttons, fields, switches and tiles: the panel, the Host window, the OBS dock, dialogs, the app start screen and the tour.
- One "Giveaway" tab: reel, case, wheel and capsules share participants and settings. The stream always shows one of them.
- The header button that opens the browser on the right is now called "Add panel".
- Panel: undo and redo arrows, element actions at the top of the inspector, shorter texts with "?" hints, compact tiles and even spacing, no browser menu on right click.
- Counters and timers stay centred and keep their neon glow in a custom frame. The poll on the canvas looks like on stream.
- Moderator cursors no longer leave trails.

#### Hudini Host and moderators

- Set the Twitch channel in the Host window; moderators name themselves, and their versions are shown.
- 7TV, BetterTTV and FrankerFaceZ emotes can load through Hudini Host, and you can upload your own.
- "Show to moderators": your screen or the OBS camera under the canvas. The picture can go through Hudini Host, so it also works in the Linux app.
- "Disconnect" keeps a moderator out for 10 minutes; "Let back in" undoes it. Over Porthole the block lasts only until they restart their panel. To remove someone for good, issue a new code.

#### Fixes and security

- Links that point straight at your local network (pictures, video, sounds) are not loaded on stream: upload the file instead.
- A moderator name cannot pose as the streamer panel; repeated names are numbered.
- Emote requests from moderators are limited.
- Giveaway: participant and mode tiles are locked during a spin, "Test" does not touch an open chat entry, and "Start over" does not erase a giveaway that changed meanwhile.
- Accepting an invite never makes a second room with the same code.
- The "Disconnect" button in the dock reacts every time.
- Panel: with a wide system font (some Linux systems), tabs and element buttons no longer stick out or break words.

**RU**

#### Обновляйтесь вместе

- Модераторам обновиться вместе со стримером. Если в комнате пульт старой версии, команда из чата или автокрутка в режиме «По призам», а также сбор из чата для кейса, колеса или капсул выберут у него не то; пульт об этом предупреждает.
- После обновления один раз обнови источник «Браузер» в OBS. Пока подключён старый виджет, лента идёт по прежнему времени, а в режиме «По призам» старый виджет показывает сундук без картинок призов.

#### Один стиль и один розыгрыш

- Во всех окнах одни кнопки, поля, переключатели и плитки: пульт, окно Host, док OBS, диалоги, стартовый экран программы и тур.
- Одна вкладка «Розыгрыш»: лента, кейс, колесо и капсулы с общими участниками и настройками. На стриме всегда один вид.
- Кнопка в шапке, открывающая браузер справа, теперь называется «Добавить панель».
- Пульт: стрелки отмены и возврата, кнопки элемента наверху, короткие тексты с подсказками «?», компактные плитки и ровные отступы, без меню браузера по правой кнопке.
- Счётчики и таймеры остаются по центру и не теряют неон в своей рамке. Голосование на холсте выглядит как на стриме.
- Курсоры модераторов больше не оставляют следов.

#### Hudini Host и модераторы

- Канал Twitch задаётся в окне Host; модераторы называют себя, их версии видны.
- Смайлы 7TV, BetterTTV и FrankerFaceZ могут загружаться через Hudini Host, можно добавить свои.
- «Показать модераторам»: твой экран или камера OBS под холстом. Картинка может идти через Hudini Host, поэтому работает и в программе на Linux.
- «Отключить» не пускает модератора 10 минут; «Пустить снова» отменяет. Через Porthole запрет держится, пока модератор не перезапустит пульт. Чтобы убрать насовсем, выдай новый код.

#### Исправления и безопасность

- Прямые ссылки на адреса локальной сети (картинки, видео, звуки) на стриме не загружаются: загрузи файл.
- Имя модератора не может выдавать себя за пульт стримера; одинаковые имена нумеруются.
- Запросы смайлов от модераторов ограничены.
- Розыгрыш: во время прокрутки плитки участников и режима заблокированы, «Тест» не трогает идущий сбор из чата, «Начать заново» не стирает розыгрыш, изменившийся за это время.
- Приём приглашения не создаёт вторую комнату с тем же кодом.
- Кнопка «Отключить» в доке срабатывает всегда.
- Пульт: с широким системным шрифтом (часть Linux-систем) вкладки и кнопки элемента не вылезают и не рвут слова.

**UK**

#### Оновлюйтеся разом

- Модераторам оновитися разом зі стрімером. Якщо в кімнаті пульт старої версії, команда з чату чи автопрокрутка в режимі «За призами», а також збір із чату для кейса, колеса чи капсул виберуть у нього не те; пульт про це попереджає.
- Після оновлення один раз онови джерело «Браузер» в OBS. Поки підключений старий віджет, стрічка йде за колишнім часом, а в режимі «За призами» старий віджет показує скриню без картинок призів.

#### Один стиль і один розіграш

- В усіх вікнах однакові кнопки, поля, перемикачі та плитки: пульт, вікно Host, док OBS, діалоги, стартовий екран програми й тур.
- Одна вкладка «Розіграш»: стрічка, кейс, колесо й капсули зі спільними учасниками та налаштуваннями. На стрімі завжди один вигляд.
- Кнопка в шапці, що відкриває браузер праворуч, тепер називається «Додати панель».
- Пульт: стрілки скасування й повернення, кнопки елемента вгорі, короткі тексти з підказками «?», компактні плитки та рівні відступи, без меню браузера на праву кнопку.
- Лічильники й таймери лишаються по центру та не втрачають неон у своїй рамці. Голосування на полотні виглядає як на стрімі.
- Курсори модераторів більше не залишають слідів.

#### Hudini Host і модератори

- Канал Twitch задається у вікні Host; модератори називають себе, їхні версії видно.
- Смайли 7TV, BetterTTV і FrankerFaceZ можуть завантажуватися через Hudini Host, можна додати свої.
- «Показати модераторам»: твій екран або камера OBS під полотном. Картинка може йти через Hudini Host, тож працює і в програмі на Linux.
- «Відключити» не пускає модератора 10 хвилин; «Пустити знову» скасовує. Через Porthole заборона діє, доки модератор не перезапустить пульт. Щоб прибрати назовсім, видай новий код.

#### Виправлення та безпека

- Прямі посилання на адреси локальної мережі (картинки, відео, звуки) на стрімі не завантажуються: завантаж файл.
- Імʼя модератора не може видавати себе за пульт стрімера; однакові імена нумеруються.
- Запити смайлів від модераторів обмежені.
- Розіграш: під час прокрутки плитки учасників і режиму заблоковані, «Тест» не чіпає поточний збір із чату, «Почати заново» не стирає розіграш, який тим часом змінився.
- Прийняття запрошення не створює другу кімнату з тим самим кодом.
- Кнопка «Відключити» в доку спрацьовує завжди.
- Пульт: із широким системним шрифтом (частина Linux-систем) вкладки й кнопки елемента не вилазять і не розривають слова.

**DE**

#### Gemeinsam aktualisieren

- Die Mods sollten zusammen mit dem Streamer aktualisieren. Mit einem älteren Panel im Raum würde ein Chatbefehl oder der automatische Dreh im Modus „Preise“ sowie die Chat-Sammlung für Case, Rad oder Kapseln dort das Falsche wählen; das Panel warnt davor.
- Aktualisiere nach dem Update einmal die Browser-Quelle in OBS. Solange ein älteres Widget verbunden ist, behält die Leiste das alte Timing, und im Modus „Preise“ zeigt es eine Truhe ohne Preisbilder.

#### Ein Aussehen und ein Gewinnspiel

- Alle Fenster nutzen dieselben Knöpfe, Felder, Schalter und Kacheln: Panel, Host-Fenster, OBS-Dock, Dialoge, Startbildschirm und Tour.
- Ein Tab „Gewinnspiel“: Leiste, Case, Rad und Kapseln mit gemeinsamen Teilnehmern und Einstellungen. Im Stream ist immer nur eine Ansicht.
- Der Knopf in der Kopfzeile, der rechts den Browser öffnet, heißt jetzt „Panel hinzufügen“.
- Panel: Pfeile für Rückgängig und Wiederholen, Elementaktionen oben im Inspektor, kurze Texte mit „?“-Hinweisen, flache Kacheln und gleiche Abstände, kein Browsermenü beim Rechtsklick.
- Zähler und Timer bleiben mittig und behalten ihr Neonleuchten im eigenen Rahmen. Die Umfrage auf der Leinwand sieht aus wie im Stream.
- Mod-Cursor ziehen keine Spuren mehr.

#### Hudini Host und Mods

- Der Twitch-Kanal wird im Host-Fenster eingestellt; Mods geben sich einen Namen, ihre Versionen sind sichtbar.
- Emotes von 7TV, BetterTTV und FrankerFaceZ können über Hudini Host geladen werden, eigene lassen sich hochladen.
- „Moderatoren zeigen“: dein Bildschirm oder die OBS-Kamera unter der Leinwand. Das Bild kann über Hudini Host laufen und funktioniert so auch in der Linux-App.
- „Trennen“ sperrt eine Person für 10 Minuten; „Wieder zulassen“ hebt das auf. Über Porthole gilt die Sperre nur, bis die Person ihr Panel neu startet. Zum dauerhaften Aussperren gib einen neuen Code aus.

#### Korrekturen und Sicherheit

- Direkte Links ins lokale Netz (Bilder, Videos, Töne) werden im Stream nicht geladen: Lade die Datei hoch.
- Ein Mod-Name kann sich nicht als Streamer-Panel ausgeben; gleiche Namen werden nummeriert.
- Emote-Anfragen von Mods sind begrenzt.
- Gewinnspiel: Während des Drehs sind die Kacheln für Teilnehmer und Modus gesperrt, „Test“ lässt eine laufende Chat-Sammlung in Ruhe, und „Neu beginnen“ löscht kein Gewinnspiel, das sich inzwischen geändert hat.
- Eine Einladung anzunehmen erzeugt keinen zweiten Raum mit demselben Code.
- Der Knopf „Trennen“ im Dock reagiert immer.
- Pult: Mit einer breiten Systemschrift (manche Linux-Systeme) ragen Tabs und Elementknöpfe nicht mehr heraus und Wörter werden nicht zerteilt.

### Testing

**EN**
- Update the streamer and every moderator, then refresh the OBS browser source.
- Giveaway: each of the four views from collecting to the winner, with two panels open.
- Show to moderators: screen and OBS camera, on Windows, Linux and macOS.
- Disconnect and "Let back in", and a new code.
- Tell us about anything that looks different between windows or is cut off.

**RU**
- Обнови стримера и всех модераторов, затем источник «Браузер» в OBS.
- Розыгрыш: каждый из четырёх видов от сбора до победителя, с двумя открытыми пультами.
- «Показать модераторам»: экран и камера OBS на Windows, Linux и macOS.
- «Отключить», «Пустить снова» и новый код.
- Сообщай обо всём, что в разных окнах выглядит по-разному или обрезано.

**UK**
- Онови стрімера та всіх модераторів, потім джерело «Браузер» в OBS.
- Розіграш: кожен із чотирьох виглядів від збору до переможця, з двома відкритими пультами.
- «Показати модераторам»: екран і камера OBS на Windows, Linux та macOS.
- «Відключити», «Пустити знову» та новий код.
- Повідомляй про все, що в різних вікнах виглядає по-різному або обрізане.

**DE**
- Aktualisiere den Streamer und alle Mods, dann die Browser-Quelle in OBS.
- Gewinnspiel: jede der vier Ansichten von der Sammlung bis zum Gewinner, mit zwei offenen Panels.
- „Moderatoren zeigen“: Bildschirm und OBS-Kamera unter Windows, Linux und macOS.
- „Trennen“, „Wieder zulassen“ und ein neuer Code.
- Melde alles, was in verschiedenen Fenstern anders aussieht oder abgeschnitten ist.

## 1.2.0-rc.1

<!-- date: 2026-11-28 -->

**EN**

#### Hudini Host window and panel

- The Host window is new: sections in a sidebar instead of one long page, with a short tour. Moderator requests for camera, screen and microphone stay on top of every section.
- System notifications for moderators, OBS, CS2 and the app itself. Open a group to switch off single events. While the window is in sight, only camera, screen and microphone requests arrive this way.
- Quiet app sounds in the Host window and the panel. The app asks whether you want them; they can be switched off in the settings, and the OBS widget never plays them.
- The panel shows its tour once after the update and again from the settings.
- The OBS camera as a backdrop: the streamer can show moderators the OBS Virtual Camera under the canvas instead of the screen. It arrives faster than Twitch.
- The panel fits a small window (900x600) better: a more compact header, whole words on buttons, readable lists and fields, a fixed help drawer and many small visual fixes in the Host window and the dock.
- The default chat words of giveaways and the roulette follow the language of the stream texts.

#### Updates

- The app never restarts by itself: a new version is installed only when you press the button. If a stream is running, a separate window asks to confirm.
- Stable and Beta channels, the list of changes inside the app, and a rollback from a beta to the latest stable version with a copy of the settings. Moderators have the same in their app.
- This is a public beta. 1.1 does not update to it by itself: download it and unpack it into a separate folder.

#### Fixes and security

- Widget files from the website are used only with a valid signature. Hudini Host 1.1 and older still take them unsigned until they are updated.
- "Delete unused files" keeps the files that other moderators use.
- A paused moderator sees "paused" instead of "no connection".
- A moderator whose network changes gets back in at once.
- Edits made by several moderators at the same moment no longer overwrite each other.
- Camera and screen connections are more reliable.
- After the update, refresh the OBS browser source once.

**RU**

#### Окно Hudini Host и пульт

- Новое окно Host: разделы в боковом меню вместо одной длинной страницы и короткий тур. Запросы модераторов на камеру, экран и микрофон видны поверх любого раздела.
- Системные уведомления о модераторах, OBS, CS2 и самой программе. Группу можно раскрыть и выключить отдельные события. Пока окно на виду, так приходят только запросы камеры, экрана и микрофона.
- Тихие звуки программы в окне Host и в пульте. Программа спросит, нужны ли они; их можно выключить в настройках, а виджет в OBS их не играет.
- Пульт один раз показывает тур после обновления, и его можно повторить из настроек.
- Камера OBS фоном: стример может показать модераторам под холстом виртуальную камеру OBS вместо экрана. Картинка приходит быстрее, чем с Twitch.
- Пульт лучше помещается в маленькое окно (900x600): компактнее шапка, целые слова на кнопках, читаемые списки и поля, исправленная панель справки и много мелких правок вида в окне Host и доке.
- Слова чата по умолчанию для розыгрышей и рулетки зависят от языка надписей на стриме.

#### Обновления

- Программа никогда не перезапускается сама: новая версия ставится только по кнопке. Если идёт стрим, отдельное окно просит подтверждение.
- Каналы «Стабильная» и «Бета», список изменений прямо в программе и откат с беты на последнюю стабильную версию с копией настроек. У модераторов в их программе то же самое.
- Это открытая бета. 1.1 сама на неё не обновится: скачай её и распакуй в отдельную папку.

#### Исправления и безопасность

- Файлы виджета с сайта принимаются только с верной подписью. Hudini Host 1.1 и старше, пока не обновится, берёт их без подписи.
- «Удалить неиспользуемые файлы» не трогает файлы, которыми пользуются другие модераторы.
- Модератор на паузе видит «пауза», а не «нет связи».
- Модератор, у которого сменилась сеть, входит снова сразу.
- Одновременные правки нескольких модераторов больше не затирают друг друга.
- Соединения камеры и экрана стали надёжнее.
- После обновления один раз обнови источник «Браузер» в OBS.

**UK**

#### Вікно Hudini Host і пульт

- Нове вікно Host: розділи в боковому меню замість однієї довгої сторінки та короткий тур. Запити модераторів на камеру, екран і мікрофон видно поверх будь-якого розділу.
- Системні сповіщення про модераторів, OBS, CS2 і саму програму. Групу можна розгорнути й вимкнути окремі події. Поки вікно на видноті, так приходять лише запити камери, екрана та мікрофона.
- Тихі звуки програми у вікні Host і в пульті. Програма запитає, чи потрібні вони; їх можна вимкнути в налаштуваннях, а віджет в OBS їх не грає.
- Пульт один раз показує тур після оновлення, і його можна повторити з налаштувань.
- Камера OBS тлом: стрімер може показати модераторам під полотном віртуальну камеру OBS замість екрана. Картинка приходить швидше, ніж із Twitch.
- Пульт краще вміщується в маленьке вікно (900x600): компактніша шапка, цілі слова на кнопках, читабельні списки й поля, виправлена панель довідки та багато дрібних правок вигляду у вікні Host і доці.
- Слова чату за замовчуванням для розіграшів і рулетки залежать від мови написів на стримі.

#### Оновлення

- Програма ніколи не перезапускається сама: нова версія ставиться лише по кнопці. Якщо йде стрим, окреме вікно просить підтвердження.
- Канали «Стабільна» і «Бета», список змін прямо в програмі та відкат із бети на останню стабільну версію з копією налаштувань. У модераторів у їхній програмі те саме.
- Це відкрита бета. 1.1 сама на неї не оновиться: завантаж її й розпакуй в окрему теку.

#### Виправлення та безпека

- Файли віджета із сайту приймаються лише з правильним підписом. Hudini Host 1.1 і старіший, доки не оновиться, бере їх без підпису.
- «Видалити невикористані файли» не чіпає файли, якими користуються інші модератори.
- Модератор на паузі бачить «пауза», а не «немає зв'язку».
- Модератор, у якого змінилася мережа, входить знову одразу.
- Одночасні правки кількох модераторів більше не затирають одна одну.
- З'єднання камери та екрана стали надійнішими.
- Після оновлення один раз онови джерело «Браузер» в OBS.

**DE**

#### Hudini-Host-Fenster und Pult

- Das Host-Fenster ist neu: Bereiche in einer Seitenleiste statt einer langen Seite, mit einer kurzen Tour. Anfragen der Moderatoren für Kamera, Bildschirm und Mikrofon bleiben über jedem Bereich sichtbar.
- Systemmitteilungen zu Moderatoren, OBS, CS2 und der App selbst. Jede Gruppe lässt sich öffnen, einzelne Ereignisse lassen sich ausschalten. Solange das Fenster sichtbar ist, kommen so nur Anfragen für Kamera, Bildschirm und Mikrofon.
- Leise Programm-Sounds im Host-Fenster und im Pult. Die App fragt, ob du sie willst; in den Einstellungen lassen sie sich ausschalten, und das OBS-Widget spielt sie nie.
- Das Pult zeigt seine Tour einmal nach dem Update und auf Wunsch erneut aus den Einstellungen.
- Die OBS-Kamera als Hintergrund: Der Streamer kann den Moderatoren statt des Bildschirms die virtuelle Kamera von OBS unter der Fläche zeigen. Das Bild kommt schneller an als über Twitch.
- Das Pult passt besser in ein kleines Fenster (900x600): kompaktere Kopfzeile, ganze Wörter auf Knöpfen, lesbare Listen und Felder, eine reparierte Hilfeleiste und viele kleine optische Korrekturen im Host-Fenster und im Dock.
- Die Standard-Chatwörter für Gewinnspiele und Roulette richten sich nach der Sprache der Stream-Texte.

#### Updates

- Die App startet nie von selbst neu: Eine neue Version wird nur per Knopfdruck installiert. Läuft ein Stream, fragt ein eigenes Fenster nach einer Bestätigung.
- Kanäle „Stabil“ und „Beta“, die Liste der Änderungen in der App und eine Rückkehr von einer Beta zur letzten stabilen Version mit einer Kopie der Einstellungen. Moderatoren haben in ihrer App dasselbe.
- Das ist eine öffentliche Beta. 1.1 aktualisiert sich nicht von selbst darauf: lade sie herunter und entpacke sie in einen eigenen Ordner.

#### Korrekturen und Sicherheit

- Widget-Dateien von der Website werden nur mit gültiger Signatur übernommen. Hudini Host 1.1 und älter nimmt sie bis zum Update ohne Signatur.
- „Unbenutzte Dateien löschen“ behält Dateien, die andere Moderatoren verwenden.
- Ein pausierter Moderator sieht „Pause“ statt „keine Verbindung“.
- Ein Moderator, dessen Netzwerk wechselt, kommt sofort wieder hinein.
- Gleichzeitige Änderungen mehrerer Moderatoren überschreiben sich nicht mehr.
- Kamera- und Bildschirmverbindungen sind zuverlässiger.
- Aktualisiere nach dem Update einmal die Browser-Quelle in OBS.

### Testing

**EN**
- Install into a separate folder. To keep your settings, close Hudini and copy the "data" folder from 1.1 (keep the original).
- After the first start, refresh the browser source in OBS.
- OBS camera as a backdrop: delay, picture, several moderators, what happens when the virtual camera stops.
- App sounds and system notifications, also with the window minimized to the tray.
- Updates: switching channels, "Update and restart", the confirmation window while a stream is live.
- Moderators on 1.1 together with a streamer on the beta.
- macOS and Linux: report anything that looks or works differently.

**RU**
- Ставь в отдельную папку. Чтобы сохранить настройки, закрой Hudini и скопируй папку «data» из 1.1 (оригинал оставь).
- После первого запуска обнови браузерный источник в OBS.
- Камера OBS фоном: задержка, картинка, несколько модераторов, что происходит при остановке виртуальной камеры.
- Звуки программы и системные уведомления, в том числе при окне, свёрнутом в трей.
- Обновления: смена канала, «Обновить и перезапустить», окно подтверждения во время стрима.
- Модераторы на 1.1 вместе со стримером на бете.
- macOS и Linux: сообщай обо всём, что выглядит или работает иначе.

**UK**
- Став в окрему теку. Щоб зберегти налаштування, закрий Hudini і скопіюй теку «data» з 1.1 (оригінал залиш).
- Після першого запуску онови браузерне джерело в OBS.
- Камера OBS тлом: затримка, картинка, кілька модераторів, що відбувається після зупинки віртуальної камери.
- Звуки програми та системні сповіщення, зокрема з вікном, згорнутим у трей.
- Оновлення: зміна каналу, «Оновити й перезапустити», вікно підтвердження під час стриму.
- Модератори на 1.1 разом зі стрімером на беті.
- macOS і Linux: повідомляй про все, що виглядає чи працює інакше.

**DE**
- Installiere in einen eigenen Ordner. Um die Einstellungen zu behalten, schließe Hudini und kopiere den Ordner „data“ aus 1.1 (das Original behalten).
- Aktualisiere nach dem ersten Start die Browser-Quelle in OBS.
- OBS-Kamera als Hintergrund: Verzögerung, Bild, mehrere Moderatoren, was beim Stoppen der virtuellen Kamera passiert.
- Programm-Sounds und Systembenachrichtigungen, auch bei in den Tray minimiertem Fenster.
- Updates: Kanalwechsel, „Aktualisieren und neu starten“, das Bestätigungsfenster während eines Streams.
- Moderatoren mit 1.1 zusammen mit einem Streamer auf der Beta.
- macOS und Linux: melde alles, was anders aussieht oder funktioniert.

## 1.1.3

<!-- date: 2026-11-26 -->

**EN**
- The cross in the library deletes the item again: a click on the icon used to put the element on stream. The same is fixed for the buttons of scenes, scenarios and animation frames.
- Drawing strokes no longer fade away by default: "Fading" is now an option you switch on.
- Moderators can join again after updating from 1.0: a room left from an old config without its private key is replaced once on start, and the Host window shows a notice with buttons to copy the new OBS link and the moderator code. The overlay in OBS stays empty until the new link is there. The old "room from the panel" field is gone.
- Host window: the OBS link card comes first, moderator camera, screen and microphone requests are shown there too, changing the role during a stream asks for confirmation, the Host window and the dock open in the app language, error messages stay on screen longer, the address table fits narrow windows, and there is a Porthole port hint.
- The panel shows a connection hint for every address of the code and says what each network needs.
- "Pause moderators" still lets moderators read files, so images keep loading; uploading and deleting are refused with a clear message. Error messages from the server are translated into English, Ukrainian and German.
- Safer permissions: when the streamer switches off "games", a roulette already on screen is hidden and silent, and a moderator can no longer force the CS2 tab on stream. A moderator can no longer take over the connection of another client with the same id.
- The OBS dock cannot be embedded into another page, and the report page removes OBS links and invitations with keys from what you paste. Home folder names no longer appear in the log and crash report.
- The Host log is in English.
- The app no longer shows a notification permission error.
- Site: a menu on phones, a direct download of the zip, a note on phones that Hudini is for PC, a help table of contents that follows the reader, a better header on tablets, the language is kept between pages, fixes in the report wizard, the connection guides (Radmin VPN, Tailscale, ZeroTier, Porthole) in the download window with links to each tool, smooth page transitions.
- More translations: the Ukrainian text uses "стрімер" everywhere, role names match the real tabs (Streamer, Moderator, Add), English chat command hints in the panel, and the help gets the missing nick cleanup entry in English, Ukrainian and German.
- Calmer look of the panel, the Host window and the dock: visible keyboard focus, clearer buttons and fields, better contrast, larger touch targets.
- A moderator whose network changed (Wi-Fi to mobile, LAN to Tailscale) gets back in within about 20 seconds.

**RU**
- Крестик в библиотеке снова удаляет элемент: клик по иконке выводил элемент на стрим. То же исправлено у кнопок сцен, сценариев и кадров анимации.
- Нарисованное больше не исчезает по умолчанию: «Тают» теперь включают по желанию.
- Модераторы снова могут войти после обновления с 1.0: комната из старого конфига без приватного ключа один раз заменяется при запуске, а окно Host показывает уведомление с кнопками копирования новой ссылки OBS и кода модератора. Пока новая ссылка не вставлена в OBS, оверлей пустой. Старое поле «комната из пульта» убрано.
- Окно Host: сначала карточка со ссылкой OBS, запросы модераторов на камеру, экран и микрофон видны и там, смена роли во время стрима просит подтверждение, окно Host и док открываются на языке приложения, сообщения об ошибках висят дольше, таблица адресов помещается в узкое окно, добавлена подсказка про порт Porthole.
- Пульт показывает подсказку подключения для каждого адреса из кода и говорит, что нужно каждой сети.
- «Пауза модераторов» всё ещё позволяет модераторам читать файлы, так что картинки продолжают загружаться; загрузка и удаление отклоняются с понятным сообщением. Сообщения об ошибках от сервера переведены на английский, украинский и немецкий.
- Права безопаснее: когда стример выключает «игры», уже стоящая рулетка прячется и молчит, а модератор больше не может принудительно показать CS2-таб на стриме. Модератор больше не может занять соединение другого клиента с тем же id.
- OBS-док нельзя встроить в чужую страницу, а страница отчёта убирает из вставленного текста ссылки OBS и приглашения с ключами. Имя папки пользователя больше не попадает в журнал и отчёт о сбое.
- Журнал Host на английском.
- Приложение больше не показывает ошибку про разрешение на уведомления.
- Сайт: меню на телефонах, прямая загрузка zip, пометка на телефонах, что Hudini для ПК, оглавление справки следует за читателем, лучше шапка на планшетах, язык сохраняется между страницами, исправления в мастере отчёта, гайды подключения (Radmin VPN, Tailscale, ZeroTier, Porthole) в окне скачивания со ссылками на каждый инструмент, плавные переходы между страницами.
- Больше переводов: в украинских текстах везде «стрімер», названия ролей совпадают с настоящими вкладками (Стример, Модератор, Добавить), английские подсказки команд чата в пульте, в справке на английском, украинском и немецком появился пункт про чистку ников.
- Спокойнее внешний вид пульта, окна Host и дока: видимый фокус с клавиатуры, понятнее кнопки и поля, лучше контраст, крупнее цели нажатия.
- Модератор, у которого сменилась сеть (с Wi-Fi на мобильную, с LAN на Tailscale), снова входит примерно за 20 секунд.

**UK**
- Хрестик у бібліотеці знову видаляє елемент: клік по іконці виводив елемент на стрім. Те саме виправлено для кнопок сцен, сценаріїв і кадрів анімації.
- Намальоване більше не зникає за замовчуванням: «Тануть» тепер вмикають за бажанням.
- Модератори знову можуть увійти після оновлення з 1.0: кімната зі старого конфігу без приватного ключа один раз замінюється під час запуску, а вікно Host показує сповіщення з кнопками копіювання нового посилання OBS і коду модератора. Поки нове посилання не вставлено в OBS, оверлей порожній. Старе поле «кімната з пульта» прибрано.
- Вікно Host: спершу картка з посиланням OBS, запити модераторів на камеру, екран і мікрофон видно й там, зміна ролі під час стріму просить підтвердження, вікно Host і док відкриваються мовою застосунку, повідомлення про помилки висять довше, таблиця адрес вміщується у вузьке вікно, додано підказку про порт Porthole.
- Пульт показує підказку підключення для кожної адреси з коду й каже, що потрібно кожній мережі.
- «Пауза модераторів» усе ще дозволяє модераторам читати файли, тож картинки далі завантажуються; завантаження й видалення відхиляються зі зрозумілим повідомленням. Повідомлення про помилки від сервера перекладені англійською, українською та німецькою.
- Безпечніші права: коли стрімер вимикає «ігри», рулетка, що вже стоїть, ховається й мовчить, а модератор більше не може примусово показати CS2-таб на стрімі. Модератор більше не може зайняти з’єднання іншого клієнта з тим самим id.
- OBS-док не можна вбудувати в чужу сторінку, а сторінка звіту прибирає зі вставленого тексту посилання OBS і запрошення з ключами. Ім’я домашньої теки більше не потрапляє в журнал і звіт про збій.
- Журнал Host англійською.
- Застосунок більше не показує помилку про дозвіл на сповіщення.
- Сайт: меню на телефонах, пряме завантаження zip, примітка на телефонах, що Hudini для ПК, зміст довідки йде за читачем, краща шапка на планшетах, мова зберігається між сторінками, виправлення в майстрі звіту, гайди підключення (Radmin VPN, Tailscale, ZeroTier, Porthole) у вікні завантаження з посиланнями на кожен інструмент, плавні переходи між сторінками.
- Більше перекладів: в українських текстах скрізь «стрімер», назви ролей збігаються зі справжніми вкладками (Стрімер, Модератор, Додати), англійські підказки команд чату в пульті, у довідці англійською, українською та німецькою з’явився пункт про чистку ніків.
- Спокійніший вигляд пульта, вікна Host і дока: видимий фокус із клавіатури, зрозуміліші кнопки й поля, кращий контраст, більші цілі натискання.
- Модератор, у якого змінилася мережа (з Wi-Fi на мобільну, з LAN на Tailscale), знову входить приблизно за 20 секунд.

**DE**
- Das Kreuz in der Bibliothek löscht den Eintrag wieder: Ein Klick auf das Symbol brachte das Element auf den Stream. Dasselbe ist bei den Knöpfen von Szenen, Szenarien und Animationsbildern behoben.
- Gezeichnetes verschwindet nicht mehr von selbst: das Verblassen ist jetzt eine Option zum Einschalten.
- Mods können nach dem Update von 1.0 wieder beitreten: Ein Raum aus einer alten Konfiguration ohne privaten Schlüssel wird beim Start einmal ersetzt, und das Host-Fenster zeigt einen Hinweis mit Knöpfen zum Kopieren des neuen OBS-Links und des Mod-Codes. Das Overlay in OBS bleibt leer, bis der neue Link eingetragen ist. Das alte Feld „Raum aus dem Pult“ ist entfernt.
- Host-Fenster: Zuerst die Karte mit dem OBS-Link, Anfragen der Mods für Kamera, Bildschirm und Mikrofon erscheinen auch dort, ein Rollenwechsel während des Streams fragt nach, Host-Fenster und Dock öffnen sich in der Sprache der App, Fehlermeldungen bleiben länger sichtbar, die Adresstabelle passt in schmale Fenster, und es gibt einen Porthole-Port-Hinweis.
- Das Pult zeigt für jede Adresse des Codes einen Verbindungshinweis und sagt, was das jeweilige Netzwerk braucht.
- „Mods pausieren“ lässt Mods weiter Dateien lesen, damit Bilder weiter laden; Hochladen und Löschen werden mit einer klaren Meldung abgelehnt. Fehlermeldungen vom Server sind auf Englisch, Ukrainisch und Deutsch übersetzt.
- Sicherere Rechte: Wenn der Streamer „Spiele“ ausschaltet, wird eine bereits sichtbare Roulette ausgeblendet und stumm, und ein Mod kann den CS2-Tab nicht mehr erzwingen. Ein Mod kann die Verbindung eines anderen Clients mit derselben ID nicht mehr übernehmen.
- Das OBS-Dock lässt sich nicht in andere Seiten einbetten, und die Meldeseite entfernt OBS-Links und Einladungen mit Schlüsseln aus eingefügtem Text. Der Name des Benutzerordners erscheint nicht mehr im Protokoll und im Absturzbericht.
- Das Host-Protokoll ist auf Englisch.
- Die App zeigt keinen Fehler zur Benachrichtigungsberechtigung mehr.
- Die Website: ein Menü auf Handys, direkter Zip-Download, auf Handys ein Hinweis, dass Hudini für den PC ist, ein Hilfe-Inhaltsverzeichnis, das dem Leser folgt, ein besserer Kopfbereich auf Tablets, die Sprache bleibt zwischen Seiten erhalten, Korrekturen im Meldeassistenten, die Verbindungsanleitungen (Radmin VPN, Tailscale, ZeroTier, Porthole) im Download-Fenster mit Links zu jedem Tool, sanfte Seitenübergänge.
- Mehr Übersetzungen: im Ukrainischen überall „стрімер“, Rollennamen passen zu den echten Tabs (Streamer, Moderator, Hinzufügen), englische Chat-Befehlshinweise im Pult, und die Hilfe hat den fehlenden Eintrag zur Nick-Bereinigung auf Englisch, Ukrainisch und Deutsch.
- Ruhigeres Aussehen von Pult, Host-Fenster und Dock: sichtbarer Tastaturfokus, klarere Knöpfe und Felder, besserer Kontrast, größere Tippziele.
- Ein Mod, dessen Netzwerk gewechselt hat (WLAN zu Mobilfunk, LAN zu Tailscale), ist nach etwa 20 Sekunden wieder drin.

## 1.1.2

<!-- date: 2026-11-24 -->

**EN**
- More translations in the Hudini Host window: the connection hints (Tailscale, Radmin VPN, Hamachi, ZeroTier, Porthole, port forwarding), the empty online list, copy buttons, the port line, confirmations and update messages now follow the selected language.
- The panel messages about connection problems and the room keys warning are translated too.
- The updater shows a progress bar while the update downloads and the time of the last check.
- The first start offers the language with English as the default.
- “Report a problem” in the program opens the report page on the site in the current language instead of GitHub.

**RU**
- Ещё переводы в окне Hudini Host: подсказки по подключению (Tailscale, Radmin VPN, Hamachi, ZeroTier, Porthole, проброс порта), пустой список «на связи», кнопки копирования, строка про порт, подтверждения и сообщения об обновлении теперь следуют выбранному языку.
- Сообщения пульта о проблемах подключения и предупреждение про ключи комнаты тоже переведены.
- Апдейтер показывает прогресс-бар при скачивании обновления и время последней проверки.
- При первом запуске предлагается выбрать язык, по умолчанию английский.
- «Сообщить о проблеме» в программе открывает страницу сообщения на сайте на текущем языке, а не GitHub.

**UK**
- Ще переклади у вікні Hudini Host: підказки щодо підключення (Tailscale, Radmin VPN, Hamachi, ZeroTier, Porthole, прокидання порту), порожній список «на зв’язку», кнопки копіювання, рядок про порт, підтвердження та повідомлення про оновлення тепер відповідають обраній мові.
- Повідомлення пульта про проблеми підключення та попередження про ключі кімнати теж перекладені.
- Оновлення показує індикатор прогресу під час завантаження та час останньої перевірки.
- Під час першого запуску пропонується обрати мову, за замовчуванням англійська.
- «Повідомити про проблему» в програмі відкриває сторінку повідомлення на сайті поточною мовою, а не GitHub.

**DE**
- Weitere Übersetzungen im Hudini-Host-Fenster: die Verbindungshinweise (Tailscale, Radmin VPN, Hamachi, ZeroTier, Porthole, Portweiterleitung), die leere Online-Liste, Kopier-Knöpfe, die Port-Zeile, Bestätigungen und Update-Meldungen folgen jetzt der gewählten Sprache.
- Die Pult-Meldungen zu Verbindungsproblemen und die Warnung zu Raumschlüsseln sind ebenfalls übersetzt.
- Der Updater zeigt beim Herunterladen einen Fortschrittsbalken und die Zeit der letzten Prüfung.
- Beim ersten Start wird die Sprache angeboten, Englisch ist voreingestellt.
- „Problem melden“ im Programm öffnet die Meldeseite auf der Website in der aktuellen Sprache statt GitHub.

## 1.1.1

<!-- date: 2026-11-24 -->

**EN**
- Fixed missing translations in the Hudini Host window: the moderator code block, the online list, the moderators port, the address hints and the notice about the old links now follow the selected language (English, Ukrainian, German).
- The panel no longer sends cursors to a Host older than 1.1, so a 1.1 panel does not get kicked from a 1.0 Host.
- The streamer's own microphone stays audible on stream while the moderator microphone permission is off.
- A moderator's approval to show the camera, screen or microphone is forgotten when the moderator disconnects: the streamer is asked again.

**RU**
- Исправлены недостающие переводы в окне Hudini Host: блок кода для модератора, список «на связи», порт модераторов, подсказки про адреса и уведомление про старые ссылки теперь следуют выбранному языку (английский, украинский, немецкий).
- Пульт больше не шлёт курсоры на Host старше 1.1, поэтому пульт 1.1 не вылетает с Host 1.0.
- Собственный микрофон стримера слышен на стриме, даже когда разрешение на микрофон модератора выключено.
- Подтверждение камеры, экрана или микрофона модератора забывается при его отключении: стример подтверждает заново.

**UK**
- Виправлено відсутні переклади у вікні Hudini Host: блок коду для модератора, список «на зв’язку», порт модераторів, підказки про адреси та сповіщення про старі посилання тепер відповідають обраній мові (англійська, українська, німецька).
- Пульт більше не надсилає курсори на Host старіший за 1.1, тож пульт 1.1 не вилітає з Host 1.0.
- Власний мікрофон стримера чути на стрімі, навіть коли дозвіл на мікрофон модератора вимкнено.
- Підтвердження камери, екрана чи мікрофона модератора забувається, коли він відключається: стример підтверджує знову.

**DE**
- Fehlende Übersetzungen im Hudini-Host-Fenster behoben: Code-Block für den Moderator, die Online-Liste, der Moderator-Port, die Adress-Hinweise und der Hinweis zu den alten Links folgen jetzt der gewählten Sprache (Englisch, Ukrainisch, Deutsch).
- Das Pult sendet keine Cursor mehr an einen Host älter als 1.1, ein 1.1-Pult fliegt so nicht mehr von einem 1.0-Host.
- Das eigene Mikrofon des Streamers bleibt im Stream hörbar, auch wenn die Mikrofon-Erlaubnis für Moderatoren aus ist.
- Die Freigabe für Kamera, Bildschirm oder Mikrofon eines Moderators wird beim Trennen vergessen: der Streamer wird erneut gefragt.

## 1.1.0

<!-- date: 2026-11-24 -->

**EN**
- Radar for CS2: a compact card in the corner of the screen with small player dots, switches for the card background and the map picture, and redrawn maps.
- Moderators see each other's cursors on the panel canvas.
- Resize from any edge or corner, hold Alt to crop.
- One Animation block per element, with the total duration in seconds.
- A new Giveaways tab: the 3D case now lives there, next to a roulette with weighted prizes.
- Undo and redo work per element and sync between panels.
- Drawing on the canvas.
- Chat: 7TV, BTTV and FFZ emotes.
- Hudini Host: a log of events, an "About" page, per-moderator permissions and a dock for quick controls.
- CS2 add-on: players are numbered 1 to 0 like the observer keys, the fight card follows side swaps and nicknames, the auto tab and the series score.
- Camera, screen and microphone from a moderator or guest: sent directly over WebRTC, with a fallback through Hudini Host. The permissions are off by default and each request is confirmed in the dock.
- Chat roulette: `!крутить` joins or spins, and a points reward can spin it too.
- Grenades on the radar: flying and landed flashbangs, HE, smokes and molotovs, with smoke and fire zones.
- CS2 nick cleanup: Lite/Premium tags are removed from player names, and the word list is configurable.
- CS2 series: a map is counted only on game over; names typed in before a match are no longer wiped.
- One macOS download for both Apple Silicon and Intel: `HudiniHost-mac-<version>.zip`.
- If you run 1.0.0 on a Mac, download 1.1 by hand once (the old updater looks for the old Mac file names) and keep your `data/` folder. After that updates are automatic. Windows and Linux update themselves as before.

**RU**
- Радар для CS2: компактная карточка в углу экрана, мелкие значки игроков, переключатели фона и картинки карты, перерисованные карты.
- Модераторы видят курсоры друг друга на холсте пульта.
- Размер можно менять за любой край или угол, с Alt обрезка.
- Один блок «Анимация» у элемента, общая длительность в секундах.
- Новая вкладка «Розыгрыши»: 3D-кейс теперь там, рядом с рулеткой и призами с весами.
- Отмена и повтор работают по элементам и синхронизируются между пультами.
- Рисование на холсте.
- Чат: смайлы 7TV, BTTV и FFZ.
- Hudini Host: журнал событий, окно «О программе», права для модераторов и док с быстрыми кнопками.
- Для CS2: нумерация игроков 1…0 как клавиши наблюдателя, плашка файта следует за сменой сторон и никами, авто-таб и счёт серии.
- Камера, экран и микрофон от модератора или гостя: напрямую по WebRTC, запасной путь через Hudini Host. Права по умолчанию выключены, каждый запрос подтверждается в доке.
- Рулетка из чата: `!крутить` добавляет или крутит, ещё её можно крутить наградой за баллы.
- Гранаты на радаре: летящие и упавшие флешки, HE, дымы и молотовы, с зонами дыма и огня.
- Чистка ников в CS2: приписки Lite/Premium убираются из имён игроков, список слов настраивается.
- Серия CS2: карта засчитывается только по gameover; имена, вписанные до матча, больше не стираются.
- Одна загрузка для macOS, для Apple Silicon и Intel: `HudiniHost-mac-<версия>.zip`.
- Если на Mac стоит 1.0.0, скачай 1.1 вручную один раз (старый обновлятор ищет старые имена файлов для Mac), папку `data/` сохрани. Дальше обновления автоматические. Windows и Linux обновляются сами, как раньше.

**UK**
- Радар для CS2: компактна картка в куті екрана, дрібні значки гравців, перемикачі фону й картинки мапи, перемальовані мапи.
- Модератори бачать курсори одне одного на полотні пульта.
- Розмір можна змінювати за будь-який край чи кут, з Alt обрізання.
- Один блок «Анімація» в елемента, загальна тривалість у секундах.
- Нова вкладка «Розіграші»: 3D-кейс тепер там, поруч із рулеткою та призами з вагами.
- Скасування й повтор працюють по елементах і синхронізуються між пультами.
- Малювання на полотні.
- Чат: смайли 7TV, BTTV і FFZ.
- Hudini Host: журнал подій, вікно «Про програму», права для модераторів і док зі швидкими кнопками.
- Для CS2: нумерація гравців 1…0 як клавіші спостерігача, плашка файту слідує за зміною сторін і ніками, авто-таб і рахунок серії.
- Камера, екран і мікрофон від модератора чи гостя: напряму через WebRTC, запасний шлях через Hudini Host. Права за замовчуванням вимкнені, кожен запит підтверджується в доці.
- Рулетка з чату: `!крутить` додає або крутить, також її можна крутити нагородою за бали.
- Гранати на радарі: летючі й упавші флешки, HE, дими та молотови, із зонами диму й вогню.
- Чистка ніків у CS2: дописки Lite/Premium прибираються з імен гравців, список слів налаштовується.
- Серія CS2: мапа зараховується лише за gameover; імена, вписані до матчу, більше не стираються.
- Одне завантаження для macOS, для Apple Silicon та Intel: `HudiniHost-mac-<версія>.zip`.
- Якщо на Mac стоїть 1.0.0, завантаж 1.1 вручну один раз (старий оновлювач шукає старі назви файлів для Mac), теку `data/` збережи. Далі оновлення автоматичні. Windows і Linux оновлюються самі, як раніше.

**DE**
- CS2-Radar: kompakte Karte in der Bildecke, kleine Spielerpunkte, Schalter für Kartenhintergrund und Kartenbild, neu gezeichnete Karten.
- Moderatoren sehen gegenseitig ihre Cursor auf der Panel-Fläche.
- Größe an jeder Kante oder Ecke ändern, mit Alt zuschneiden.
- Ein Animationsblock pro Element, Gesamtdauer in Sekunden.
- Neuer Tab "Verlosungen": Der 3D-Koffer wohnt jetzt dort, neben einem Roulette mit gewichteten Preisen.
- Rückgängig und Wiederholen arbeiten pro Element und synchronisieren sich zwischen den Panels.
- Zeichnen auf der Fläche.
- Chat: 7TV-, BTTV- und FFZ-Emotes.
- Hudini Host: Ereignisprotokoll, "Über"-Seite, Rechte für Moderatoren und ein Dock mit Schnellschaltern.
- CS2: Spieler 1 bis 0 wie die Beobachtertasten, die Kampfkarte folgt Seitenwechseln und Nicknames, Auto-Tab und Serienstand.
- Kamera, Bildschirm und Mikrofon von Moderator oder Gast: direkt per WebRTC, Ausweichweg über Hudini Host. Die Rechte sind standardmäßig aus, jede Anfrage wird im Dock bestätigt.
- Chat-Roulette: `!крутить` tritt bei oder dreht, auch eine Punkte-Belohnung kann drehen.
- Granaten auf dem Radar: fliegende und gelandete Flashbangs, HE, Rauch und Molotows, mit Rauch- und Feuerzonen.
- CS2-Nick-Bereinigung: Zusätze wie Lite/Premium werden aus Spielernamen entfernt, die Wortliste ist einstellbar.
- CS2-Serie: Eine Map zählt nur bei Game Over; vor dem Match eingetragene Namen werden nicht mehr gelöscht.
- Ein macOS-Download für Apple Silicon und Intel: `HudiniHost-mac-<Version>.zip`.
- Wer 1.0.0 auf dem Mac nutzt, lädt 1.1 einmal von Hand herunter (der alte Updater sucht die alten Mac-Dateinamen) und behält den Ordner `data/`. Danach laufen Updates automatisch. Windows und Linux aktualisieren sich wie bisher selbst.
