# Localization Mapping

The text of the app in English and Russian. **The app reads the Russian text from this file**: the page is
built with it, and the server reads it when it starts, so a fix made here goes live with the next deploy.

- Fix a translation by editing the right-hand cell. Keep every `{placeholder}` exactly as it is
  (`{name}`, `{n}` ...): the app fills them in. A pipe inside a text is written `\|`.
- The left column is the English text used in the app. It is the row's key, so do not change it here:
  change the text in the code and the row is renamed on the next sync. A missing translation shows the English text.
- New texts appear with an empty Russian cell (the check in CI fails until it is filled in).
- Rows are grouped by part of the app. Names typed by people (characters, items, scenes) are not translated.

## General

| English | Russian |
| --- | --- |
| Loading... | Загрузка... |
| Connecting... | Подключение... |
| {character} reached the secret Gate {gate} on {counter}. | {character} достигает тайных Врат «{gate}» на счётчике «{counter}». |
| Progress: {list} | Прогресс: {list} |
| {name} is now {n}! | {name}: теперь {n}! |
| {name} is filled! | {name}: шкала заполнена! |
| Advantage (+) or Disadvantage (-) | Преимущество (+) или помеха (-) |
| Less Advantage | Меньше преимущества |
| More Advantage | Больше преимущества |
| Dice: {list} | Кубики: {list} |
| The dice stay as they were rolled. | Кубики остаются такими, как выпали. |
| Cancel | Отмена |
| Apply | Применить |
| Apply again | Применить снова |
| Change: {what} | Изменить: {what} |
| natural {n} | на кубике {n} |
| Total | Итог |
| AP cost | Стоимость ОД |
| Change: {name} attacks with {weapon} | Изменить: {name} атакует, {weapon} |
| Rolled {total} (natural {natural}) against {label} | Выпало {total} (на кубике {natural}) против: {label} |
| Enhancements: {list} | Усиления: {list} |
| Also gives every target: {list} | Также даёт каждой цели: {list} |
| a d{sides} Help Die | кубик помощи d{sides} |
| {n} Temp HP | {n} врем. ОЗ |
| Stance {name}: always band {band} | Стойка {name}: всегда полоса {band} |
| Stance {name}: rolled {total}, band {band} | Стойка «{name}»: выпало {total}, диапазон {band} |
| Effects: {list} | Эффекты: {list} |
| on the user | на пользователя |
| on the targets | на цели |
| A natural 1 misses, unless you set another total. | Натуральная 1 — промах, если вы не зададите другую сумму. |
| Attack total | Итог атаки |
| Base damage | Базовый урон |
| Damage type | Тип урона |
| True (ignores resistances) | Чистый (игнорирует сопротивления) |
| {name} stacks | Число накоплений: {name} |
| Remove {name} | Убрать: {name} |
| Add a status | Добавить состояние |
| Add status... | Добавить состояние... |
| armor {n} | броня {n} |
| no sheet | нет листа |
| Body part | Часть тела |
| Called shot | Прицельный удар |
| called -2 | прицельный -2 |
| generic, no bonus | обычная, без бонуса |
| Total {n} | Итог {n} |
| opens a wound | открывает рану |
| heals {n} | лечит на {n} |
| {n} damage | урон {n} |
| Temp HP absorbs {n}. | Врем. ОЗ поглощают {n}. |
| HP {from} to {to} | ОЗ {from} → {to} |
| None of the targets is on the map any more. | Ни одной из целей больше нет на карте. |
| Less | Меньше |
| More | Больше |
| Clear | Очистить |
| Roll | Бросок |
| Add a Help Die | Добавить кубик помощи |
| Help | Помощь |
| Opportunity Attack | Атака по возможности |
| Stored action | Отложенное действие |
| Advantage | Преимущество |
| Attack | Атака |
| Improvised Action | Импровизированное действие |
| Change | Изменить |
| Close | Закрыть |
| Delete | Удалить |
| Contests waiting: {n} | Ждут состязания: {n} |
| Contest for {name} | Состязание за {name} |
| Contest | Состязание |
| {user} uses {action} on {name}: {total}. | {user} использует {action} против {name}: {total}. |
| Defend with one of these. {user} must beat your total; a tie is yours. | Защищайтесь одним из этих бросков. {user} должен превзойти ваш итог; ничья — ваша. |
| Later | Позже |
| Something went wrong. | Что-то пошло не так. |
| This page stopped working. Reloading it usually helps; nothing you saved is lost. | Эта страница перестала работать. Обычно помогает перезагрузка; ничего сохранённого не пропадёт. |
| Reload | Перезагрузить |
| Crop the Portrait | Кадрировать портрет |
| Crop the token | Кадрировать жетон |
| Zoom | Масштаб |
| Drag the picture to move it. | Перетащите картинку, чтобы сдвинуть её. |
| Reset | Сбросить |
| Save | Сохранить |
| Events | События |
| Add a lane | Добавить колонку |
| No lanes yet. Add one to start the board. | Колонок пока нет. Добавьте первую, чтобы начать доску. |
| The GM has not made the board yet. | Мастер ещё не создал доску. |
| GM only | Только мастер |
| Move left | Сдвинуть влево |
| Move right | Сдвинуть вправо |
| Edit | Изменить |
| Add a note | Добавить заметку |
| Edit lane | Изменить колонку |
| New lane | Новая колонка |
| Name | Имя |
| Who sees it | Кто видит |
| Everyone | Для всех |
| Delete the lane and its notes | Удалить колонку и её заметки |
| Note | Заметка |
| Written by {name}. Only its author or the GM can change it. | Автор: {name}. Изменить её может только автор или мастер. |
| Edit note | Изменить заметку |
| New note | Новая заметка |
| Delete note | Удалить заметку |
| Delete this note? This cannot be undone. | Удалить эту заметку? Это нельзя отменить. |
| Use Help Dice? | Использовать кубики помощи? |
| Tap a die to add it to this roll, tap it again to put it back. A die you use is gone afterwards. | Коснитесь кубика, чтобы добавить его к этому броску, и коснитесь ещё раз, чтобы вернуть. Использованный кубик исчезает. |
| Proceed with {n} | Продолжить ({n}) |
| Proceed | Продолжить |
| The die is rolled and added to the roll of {name} ({total}). Whatever the roll decided follows, as if it had been rolled that way. | Кубик бросается и прибавляется к броску {name} ({total}). Всё, что решал этот бросок, пересчитывается, как будто он сразу так и выпал. |
| No Help Dice to give. | Нет кубиков помощи, которые можно отдать. |
| Help Dice | Кубики помощи |
| Remove this die | Убрать этот кубик |
| Remove the d{sides} Help Die | Убрать кубик помощи d{sides} |
| None | Нет |
| Add a d{sides} | Добавить d{sides} |
| Settings | Настройки |
| Who are you? | Кто вы? |
| Dismiss | Закрыть |
| Game Master | Мастер игры |
| Display Screen | Экран стола |
| Shows the current scene on the table screen | Показывает текущую сцену на экране стола |
| Player characters | Персонажи игроков |
| No characters yet. Ask the GM to create one. | Персонажей пока нет. Попросите мастера создать персонажа. |
| {target} leaves the reach of {name}. Make an Opportunity Attack? | {target} выходит из досягаемости {name}. Совершить атаку по возможности? |
| It Disengaged: the attack has Disadvantage. | Цель совершила Отход: у атаки Помеха. |
| Pass for {name} | Пропустить за {name} |
| Pass | Пропустить |
| PC | Игрок |
| NPC | НПС |
| Show | Показать |
| A wound on the {part} | Рана: {part} |
| Saves waiting: {n} | Ожидают спасброски: {n} |
| Save for {name} | Спасбросок: {name} |
| Save against a wound | Спасбросок против раны |
| Save against a status | Спасбросок против статуса |
| Fail it and the hit opens a wound; pass it and the damage stays plain damage. | Провал — удар открывает рану; успех — урон остаётся обычным уроном. |
| Hit on the Head while casting: fail it and the Manifestation is broken. | Удар в Голову во время сотворения: при провале Проявление прерывается. |
| DC | Сл |
| Modifiers | Модификаторы |
| Advantage {n} | Преимущество {n} |
| Disadvantage {n} | Помеха {n} |
| No Advantage or Disadvantage yet. | Преимущества и помехи пока нет. |
| AP to spend for Advantage (1 AP = 1 level) | ОД на преимущество (1 ОД = 1 уровень) |
| Less AP | Меньше ОД |
| More AP | Больше ОД |
| You have {n} AP. | У вас {n} ОД. |
| The Save is rolled normally. | Спасбросок без преимущества и помехи. |
| Rolled for the player: no AP is spent. | Бросок за игрока: ОД не тратятся. |
| Other Saves | Другие спасброски |
| Roll for them | Бросить за них |
| Roll Save | Бросить спасбросок |
| Character | Персонаж |
| Item | Предмет |
| Spell | Заклинание |
| Stance | Стойка |
| Effect | Эффект |
| Tarot Card | Карта Таро |
| Scene | Сцена |
| Search | Поиск |
| Search by name | Поиск по имени |
| Nothing found. | Ничего не найдено. |
| Sent to everyone. | Отправлено всем. |
| Set this for everyone, to the value you have now | Установить это всем на текущее значение |
| Apply to everyone | Применить ко всем |
| Language | Язык |
| Off | Выкл. |
| Subtle | Сдержанно |
| Theatrical | Театрально |
| Animations | Анимации |
| Off keeps only what tells you something (damage and healing numbers, statuses, Miss and Critical, Saves, whose turn it is), without movement. Theatrical adds sparkles, ink and a slower, grander attack. | «Выкл.» оставляет только то, что что-то сообщает (числа урона и лечения, состояния, Промах и Критический удар, Спасброски, чей ход), без движения. «Театрально» добавляет искры, чернила и более медленную и торжественную атаку. |
| Deadzone of the Area tool | Мёртвая зона инструмента «Область» |
| While dragging a new area, the striped Deadzone starts this many times the size of the area away from where you pressed. Letting go inside it cancels the area. | При создании области полосатая мёртвая зона начинается на столько размеров области от места нажатия. Отпустите кнопку внутри неё, чтобы отменить создание. |
| Status icon size in Battle | Размер значков статусов в бою |
| The size of the status icons on tokens, as a share of one grid square. A token shows as many icons as fit inside its square, the first applied. | Размер значков статусов на фишках в долях одной клетки сетки. Фишка показывает столько значков, сколько помещается в её квадрате, начиная с первых наложенных. |
| Accent colour | Цвет акцента |
| The colour of buttons and highlights on this device. | Цвет кнопок и выделений на этом устройстве. |
| Other | Другой |
| Your colour | Ваш цвет |
| Your name in the chat and your target markers on the map, the same for everyone. | Ваше имя в чате и ваши метки целей на карте — одинаковые для всех. |
| These settings are saved on this device only. | Эти настройки сохраняются только на этом устройстве. |
| Back | Назад |
| Characters | Персонажи |
| Arcane | Аркана |
| Sheet | Лист |
| GM | МИ |
| Sections | Разделы |
| Reconnecting... | Переподключение... |
| Switch | Сменить |
| Item offered | Предложен предмет |
| {from} wants to give you {item}. | {from} хочет отдать вам предмет: {item}. |
| Decline | Отказаться |
| Accept | Принять |
| Loading sheet... | Загрузка листа... |
| Duration | Длительность |
| Difficulty Class | Класс сложности |
| 8 + Experience Modifier + Prime | 8 + модификатор опыта + основная характеристика |
| Automatic | Автоматически |
| Manual | Вручную |
| {save}, DC | {save}, Сл |
| {name}: Tarot Card | {name}: карта Таро |
| This character has an unknown Tarot Card | У этого персонажа неизвестная карта Таро |
| This character has no Tarot Card selected. | У этого персонажа не выбрана карта Таро. |
| {n} AP | {n} ОД |
| {n} {kind} damage to you | {n} урона ({kind}) вам |
| {n} uses of {item} | {n} исп. предмета {item} |
| Attack roll -{n} | Бросок атаки -{n} |
| Damage -{n} | Урон -{n} |
| Range -{n} | Дальность -{n} |
| Effects on you: {n} | Эффекты на вас: {n} |
| {n} Blood Oxidization | {n} Окисления крови |
| More about it | Подробнее |
| (missing Effect) | (эффект удалён) |
| Unarmed Attack | Атака без оружия |
| Choose an Action. | Выберите Действие. |
| Not enough AP: this costs {cost} and you have {have}. | Не хватает ОД: это стоит {cost}, а у вас {have}. |
| Action Builder | Конструктор действий |
| Actions | Действия |
| Weapons | Оружие |
| Not held | Не в руке |
| Spells | Заклинания |
| Stances | Стойки |
| Used on its own | Используется отдельно |
| The Stance roll picks a band. | Бросок Стойки выбирает диапазон. |
| Manifestations | Проявления |
| {n} Turn(s) to cast | Ходов на сотворение: {n} |
| Enhancements | Усиления |
| Enhancements, a Stance and the targets are chosen when the Manifestation is released. | Усиления, Стойка и цели выбираются, когда Проявление высвобождается. |
| An action Stance is used on its own: it takes no Enhancements. | Стойка-действие используется отдельно: Усиления к ней не добавляются. |
| Fewer | Меньше |
| One Stance per attack | Одна Стойка на атаку |
| Targets | Цели |
| all AP | все ОД |
| Damage | Урон |
| True | Чистый |
| Fewer levels | Меньше уровней |
| More levels | Больше уровней |
| Modifier | Модификатор |
| Custom modifier | Свой модификатор |
| Saved as a preset | Сохранено как пресет |
| Save as a preset | Сохранить как пресет |
| Store | Отложить |
| Use | Использовать |
| Release it | Высвободить |
| Cast it | Сотворить |
| General | Общее |
| Locking mode | Режим блокировки |
| Locking mode: tap an open tab again to lock it, and tap a part to lock it. Players see a blur where something is locked; you see everything. | Режим блокировки: коснитесь открытой вкладки ещё раз, чтобы заблокировать её, и коснитесь части, чтобы заблокировать её. Игроки видят размытие на месте заблокированного; вы видите всё. |
| Open a character's Arcane tab to work with its Magic. Here you can lock its parts for the players. | Откройте вкладку Аркана персонажа, чтобы работать с его Магией. Здесь можно заблокировать её части для игроков. |
| Spell Stones | Камни заклинаний |
| Spell Combinations | Комбинации заклинаний |
| Stone Balancing | Балансировка камней |
| Spell Fine Tuning | Тонкая настройка заклинания |
| Spell details on chat cards | Подробности заклинаний в карточках чата |
| Fine Tuning values and Imbalance | Значения Тонкой настройки и Дисбаланс |
| Stance details on chat cards | Подробности Стоек в карточках чата |
| Open a character's Arcane tab to work with its Tarot Cards and Manifestations. Here you can lock them for the players. | Откройте вкладку Аркана персонажа, чтобы работать с его картами Таро и Проявлениями. Здесь можно заблокировать их для игроков. |
| Tarot Cards | Карты Таро |
| Manifestation details on chat cards | Подробности Проявлений в карточках чата |
| Hide from the players (in locking mode): what made a roll is blurred on the chat cards; only the roll, what it rolled against and hit or miss stay. Their sheets stay as they are. | Скрыть от игроков (в режиме замков): то, что дало бросок, размыто в карточках чата; остаются только бросок, против чего он сделан, и попадание или промах. Их листы не меняются. |
| Default | Стандартное |
| This character | Этот персонаж |
| Chosen | Выбрано |
| Choose | Выбрать |
| Basic Actions | Базовые действия |
| Choose one weapon. Weapons are items with the Weapon switch on (see the Inventory on the sheet). A weapon is used only while held: hold it from the Inventory first. | Выберите одно оружие. Оружие — это предметы с включённым переключателем «Оружие» (см. инвентарь на листе). Оружие используется, только когда его держат: сначала возьмите его в руку в инвентаре. |
| New Enhancement | Новое усиление |
| Delete Enhancement | Удалить усиление |
| Delete {name}? This cannot be undone. | Удалить: {name}? Это нельзя отменить. |
| Stance: {name} | Стойка: {name} |
| Next attack: {list} | Следующая атака: {list} |
| Nothing chosen | Ничего не выбрано |
| Options | Настройки |
| Done | Готово |
| Attack options | Параметры атаки |
| Extra Advantage levels | Дополнительные уровни преимущества |
| Edit Unarmed Attack | Изменить атаку без оружия |
| Enhancements for everyone | Усиления для всех |
| These are available to every PC and NPC, on top of Power Attack and Precise Attack. To make one for a single character, open its own Arcane tab. | Они доступны каждому ПИ и НИП, помимо Мощной и Точной атаки. Чтобы создать усиление для одного персонажа, откройте его вкладку Аркана. |
| None yet | Пока нет |
| Attack Presets | Пресеты атак |
| No presets yet. | Пресетов пока нет. |
| No presets yet. Set up an attack in the Arcane tab and tap the star beside Options and Done to save it. | Пресетов пока нет. Составьте атаку во вкладке «Аркана» и нажмите звезду рядом с «Настройки» и «Готово», чтобы сохранить её. |
| Missing: {list} | Не найдено: {list} |
| Weapon | Оружие |
| {base} {kind}, {ap} AP | {base} {kind}, {ap} ОД |
| Load into the footer | Загрузить в нижнюю панель |
| Edit Preset | Изменить пресет |
| Delete Preset | Удалить пресет |
| Manifestation ready | Проявление готово |
| Casting a Manifestation | Сотворение Проявления |
| Release it before this turn ends, or it is lost. | Высвободите его до конца этого хода, иначе оно пропадёт. |
| Turn {n} of {turns}. No actions and no Reactions until it is ready. | Ход {n} из {turns}. Никаких действий и Реакций, пока оно не готово. |
| Cast with {n} AP less: Disadvantage {n} on its roll. | Не хватило ОД: {n}. Помеха {n} на его бросок. |
| Stop casting | Прервать сотворение |
| Ether Dispersion: {n}% in the orb | Рассеивание эфира: в сфере {n}% |
| Ether Dispersion | Рассеивание эфира |
| {n}% in the orb | {n}% в сфере |
| You have not learned what this means for now | Вы пока не постигли, что это значит |
| Hidden | Скрыт |
| Shown | Виден |
| Locked | Заблокировано |
| Open | Открыто |
| Stones | Камни |
| Editor | Редактор |
| Spell Drafts | Черновики заклинаний |
| Created Spells | Созданные заклинания |
| Learned Spells | Выученные заклинания |
| Magic | Магия |
| How many of each Spell Stone this character has. Crafting a spell spends them; drafting does not. | Сколько камней каждого вида у этого персонажа. Создание заклинания тратит их, черновик — нет. |
| {name} stones | Камни: {name} |
| A Circle can have at most {n} stones. | В одном Круге может быть не больше {n} камней. |
| Saved to Spell Drafts. | Сохранено в черновики заклинаний. |
| Saved to Spell Drafts, marked Illegal. | Сохранено в черновики с пометкой «Недопустимо». |
| Locked for the players | Закрыто для игроков |
| New spell | Новое заклинание |
| Description | Описание |
| Circles | Круги |
| Circle {n} | Круг {n} |
| Add Circle | Добавить Круг |
| Remove last Circle | Убрать последний Круг |
| Stones you add go to Circle {n}. The Release of a Circle is the special Base of the Circle below it (it has a faded glow). | Камни, которые вы добавляете, попадают в Круг {n}. Форма Круга — особый Сбор для Круга под ним (она слегка светится). |
| Add {name} | Добавить: {name} |
| Hold a stone to pour Ether into it. The arrows change it by 1%. | Удерживайте камень, чтобы влить в него эфир. Стрелки меняют его на 1%. |
| Tap a stone on the right to add it. Tap a stone in the table, then another one, to draw an arrow between them (again to remove it). Tap a stone twice to write a note. | Коснитесь камня справа, чтобы добавить его. Коснитесь камня в таблице, затем другого — между ними появится стрелка (ещё раз — уберёт её). Дважды коснитесь камня, чтобы написать заметку. |
| {name} selected | Выбран: {name} |
| Remove stone | Убрать камень |
| Legal scheme | Схема допустима |
| Illegal | Недопустимо |
| Optional: a spell can be crafted without Ether. | Необязательно: заклинание можно создать и без эфира. |
| Circle {n}: {left}% of its Ether is still in the orb. | Круг {n}: в сфере ещё {left}% эфира. |
| {left}% of the Ether is still in the orb. | В сфере ещё {left}% эфира. |
| All Ether is placed. | Весь эфир распределён. |
| Stone Balancing is locked for the players. | Балансировка камней закрыта для игроков. |
| One row of runes for each Circle. Tap a row to type its runes, drag it onto another one to swap their runes. The next rune goes to the blinking line. | Один ряд рун на каждый Круг. Нажмите на ряд, чтобы набирать его руны; перетащите его на другой, чтобы поменять их руны местами. Следующая руна встанет на место мигающей черты. |
| Type the runes of the spell, left to right. The next rune goes to the blinking line: tap between two runes to move it. | Набирайте руны заклинания слева направо. Следующая руна встанет на место мигающей черты: нажмите между двумя рунами, чтобы передвинуть её. |
| Typing the runes of Circle {n} | Набираются руны Круга {n} |
| Optional: a spell can be crafted without runes. | Необязательно: заклинание можно создать и без рун. |
| Save changes | Сохранить изменения |
| Save to Spell Drafts | Сохранить в черновики |
| An illegal scheme is still saved as a draft, marked Illegal, but it cannot be crafted. | Недопустимая схема всё равно сохраняется как черновик с пометкой «Недопустимо», но создать по ней заклинание нельзя. |
| Remove Circle {n} | Убрать Круг {n} |
| Remove | Убрать |
| Remove Circle {n}? Its stones and its row of runes are deleted (until you save, nothing changes in the saved draft). | Убрать Круг {n}? Его камни и ряд рун будут удалены (пока вы не сохраните, сохранённый черновик не меняется). |
| Note on {name} | Заметка о камне: {name} |
| Crafted {name}. | Создано: {name}. |
| Search names and descriptions | Поиск по названиям и описаниям |
| Stones used | Использованные камни |
| No draft matches. | Подходящих черновиков нет. |
| No drafts yet. | Черновиков пока нет. |
| Show the spell large | Показать заклинание крупно |
| Craft | Создать |
| Delete draft | Удалить черновик |
| Craft {name} | Создать: {name} |
| This scheme is illegal, so it cannot be crafted. | Эта схема недопустима, поэтому заклинание создать нельзя. |
| {name}: needs {need}, you have {have} | {name}: нужно {need}, у вас {have} |
| Notes | Заметки |
| Crafting spends these stones of all {n} Circles at once and makes a Magic roll for each Circle, in order, in the chat (only for the GM to see how skilled you are). | Создание тратит эти камни всех {n} Кругов сразу и делает бросок Магии для каждого Круга по порядку в чате (только чтобы ГМ видел, насколько вы искусны). |
| Crafting spends these stones and makes a Magic roll in the chat (only for the GM to see how skilled you are). | Создание тратит эти камни и делает бросок Магии в чате (только чтобы ГМ увидел ваше мастерство). |
| Spell tattoos cover {n}% of the body (at most 100%). | Татуировки заклинаний покрывают {n}% тела (не больше 100%). |
| No Learned Spells. The maker of a spell can learn it at full uses, from Created Spells. | Выученных заклинаний нет. Создатель заклинания может выучить его при полных зарядах, в «Созданных заклинаниях». |
| No spells yet. Craft one from a draft. | Заклинаний пока нет. Создайте одно из черновика. |
| Coverage {n}% | Покрытие {n}% |
| At will; Blood Oxidization +{n} per cast | По желанию; окисление крови +{n} за применение |
| Destroyed | Уничтожено |
| Uses {cur}/{max} | Использования {cur}/{max} |
| Stabilization {n} | Стабилизация {n} |
| Imbalance {n} | Дисбаланс {n} |
| Made by {name} | Создатель: {name} |
| Unknown author | Неизвестный создатель |
| hidden from players | скрыто от игроков |
| Enhancement | Усиление |
| Chosen as weapon | Выбрано как оружие |
| Use as weapon | Использовать как оружие |
| Add to attack | Добавить к атаке |
| A spell can only be learned at full uses. | Заклинание можно выучить только при полных зарядах. |
| Learn | Выучить |
| Grant a spell | Выдать заклинание |
| Learn {name} | Выучить {name} |
| The spell is used up and tattooed on you: from now on it is cast at will, and every cast adds {n} Blood Oxidization. The tattoo covers about {c}% of the body (give or take 1 to 5%); all tattoos together may cover at most 100%. | Заклинание расходуется и набивается на вас татуировкой: теперь оно применяется по желанию, и каждое применение добавляет {n} окисления крови. Татуировка покрывает около {c}% тела (плюс-минус 1–5%); все татуировки вместе могут покрывать не больше 100%. |
| Delete spell | Удалить заклинание |
| Edit spell | Изменить заклинание |
| Grant | Выдать |
| Icon | Значок |
| Set by the GM | Задаёт ГМ |
| Hide who made it from the players | Скрыть создателя от игроков |
| Uses left | Осталось использований |
| Max uses | Макс. использований |
| Stabilization | Стабилизация |
| Manifest | Проявление |
| No Tarot Cards yet. | Карт Таро пока нет. |
| Hide this card from the other players | Скрыть эту карту от остальных игроков |
| Hide | Скрыть |
| Transfer | Передать |
| Add Tarot Card | Добавить карту Таро |
| Delete Tarot Card | Удалить карту Таро |
| Edit Tarot Card | Изменить карту Таро |
| Add | Добавить |
| Hide this card from the other players (they only see that the character has an unknown card) | Скрыть эту карту от остальных игроков (они увидят только, что у персонажа неизвестная карта) |
| Transfer {name} | Передать: {name} |
| Nobody to send it to. | Некому отправить. |
| Send to | Отправить кому |
| No Manifestations yet. | Проявлений пока нет. |
| Add Manifestation | Добавить Проявление |
| Delete Manifestation | Удалить Проявление |
| Edit Manifestation | Изменить Проявление |
| Turns to cast | Ходы на сотворение |
| Each Turn takes all AP. It is ready at the start of the turn after the last one. | Каждый Ход забирает все ОД. Оно готово в начале хода, следующего за последним. |
| Melee or ranged? | Ближний или дальний бой? |
| A target is Prone, Paralyzed or Unconscious, and this attack has no Range. Is it a melee or a ranged attack? | Цель сбита с ног, парализована или без сознания, а у этой атаки нет дальности. Это атака ближнего или дальнего боя? |
| Melee | Ближний бой |
| Advantage against Prone | Преимущество против сбитых с ног |
| Ranged | Дальний бой |
| Disadvantage against Prone | Помеха против сбитых с ног |
| On the user | На пользователя |
| On the targets | На цели |
| A fixed amount | Фиксированное количество |
| Weapon attack (Prime + Experience) | Атака оружием (Главная + Опыт) |
| An Attribute | Характеристика |
| A Skill | Навык |
| A Combat Mastery | Боевое мастерство |
| Amount | Количество |
| Which one | Какой именно |
| Automatic DC | Автоматическая Сл |
| On a fail | При провале |
| On a pass | При успехе |
| Per 5 over | За каждые 5 сверху |
| Add Heal | Добавить лечение |
| Add Temp HP | Добавить врем. ОЗ |
| user | пользователь |
| targets | цели |
| {what} {n} ({who}) | {what} {n} ({who}) |
| {what} {fail}/{pass} +{per5} per 5 (DC {dc}, {who}) | {what} {fail}/{pass} +{per5} за 5 (Сл {dc}, {who}) |
| Add the next rune here ({n}) | Вставить следующую руну сюда ({n}) |
| Here: {n} | Здесь: {n} |
| No runes yet. Open a category and tap a rune to add it. | Рун пока нет. Откройте категорию и нажмите на руну, чтобы добавить её. |
| Move the line left | Сдвинуть черту влево |
| Move the line right | Сдвинуть черту вправо |
| Backspace | Стереть |
| Remove selected | Убрать выбранную |
| Clear the runes | Очистить руны |
| Remove every rune from the chain? | Убрать все руны из цепочки? |
| Circle {n}: drag onto another Circle to swap their runes | Круг {n}: перетащите на другой Круг, чтобы поменять их руны местами |
| Drag onto another Circle to swap their runes | Перетащите на другой Круг, чтобы поменять их руны местами |
| No runes yet. | Рун пока нет. |
| Balance | Баланс |
| Imbalance | Дисбаланс |
| Circle {n} cannot be crafted: {reason} | Круг {n} нельзя создать: {reason} |
| Cannot be crafted: {reason} | Нельзя создать: {reason} |
| Spell Imbalance: {n} | Дисбаланс заклинания: {n} |
| (no penalty) | (без штрафа) |
| Created Spell: its Stabilization roll is {n} harder. | Созданное заклинание: бросок Стабилизации сложнее на {n}. |
| Learned Spell: +{n} Blood Oxidization per cast. | Выученное заклинание: +{n} Окисления крови за каждое применение. |
| Every cast lashes back: {n} {kind} damage to a random hand, as a Heavy Hit. | Каждое применение бьёт отдачей: {n} урона ({kind}) по случайной руке, как Сильное попадание. |
| Bases | Сборы |
| Modifiers and Links | Модификаторы и связи |
| Release | Форма |
| Spell scheme | Схема заклинания |
| Pour Ether into {name}: {n}% | Влить эфир в камень {name}: {n}% |
| More Ether in {name} | Больше эфира в камне {name} |
| Less Ether in {name} | Меньше эфира в камне {name} |
| Cancelled. | Отменено. |
| Give | Передать |
| Goes to the selected target. | Достанется выбранной цели. |
| Goes to the {n} selected targets. | Достаётся всем выбранным целям: {n}. |
| Select a target first. | Сначала выберите цель. |
| Nobody is selected: it is for the acting character. | Никто не выбран: действие для самого персонажа. |
| Damage value | Значение урона |
| Help Die | Кубик помощи |
| Status | Статус |
| Stacks | Накопления |
| Heal | Лечение |
| Temp HP | Врем. ОЗ |
| No Effects exist yet. Make some in the Effects section of the General tab. | Эффектов пока нет. Создайте их в разделе «Эффекты» вкладки «Общее». |
| Against | Против |
| Defence it is rolled against | Защита, против которой бросок |
| vs Physical Defence | против физической защиты |
| vs Mental Defence | против ментальной защиты |
| Store it for later (AP paid now) | Отложить на потом (ОД тратятся сейчас) |
| When an enemy comes through the door | Когда враг войдёт в дверь |
| When? (the trigger) | Когда? (условие) |
| Not enough AP: this attack costs {cost} and you have {have}. | Не хватает ОД: атака стоит {cost}, а у вас {have}. |
| Variations: {n} | Вариаций: {n} |
| Own sign | Собственный знак |
| Tap again to open | Нажмите ещё раз, чтобы открыть |
| Choose a sign to see its Stances. | Выберите знак, чтобы увидеть его Стойки. |
| Edit vibe | Изменить описание знака |
| You have not seen this Stance yet. | Вы ещё не видели эту Стойку. |
| Stance tree | Дерево Стоек |
| Iarch: always the last band, no roll | Иарх: всегда последняя полоса, без броска |
| Learned | Изучена |
| Not the Zodiac of this Iarch | Не зодиак этого Иарха |
| Known, not learned | Известна, не изучена |
| Known by characters | Известна персонажам |
| Hidden from players | Скрыта от игроков |
| Cost: {list} | Цена: {list} |
| An action on its own: roll, then the band reached applies. | Самостоятельное действие: бросок, затем срабатывает достигнутая полоса. |
| Used with an attack: the band reached joins the attack. | Используется с атакой: достигнутая полоса добавляется к атаке. |
| Chosen for the attack | Выбрана для атаки |
| Use in attack | Использовать в атаке |
| Use ({cost}) | Использовать ({cost}) |
| Add variation | Добавить вариацию |
| Delete Stance | Удалить Стойку |
| Delete {name} and every variation hanging from it? This cannot be undone. | Удалить «{name}» и все вариации, зависящие от неё? Это нельзя отменить. |
| Stance roll | Бросок Стойки |
| No effect | Без эффекта |
| Vibe of {name} | Описание знака: {name} |
| Vibe | Описание |
| Empty brings back the default text. | Пустое поле возвращает стандартный текст. |
| Basics | Основное |
| Known by | Известна |
| Cost | Цена |
| Bands | Полосы |
| Edit Stance | Изменить Стойку |
| New variation of {name} | Новая вариация: {name} |
| Stance editor | Редактор Стойки |
| How it is used | Как используется |
| With an attack | С атакой |
| An action on its own | Отдельное действие |
| Used from the Stances tab: its Cost is paid, the Stance roll picks a band, and the band puts its statuses and Effects on the user or the targets. | Используется со вкладки Стоек: оплачивается Цена, бросок Стойки выбирает полосу, и полоса накладывает свои состояния и Эффекты на пользователя или на цели. |
| Chosen for an attack: its Cost is paid with the attack, and the band the Stance roll reaches joins the attack. | Выбирается для атаки: Цена оплачивается вместе с атакой, а полоса, достигнутая броском Стойки, добавляется к атаке. |
| Colour of the circle | Цвет круга |
| Character-Known (characters have seen it and can read it) | Известна персонажам (они видели её и могут читать) |
| Learned by (can use it) | Выучили (могут использовать) |
| {n} chosen | Выбрано: {n} |
| Nobody found. | Никого не найдено. |
| Hidden from every character until it is Character-Known. | Скрыта от всех персонажей, пока не станет Известной персонажам. |
| Paid when the Stance is used. | Оплачивается при использовании Стойки. |
| This Stance's Cost is paid with the attack, like an Enhancement's (not for the whole Zodiac). | Цена этой стойки оплачивается вместе с атакой, как цена усиления (задаётся для каждой стойки, а не для всего знака зодиака). |
| What each Stance roll does | Что делает каждый бросок Стойки |
| A natural 20 on it is just a 20: only the total picks the band. | Натуральная 20 на нём - просто 20: полосу определяет только сумма. |
| Same as the band above (-) | Как в диапазоне выше (-) |
| Copy from | Скопировать из |
| The effect of the band above continues here. | Здесь продолжается эффект полосы выше. |
| For the next attack this turn | Для следующей атаки в этот ход |
| On the attack | На атаку |
| Roll bonus | Бонус к броску |
| Range | Дальность |
| Dice Roll Bonuses | Бонусы кубиков |
| The attack counts as a 20 and rolls no d20. The Stance roll itself is always rolled. | Атака считается за 20, d20 не бросается. Бросок самой Стойки делается всегда. |
| Statuses on the targets | Состояния на целях |
| Adds these statuses to targets that are hit | Накладывает эти статусы на поражённые цели |
| Statuses on the user | Состояния на пользователе |
| Heal and Temp HP | Лечение и врем. ОЗ |
| Heal and Temp HP (whether or not it hits) | Лечение и врем. ОЗ (попадёт или нет) |
| Effects from the library | Эффекты из библиотеки |
| Effects from the library (whether or not it hits) | Эффекты из библиотеки (попала атака или нет) |
| Unique Effects | Уникальные эффекты |
| Effects made here (put on whether or not it hits) | Эффекты, созданные здесь (накладываются, попала атака или нет) |
| Effects made here | Эффекты, созданные здесь |
| New Effect | Новый эффект |
| Store {name} | Отложить: {name} |
| Its AP is paid now. Release it later, before your next turn starts; unused, it is lost. | ОД тратятся сейчас. Выпустите действие позже, до начала вашего следующего хода; неиспользованное пропадает. |
| When: {trigger} | Когда: {trigger} |
| {n} AP already paid. Release it at whoever is targeted now. | {n} ОД уже потрачено. Выпустите его по тем, кто сейчас выбран целью. |
| Release now | Выпустить сейчас |
| Casting a Manifestation: nothing else can be done until it is ready. | Идёт сотворение Проявления: пока оно не готово, больше ничего делать нельзя. |
| Attacks need a Battle map. | Для атаки нужна карта боя. |
| Select a target first (Targets, above Done). | Сначала выберите цель («Цели», над «Готово»). |
| The custom modifier must be a whole number from -99 to 99. | Свой модификатор должен быть целым числом от -99 до 99. |
| Automatic Critical Hit | Автоматическое критическое попадание |
| Remove die | Убрать кость |
| Add or subtract | Прибавить или вычесть |
| Die size | Размер кости |
| Add die | Добавить кость |
| Effect name | Название эффекта |
| What it does (shown in the chat) | Что он делает (показывается в чате) |
| Remove effect | Убрать эффект |
| Add Unique Effect | Добавить уникальный эффект |
| No d20 is rolled: the attack counts as a 20. Advantage and Disadvantage do nothing; bonuses still add. | d20 не бросается: атака считается за 20. Преимущество и Помеха ничего не дают, бонусы прибавляются. |
| Attacks | Атакует |
| Range in Spaces (empty for no range check) | Дальность в клетках (пусто — без проверки дальности) |
| Effects it puts on (whether or not it hits) | Накладываемые эффекты (независимо от попадания) |
| AP | ОД |
| You take damage | Вы получаете урон |
| Damage taken | Получаемый урон |
| You gain these statuses | Вы получаете эти статусы |
| Effects put on you | Эффекты на вас |
| On this attack | На эту атаку |
| Attack roll penalty | Штраф к броску атаки |
| Disadvantage levels | Уровни помехи |
| Less damage | Меньше урона |
| Less range (Spaces) | Меньше дальности (клетки) |
| Each is a positive number taken off: 2 in Attack roll penalty is -2 to the roll. | Каждое значение — положительное число, которое вычитается: 2 в штрафе к броску атаки — это -2 к броску. |
| It spends uses of an item | Тратит использования предмета |
| Uses spent | Потрачено использований |
| Repeatable (can be used several times in one attack) | Повторяемое (можно использовать несколько раз за атаку) |
| Damage is added to the weapon's damage of its own type. Advantage counts levels (negative is Disadvantage). | Урон добавляется к урону оружия его собственного типа. Преимущество считается в уровнях (отрицательное — помеха). |
| Edit Enhancement | Изменить усиление |
| {base} {kind}, {defence} | {base} ({kind}), {defence} |
| Range {n} | Дальность {n} |
| Damage {n} | Урон {n} |
| Effect: {list} | Эффект: {list} |
| Roll {n} | Бросок {n} |
| {effect} ({to}) | {effect} ({to}) |
| Out of range | Вне дальности |
| Some targets are farther than the weapon's range of {range} Spaces: {list}. The range is only a suggestion. Attack anyway? | Некоторые цели дальше дальности оружия ({range} кл.): {list}. Дальность — лишь подсказка. Всё равно атаковать? |
| {name} ({n} Spaces) | {name} ({n} кл.) |
| No | Нет |
| Attack anyway | Всё равно атаковать |
| Body | Тело |
| {n} healing to place | {n} лечения распределить |
| Physical armor {n} | Физическая броня {n} |
| Mental armor {n} | Ментальная броня {n} |
| Worn | Надето |
| Held | В руке |
| No slot | Без слота |
| Nothing equipped. Equip items from the Inventory; tap a part to see it. | Ничего не надето. Надевайте предметы из инвентаря; нажмите на часть тела, чтобы её осмотреть. |
| Equipped | Надето |
| Where do you strike {name}? | Куда вы бьёте {name}? |
| Pick a part for a called shot (-2 to hit), or make a generic attack: no bonus, it lands on a random part. Armor on a part makes it harder to hit. | Выберите часть тела для прицельного удара (-2 к попаданию) или проведите обычную атаку: без бонуса, она приходится в случайную часть тела. Броня на части тела затрудняет попадание. |
| Armored | Защищено бронёй |
| No armor | Без брони |
| P {p} / M {m} | Ф {p} / М {m} |
| Tap a part | Нажмите на часть тела |
| Generic attack | Обычная атака |
| Strike the {part} | Ударить: {part} |
| Strike | Ударить |
| Equips to | Надевается на |
| Cannot be equipped | Нельзя надеть |
| A weapon is always held: choose one hand or both. | Оружие всегда держат в руках: выберите одну руку или обе. |
| Hands | Руки |
| One hand | Одна рука |
| Both hands | Обе руки |
| No slot: equipped without taking a slot (rings, gloves, an undershirt). Its parts are what its armor covers. | Без слота: надевается, не занимая слот (кольца, перчатки, нательная рубаха). Отмеченные части — то, что закрывает его броня. |
| Armor | Броня |
| Physical Armor Score | Физическая броня |
| Mental Armor Score | Ментальная броня |
| Added to the Defence of that kind when a part it is equipped to is attacked (from {min}; -2 makes it easier to hit). | Прибавляется к защите того же вида, когда атакуют часть тела, на которую это надето (от {min}; -2 облегчает попадание). |
| Effects while equipped | Эффекты, пока надето |
| Healing to place on {name} | Лечение для распределения: {name} |
| HP {hp} / {max} | ОЗ {hp} / {max} |
| +{n} held by wounds | +{n} удержано ранами |
| All placed: {hp} / {max} | Когда всё распределено: {hp} / {max} |
| This point: {hp} / {max} | Этот пункт: {hp} / {max} |
| All healing is placed. | Всё лечение распределено. |
| Tap a wound or a part to see where it goes, tap it again to place 1 point there. | Нажмите на рану или часть тела, чтобы увидеть, куда пойдёт лечение, и нажмите ещё раз, чтобы поставить туда 1 пункт. |
| Hover a wound or a part to see where it goes, click to place 1 point there. | Наведите на рану или часть тела, чтобы увидеть, куда пойдёт лечение, и щёлкните, чтобы поставить туда 1 пункт. |
| Nothing left to heal. | Лечить больше нечего. |
| Plain damage | Обычный урон |
| Healed {done} / {need} | Вылечено {done} / {need} |
| Max HP -{n} | Макс. ОЗ -{n} |
| Undo last point | Отменить последний пункт |
| Place all | Распределить всё |
| Mental Defence | Ментальная защита |
| Physical Defence | Физическая защита |
| Uses {n} / {max} | Использования {n} / {max} |
| Armor: P {p} / M {m} | Броня: Ф {p} / М {m} |
| Wounds | Раны |
| A Heavy Hit or better opens a wound on the part it hits: 1-5 come from the part, 6-10 from the damage type (True damage uses Bludgeoning). A wound lasts until its damage is healed. | Сильное попадание или лучше открывает рану на поражённой части тела: 1-5 зависят от части тела, 6-10 от типа урона (чистый урон считается дробящим). Рана держится, пока её урон не вылечен. |
| Wound list | Список ран |
| {part} (1-5) | {part} (1-5) |
| {type} (6-10) | {type} (6-10) |
| Edited | Изменено |
| Reset to default | Вернуть по умолчанию |
| Edit wound | Изменить рану |
| What it does (shown to the table) | Что она делает (видно всем) |
| Attacks with what this hand holds | Атаки тем, что держит эта рука |
| Bonus | Бонус |
| Advantage levels | Уровни преимущества |
| Drops what it holds; the hand holds nothing until healed | Роняет то, что держит; рука ничего не держит до излечения |
| Cannot help hold a two-handed item | Не может помогать держать двуручный предмет |
| Needs twice its damage healed to close | Чтобы закрыться, нужно вылечить вдвое больше её урона |
| Statuses it starts with (no Save) | Состояния, с которых она начинается (без спасброска) |
| Penalties while it is open | Штрафы, пока она открыта |
| Part to add | Какую часть добавить |
| Add part | Добавить часть |
| No damage | Нет урона |
| healed {n} of {need} | вылечено {n} из {need} |
| Effects | Эффекты |
| No Effects running. | Действующих эффектов нет. |
| Wound | Рана |
| {n} rounds left | осталось раундов: {n} |
| Edit Basic Action | Изменить базовое действие |
| New Basic Action | Новое базовое действие |
| No roll | Без броска |
| No d20 is rolled: the roll counts as a 20. Advantage and Disadvantage do nothing; bonuses still add. | d20 не бросается: бросок считается за 20. Преимущество и Помеха ничего не дают, бонусы прибавляются. |
| The roll is judged | Как оценивается бросок |
| By the GM | Мастером |
| In a contest: each target defends | В состязании: каждая цель защищается |
| Against a DC | Против Сл |
| The targets defend with | Цели защищаются броском |
| The Effects and statuses below then land only on a success, with no Save. | Тогда Эффекты и статусы ниже накладываются только при успехе, без спасброска. |
| Effects it puts on | Накладываемые эффекты |
| Statuses it puts on the user | Состояния, накладываемые на пользователя |
| Statuses it puts on the selected targets | Состояния, накладываемые на выбранные цели |
| Gives a Help Die to the selected targets | Даёт выбранным целям кубик помощи |
| Help Die d{n} | Кубик помощи d{n} |
| {action}: how? | {action}: как? |
| The Basic Actions every character has (from DC20). Edit them, delete them or add your own. | Базовые действия, доступные каждому персонажу (из DC20). Меняйте их, удаляйте или добавляйте свои. |
| Delete Basic Action | Удалить базовое действие |
| Remove part | Убрать часть |
| Which rolls | Какие броски |
| These rolls count as a 20 and roll no d20 (never the roll of a Stance). | Эти броски считаются за 20, d20 не бросается (кроме броска Стойки). |
| Changes the attack rolls made AGAINST the one who has the Effect. | Меняет броски атаки, сделанные ПРОТИВ того, у кого есть эффект. |
| Kind | Вид |
| Flat (X) | Постоянное (X) |
| Half | Половина |
| Double | Двойной |
| Immunity | Иммунитет |
| Immune to it | Иммунитет к нему |
| Nothing can put the status on, and it goes when the Effect starts. The GM can still set it by hand on the sheet. | Ничто не может наложить этот статус, и он снимается, когда Эффект начинается. Ведущий всё ещё может поставить его вручную на листе. |
| Statuses put on when it starts (they last as the Effect does) | Состояния, накладываемые в начале (длятся столько же, сколько эффект) |
| A note for the table (not automated) | Заметка для стола (не автоматизируется) |
| Edit Effect | Изменить эффект |
| How long it lasts | Сколько длится |
| It ends after a number of attacks (Uses) | Заканчивается после нескольких атак (использования) |
| Uses | Использования |
| Applies Once | Срабатывает один раз |
| Ends after the next attack against its bearer; when someone put it on another character, after their next attack on that character. | Заканчивается после следующей атаки по носителю; если кто-то наложил его на другого персонажа — после его следующей атаки по этому персонажу. |
| Icon on the token | Значок на фишке |
| What it does | Что делает |
| Add Effect | Добавить эффект |
| Put it on | На кого наложить |
| Effects for everyone | Эффекты для всех |
| Effects are modifiers a character has for a while. Put one on this character here; Basic Actions, Enhancements, Stances and weapons can put them on too. | Эффекты — это модификаторы, действующие на персонажа какое-то время. Наложите эффект на этого персонажа здесь; базовые действия, усиления, стойки и оружие тоже могут накладывать их. |
| These are available to every PC and NPC. To make one for a single character, open its own Arcane tab. | Они доступны каждому ПИ и НИ. Чтобы создать эффект для одного персонажа, откройте его вкладку «Тайное». |
| Put on | Наложить |
| Delete Effect | Удалить эффект |
| {stat} (Attribute) | {stat} (характеристика) |
| {save} Save | Спасбросок: {save} |
| {stat} Save | Спасбросок: {stat} |
| {mastery} (Combat Mastery) | {mastery} (боевое мастерство) |
| {scope}: {what} | {scope}: {what} |
| Attacks against: {what} | Атаки против: {what} |
| Physical Defence {n} | Физическая защита {n} |
| Mental Defence {n} | Ментальная защита {n} |
| Movement {n} | Движение {n} |
| Max AP {n} | Макс. ОД {n} |
| Max HP {n} | Макс. ОЗ {n} |
| Damage dealt {n} | Наносимый урон {n} |
| Damage taken {n} | Получаемый урон {n} |
| Critical Hit on {n} | Критическое попадание на {n} |
| Save DC {n} | Сложность спасбросков {n} |
| Resistance ({n}) to {kind} | Сопротивление ({n}): {kind} |
| Resistance (Half) to {kind} | Сопротивление (половина): {kind} |
| Resistance (Double) to {kind} | Сопротивление (двойной): {kind} |
| Immunity to {kind} | Иммунитет: {kind} |
| Saves against {status}: {what} | Спасброски против «{status}»: {what} |
| Immune to {status} | Иммунитет: {status} |
| Starts with {status} | В начале накладывает {status} |
| Starts with {n} Temp HP | В начале даёт {n} врем. ОЗ |
| {n} uses | использований: {n} |
| Circle | Круг |
| Cone | Конус |
| Arc | Дуга |
| Line | Линия |
| Square | Квадрат |
| End turn | Закончить ход |
| That file is not an image this browser can read. | Этот файл не является изображением, которое может прочитать браузер. |
| Choose an image file. | Выберите файл изображения. |
| That image is too large even after resizing. Try a smaller one. | Изображение слишком большое даже после уменьшения. Попробуйте меньшее. |
| {name} wins | побеждает {name} |
| {name} holds | {name} устоял |
| success | успех |
| failure | неудача |
| Failed | Провал |
| {n} more | ещё {n} |
| Manifestations have stained-glass cards, and every character can have a Zodiac sign of its own, shown on the sheet and the wheel of Stances. | У Проявлений теперь карты-витражи, а у каждого персонажа может быть свой знак зодиака: он виден на листе и на круге Стоек. |
| Manifestation not released | Проявление не высвобождено |
| {name} is ready and will be lost when this turn ends. End it anyway? | Проявление «{name}» готово и пропадёт с концом этого хода. Всё равно закончить ход? |

## Characters and roster (GM)

| English | Russian |
| --- | --- |
| New character | Новый персонаж |
| Create | Создать |
| Type | Тип |
| Folder | Папка |
| New folder | Новая папка |
| Inside | Внутри |
| Rename folder | Переименовать папку |
| Rename character | Переименовать персонажа |
| Rename | Переименовать |
| Move {name} | Переместить: {name} |
| Move | Переместить |
| Move to | Переместить в |
| Delete character | Удалить персонажа |
| Delete forever | Удалить навсегда |
| This permanently deletes {name} and cannot be undone. Type the name to confirm. | Это навсегда удалит персонажа {name} без возможности восстановления. Введите имя для подтверждения. |
| Type the name to confirm | Введите имя для подтверждения |
| Delete folder | Удалить папку |
| Delete the folder {name}? Only empty folders can be deleted. | Удалить папку {name}? Можно удалить только пустые папки. |
| Open sheet: {name} | Открыть лист: {name} |
| More for {name} | Ещё для {name} |
| Loading roster... | Загрузка списка... |
| Add character | Добавить персонажа |
| Add subfolder | Добавить подпапку |
| This folder is empty. | Папка пуста. |
| Search characters | Поиск персонажей |
| All | Все |
| PCs | Игроки |
| NPCs | НПС |
| Nothing here yet. Create your first character. | Здесь пока пусто. Создайте первого персонажа. |
| No character matches. | Никто не подходит. |
| (top level) | (верхний уровень) |

## Character sheet

| English | Russian |
| --- | --- |
| Automatic Critical Hit ({source}) | Автоматическое критическое попадание ({source}) |
| Disadvantage | Помеха |
| Send | Отправить |
| Area | Область |
| Waiting for Opportunity Attacks: {names} | Ожидание атак по возможности: {names} |
| Grant points | Выдать очки |
| Spaces | Клеток |
| Upload failed. | Не удалось загрузить. |
| Picture | Картинка |
| Uploading... | Загрузка... |
| Copy | Копировать |
| Choose a picture | Выберите картинку |
| PROP | ОБЪЕКТ |
| (empty) | (пусто) |
| Battle | Бой |
| Save DC {n} at the end of each turn | Спасбросок Сл {n} в конце каждого хода |
| AP: {current} of {max} | ОД: {current} из {max} |
| Set AP to {n} | Установить ОД: {n} |
| You cannot move there. | Туда нельзя переместиться. |
| Battle controls | Управление в бою |
| Roll Initiative | Бросить инициативу |
| Initiative {n}. | Инициатива: {n}. |
| Waiting for the GM to begin. | Ждём, когда мастер начнёт бой. |
| Your turn | Ваш ход |
| {name}'s turn | Ход: {name} |
| Someone | Кто-то |
| (round {round}, you are {place} of {total}) | (раунд {round}, вы {place}-й из {total}) |
| (round {round}) | (раунд {round}) |
| This character is not on the map right now. | Этого персонажа сейчас нет на карте. |
| Movement per AP | Движение за 1 ОД |
| Banked | Накоплено |
| Move {dir} | Шаг: {dir} |
| Free Movement (does not spend Movement or AP) | Свободное перемещение (не тратит движение и ОД) |
| No AP left to attack. | Не осталось ОД для атаки. |
| Spend AP to move? | Потратить ОД на движение? |
| Spend {aps} AP for {movement} Movement? | Потратить ОД ({aps}) ради движения ({movement})? |
| Yes | Да |
| Height (Spaces in the air, shown above the token) | Высота (клеток над землёй, показывается над фишкой) |
| Combat card | Боевая карточка |
| No description. | Нет описания. |
| Full sheet | Полный лист |
| Current HP | Текущие ОЗ |
| Temp | Врем. |
| Phys. Def. | Физ. защ. |
| Ment. Def. | Мент. защ. |
| Movement | Движение |
| Size | Размер |
| Prime | Главная |
| Def {n} | Защ. {n} |
| Save [roll] | Спас |
| Statuses | Состояния |
| No statuses. | Состояний нет. |
| Decrease {name} | Уменьшить: {name} |
| Resistances | Сопротивления |
| Counters | Счётчики |
| secret | тайный |
| No counters yet. | Счётчиков пока нет. |
| Edit counter | Изменить счётчик |
| New counter | Новый счётчик |
| Pips | Деления |
| Gates | Врата |
| Add a Gate | Добавить Врата |
| Pip | Деление |
| What happens (optional) | Что происходит (необязательно) |
| Secret from the player | Тайна от игрока |
| Delete for good | Удалить навсегда |
| Dead: dissolved in acid. | Мёртв: растворился в кислоте. |
| Over the limit: a deep coma. | Сверх предела: глубокая кома. |
| Slowed; Disadvantage {n} on Checks and Attacks. | Замедление; помеха {n} на проверки и атаки. |
| Disadvantage on Checks. | Помеха на проверки. |
| No Blood Oxidization. | Окисления крови нет. |
| Blood Oxidization | Окисление крови |
| Let blood with a Rest Point | Пустить кровь за очко отдыха |
| Elf: spend 1 Rest Point to remove 1 Blood Oxidization, without AP. | Эльф: потратьте 1 очко отдыха, чтобы снять 1 окисление крови, без ОД. |
| Let blood | Пустить кровь |
| Let blood: lose {hp} HP to remove 1 Blood Oxidization (1 AP in combat). Not allowed when it would take HP to 0 or below. | Пустить кровь: потерять {hp} ОЗ, чтобы снять 1 окисление крови (1 ОД в бою). Нельзя, если ОЗ упадут до 0 или ниже. |
| Stats | Характеристики |
| Stat Defences | Защиты характеристик |
| Skills | Навыки |
| Combat Masteries | Боевые мастерства |
| A full bar raises its number by 1 and starts again with the points left over; Growth is added to its size each time. The player sees only bars with at least 1 point. | Полная шкала повышает своё число на 1 и начинается заново с оставшимися очками; к её размеру каждый раз прибавляется Рост. Игрок видит только шкалы, где есть хотя бы 1 очко. |
| No progress yet. | Прогресса пока нет. |
| Maximum | Максимум |
| Points | Очки |
| Bar size | Размер |
| Growth | Рост |
| Custom bars | Свои шкалы |
| Filled | Заполнена |
| Add a custom bar | Добавить свою шкалу |
| Delete {name}? | Удалить: {name}? |
| Edit custom bar | Изменить свою шкалу |
| New custom bar | Новая своя шкала |
| Points needed | Нужно очков |
| Points now | Очков сейчас |
| Fewer points: {name} | Меньше очков: {name} |
| Points: {name} | Очки: {name} |
| More points: {name} | Больше очков: {name} |
| Player character | Персонаж игрока |
| There are no player characters yet. | Персонажей игроков пока нет. |
| Points in all: {n} | Всего очков: {n} |
| Race | Раса |
| Relationships | Отношения |
| Add a card | Добавить карточку |
| Connect | Связать |
| Tap the card the arrow starts from. | Нажмите карточку, от которой идёт стрелка. |
| Now tap the card it points to. | Теперь нажмите карточку, на которую она указывает. |
| Person | Человек |
| A made-up person | Выдуманный человек |
| Remove from the board | Убрать с доски |
| Remove {name} and its arrows from the board? This cannot be undone. | Убрать карточку «{name}» и её стрелки с доски? Это нельзя отменить. |
| e.g. trusts, owes, hunts | например: доверяет, должен, охотится |
| Delete arrow | Удалить стрелку |
| Delete this arrow? This cannot be undone. | Удалить эту стрелку? Это нельзя отменить. |
| Rest Points | Очки отдыха |
| Rest | Отдых |
| No resting in combat. | В бою отдыхать нельзя. |
| Rest: a Short Rest or a Long Rest. | Отдых: короткий или долгий. |
| Short Rest | Короткий отдых |
| Long Rest | Долгий отдых |
| Rest Points to spend (1 RP heals 1 HP) | Сколько очков отдыха потратить (1 ОО лечит 1 ОЗ) |
| Heals {n} HP; 1 Rest Point comes back at the end of the Long Rest. | Лечит {n} ОЗ; в конце долгого отдыха возвращается 1 очко отдыха. |
| Heals {n} HP. | Лечит {n} ОЗ. |
| Vitals | Показатели |
| Features | Особенности |
| Inventory | Инвентарь |
| Defences | Защита |
| Appearance | Внешность |
| Jump to a section | Перейти к разделу |
| Consumption | Поглощение |
| Resistance ({n}) | Сопротивление ({n}) |
| Resistance (Half) | Сопротивление (половина) |
| Resistance (Double) | Сопротивление (двойной) |
| Resistance | Сопротивление |
| Resistance (X): positive takes less damage, negative takes more | Сопротивление (X): положительное — урона меньше, отрицательное — больше |
| Resistance value | Значение сопротивления |
| Half (x0.5) | Половина (x0.5) |
| Double (x2) | Двойной (x2) |
| Immunity: takes 0 damage | Иммунитет: урон 0 |
| Consumption: takes 0 and heals half of the raw damage | Поглощение: урон 0 и лечение на половину исходного урона |
| Flat (X) modifiers apply first, then Half or Double. Clear everything to remove the row. | Сначала применяется число (X), затем половина или двойной. Снимите всё, чтобы убрать строку. |
| Remove this row | Убрать эту строку |
| No resistances. | Сопротивлений нет. |
| Add or edit resistance | Добавить или изменить сопротивление |
| Add status | Добавить состояние |
| Tethered to | Привязан к |
| Where it stands now | Где стоит сейчас |
| Put on by | Кто наложил |
| Nobody | Никто |
| The characters in the scene. This status works against the one who put it on. | Персонажи на сцене. Этот статус действует против того, кто его наложил. |
| DC of the Repeated Save | Сл повторяющегося спасброска |
| A status added by hand needs no Save. | Статус, добавленный вручную, не требует спасброска. |
| No matching statuses. | Подходящих состояний нет. |
| Escape ({n} AP) | Вырваться ({n} ОД) |
| Escape | Вырваться |
| Stand up | Встать |
| Spend {n} AP to stand up | Потратить {n} ОД, чтобы встать |
| Guided (no difficult terrain) | С проводником (без труднопроходимой местности) |
| Dead: Exhaustion {n}. | Мёртв: Истощение {n}. |
| Increase {name} | Увеличить: {name} |
| DC {n} | Сл {n} |
| Toggle full text of {name} | Показать или скрыть полный текст: {name} |
| Edit feature | Изменить особенность |
| New feature | Новая особенность |
| Delete feature | Удалить особенность |
| Add feature | Добавить особенность |
| Edit item | Изменить предмет |
| New item | Новый предмет |
| Has uses (a counter and a Use button) | Есть использования (счётчик и кнопка «Использовать») |
| Max uses (1 to {max}) | Максимум использований (от 1 до {max}) |
| Weapon (shown in the Arcane tab) | Оружие (показывается во вкладке Аркана) |
| Effects it puts on its user when used | Эффекты, которые предмет накладывает на владельца при использовании |
| State options | Варианты состояния |
| New state | Новое состояние |
| Held in: {where} | В руке: {where} |
| On: {where} | Надето на: {where} |
| Unequip | Снять |
| Hold in left hand | Взять в левую руку |
| Hold in right hand | Взять в правую руку |
| Hold | Взять в руки |
| Equip | Надеть |
| Give {name} | Передать: {name} |
| Offer {name} | Предложить: {name} |
| Send offer | Отправить предложение |
| The other player must accept before the item moves. | Другой игрок должен принять предмет, прежде чем он перейдёт. |
| A Created Spell: it is cast and changed on the Arcane tab. Giving it away gives the spell; deleting it deletes the spell. | Созданное заклинание: применяется и меняется на вкладке «Аркана». Отдать предмет — отдать заклинание; удалить его — удалить заклинание. |
| {name} uses | Использования: {name} |
| State | Состояние |
| (none) | (нет) |
| Delete item | Удалить предмет |
| Add item | Добавить предмет |
| With Effects: {n} | С эффектами: {n} |
| View | Вид |
| Relations | Связи |
| Progress | Прогресс |
| Back to roster | Назад к списку |
| Action Points | Очки действий |
| Minion | Приспешник |
| Hit Points | Очки здоровья |
| Max HP | Макс. ОЗ |
| Temp HP: takes damage before HP. It does not stack. | Врем. ОЗ принимают урон раньше ОЗ и не суммируются. |
| Movement (squares per AP) | Движение (клеток за ОД) |
| Size (token) | Размер (фишка) |
| Experience Modifier | Модификатор опыта |
| On a phone, tapping opens the roll options. With a mouse, click rolls at once and right-click opens the options. Statuses apply automatically. | На телефоне нажатие открывает параметры броска. С мышью щелчок бросает сразу, а правый щелчок открывает параметры. Состояния применяются автоматически. |
| {name} value | Значение: {name} |
| Defence | Защита |
| Tap a name to roll: d20 + the Mastery + your Experience Modifier. | Нажмите на название, чтобы бросить: d20 + мастерство + ваш модификатор опыта. |
| + Mastery {tier} | + мастерство {tier} |
| - Mastery {tier} | - мастерство {tier} |
| {name} Mastery tier | Уровень мастерства: {name} |
| Pictures | Картинки |
| Portrait | Портрет |
| No Portrait yet. | Портрета пока нет. |
| Change Portrait | Сменить портрет |
| Set Portrait | Задать портрет |
| Crop | Кадрировать |
| Token | Фишка |
| A custom token. | Своя фишка. |
| Made from the picture on the scene, or the first picture. | Сделана из картинки на сцене или из первой картинки. |
| Add a picture or a custom token. | Добавьте картинку или свою фишку. |
| Change token | Сменить фишку |
| Set token | Задать фишку |
| Use default | Обычная фишка |
| Stage | Сцена |
| No scene is active right now. | Сейчас нет активной сцены. |
| Scene: {name} | Сцена: {name} |
| Leave the stage | Уйти со сцены |
| Add a picture below first. | Сначала добавьте картинку ниже. |
| Join the stage | Выйти на сцену |
| Spell Stones tree | Дерево камней заклинания |
| Targeting: Individual or Area | Выбор целей: по одному или областью |
| Individual | По одному |
| Targets (tap again to deselect) | Цели (нажмите ещё раз, чтобы снять выбор) |
| Nobody else is on the map. | На карте больше никого нет. |
| Self | Сам |
| Areas (pressing one selects everyone inside it now; press again to update) | Области (нажатие выбирает всех, кто внутри сейчас; нажмите ещё раз, чтобы обновить) |
| There are no areas on the map. Draw one with the Area tool. | На карте нет областей. Нарисуйте её инструментом «Область». |
| Nobody inside | Внутри никого |
| Clear targets | Снять все цели |
| Zodiac sign: {name} | Знак зодиака: {name} |
| Choose a Zodiac | Выберите зодиак |
| Zodiac sign | Знак зодиака |
| Zodiac | Зодиак |
| The sign of this Iarch: it can use only the Stances of this Zodiac, all of them. | Знак этого Иарха: он может использовать только стойки этого зодиака, зато все. |
| It is shown on the sheet and marked on the wheel of Stances. | Он показан на листе и отмечен на круге стоек. |
| No sign | Без знака |
| Normal | Обычный |
| Roll: {title} | Бросок: {title} |
| {n}d20, keep the {which}: {mode} ({sources}) | {n}d20, берём {which}: {mode} ({sources}) |
| highest | наибольший |
| lowest | наименьший |
| Extra Advantage levels (negative for Disadvantage) | Дополнительные уровни преимущества (отрицательные — помеха) |
| Use a whole number from -99 to 99. | Введите целое число от -99 до 99. |
| Could not load the sheet. | Не удалось загрузить лист. |
| That change was not saved. | Изменение не сохранено. |
| The roll failed. | Бросок не удался. |

## Chat and rolls

| English | Russian |
| --- | --- |
| A GIF can be at most {mb} MB. | GIF может весить не больше {mb} МБ. |
| Hidden by the GM | Скрыто ведущим |
| Reaction | Реакция |
| Attack Value | Значение атаки |
| Target Value | Значение цели |
| Critical | Критический |
| Critical Failure | Критический провал |
| Start of turn | Начало хода |
| Spell crafting | Создание заклинания |
| Replaced | Заменено |
| Rewound | Отмотано |
| Reverted | Отменено |
| Revert | Отменить |
| Open the picture | Открыть картинку |
| a picture | картинка |
| vs | против |
| Chat | Чат |
| No messages yet. Rolls show up here. | Сообщений пока нет. Здесь появляются броски. |
| Attach a picture or a GIF | Прикрепить картинку или GIF |
| Dice Tray | Лоток для кубиков |
| Message | Сообщение |
| Clear chat | Очистить чат |
| Delete every message for everyone? This cannot be undone. | Удалить все сообщения у всех? Это нельзя отменить. |

## Battle map and combat

| English | Russian |
| --- | --- |
| Draw | Рисовать |
| Ping | Метка |
| Ruler | Линейка |
| Erase | Стереть |
| Take one off | Снять одну |
| Token Settings: {name} | Настройки фишки: {name} |
| The token shows the custom token set on the sheet, or the head of the picture the character has on the scene. | Фишка показывает свою фишку с листа персонажа или голову картинки, с которой персонаж стоит на сцене. |
| The token shows the head of the picture the character has on the scene, or of its first picture. | Фишка показывает голову картинки, с которой персонаж стоит на сцене, или его первой картинки. |
| Leave out of combat | Не участвует в бою |
| Scenery: Start combat skips it and it gets no initiative. | Декорация: «Начать бой» пропускает её, инициативы у неё нет. |
| Size: {n} x {n} squares (set on the character sheet or the temp NPC). | Размер: {n} x {n} клеток (задаётся в листе персонажа или у временного НПС). |
| Banked Movement: {n}. | Накопленное движение: {n}. |
| Remove from the map | Убрать с карты |
| Clear banked Movement | Сбросить накопленное движение |
| Grid | Сетка |
| {cols} x {rows} squares. Line the grid up with the map. Sizes are in pixels of the map picture; Ctrl + mouse wheel changes the square size by 1. The grid may reach past the picture, only its lines over the picture are shown. | Клеток: {cols} x {rows}. Совместите сетку с картой. Размеры в пикселях картинки карты; Ctrl + колесо мыши меняет размер клетки на 1. Сетка может выходить за картинку, но показываются только её линии над картинкой. |
| Square size (px) | Размер клетки (пикс.) |
| Shift right (px) | Сдвиг вправо (пикс.) |
| Shift down (px) | Сдвиг вниз (пикс.) |
| Height: {name} | Высота: {name} |
| +{n} sp. | +{n} кл. |
| Tap a square to place {name} | Нажмите на клетку, чтобы поставить {name} |
| No scene is active. Open Scenes to start one. | Нет активной сцены. Откройте «Сцены», чтобы запустить одну. |
| Waiting for the GM to start a scene. | Ждём, когда мастер запустит сцену. |
| This scene has no battle map yet. | У этой сцены пока нет боевой карты. |
| The GM has not set up a battle map for this scene yet. | Мастер ещё не настроил боевую карту для этой сцены. |
| Set battle map | Задать боевую карту |
| {n} squares | клеток: {n} |
| Zoom out | Отдалить |
| Zoom in | Приблизить |
| Fold the tools | Свернуть инструменты |
| Map tools | Инструменты карты |
| Tools | Инструменты |
| Grid on | Сетка: вкл. |
| Grid off | Сетка: выкл. |
| Set grid | Настроить сетку |
| Drawing mode | Режим рисования |
| Pen | Перо |
| Eraser | Ластик |
| Colour {c} | Цвет {c} |
| Eraser size | Размер ластика |
| Line width | Толщина линии |
| Drag over a drawing to rub it out. | Проведите по рисунку, чтобы стереть его часть. |
| Press and drag to draw. | Нажмите и ведите, чтобы рисовать. |
| Clean | Очистить всё |
| Shape | Форма |
| Squares | Клеток |
| Template size | Размер области |
| More squares | Больше клеток |
| Fewer squares | Меньше клеток |
| From Token | От фишки |
| Include Self | Включать себя |
| Follow Token | Следовать за фишкой |
| Place on the map | Разместить на карте |
| Drag an area to move it. With an area selected, Ctrl + mouse wheel turns it by 1 degree and Shift + mouse wheel by 15. | Перетащите область, чтобы переместить её. Для выбранной области Ctrl + колесо мыши поворачивает её на 1 градус, Shift + колесо на 15. |
| Press on a token to make the area from it, drag for the direction. Press elsewhere to start it there. | Нажмите на фишку, чтобы создать область от неё, и тяните для выбора направления. Нажмите в другом месте, чтобы начать там. |
| Press for the start, drag for the direction. | Нажмите для начала, потяните для направления. |
| Click a drawing or an area to remove it. | Щёлкните по рисунку или области, чтобы убрать их. |
| Drag to move the area. Done places it. | Перетащите область, чтобы сдвинуть её. «Готово» размещает её. |
| Token Settings | Настройки фишки |
| Reveal | Показать |
| Set Height | Высота |
| Start combat | Начать бой |
| Round {n} | Раунд {n} |
| Rolling Initiative | Бросок инициативы |
| Casting {n}/{turns} | Сотворяет {n}/{turns} |
| Edit initiative of {name} | Изменить инициативу: {name} |
| Move {name} up | Поднять выше: {name} |
| Move {name} down | Опустить ниже: {name} |
| Remove {name} from combat | Убрать из боя: {name} |
| Add to combat | Добавить в бой |
| Add to combat... | Добавить в бой... |
| Roll for NPCs | Бросок за НПС |
| Begin combat | Начать раунды |
| Next turn | Следующий ход |
| End combat | Закончить бой |
| Cancel combat | Отменить бой |
| Lower by one Space | Ниже на одну клетку |
| Down | Вниз |
| Raise by one Space | Выше на одну клетку |
| Up | Вверх |

## Scenes, stage and library

| English | Russian |
| --- | --- |
| CRITICAL | КРИТ |
| MISS | ПРОМАХ |
| GM Tools | Инструменты ГМа |
| Rewind works in Battle mode. | Перемотка работает в режиме боя. |
| Add here | Добавить сюда |
| Subfolder | Подпапка |
| No pictures yet. Add one to use this character on a scene. | Картинок пока нет. Добавьте одну, чтобы вывести персонажа на сцену. |
| Untitled | Без названия |
| Delete {name} | Удалить: {name} |
| picture | картинку |
| Delete picture | Удалить картинку |
| Add pictures | Добавить картинки |
| Copy from Portrait | Копировать из портрета |
| Rename picture | Переименовать картинку |
| Pop out the character sheet | Открыть лист персонажа отдельно |
| Pop out the character sheet (a window of its own) | Открыть лист персонажа в отдельном окне |
| Undo: {what} | Отменить: {what} |
| Nothing to rewind. | Нечего отменять. |
| Rewind ({n}) | Назад ({n}) |
| Fit | Вписывание |
| Best Fit shows the whole picture with black bars; Fill covers the screen and cuts off the edges; Stretch takes the shape of the screen. | «Целиком» показывает всю картинку с чёрными полосами; «Заполнить» закрывает весь экран и обрезает края; «Растянуть» подгоняет картинку под форму экрана. |
| No music | Без музыки |
| New scene | Новая сцена |
| Background: {name} | Фон: {name} |
| Choose a background picture | Выберите фоновую картинку |
| Rename scene | Переименовать сцену |
| Replace | Заменить |
| Choose a new background picture | Выберите новую фоновую картинку |
| Battle map: {name} | Боевая карта: {name} |
| Upload | Загрузить |
| Choose the battle map picture | Выберите картинку боевой карты |
| After uploading, switch to Battle and use Set grid to line the squares up with the map. | После загрузки переключитесь на «Бой» и настройте сетку, чтобы клетки совпали с картой. |
| Scenes | Сцены |
| No scenes yet. | Сцен пока нет. |
| A combat is going on here (round {n}). | Здесь идёт бой (раунд {n}). |
| A combat is being set up here. | Здесь готовится бой. |
| Combat | Бой |
| C | С |
| Active | Активна |
| Deactivate | Выключить |
| Activate | Включить |
| Battle map (set) | Боевая карта (есть) |
| Battle map | Боевая карта |
| Battle music | Музыка боя |
| Background | Фон |
| Scene music | Музыка сцены |
| Delete scene | Удалить сцену |
| Delete {name} and everyone standing on it? This cannot be undone. | Удалить сцену {name} и всех, кто на ней стоит? Это нельзя отменить. |
| New temp NPC | Новый временный НПС |
| A quick, sheet-less extra for the story. It only needs a name and a picture. | Быстрый статист для сюжета без листа. Нужны только имя и картинка. |
| A prop or terrain (a crate, a tree, a wall) rather than a creature | Предмет или местность (ящик, дерево, стена), а не существо |
| Token size on the battle map | Размер фишки на боевой карте |
| Picture: {name} | Картинка: {name} |
| Choose a first picture (optional) | Выберите первую картинку (по желанию) |
| hidden | скрыт |
| on map | на карте |
| on stage | на сцене |
| tap the map | нажмите на карту |
| Remove token | Убрать фишку |
| Place token | Поставить фишку |
| Summon | Вызвать |
| Change picture: {name} | Сменить картинку: {name} |
| Summon: {name} | Вызвать: {name} |
| Silhouette | Силуэт |
| Shows only a black shape and the name ???, to reveal the character later. | Показывает только чёрный силуэт и имя ???, чтобы раскрыть персонажа позже. |
| Name written in | Имя написано на |
| Regular shows the name as typed. A race script hides it from the players until they can read it (you see the script and the real name). | «Обычный» показывает имя как оно введено. Письмо расы скрывает его от игроков, пока они не научатся его читать (вы видите письмо и настоящее имя). |
| No pictures yet. Add one below. | Картинок пока нет. Добавьте ниже. |
| No pictures yet. Add them on the character sheet. | Картинок пока нет. Добавьте их на листе персонажа. |
| {n} characters | Персонажей: {n} |
| Cast | Актёры |
| No characters. | Персонажей нет. |
| Temp NPCs | Временные НПС |
| No temp NPCs yet. | Временных НПС пока нет. |
| TEMP | ВРЕМ. |
| Token size of {name} | Размер фишки: {name} |
| Delete temp NPC | Удалить временного НПС |
| Delete {name} and its pictures? This cannot be undone. | Удалить {name} и его картинки? Это нельзя отменить. |
| Rename temp NPC | Переименовать временного НПС |
| Card {n} | Заставка {n} |
| Note {n} | Заметка {n} |
| Card | Заставка |
| A Card is shown to everyone full-screen for a few seconds, like a cutscene. | Заставка показывается всем на весь экран на несколько секунд, как в кино. |
| Title | Заголовок |
| Three days later | Три дня спустя |
| Second line (optional) | Вторая строка (необязательно) |
| Only you see this note. | Эту заметку видите только вы. |
| Delete it | Удалить |
| Show to everyone | Показать всем |
| Size: {n} | Размер: {n} |
| The size is saved with the picture, for every scene. | Размер запоминается для картинки и действует на каждой сцене. |
| Remove from stage | Убрать со сцены |
| Reset position | Сбросить положение |
| No scene | Нет сцены |
| Mode | Режим |
| Show the interface | Показать интерфейс |
| Hide the interface | Скрыть интерфейс |
| Effects on {name} | Эффекты: {name} |
| No effects | Нет эффектов |
| Effect of an equipped item | Эффект надетого предмета |

## Music

| English | Russian |
| --- | --- |
| Music | Музыка |
| Click for sound | Нажмите для звука |
| Volume: {n}% | Громкость: {n}% |
| Mute on this screen | Выключить звук на этом экране |
| Repeat: off | Повтор: выкл. |
| Repeat: one | Повтор: один трек |
| Repeat: playlist | Повтор: плейлист |
| Nothing playing | Ничего не играет |
| Position | Позиция |
| Previous | Предыдущий |
| Pause | Пауза |
| Play | Играть |
| Next | Следующий |
| Stop | Стоп |
| Shuffle: on | Перемешать: вкл. |
| Shuffle: off | Перемешать: выкл. |
| Add a track to {name} | Добавить трек в плейлист: {name} |
| YouTube link | Ссылка на YouTube |
| Name (filled in from YouTube when possible) | Название (подставляется из YouTube, если возможно) |
| Add a YouTube track | Добавить трек с YouTube |
| Rename playlist | Переименовать плейлист |
| Rename track | Переименовать трек |
| Delete playlist | Удалить плейлист |
| Delete {name} and its {n} tracks? If it is playing, the music stops. | Удалить плейлист {name} и его треки ({n})? Если он играет, музыка остановится. |
| Delete track | Удалить трек |
| "{name}" cannot be played (YouTube does not allow it). Skipped. | Трек «{name}» нельзя воспроизвести (YouTube не разрешает). Пропущен. |
| The YouTube player could not be loaded on this screen, so nothing can be heard here. Check the connection. | Плеер YouTube не удалось загрузить на этом экране, поэтому здесь ничего не слышно. Проверьте соединение. |
| New playlist | Новый плейлист |
| No playlists yet. | Плейлистов пока нет. |

## Game terms (stats, skills, statuses, damage types)

| English | Russian |
| --- | --- |
| Taunted | Спровоцирован |
| Frightened | Испуган |
| Intimidated | Запуган |
| Terrified | Охвачен ужасом |
| Weapon Attack Roll | Бросок атаки оружием |
| Charmed | Очарован |
| Partially Concealed | Частично скрыт |
| Fire | Огонь |
| Exhaustion | Истощение |
| Dazed | Ошеломлён |
| Incapacitated | Недееспособен |
| Paralyzed | Парализован |
| Unconscious | Без сознания |
| Petrified | Окаменел |
| Fully Stunned | Полностью оглушён |
| Stunned | Оглушён |
| Immobilized | Обездвижен |
| Grappled | Схвачен |
| Restrained | Скован |
| Prone | Сбит с ног |
| Blinded | Ослеплён |
| Strength | Сила |
| Strength Attribute Roll | Проверка атрибута: Сила |
| Strength Save | Спасбросок: Сила |
| Strength Defence | Защита: Сила |
| Prime: Strength | Главный: Сила |
| Dexterity | Ловкость |
| Dexterity Attribute Roll | Проверка атрибута: Ловкость |
| Dexterity Save | Спасбросок: Ловкость |
| Dexterity Defence | Защита: Ловкость |
| Prime: Dexterity | Главный: Ловкость |
| Intelligence | Интеллект |
| Intelligence Attribute Roll | Проверка атрибута: Интеллект |
| Intelligence Save | Спасбросок: Интеллект |
| Intelligence Defence | Защита: Интеллект |
| Prime: Intelligence | Главный: Интеллект |
| Spirit | Дух |
| Spirit Attribute Roll | Проверка атрибута: Дух |
| Spirit Save | Спасбросок: Дух |
| Spirit Defence | Защита: Дух |
| Prime: Spirit | Главный: Дух |
| Luck | Удача |
| Luck Attribute Roll | Проверка атрибута: Удача |
| Luck Save | Спасбросок: Удача |
| Luck Defence | Защита: Удача |
| Prime: Luck | Главный: Удача |
| Physical | Физическая |
| Physical Save | Физический спасбросок |
| Mental | Ментальная |
| Mental Save | Ментальный спасбросок |
| Mastery: Magic | Мастерство: Магия |
| Magic (Combat Mastery Roll) | Магия (проверка боевого мастерства) |
| Magic attack | Атака: Магия |
| Mastery: Stances | Мастерство: Стойки |
| Stances (Combat Mastery Roll) | Стойки (проверка боевого мастерства) |
| Stances attack | Атака: Стойки |
| Mastery: Manifest | Мастерство: Проявление |
| Manifest (Combat Mastery Roll) | Проявление (проверка боевого мастерства) |
| Manifest attack | Атака: Проявление |
| Awareness | Внимательность |
| Mastery: Awareness | Мастерство: Внимательность |
| Awareness (Skill Roll) | Внимательность (проверка навыка) |
| Weight Manipulation | Управление весом |
| Mastery: Weight Manipulation | Мастерство: Управление весом |
| Weight Manipulation (Skill Roll) | Управление весом (проверка навыка) |
| Stamina | Выносливость |
| Mastery: Stamina | Мастерство: Выносливость |
| Stamina (Skill Roll) | Выносливость (проверка навыка) |
| Body Movement | Движение тела |
| Mastery: Body Movement | Мастерство: Движение тела |
| Body Movement (Skill Roll) | Движение тела (проверка навыка) |
| Speed | Скорость |
| Mastery: Speed | Мастерство: Скорость |
| Speed (Skill Roll) | Скорость (проверка навыка) |
| Fine Motor Skills | Мелкая моторика |
| Mastery: Fine Motor Skills | Мастерство: Мелкая моторика |
| Fine Motor Skills (Skill Roll) | Мелкая моторика (проверка навыка) |
| Concealment | Скрытность |
| Mastery: Concealment | Мастерство: Скрытность |
| Concealment (Skill Roll) | Скрытность (проверка навыка) |
| Soul Control | Контроль души |
| Mastery: Soul Control | Мастерство: Контроль души |
| Soul Control (Skill Roll) | Контроль души (проверка навыка) |
| Emotional Stability | Эмоциональная устойчивость |
| Mastery: Emotional Stability | Мастерство: Эмоциональная устойчивость |
| Emotional Stability (Skill Roll) | Эмоциональная устойчивость (проверка навыка) |
| Likability | Обаяние |
| Mastery: Likability | Мастерство: Обаяние |
| Likability (Skill Roll) | Обаяние (проверка навыка) |
| Astrology | Астрология |
| Mastery: Astrology | Мастерство: Астрология |
| Astrology (Skill Roll) | Астрология (проверка навыка) |
| Symbolism | Символизм |
| Mastery: Symbolism | Мастерство: Символизм |
| Symbolism (Skill Roll) | Символизм (проверка навыка) |
| Cold | Холод |
| Acid | Кислота |
| Poison | Яд |
| Lightning | Молния |
| Sound | Звук |
| Bludgeoning | Дробящий |
| Slashing | Рубящий |
| Piercing | Колющий |
| Soul | Душа |
| Decay | Распад |
| Psychic | Психический |
| Miss | Промах |
| Hit | Попадание |
| Heavy Hit | Сильное попадание |
| Brutal Hit | Жестокое попадание |
| The blood becomes acidic (from casting Learned Spells). 1: Disadvantage on Checks. 2: also Slowed and Disadvantage on Attacks. 3 or more: Disadvantage X-1 on both. Over the Oxidization Limit (Strength, at least 1): a deep coma. Over double the limit: death. | Кровь становится кислотной (от заклинаний, выученных наизусть). 1: помеха на проверки. 2: ещё замедление и помеха на атаки. 3 и больше: помеха X-1 на то и другое. Сверх предела окисления (Сила, не меньше 1): глубокая кома. Сверх двойного предела: смерть. |
| Bleeding | Кровотечение |
| X true damage at the start of your turn. Any healing ends it; so does a helpful item used for 1 AP (the GM removes it then). | X чистого урона в начале вашего хода. Любое лечение снимает его; так же и полезный предмет за 1 ОД (тогда его снимает Мастер). |
| Cannot see. Each Space of movement costs 1 more unless someone guides you. Auto-fail Awareness by sight. Your attacks have Disadvantage; attacks against you have Advantage. | Не видит. Каждая клетка движения стоит на 1 больше, если никто не ведёт. Проверки внимательности по зрению автоматически проваливаются. Ваши атаки с помехой; атаки против вас с преимуществом. |
| Burning | Горение |
| X Fire damage at the start of your turn. Ends when doused; a creature within 1 Space can spend 1 AP to remove 1 stack. | X урона огнём в начале вашего хода. Кончается, если потушить; существо в пределах 1 клетки может потратить 1 ОД, чтобы снять 1 стак. |
| The charmer has Advantage on Spirit checks against you. You cannot target the charmer with harmful attacks, Effects or Basic Actions. | Очаровавший имеет преимущество на проверки Духа против вас. Вы не можете выбирать очаровавшего целью вредных атак, Эффектов или Базовых действий. |
| Disadvantage X on mental checks (Intelligence, Spirit). | Помеха X на ментальные проверки (Интеллект, Дух). |
| Deafened | Оглох |
| Cannot hear. Auto-fail Awareness by hearing. Melee attackers who flank you have Advantage. | Не слышит. Проверки внимательности по слуху автоматически проваливаются. Атакующие в ближнем бою, которые вас окружают, имеют преимущество. |
| Disoriented | Дезориентирован |
| Disadvantage X on mental saves (Intelligence, Spirit). | Помеха X на ментальные спасброски (Интеллект, Дух). |
| Doomed | Обречён |
| Current and max HP -X. Every healing you receive is X less. | Текущие и максимальные ОЗ -X. Любое лечение, которое вы получаете, на X меньше. |
| Penalty X on all checks and saves. Movement and the Save DCs you set -X. Death at 6 stacks. | Штраф X на все проверки и спасброски. Движение и Сложность ваших спасбросков -X. Смерть при 6 стаках. |
| Exposed | Раскрыт |
| Attacks against you have Advantage X. (A natural 1 on your attack gives one stack that ends after the next Attack roll against you.) | Атаки против вас имеют преимущество X. (Естественная 1 на вашей атаке даёт один стак, который кончается после следующего броска атаки против вас.) |
| Cannot willingly move closer to the source. Disadvantage on checks and attacks against the source. | Не может по своей воле приближаться к источнику. Помеха на проверки и атаки против источника. |
| Fully Concealed | Полностью скрыт |
| Others cannot see you, as if they were Blinded. Attacks against you have Disadvantage; your attacks have Advantage. Auto-fail Awareness to see you. | Другие не видят вас, как будто ослеплены. Атаки против вас с помехой; ваши атаки с преимуществом. Проверки внимательности, чтобы увидеть вас, автоматически проваливаются. |
| Incapacitated. Attacks against you have Advantage. Auto-fail Physical Saves (except poison/disease). Cannot go below 0 AP. | Недееспособен. Атаки против вас с преимуществом. Физические спасброски автоматически проваливаются (кроме яда и болезней). ОД не опускаются ниже 0. |
| Immobilized, Disadvantage on Dexterity Saves. Escape with a Body Movement roll against the grappler's Weight Manipulation, 1 AP. | Обездвижен, помеха на спасброски Ловкости. Вырваться можно проверкой движения тела против управления весом схватившего, 1 ОД. |
| Half Cover | Половинное укрытие |
| All Attacks and Spell Checks against you have -2. | Все атаки и проверки заклинаний против вас получают -2. |
| Unseen and Unheard: attacks against you have Disadvantage, your attacks have Advantage, and you have Advantage on melee attacks while flanking. | Не виден и не слышен: атаки против вас с помехой, ваши атаки с преимуществом, и преимущество на атаки в ближнем бою при окружении. |
| Hindered | Затруднён |
| Disadvantage X on attacks. | Помеха X на атаки. |
| Cannot move. Disadvantage on Dexterity Saves. | Не может двигаться. Помеха на спасброски Ловкости. |
| Impaired | Стеснён |
| Disadvantage X on physical checks (Strength, Dexterity). | Помеха X на физические проверки (Сила, Ловкость). |
| Cannot move, speak, attack or take any Action (Improvised Actions, Basic Actions, Stances). Movement 0. | Не может двигаться, говорить, атаковать или совершать любые действия (Импровизированные действия, Базовые действия, Стойки). Движение 0. |
| Disadvantage on checks and attacks against the source. | Помеха на проверки и атаки против источника. |
| Invisible | Невидим |
| Creatures cannot see you unless they perceive invisibility. You have Advantage on attacks; attackers have Disadvantage. | Существа не видят вас, если не воспринимают невидимость. Ваши атаки с преимуществом; атакующие с помехой. |
| Incapacitated. Auto-fail Physical Saves. Attacks against you have Advantage. Melee attacks within 1 Space are critical hits. | Недееспособен. Физические спасброски автоматически проваливаются. Атаки против вас с преимуществом. Атаки в ближнем бою с расстояния 1 клетка — критические попадания. |
| Creatures have Disadvantage on Awareness to see you. | У существ помеха на внимательность, чтобы вас увидеть. |
| Incapacitated, 10x heavier, unaware. Auto-fail Physical Saves. Vulnerable to bludgeoning, resistant to other damage. Other statuses suspended; immune to new ones. | Недееспособен, в 10 раз тяжелее, без сознания. Физические спасброски автоматически проваливаются. Уязвим к дробящему урону, устойчив к прочему. Другие состояния приостановлены; новые не действуют. |
| Disadvantage on attacks. Ranged attacks against you have Disadvantage; melee attacks have Advantage. Each Space of movement costs 1 more. Standing up costs 2 Movement (Stand up on its row). | Помеха на атаки. Дальние атаки против вас с помехой; атаки в ближнем бою с преимуществом. Каждая клетка движения стоит на 1 больше. Встать стоит 2 Движения (кнопка «Встать» в строке). |
| Immobilized, Disadvantage on Dexterity Saves. Attacks by you have Disadvantage; attackers have Advantage. | Обездвижен, помеха на спасброски Ловкости. Ваши атаки с помехой; атакующие с преимуществом. |
| Slowed | Замедлен |
| Each space of movement costs X additional spaces. | Каждая клетка движения стоит на X клеток больше. |
| Current and max AP reduced by X. At 4 or more: Incapacitated, attacks against you have Advantage, auto-fail Physical Saves. | Текущие и максимальные ОД уменьшены на X. При 4 и более: недееспособен, атаки против вас с преимуществом, физические спасброски автоматически проваливаются. |
| Surprised | Застигнут врасплох |
| Current and max AP reduced by 2. | Текущие и максимальные ОД уменьшены на 2. |
| Disadvantage on attacks against targets other than the source. | Помеха на атаки по целям, кроме источника. |
| Only Move and Dodge; every move must end farther from the source. Disadvantage on checks and attacks against the source. | Только «Переместить» и «Уклонение»; каждое перемещение должно кончаться дальше от источника. Помеха на проверки и атаки против источника. |
| Tethered | Привязан |
| Cannot move farther than a set number of Spaces from the tether: a place or a token, chosen when it is put on. | Не может отойти дальше заданного числа клеток от привязки: места или фишки, выбранных при наложении. |
| 3/4 Cover | Укрытие 3/4 |
| All Attacks and Spell Checks against you have -5. | Все атаки и проверки заклинаний против вас получают -5. |
| Incapacitated and Prone. Unaware. Auto-fail Physical Saves. Attacks against you have Advantage; melee within 1 Space are critical hits. | Недееспособен и сбит с ног. Ничего не осознаёт. Физические спасброски автоматически проваливаются. Атаки против вас с преимуществом; ближние с расстояния 1 клетка — критические попадания. |
| Unheard | Бесшумен |
| Advantage on melee attacks against flanked enemies who cannot hear you. | Преимущество на атаки в ближнем бою по врагам с фланга, которые вас не слышат. |
| Unseen | Незаметен |
| Advantage on your attacks; attackers have Disadvantage. | Преимущество на ваши атаки; у атакующих помеха. |
| Weakened | Ослаблен |
| Disadvantage X on physical saves (Strength, Dexterity). | Помеха X на физические спасброски (Сила, Ловкость). |
| Cancer | Рак |
| Records an emotional phenomenon and feelings. | Записывает эмоциональное явление и чувства. |
| Virgo | Дева |
| Records a physical phenomenon. | Записывает физическое явление. |
| Taurus | Телец |
| Stabilizes the effect by reducing its power by several Spell Levels, but granting additional uses. | Стабилизирует эффект, снижая его силу на несколько уровней заклинания, но давая дополнительные использования. |
| Leo | Лев |
| Creates a positive version of the recorded effect. | Создаёт положительную версию записанного эффекта. |
| Scorpio | Скорпион |
| Makes the effect weaker but longer-lasting. | Делает эффект слабее, но длительнее. |
| Sagittarius | Стрелец |
| Makes the effect weaker but with much greater range. | Делает эффект слабее, но с намного большей дальностью. |
| Pisces | Рыбы |
| The effect envelops the mage and makes them immune to it. | Эффект окутывает мага и делает его невосприимчивым к нему. |
| Libra | Весы |
| Combines two different effects, halving the strength of each. | Объединяет два разных эффекта, вдвое ослабляя каждый. |
| Capricorn | Козерог |
| Slightly weakens the effects but lets one act as a catalyst for the other. | Немного ослабляет эффекты, но позволяет одному стать катализатором для другого. |
| Aries | Овен |
| Aggressive release of the recorded phenomenon. | Агрессивное высвобождение записанного явления. |
| Gemini | Близнецы |
| Stealthy release suited for traps, but it takes time to charge. | Скрытое высвобождение, подходящее для ловушек, но требующее времени на зарядку. |
| Aquarius | Водолей |
| Precise, targeted release that grows stronger the more restrictions are placed on it. | Точечное высвобождение, которое становится сильнее с каждым наложенным ограничением. |
| Base | Сбор |
| Link | Связь |
| Logic | Логика |
| If | Если |
| Then | То |
| Or | Или |
| And | И |
| Else | Иначе |
| Equal to | Равно |
| Greater than | Больше |
| Less than | Меньше |
| Not | Не |
| Where | Где |
| [ | [ |
| ] | ] |
| Separation | Разделение |
| Positive | Положительное |
| Negative | Отрицательное |
| Increase | Увеличение |
| Decrease | Уменьшение |
| Ignoring | Игнорирование |
| Recognition | Распознавание |
| Unification | Объединение |
| Filling | Наполнение |
| Properties | Свойства |
| Force / Strength | Сила / Мощь |
| Counteraction | Противодействие |
| Weight | Вес |
| Time | Время |
| Space | Пространство |
| Form / Shape | Форма / Облик |
| Hardness | Твёрдость |
| Pressure | Давление |
| Consciousness | Сознание |
| Temperature | Температура |
| Emotion | Эмоция |
| Control | Контроль |
| Targeting & Geometry | Цели и геометрия |
| Avoidance | Уклонение |
| Chance | Шанс |
| Radius | Радиус |
| Surround | Окружение |
| Transform | Преобразовать |
| Find | Найти |
| Enchant | Зачаровать |
| Elements & Essences | Стихии и сущности |
| Earth | Земля |
| Energy | Энергия |
| Life | Жизнь |
| Light | Свет |
| Metal | Металл |
| Water | Вода |
| Air | Воздух |
| Wood / Tree | Дерево |
| Darkness / Void | Тьма / Пустота |
| Death | Смерть |
| Bold and headlong: strike first and think later. | Смелость и напор: бей первым, думай потом. |
| Patient and unshakable: hold the ground and outlast. | Терпение и непоколебимость: стой на месте и переживи всех. |
| Quick and doubled: two moves where others make one. | Быстрота и двойственность: два движения там, где другие делают одно. |
| Protective and tidal: feelings shape the fight. | Защита и приливы: чувства определяют бой. |
| Proud and radiant: fight as if the world is watching. | Гордость и сияние: сражайся так, будто весь мир смотрит. |
| Precise and careful: every motion is measured. | Точность и внимательность: каждое движение выверено. |
| Balanced and poised: answer force with force. | Равновесие и выдержка: отвечай силой на силу. |
| Patient and venomous: wait, then strike deep. | Терпение и яд: жди, а затем бей глубоко. |
| Free and far-reaching: strike from a distance. | Свобода и размах: бей издалека. |
| Disciplined and enduring: a steady climb, no shortcuts. | Дисциплина и стойкость: ровный подъём, без коротких путей. |
| Odd and inventive: break the pattern. | Странность и изобретательность: сломай шаблон. |
| Fluid and elusive: slip away and give way. | Текучесть и неуловимость: ускользай и уступай. |
| Less than 10 | Меньше 10 |
| 10-14 | 10-14 |
| 15-19 | 15-19 |
| 20-24 | 20-24 |
| 25-29 | 25-29 |
| 30 or more | 30 и больше |
| Initiative (Speed) | Инициатива (скорость) |
| NW | СЗ |
| N | С |
| NE | СВ |
| W | З |
| E | В |
| SW | ЮЗ |
| S | Ю |
| SE | ЮВ |
| {a}, {b} | {a}, {b} |
| {a} {b} | {a} {b} |
| {a}; {b} | {a}; {b} |

## Messages from the server (errors and chat lines)

| English | Russian |
| --- | --- |
| Too many Enhancements. | Слишком много усилений. |
| That entry no longer exists. | Этой записи больше нет. |
| {what} must be a whole number from {min} to {max}. | Значение «{what}» должно быть целым числом от {min} до {max}. |
| Choose a damage type. | Выберите тип урона. |
| Unknown status. | Неизвестное состояние. |
| Heals | Лечит |
| HP | ОЗ |
| Adds | Добавляет |
| Takes | Получает |
| Gains | Получает |
| Spends | Тратит |
| AP spent | Потрачено ОД |
| Gains Exposed | Получает «Открыт» |
| {label}: a d{sides} joins the track. | {label}: d{sides} добавляется на шкалу. |
| {label}: a d{sides} in place of a d{old}. | {label}: d{sides} вместо d{old}. |
| {label}: the track is full, the new d{sides} is lost. | {label}: шкала полна, новый d{sides} потерян. |
| {label}: {n}. | {label}: {n}. |
| {label}: already {have}, the new {n} does not stack. | {label}: уже {have}, новые {n} не суммируются. |
| {total} vs {defence} {value}: {result}. | {total} против {defence} {value}: {result}. |
| A melee hit on a helpless target: a Critical Hit. | Удар вблизи по беспомощной цели: критическое попадание. |
| Armor on the {part}: {n} (in the Defence). | Броня ({part}): {n} (входит в защиту). |
| {label}: {formula} {kind}. | {label}: {formula} {kind}. |
| After resistances: {steps}. | С учётом сопротивлений: {steps}. |
| Set by the GM to {n}. | Мастер установил: {n}. |
| {label} {n}. | {label} {n}. |
| {n} damage. | Урон: {n}. |
| {label} absorbs {n}. | {label} поглощает {n}. |
| {label} {from} to {to}. | {label} {from} → {to}. |
| {label} {list}. | {label} {list}. |
| (temporary NPC: no sheet, apply by hand) | (временный НПС: листа нет, примените вручную) |
| {label} {n} {kind} damage as a cost (HP {from} to {to}). | {label} {n} урона ({kind}) как плату (ОЗ {from} → {to}). |
| {label} {status} as a cost. | {label} {status} как плату. |
| {label} {n} uses of {item}. | {label} {n} исп. предмета {item}. |
| {label} 1 (natural 1). | {label} 1 (натуральная 1). |
| {spell} burns in the blood of {name}: Blood Oxidization +{add} ({n}). | {spell} жжёт кровь {name}: окисление крови +{add} ({n}). |
| Imbalance {n}: +{add} of it. | Дисбаланс {n}: из них +{add}. |
| Imbalance {n}: {spell} rolls against {dc}. | Дисбаланс {n}: {spell} бросает против {dc}. |
| {spell} rolls against {dc}. | {spell}: бросок против {dc}. |
| {spell} holds: Stabilization rises to {n}. | {spell} держится: Стабилизация растёт до {n}. |
| {spell} falters and is destroyed. | {spell} даёт сбой и уничтожается. |
| {spell} falters: Stabilization resets to {n} and it loses a use ({left} left). | {spell} даёт сбой: Стабилизация сбрасывается до {n}, теряется одно использование (осталось {left}). |
| {spell} lashes back: {n} {kind} damage to the {part}. | {spell} бьёт отдачей: {n} урона ({kind}) по части «{part}». |
| {source}: {name}. {text} | {source}: {name}. {text} |
| Called shot to the {part}. | Прицельный удар: {part}. |
| Generic attack: lands on the {part}. | Обычная атака, попадание: {part}. |
| Flanked and Deafened | Окружён и оглох |
| Unheard while flanking | Бесшумен при окружении |
| Cast with less AP | Сотворено с нехваткой ОД |
| Disengage | Отход |
| {name} is Charmed and cannot attack the one who charmed them. | {name} очарован и не может атаковать того, кто его очаровал. |
| No Manifestation is ready to be released. | Нет Проявления, готового к высвобождению. |
| Answer the Save against Dazed first. | Сначала сделайте спасбросок против статуса «Ошеломлён». |
| In a fight a Manifestation is cast first, then released. | В бою Проявление сначала сотворяется, а потом высвобождается. |
| Select at least one target first. | Сначала выберите хотя бы одну цель. |
| That Stance is not learned by this character. | Эта Стойка не изучена этим персонажем. |
| That Stance is an action on its own, not part of an attack. | Эта Стойка — самостоятельное действие, а не часть атаки. |
| An Improvised Action costs 1 or 2 AP. | Импровизированное действие стоит 1 или 2 ОД. |
| Choose a die from d4 to d12. | Выберите кубик от d4 до d12. |
| Set how much {what} gives. | Укажите, сколько даёт {what}. |
| Choose at least one effect. | Выберите хотя бы один эффект. |
| Choose Physical or Mental Defence. | Выберите физическую или ментальную защиту. |
| Choose the roll to make. | Выберите бросок. |
| {name} attacks with {weapon} | {name} атакует: {weapon} |
| {name} attacks. | {name} атакует. |
| Attack by {name} | Атака: {name} |
| {effect} on {name} is not added to the roll: the targets differ. Use Change on the card if it should count. | Эффект «{effect}» у цели {name} не учтён в броске: у целей он разный. Если он должен учитываться, используйте «Изменить» на карточке. |
| {name} uses the {stance} Stance: always band {band}, no roll. | {name} использует Стойку {stance}: всегда полоса {band}, без броска. |
| {name} uses the {stance} Stance: rolled {total}, band {band}. | {name} использует Стойку «{stance}»: выпало {total}, диапазон {band}. |
| {name} uses an Improvised Action ({ap} AP). | {name} использует импровизированное действие ({ap} ОД). |
| {name} uses an Improvised Action. | {name} использует импровизированное действие. |
| Invalid track. | Неверный трек. |
| That track no longer exists. | Этого трека больше нет. |
| Invalid playlist. | Неверный плейлист. |
| That playlist no longer exists. | Этого плейлиста больше нет. |
| That is not a YouTube video link. | Это не ссылка на видео YouTube. |
| At most {max} tracks per playlist. | Не более {max} треков в плейлисте. |
| The order must list every track once. | В порядке должен быть каждый трек ровно один раз. |
| Unknown repeat mode. | Неизвестный режим повтора. |
| Shuffle must be on or off. | Перемешивание должно быть включено или выключено. |
| Only the GM and the Display play music. | Музыку воспроизводят только мастер и экран стола. |
| Invalid position. | Неверное положение. |
| Too many Basic Actions. | Слишком много базовых действий. |
| {total} vs DC {dc}: success. | {total} против Сл {dc}: успех. |
| {total} vs DC {dc}: failure. | {total} против Сл {dc}: провал. |
| That Basic Action no longer exists. | Этого базового действия больше нет. |
| Not enough AP: this action costs {cost} and you have {have}. | Недостаточно ОД: это действие стоит {cost}, а у вас {have}. |
| Choose how to use {action} first. | Сначала выберите, как использовать {action}. |
| This character is not Grappled. | Этот персонаж не схвачен. |
| Nobody is set as the one grappling: take Grappled off by hand. | Не указано, кто удерживает: снимите состояние «Схвачен» вручную. |
| (temporary NPC: no sheet, judge by hand) | (временный НПС: листа нет, решите вручную) |
| {name} uses {action}. | {name} использует: {action}. |
| {name} tries to escape the {status}. | {name} пытается вырваться ({status}). |
| Invalid token. | Неверная фишка. |
| That token is no longer on the map. | Этой фишки больше нет на карте. |
| There is no active scene. | Нет активной сцены. |
| Add a picture first. | Сначала добавьте картинку. |
| That picture does not belong to this character. | Эта картинка не принадлежит этому персонажу. |
| Already on the map. | Уже на карте. |
| That is off the map. | Это за пределами карты. |
| Hidden must be true or false. | Значение «скрыт» должно быть «да» или «нет». |
| Leave out of combat must be true or false. | «Не участвует в бою» должно быть включено или выключено. |
| Height must be from 0 to {max} Spaces. | Высота должна быть от 0 до {max} клеток. |
| A height step is one Space up or down. | Высота меняется на одну клетку вверх или вниз. |
| This character has no Movement. | У этого персонажа нет движения. |
| Not enough AP left to move. | Не хватает ОД для движения. |
| {name} is {status} and cannot move. | {name}: {status}, не может двигаться. |
| This character is not Prone. | Этот персонаж не сбит с ног. |
| A step is one square in one of eight directions. | Шаг — одна клетка в одном из восьми направлений. |
| At most {max} drawings and templates. Clear some first. | Не более {max} рисунков и областей. Сначала очистите часть. |
| Invalid mark. | Неверная отметка. |
| That area is not on the map. | Этой области нет на карте. |
| Erase on the map. | Стирайте в пределах карты. |
| Invalid colour. | Неверный цвет. |
| Invalid line width. | Неверная толщина линии. |
| A line needs 2 to 500 points. | В линии должно быть от 2 до 500 точек. |
| Points must lie on the map. | Точки должны лежать на карте. |
| Unknown shape. | Неизвестная форма. |
| Size must be 1 to 60 squares. | Размер должен быть от 1 до 60 клеток. |
| Invalid direction. | Неверное направление. |
| Unknown kind of mark. | Неизвестный вид отметки. |
| Manifestation | Проявление |
| {name} begins to cast {manifestation} ({n} Turn(s)). | {name} начинает сотворять Проявление «{manifestation}» (Ходов: {n}). |
| {name} begins to cast a Manifestation ({n} Turn(s)). | {name} начинает сотворять Проявление (Ходов: {n}). |
| {name} stops casting the Manifestation. | {name} прерывает сотворение Проявления. |
| {name} is {status}: the Manifestation is broken. | {name}: {status}. Проявление прервано. |
| That Manifestation no longer exists. | Этого Проявления больше нет. |
| A Manifestation is started on your own turn. | Сотворение Проявления начинают в свой ход. |
| No Manifestation is being cast. | Проявление сейчас не сотворяется. |
| Manifestation of {name} | Проявление: {name} |
| Type a message first. | Сначала введите сообщение. |
| Messages can be at most {max} characters. | Сообщение может содержать не более {max} символов. |
| Choose from 1 to {max} dice. | Выберите от 1 до {max} кубиков. |
| The modifier is a whole number from -99 to 99. | Модификатор — целое число от -99 до 99. |
| Choose a colour. | Выберите цвет. |
| There are no characters on the map to fight. | На карте нет персонажей для боя. |
| That character is not in the combat. | Этого персонажа нет в бою. |
| Initiative must be a whole number. | Инициатива должна быть целым числом. |
| Combat has already begun. | Бой уже начался. |
| Combat has not begun. | Бой ещё не начался. |
| The order must list everyone in the combat exactly once. | В порядке должен быть каждый участник боя ровно один раз. |
| That character is already in the combat. | Этот персонаж уже в бою. |
| Surprised 2 | Застигнут врасплох 2 |
| {effect} ends. | Эффект «{effect}» заканчивается. |
| {name} takes {amount} damage from {source} ({detail}). HP {from} to {to}. | {name} получает урон {amount} от источника: {source} ({detail}). ОЗ {from} → {to}. |
| true damage | чистый урон |
| {name} is healed {n} by {source} ({detail}). HP {from} to {to}. | {name} исцеляется на {n} от источника: {source} ({detail}). ОЗ {from} → {to}. |
| {name} takes no damage from {source} ({detail}). | {name} не получает урона от источника: {source} ({detail}). |
| {name}'s stored action ({action}) goes unused. | Отложенное действие {name} ({action}) пропадает. |
| {name} starts with {ap} AP instead of {max} ({reasons}). | {name} начинает ход с {ap} ОД вместо {max} ({reasons}). |
| {name}'s Manifestation is ready to be released this turn. | {name}: Проявление готово, его можно высвободить в этот ход. |
| {name} keeps casting the Manifestation: Turn {n} of {turns}. | {name} продолжает сотворять Проявление: Ход {n} из {turns}. |
| {name}'s Manifestation is broken: not enough AP to keep casting. | {name}: Проявление прервано, не хватает ОД, чтобы продолжать. |
| That token is left out of combat. | Этот жетон не участвует в бою. |
| Props cannot fight. | Объекты не могут сражаться. |
| That contest is no longer waiting. | Это состязание больше не ждёт. |
| Pick one of the rolls. | Выберите один из бросков. |
| Ends | Заканчивается |
| Pushed {n} Spaces: move the token. | Отброшен на {n} клет.: передвиньте фишку. |
| {user} {a} vs {name} ({roll}) {b}: {user} wins. | {user} {a} против {name} ({roll}) {b}: побеждает {user}. |
| {user} {a} vs {name} ({roll}) {b}: {name} holds. | {user} {a} против {name} ({roll}) {b}: {name} устоял. |
| {name} is {status}: {user} wins with no roll. | {name}: {status}. {user} побеждает без броска. |
| {user} {a}: the answer of {name} counts again. | {user} {a}: ответ {name} засчитан снова. |
| {user} {a}: waiting for {name} to contest. | {user} {a}: ждём защиты {name}. |
| Give the counter a name. | Назовите счётчик. |
| A counter has from {min} to {max} pips. | У счётчика от {min} до {max} делений. |
| Invalid counter. | Неверный счётчик. |
| That counter no longer exists. | Этого счётчика больше нет. |
| A character can have at most {n} counters. | У персонажа может быть не больше {n} счётчиков. |
| A counter moves one pip at a time. | Счётчик сдвигается на одно деление за раз. |
| That Effect no longer exists. | Этого эффекта больше нет. |
| That Effect is no longer running. | Этот эффект уже не действует. |
| A wound ends when its damage is healed. | Рана проходит, когда её урон вылечен. |
| Too many Effects. | Слишком много эффектов. |
| Refreshes | Обновляет |
| {label} {effect} (started again). | {label} {effect} (начат заново). |
| {label} {effect}. | {label} {effect}. |
| That card can no longer be reverted. | Эту карточку больше нельзя отменить. |
| That card has already been reverted. | Эта карточка уже отменена. |
| Give the lane a name. | Назовите колонку. |
| A lane is for Everyone or for the GM only. | Колонка видна всем или только мастеру. |
| Write something first. | Сначала напишите что-нибудь. |
| A note can be at most {max} characters. | Заметка может быть не длиннее {max} символов. |
| Choose one of the five colours. | Выберите один из пяти цветов. |
| Invalid lane. | Неверная колонка. |
| That lane no longer exists. | Этой колонки больше нет. |
| Invalid note. | Неверная заметка. |
| That note no longer exists. | Этой заметки больше нет. |
| The board can have at most {n} lanes. | На доске может быть не больше {n} колонок. |
| A lane moves one place at a time. | Колонка сдвигается на одно место за раз. |
| The board can have at most {n} notes. | На доске может быть не больше {n} заметок. |
| The Display Screen has no Events board. | У экрана стола нет доски событий. |
| Only its author or the GM can change this note. | Эту заметку может изменить только её автор или мастер. |
| Invalid folder. | Неверная папка. |
| That folder no longer exists. | Этой папки больше нет. |
| A folder cannot be moved inside itself. | Папку нельзя переместить внутрь самой себя. |
| Move or delete what is inside this folder first. | Сначала переместите или удалите содержимое папки. |
| {name} falls into a deep coma: Blood Oxidization is over the limit. | {name} впадает в глубокую кому: окисление крови сверх предела. |
| {name} dissolves in acid: Blood Oxidization is over double the limit. | {name} растворяется в кислоте: окисление крови сверх двойного предела. |
| {name} wakes from the coma. | {name} выходит из комы. |
| {name} dies of Exhaustion ({n} stacks). | {name} умирает от Истощения ({n} ур.). |
| {name} lets blood: 1 Rest Point for 1 Blood Oxidization ({ox} left). | {name} пускает кровь: 1 очко отдыха за 1 окисление крови (осталось {ox}). |
| {name} lets blood: {hp} HP for 1 Blood Oxidization ({ox} left). | {name} пускает кровь: {hp} ОЗ за 1 окисление крови (осталось {ox}). |
| Healing | Лечение |
| {name}: the wound {wound} is healed. | {name}: рана {wound} вылечена. |
| {name} takes a Long Rest: {n} Rest Points spent for {hp} HP, and 1 Rest Point back at the end ({rp} left). | {name} отдыхает долго: {n} очков отдыха потрачено на {hp} ОЗ, и 1 очко отдыха вернулось в конце (осталось {rp}). |
| {name} takes a Short Rest: {n} Rest Points spent for {hp} HP ({rp} left). | {name} отдыхает коротко: {n} очков отдыха потрачено на {hp} ОЗ (осталось {rp}). |
| {name} reached {gate} on {counter}: {text} | {name} достигает Врат «{gate}» на счётчике «{counter}»: {text} |
| {name} reached {gate} on {counter}. | {name} достигает Врат «{gate}» на счётчике «{counter}». |
| The Display Screen has no chat. | У экрана стола нет чата. |
| Choose who you are first. | Сначала выберите, кто вы. |
| That character no longer exists. | Этого персонажа больше нет. |
| You cannot change that character. | Вы не можете изменять этого персонажа. |
| That character is not available. | Этот персонаж недоступен. |
| Only a player or the GM has a colour. | Цвет есть только у игрока или мастера. |
| {name} is immune to {status} ({effect}). | {name}: иммунитет к статусу «{status}» ({effect}). |
| Only the GM can change that. | Это может менять только ГМ. |
| Choose a different character. | Выберите другого персонажа. |
| The GM transfers items directly. | Мастер передаёт предметы напрямую. |
| You can only trade with another PC. | Обмениваться можно только с другим игроком. |
| That item no longer exists. | Этого предмета больше нет. |
| That offer is no longer available. | Это предложение больше недоступно. |
| Only the receiving player can answer. | Ответить может только получающий игрок. |
| Help Dice can only be added to one of the last 5 rolls. | Кубики помощи можно добавить только к одному из последних 5 бросков. |
| Those Help Dice are not available. | Эти кубики помощи недоступны. |
| That is not a valid value for this setting. | Недопустимое значение для этой настройки. |
| {name} is Petrified and takes no new statuses. | {name} окаменел и не получает новых статусов. |
| Pick who put this status on. | Выберите, кто наложил этот статус. |
| Set how many Spaces the tether allows. | Укажите, на сколько клеток позволяет привязь. |
| This character has no token on the map to tether. | У этого персонажа нет фишки на карте для привязи. |
| Pick what it is tethered to. | Выберите, к чему он привязан. |
| This status has no Save, so it cannot be Repeated. | У этого статуса нет спасброска, поэтому он не может быть повторяющимся. |
| A Repeated status needs a DC for its Save. | Повторяющемуся статусу нужна Сл для спасброска. |
| That Save is no longer waiting. | Этот спасбросок больше не ожидается. |
| Only an Elf can pay with Rest Points. | Только эльф может платить очками отдыха. |
| No Rest Points left. | Очков отдыха не осталось. |
| There is no Blood Oxidization to let out. | Нет окисления крови, которое можно выпустить. |
| Letting blood would take HP to 0 or below. | Кровопускание опустит ОЗ до 0 или ниже. |
| Letting blood in combat costs {n} AP. | Кровопускание в бою стоит {n} ОД. |
| Unknown body part. | Неизвестная часть тела. |
| There is no healing to place. | Нет лечения для распределения. |
| Choose which wound to heal. | Выберите, какую рану лечить. |
| Nothing to heal there. | Там нечего лечить. |
| Nothing to take back. | Нечего отменять. |
| Something else changed since then; it cannot be taken back. | С тех пор что-то изменилось; это нельзя отменить. |
| Choose a Short Rest or a Long Rest. | Выберите короткий или долгий отдых. |
| You can spend from 0 to {n} Rest Points now. | Сейчас можно потратить от 0 до {n} очков отдыха. |
| Choose a picture to crop. | Выберите картинку для кадрирования. |
| {name}: {status} | {name}: {status} |
| {helper} adds a Help Die (d{sides}: {n}) to the roll of {name}: now {total}. | {helper} добавляет кубик помощи (d{sides}: {n}) к броску {name}: теперь {total}. |
| No image was sent. | Изображение не было отправлено. |
| Images can be at most {mb} MB after resizing. | После уменьшения изображение может занимать не более {mb} МБ. |
| Only PNG, JPEG and WebP images are accepted. | Принимаются только изображения PNG, JPEG и WebP. |
| {name} uses {item} ({left} left). | {name} использует: {item} (осталось {left}). |
| The spell {name} has been used since it was crafted, so crafting cannot be reverted. | Заклинание {name} уже применялось после создания, поэтому создание нельзя отменить. |
| Unknown lock. | Неизвестная блокировка. |
| That part of the Arcane tab is locked. | Эта часть вкладки Аркана заблокирована. |
| A name is required. | Нужно указать имя. |
| Too many cards. | Слишком много карт. |
| Too many Manifestations. | Слишком много Проявлений. |
| Nothing to grant. | Нечего выдавать. |
| {name} is at its maximum. | {name}: уже максимум. |
| That bar no longer exists. | Этой шкалы больше нет. |
| {name} is already full. | {name}: шкала уже заполнена. |
| Unknown bar. | Неизвестная шкала. |
| The size of the bar must stay above its points. | Размер шкалы должен быть больше набранных очков. |
| Too many bars. | Слишком много шкал. |
| Only player characters have Progress. | Прогресс есть только у персонажей игроков. |
| That reaction is no longer waiting. | Эта реакция больше не ожидается. |
| That character was not asked. | Этого персонажа не спрашивали. |
| Only a PC has a Relationships board. | Доска отношений есть только у персонажа игрока. |
| Only the GM can put an NPC on the board. | Только мастер может добавить NPC на доску. |
| Choose one of the arrow colours. | Выберите один из цветов стрелки. |
| Invalid card. | Неверная карточка. |
| That card no longer exists. | Этой карточки больше нет. |
| Invalid arrow. | Неверная стрелка. |
| That arrow no longer exists. | Этой стрелки больше нет. |
| A board can have at most {n} cards. | На доске может быть не больше {n} карточек. |
| That character is already on the board. | Этот персонаж уже на доске. |
| Give the person a name. | Дайте человеку имя. |
| The character itself stays on its board. | Сам персонаж всегда остаётся на своей доске. |
| An arrow joins two different cards. | Стрелка соединяет две разные карточки. |
| A board can have at most {n} arrows. | На доске может быть не больше {n} стрелок. |
| {label}: {total} vs DC {dc}. | {label}: {total} против Сл {dc}. |
| That card is being changed right now. | Эту карточку сейчас уже изменяют. |
| That card cannot be changed. | Эту карточку нельзя изменить. |
| There is nothing to rewind. | Нечего отменять. |
| Advantage levels must be a whole number from -{max} to {max}. | Уровни преимущества должны быть целым числом от -{max} до {max}. |
| Names can be at most {max} characters. | Имя может содержать не более {max} символов. |
| Invalid id. | Неверный идентификатор. |
| Type must be PC or NPC. | Тип должен быть «Игрок» или «НПС». |
| Type the exact name to confirm deletion. | Введите точное имя для подтверждения удаления. |
| Resisted | Устоял |
| {status} ({duration}) | {status} ({duration}) |
| Immune to {status} ({effect}). | Иммунитет к статусу «{status}» ({effect}). |
| a wound on the {part} | рана ({part}) |
| {save} against {status}: fails on its own ({by}). | {save} против {status}: автоматический провал ({by}). |
| {save} against {status}: {total} vs DC {dc}, {result}. | {save} против {status}: {total} против Сл {dc}, {result}. |
| No wound: the damage stays plain damage on the {part}. | Раны нет: урон остаётся обычным уроном ({part}). |
| {status}: {save} against DC {dc}, the answer of {name} counts again. | {status}: {save} против Сл {dc}, ответ {name} засчитан снова. |
| {status}: {save} against DC {dc}, waiting for {name}. | {status}: {save} против Сл {dc}, ждём {name}. |
| {name} is Petrified and takes no new statuses ({status}). | {name} окаменел и не получает новых статусов ({status}). |
| dazed | Ошеломлён |
| {name} (copy) | {name} (копия) |
| GM only. | Только для мастера. |
| That token is not on the map. | Этой фишки нет на карте. |
| Only a Card can be shown to everyone. | Всем можно показать только заставку. |
| Only the GM or the Display can change a size. | Менять размер могут только мастер и экран стола. |
| This character has no Portrait yet. | У этого персонажа ещё нет портрета. |
| The Portrait is already one of the Pictures. | Портрет уже есть среди картинок. |
| The Display Screen cannot summon. | Экран стола не может вызывать персонажей. |
| You can only summon your own character. | Вы можете вызвать только своего персонажа. |
| Silhouette must be true or false. | Силуэт должен быть включён или выключен. |
| Only the GM can make a silhouette. | Силуэт может сделать только ГМ. |
| Only the GM can choose the script of a name. | Только мастер может выбрать письмо для имени. |
| Unknown script. | Неизвестное письмо. |
| You can only dismiss your own character. | Вы можете убрать только своего персонажа. |
| Only the GM or the Display can change a figure. | Менять фигуру могут только мастер и экран стола. |
| You can only move your own character. | Вы можете двигать только своего персонажа. |
| Only the GM or the Display can change that. | Это может менять только ГМ или Экран. |
| Only the GM or the Display can remove a token. | Убирать фишку могут только мастер и экран стола. |
| You can only change the height of your own character. | Вы можете менять высоту только своего персонажа. |
| You can only move your own character by dragging. | Перетаскивать можно только своего персонажа. |
| That token is not on the active map. | Этой фишки нет на активной карте. |
| You cannot move that. | Вы не можете это двигать. |
| Only a player or the GM can target. | Выбирать цели может только игрок или мастер. |
| There is no combat. | Боя нет. |
| A combat is already running. | Бой уже идёт. |
| You cannot roll for that. | Вы не можете бросать за него. |
| Initiative is already rolled. Ask the GM to change it. | Инициатива уже брошена. Попросите мастера изменить её. |
| Only the GM or the player whose turn it is can end it. | Закончить ход могут только мастер или игрок, чей сейчас ход. |
| That turn is already over. | Этот ход уже закончился. |
| Only the GM or the Display can draw. | Рисовать могут только мастер и экран стола. |
| Only the GM or the Display can move areas. | Перемещать области могут только ГМ или Экран. |
| Only the GM or the Display can erase. | Стирать могут только мастер и экран стола. |
| Only the GM or the Display can clean the map. | Очищать карту могут только мастер и экран стола. |
| Only the GM or the Display can ping. | Ставить метки могут только мастер и экран стола. |
| Ping the map. | Поставьте метку на карте. |
| Move of {name} | Перемещение: {name} |
| Round {round}: {name}'s turn. | Раунд {round}: ход — {name}. |
| {status} ends. | {status} заканчивается. |
| The Manifestation was not released in time and is lost. | Проявление не высвободили вовремя, и оно пропало. |
| With the Help Die the Save is made: {status} ends. | С кубиком помощи спасбросок пройден: {status} заканчивается. |
| End of turn | Конец хода |
| The Manifestation is no longer cast: the fight is over. | Проявление больше не сотворяется: бой окончен. |
| Combat ends after {n} round(s). | Бой окончен (раундов: {n}). |
| Combat cancelled. | Бой отменён. |
| {name} rolls Initiative: {n}. | {name} бросает инициативу: {n}. |
| Combat begins. Roll for Initiative. | Бой начинается. Бросайте инициативу. |
| Combat begins. Round 1. | Бой начинается. Раунд 1. |
| A note is a Note or a Card. | Заметка бывает заметкой или заставкой. |
| A Card needs a title. | Заставке нужен заголовок. |
| A scene can have at most {n} notes. | У сцены может быть не больше {n} заметок. |
| Choose a character or a temp NPC. | Выберите персонажа или временного НПС. |
| Invalid picture. | Неверная картинка. |
| That picture no longer exists. | Этой картинки больше нет. |
| At most {max} pictures each. | Не более {max} картинок у каждого. |
| Size must be from 1 to {max} squares. | Размер должен быть от 1 до {max} клеток. |
| Invalid scene. | Неверная сцена. |
| That scene no longer exists. | Этой сцены больше нет. |
| Unknown fit. | Неизвестный способ вписывания. |
| Unknown mode. | Неизвестный режим. |
| The picture has an unusable shape. | У картинки неподходящая форма. |
| That grid does not fit. | Такая сетка не подходит. |
| That grid leaves no room on the picture. | При такой сетке на картинке не остаётся места. |
| Invalid stage entry. | Неверная запись сцены. |
| That character is no longer on stage. | Этого персонажа больше нет на сцене. |
| Already on stage. | Уже на сцене. |
| That spot is too far from the scene. | Это место слишком далеко от сцены. |
| Size must be between {min} and {max}. | Размер должен быть от {min} до {max}. |
| Stat | Характеристика |
| Combat Mastery | Боевое мастерство |
| Mastery tier | Уровень мастерства |
| Unknown field. | Неизвестное поле. |
| Only NPCs can be Minions. | Приспешниками могут быть только НПС. |
| Minion must be true or false. | Значение «приспешник» должно быть «да» или «нет». |
| Only NPCs have a race. | Раса есть только у НПС. |
| Unknown race. | Неизвестная раса. |
| Unknown sign. | Неизвестный знак. |
| Invalid weapon. | Неверное оружие. |
| Invalid resistance. | Неверное сопротивление. |
| Text can be at most {max} characters. | Текст может содержать не более {max} символов. |
| Too many features. | Слишком много особенностей. |
| Unknown action. | Неизвестное действие. |
| Too many items. | Слишком много предметов. |
| A spell item changes with its spell, on the Arcane tab. | Предмет-заклинание меняется вместе с заклинанием, на вкладке «Аркана». |
| {name} has no uses. | У {name} нет использований. |
| Invalid states. | Неверные состояния. |
| Invalid state. | Неверное состояние. |
| A spell item cannot be equipped. | Предмет-заклинание нельзя надеть. |
| This item cannot be equipped. | Этот предмет нельзя надеть. |
| That hand cannot hold anything until its wound heals. | Эта рука ничего не удержит, пока рана не заживёт. |
| Take off {names} first. | Сначала снимите: {names}. |
| A spell is cast from the Arcane tab. | Заклинание применяется с вкладки «Аркана». |
| No uses left. | Использований не осталось. |
| A spell item cannot be copied. | Предмет-заклинание нельзя скопировать. |
| That attack cannot be saved as a preset. | Эту атаку нельзя сохранить как пресет. |
| Too many presets. | Слишком много пресетов. |
| A character holds at most {max} Help Dice. | У персонажа не больше {max} кубиков помощи. |
| That die is no longer there. | Этого кубика уже нет. |
| Too many spells. | Слишком много заклинаний. |
| Unknown list. | Неизвестный список. |
| Spell crafting, Circle 1 (Magic Roll) | Создание заклинания, Круг 1 (бросок Магии) |
| Spell crafting, Circle 2 (Magic Roll) | Создание заклинания, Круг 2 (бросок Магии) |
| Spell crafting, Circle 3 (Magic Roll) | Создание заклинания, Круг 3 (бросок Магии) |
| Spell crafting, Circle 4 (Magic Roll) | Создание заклинания, Круг 4 (бросок Магии) |
| Spell crafting, Circle 5 (Magic Roll) | Создание заклинания, Круг 5 (бросок Магии) |
| Spell crafting, Circle 6 (Magic Roll) | Создание заклинания, Круг 6 (бросок Магии) |
| Spell crafting, Circle 7 (Magic Roll) | Создание заклинания, Круг 7 (бросок Магии) |
| Spell crafting, Circle 8 (Magic Roll) | Создание заклинания, Круг 8 (бросок Магии) |
| Spell crafting, Circle 9 (Magic Roll) | Создание заклинания, Круг 9 (бросок Магии) |
| Spell crafting (Magic Roll) | Создание заклинания (бросок Магии) |
| That spell no longer exists. | Этого заклинания больше нет. |
| That draft no longer exists. | Этого черновика больше нет. |
| You need {need} {stone} stones and have {have}. | Нужно камней ({stone}): {need}, у вас {have}. |
| A destroyed spell cannot be changed. | Уничтоженное заклинание изменить нельзя. |
| This spell's runes follow its draft: change the draft instead. | Руны этого заклинания следуют его черновику: измените черновик. |
| That spell is already learned. | Это заклинание уже выучено. |
| Only the one who made a spell can learn it. | Выучить заклинание может только его создатель. |
| The tattoo would cover {n}% of the body, over 100%. | Татуировка покрыла бы {n}% тела, больше 100%. |
| Crafts | Создаёт |
| Learns | Выучивает |
| {label} {spell}. | {label} {spell}. |
| {name} crafts a spell. | {name} создаёт заклинание. |
| {label} {spell}: a tattoo covering {n}% of the body. | {label} {spell}: татуировка покрывает {n}% тела. |
| {name} learns a spell. | {name} изучает заклинание. |
| That Stance no longer exists. | Этой Стойки больше нет. |
| That Stance goes with an attack. | Эта Стойка используется с атакой. |
| Stance roll {total}: {band}. | Бросок Стойки {total}: {band}. |
| No Stance roll: always {band}. | Без броска Стойки: всегда {band}. |
| Kept for the next attack this turn: {list}. | Сохранено для следующей атаки в этот ход: {list}. |
| {name} uses a Stance. | {name} использует Стойку. |
| Too many Stances. | Слишком много Стоек. |
| A base Stance cannot be deleted. | Базовую Стойку нельзя удалить. |
| {name} is {status} and cannot act. | {name}: {status}, не может действовать. |
| {name} is casting a Manifestation and can do nothing else until it is ready. | {name} сотворяет Проявление и ничего другого делать не может, пока оно не готово. |
| {name} is Terrified: it can only Move away or Dodge. | {name} охвачен ужасом: может только отступать или уклоняться. |
| {name} stores {action} ({ap} AP): {trigger} | {name} откладывает {action} ({ap} ОД): {trigger} |
| A Manifestation is cast, not stored. | Проявление сотворяют, его нельзя отложить. |
| Nothing to store. | Нечего откладывать. |
| There is no stored action to release. | Нет отложенного действия, которое можно выпустить. |
| Wound roll for a Critical Hit, 7 + d3: {index}. | Бросок раны при критическом попадании, 7 + d3: {index}. |
| Wound roll 2d10, the worse counts: {a} and {b}, so {index}. | Бросок раны 2d10, считается худший: {a} и {b}, итого {index}. |
| Wound roll d10: {index}. | Бросок раны d10: {index}. |
| Wound on the {part}: {wound} ({n} damage). {text} | Рана ({part}): {wound} (урон {n}). {text} |
| Choose a weapon first. | Сначала выберите оружие. |
| Hold {name} to attack with it. | Возьмите {name} в руку, чтобы атаковать. |
| That Enhancement no longer exists. | Этого усиления больше нет. |
| Each Enhancement is listed once; set how many times to use it. | Каждое усиление указывается один раз; задайте, сколько раз его использовать. |
| {name} can be used at most {max} times per attack. | {name} можно использовать не более {max} раз за атаку. |
| It is already an Automatic Critical Hit ({source}): {name} would change nothing. | Это уже Автоматическое критическое попадание ({source}): «{name}» ничего не изменит. |
| An item this Enhancement needs is no longer on the sheet. | Предмета, который нужен этому усилению, больше нет на листе. |
| {name} has {have} uses left and this attack needs {need}. | У предмета {name} осталось {have} исп., а атаке нужно {need}. |
| That is too much AP for one attack. | Это слишком много ОД для одной атаки. |
| Dodge | Уклонение |
| The next attack made against you before your next turn starts has Disadvantage. | Следующая атака против вас до начала вашего следующего хода совершается с помехой. |
| Full Dodge | Полное уклонение |
| Every attack made against you until your next turn starts has Disadvantage. | Каждая атака против вас до начала вашего следующего хода совершается с помехой. |
| Opportunity Attacks against you have Disadvantage until your next turn starts. | Атаки по возможности против вас совершаются с помехой до начала вашего следующего хода. |
| Opportunity Attacks against you have Disadvantage. | Атаки по возможности против вас совершаются с помехой. |
| Feinted | Обманут |
| The next attack against you before the start of the feinter's next turn has Advantage and deals 1 more damage. | Следующая атака против вас до начала следующего хода обманувшего получает преимущество и наносит на 1 урона больше. |
| Full Disengage | Полный отход |
| You are immune to Opportunity Attacks until your next turn starts. | Вы неуязвимы для атак по возможности до начала вашего следующего хода. |
| Immune to Opportunity Attacks. | Неуязвим для атак по возможности. |
| Make an attack from the footer of the Arcane tab. Its AP is the cost of the weapon and the Enhancements you choose. | Совершите атаку из нижней панели вкладки «Тайное». Её ОД — это цена оружия и выбранных усилений. |
| Spend 1 AP to move up to your Movement in Spaces. Use the D-pad or drag your token; the AP is spent for you. | Потратьте 1 ОД, чтобы переместиться на расстояние до вашего Движения в клетках. Используйте крестовину или перетащите фишку; ОД тратится само. |
| Spend AP to cast a crafted spell: choose it as the weapon in the Magic tab and attack. | Потратьте ОД, чтобы применить созданное заклинание: выберите его оружием во вкладке «Магия» и атакуйте. |
| Spend 1 AP: the next attack made against you before the start of your next turn has Disadvantage. | Потратьте 1 ОД: следующая атака против вас до начала вашего следующего хода совершается с помехой. |
| Spend 2 AP: all attacks made against you until the start of your next turn have Disadvantage. | Потратьте 2 ОД: все атаки против вас до начала вашего следующего хода совершаются с помехой. |
| Spend 1 AP: Opportunity Attacks against you have Disadvantage until the start of your next turn. | Потратьте 1 ОД: атаки по возможности против вас совершаются с помехой до начала вашего следующего хода. |
| Spend 2 AP: you are immune to Opportunity Attacks until the start of your next turn. | Потратьте 2 ОД: вы неуязвимы для атак по возможности до начала вашего следующего хода. |
| Spend 1 AP to hide from creatures that cannot see you. Roll against their Awareness; on a success you become Hidden (add the status). | Потратьте 1 ОД, чтобы скрыться от существ, которые вас не видят. Бросьте против их Внимательности; при успехе вы Скрыты (добавьте состояние). |
| Spend 1 AP to give another creature a d8 Help Die until the start of your next turn. Select the creature first. | Потратьте 1 ОД, чтобы дать другому существу кубик помощи d8 до начала вашего следующего хода. Сначала выберите существо. |
| Object | Предмет |
| Spend 1 AP to drink or give a potion, work a lock or a mechanism, or hand an item to another creature. | Потратьте 1 ОД, чтобы выпить или дать зелье, открыть замок или механизм либо передать предмет другому существу. |
| Feint | Финт |
| Spend 1 AP and roll against the target's Awareness. On a success the next attack against the target before the start of your next turn has Advantage and +1 damage. | Потратьте 1 ОД и бросьте против Внимательности цели. При успехе следующая атака по цели до начала вашего следующего хода совершается с преимуществом и наносит +1 урона. |
| Taunt | Провокация |
| Spend 1 AP to taunt a creature that can see or hear you within 10 Spaces. Roll against its Mental Save; on a success it is Taunted for 1 Round. | Потратьте 1 ОД, чтобы спровоцировать существо, которое видит или слышит вас, в пределах 10 клеток. Бросьте против его ментального спасброска; при успехе оно Спровоцировано на 1 раунд. |
| Intimidate | Запугивание |
| Spend 1 AP to intimidate a creature that can see or hear you within 10 Spaces. Roll against its Mental Save; on a success it is Intimidated until the end of your next turn. | Потратьте 1 ОД, чтобы запугать существо, которое видит или слышит вас, в пределах 10 клеток. Бросьте против его ментального спасброска; при успехе оно Запугано до конца вашего следующего хода. |
| Grapple | Захват |
| With a free hand, spend 1 AP to grab a creature within 1 Space. Roll against its Body Movement or Weight Manipulation; on a success it is Grappled. | Свободной рукой потратьте 1 ОД, чтобы схватить существо в пределах 1 клетки. Бросьте против его Движения тела или Управления весом; при успехе оно Схвачено. |
| Shove | Толчок |
| Spend 1 AP to push a creature within 1 Space. Roll against its Body Movement or Weight Manipulation; on a success it is pushed 1 Space (1 more for every 5 over), or knocked Prone instead. | Потратьте 1 ОД, чтобы толкнуть существо в пределах 1 клетки. Бросьте против его Движения тела или Управления весом; при успехе оно отброшено на 1 клетку (на 1 больше за каждые 5 сверх) или сбито с ног. |
| Push | Оттолкнуть |
| Knock Prone | Сбить с ног |
| Tackle | Бросок в ноги |
| After moving at least 2 Spaces in a straight line, spend 1 AP to tackle a creature your size or smaller. Roll against its Body Movement or Weight Manipulation; on a success you Grapple it and you both fall Prone. | Пройдя не менее 2 клеток по прямой, потратьте 1 ОД, чтобы сбить существо вашего размера или меньше. Бросьте против его Движения тела или Управления весом; при успехе вы схватываете его, и вы оба падаете. |
| Throw | Бросок предмета |
| Spend 1 AP to throw an object, or a creature you have Grappled. The distance depends on your Strength; a throw at a target is a ranged attack. | Потратьте 1 ОД, чтобы бросить предмет или схваченное вами существо. Дальность зависит от вашей Силы; бросок в цель — дальняя атака. |
| Disarm | Обезоруживание |
| Spend 1 AP to make an attack roll against a creature's Body Movement, Weight Manipulation or Fine Motor Skills (its choice). On a success the object it holds falls within 1 Space. | Потратьте 1 ОД и совершите бросок атаки против Движения тела, Управления весом или Мелкой моторики существа (на его выбор). При успехе предмет в его руках падает в пределах 1 клетки. |
| Analyze Creature | Изучить существо |
| Spend 1 AP to recall or discern information about a creature you can see or hear. Roll a DC 10 Symbolism check; each 5 over teaches one more statistic. | Потратьте 1 ОД, чтобы вспомнить или разглядеть сведения о существе, которое вы видите или слышите. Бросьте проверку Символизма со сложностью 10; каждые 5 сверх открывают ещё один показатель. |
| Statistics learned: {n}. | Узнано характеристик: {n}. |
| Calm Animal | Успокоить животное |
| Spend 1 AP to beguile a beast that can see or hear you. Roll against its Mental Save; on a success it is Taunted by you for 1 minute. | Потратьте 1 ОД, чтобы очаровать зверя, который видит или слышит вас. Бросьте против его ментального спасброска; при успехе он Спровоцирован вами на 1 минуту. |
| Combat Insight | Боевая проницательность |
| Spend 1 AP to discern what a creature will do on its next turn. Roll against its Likability or Fine Motor Skills; on a success you learn whether it attacks, casts or flees. | Потратьте 1 ОД, чтобы угадать, что существо сделает в свой следующий ход. Бросьте против его Обаяния или Мелкой моторики; при успехе вы узнаёте, будет ли оно атаковать, колдовать или бежать. |
| Conceal | Спрятать предмет |
| Spend 1 AP to hide an object on yourself or nearby. Roll Fine Motor Skills against the Awareness of creatures that can see you; on a success it is Hidden from those you beat. | Потратьте 1 ОД, чтобы спрятать предмет на себе или рядом. Бросьте Мелкую моторику против Внимательности существ, которые вас видят; при успехе предмет Скрыт от тех, кого вы превзошли. |
| Investigate | Исследовать |
| Spend 1 AP to uncover a concealed object, a secret compartment or the function of a mechanism within 1 Space. Roll Awareness against the concealing roll or a DC. | Потратьте 1 ОД, чтобы найти спрятанный предмет, тайник или понять действие механизма в пределах 1 клетки. Бросьте Внимательность против броска сокрытия или сложности. |
| Spend 1 AP to locate hidden creatures and concealed objects in your line of sight. Roll Awareness against their hiding roll. | Потратьте 1 ОД, чтобы найти скрытых существ и спрятанные предметы в поле зрения. Бросьте Внимательность против их броска сокрытия. |
| Medicine | Медицина |
| Spend 1 AP to tend to a creature you touch. Roll a DC 10 Symbolism check. Success: you stop its Bleeding or stabilize it; each 5 over gives it 1 Temp HP. | Потратьте 1 ОД, чтобы помочь существу, которого вы касаетесь. Бросьте проверку Символизма со сложностью 10. При успехе вы останавливаете его Кровотечение или стабилизируете его; каждые 5 сверх дают ему 1 врем. ОЗ. |
| Pass Through | Пройти сквозь |
| Spend 1 AP to move through the Space of a hostile creature within 1 size of you. Roll against it; on a success its Space is difficult terrain for you (no penalty if you beat it by 5). | Потратьте 1 ОД, чтобы пройти через клетку враждебного существа, отличающегося от вас не более чем на 1 размер. Бросьте против него; при успехе его клетка для вас — труднопроходимая местность (без штрафа, если вы превзошли его на 5). |
| Extend Jump | Дальний прыжок |
| When you jump, spend 1 AP to increase the distance. Roll a DC 10 Body Movement check: on a failure +1, on a success +2, and +1 more for every 5 over. | Прыгая, потратьте 1 ОД, чтобы увеличить дальность. Бросьте проверку Движения тела со сложностью 10: при провале +1, при успехе +2 и ещё +1 за каждые 5 сверх. |
| Jump distance +{n} Spaces. | Дальность прыжка +{n} клет. |
| Head | Голова |
| Chest | Грудь |
| Left Hand | Левая рука |
| Right Hand | Правая рука |
| Left Leg | Левая нога |
| Right Leg | Правая нога |
| Constant | Постоянно |
| On attacks against the holder | При атаках на носителя |
| On attacks to its parts | При атаках по его частям тела |
| Critical Hit ({severity}) | Критическое попадание ({severity}) |
| Consumption: heals {n} | Поглощение: лечит на {n} |
| Immune | Иммунитет |
| Resistance {flat}: {v} | Сопротивление {flat}: {v} |
| Half: {v} | Половина: {v} |
| Double: {v} | Двойной: {v} |
| Effects {n}: {v} | Эффекты {n}: {v} |
| Until end of turn | До конца хода |
| Until start of next turn | До начала следующего хода |
| 1 Minute | 1 минута |
| Long | Долгий |
| Rolls | Броски |
| Against the bearer | Против носителя |
| Movement, AP and HP | Движение, ОД и ОЗ |
| Damage, Crit and DC | Урон, крит и сложность |
| Saves against a status | Спасброски против статуса |
| Starts with | В начале |
| All rolls | Все броски |
| All Attribute rolls | Все проверки характеристик |
| All Saves | Все спасброски |
| All Skill rolls | Все проверки навыков |
| All Combat Mastery rolls | Все проверки боевого мастерства |
| All attacks | Все атаки |
| Weapon attacks | Атаки оружием |
| Magic attacks | Магические атаки |
| Manifest attacks | Атаки проявления |
| Initiative | Инициатива |
| Checks the next one: above 0, the Then side counts, otherwise the Else side. | Проверяет следующее: больше 0 - считается часть после То, иначе часть после Иначе. |
| Starts what counts when the If is above 0. | Начинает то, что считается, когда Если больше 0. |
| Starts what counts when the If is not above 0. Without it: 0. | Начинает то, что считается, когда Если не больше 0. Без неё: 0. |
| Takes the smaller of its two sides, whatever the sign. | Берёт меньшую из двух сторон, знак не важен. |
| Adds its two sides. | Складывает две стороны. |
| 0 when its two sides are equal, otherwise minus their difference. | 0, когда две стороны равны, иначе их разница со знаком минус. |
| The left side minus the right side. | Левая сторона минус правая. |
| The right side minus the left side. | Правая сторона минус левая. |
| Turns the sign of the next one around. | Меняет знак следующего. |
| Keeps the left side when the right side is not 0, otherwise 0. | Оставляет левую сторону, когда правая не 0, иначе 0. |
| Starts a group that counts as one. | Начинает группу, которая считается как одно целое. |
| Ends the group. | Закрывает группу. |
| Splits the row: each part is balanced on its own. | Делит ряд: каждая часть уравновешивается отдельно. |
| Makes the next one positive. | Делает следующее положительным. |
| Makes the next one negative. | Делает следующее отрицательным. |
| Doubles the next one. | Удваивает следующее. |
| Halves the next one, toward 0. | Делит следующее пополам, в сторону 0. |
| The next one counts as 0. | Следующее считается за 0. |
| Repeats the one before it. | Повторяет предыдущее. |
| Makes the next one 1, with its sign. | Делает следующее единицей с его знаком. |
| Makes the next one bigger by 1, away from 0. | Увеличивает следующее на 1, в сторону от 0. |
| Raises the next one to the next even number, away from 0. | Доводит следующее до ближайшего чётного числа, в сторону от 0. |
| This [ has no ]. | У этой [ нет ]. |
| This ] has no [. | У этой ] нет [. |
| {rune} needs something after it. | После «{rune}» должно что-то быть. |
| {rune} needs something before it. | Перед «{rune}» должно что-то быть. |
| If needs a Then. | «Если» требует «То». |
| {rune} without an If. | «{rune}» без «Если». |
| Recognition needs a unit before it to repeat. | «Распознавание» повторяет предыдущее, а перед ним ничего нет. |
| An empty part between Separations. | Пустая часть между Разделениями. |
| Separation cannot be inside [ ]. | Разделение не может стоять внутри [ ]. |
| A row of runes must name a Spell Stone. | В ряду рун должен быть назван Камень заклинания. |
| Best Fit | Целиком |
| Fill | Заполнить |
| Stretch | Растянуть |
| Not enough AP: casting takes {need} AP, at least {least}, and you have {have}. | Не хватает ОД: сотворение забирает {need} ОД, не меньше {least}, а у вас {have}. |
| Release the Manifestation that is ready first. | Сначала высвободите готовое Проявление. |
| A Manifestation is already being cast. | Проявление уже сотворяется. |
| A Dazed character cannot cast a Manifestation. | Персонаж со статусом «Ошеломлён» не может сотворять Проявление. |
| Someone unseen | Кто-то невидимый |
| Human [race] | Человек |
| Elf | Эльф |
| Dwarf | Дварф |
| Other [race] | Другая |
| Iarch | Иарх |
| Custom | Свой |
| Unknown stat. | Неизвестная характеристика. |
| That stat has no Save. | У этой характеристики нет спасброска. |
| Unknown skill. | Неизвестный навык. |
| Unknown Combat Mastery. | Неизвестное боевое мастерство. |
| Unknown roll type. | Неизвестный вид броска. |
| Regular | Обычный |
| Human | Человеческий |
| Elven | Эльфийский |
| Dwarven | Гномий |
| Add at least one Base stone. | Добавьте хотя бы один камень-Сбор. |
| Circle {n} needs exactly one Release stone. | В Круге {n} нужен ровно один камень-Форма. |
| Add exactly one Release stone. | Добавьте ровно один камень-Форму. |
| An arrow from {from} to {to} must go down toward the Release, not up or sideways. | Стрелка от {from} к {to} должна идти вниз, к Форме, а не вверх и не вбок. |
| An arrow from {from} to {to} reaches into another Circle: only the Release of a Circle leads on, into the next one. | Стрелка от {from} к {to} уходит в другой Круг: дальше, в следующий Круг, ведёт только Форма Круга. |
| {stone} is a Base and cannot have an arrow into it. | {stone} — это Сбор, в него не может входить стрелка. |
| {stone} is a Modifier and needs exactly one arrow into it. | {stone} — это Модификатор, в него должна входить ровно одна стрелка. |
| {stone} is a Link and needs two or more arrows into it. | {stone} — это Связь, в неё должны входить две или больше стрелок. |
| The Release needs exactly one arrow into it. | В Форму должна входить ровно одна стрелка. |
| The Release cannot have an arrow leaving it. | Из Формы не может выходить стрелка. |
| The Release of Circle {n} is the Base of the next Circle and needs exactly one arrow leaving it. | Форма Круга {n} — это Сбор следующего Круга, из неё должна выходить ровно одна стрелка. |
| {stone} needs exactly one arrow leaving it. | Из {stone} должна выходить ровно одна стрелка. |
| Tethered: it cannot go farther than {n} Spaces from its tether. | Привязан: не может отойти дальше {n} клеток от привязи. |
| Frightened: it cannot move closer to what frightens it. | Испуган: не может приблизиться к тому, что его пугает. |
| Terrified: it can only move away from what terrifies it. | Охвачен ужасом: может только удаляться от источника ужаса. |
| 1 Round | 1 раунд |
| Repeated | Повторяющийся |
| Hand | Рука |
| Leg | Нога |
| Ringing Ears | Звон в ушах |
| Disadvantage 1 on Awareness. | Помеха 1 на Внимательность. |
| Split Brow | Рассечённая бровь |
| Disadvantage 1 on Awareness and Symbolism. | Помеха 1 на Внимательность и Символизм. |
| Concussion | Сотрясение |
| Disadvantage 1 on Intelligence and Spirit rolls. Starts with Dazed 1. | Помеха 1 на броски Интеллекта и Духа. Начинается с «Ошеломлён 1». |
| Cracked Jaw | Треснувшая челюсть |
| Disadvantage 1 on Likability, Mental Defence -1. Starts with Dazed 1. | Помеха 1 на Обаяние, ментальная защита -1. Начинается с «Ошеломлён 1». |
| Skull Fracture | Перелом черепа |
| Disadvantage 1 on all attacks and on Mental Saves. Starts with Dazed 2. | Помеха 1 на все атаки и ментальные спасброски. Начинается с «Ошеломлён 2». |
| Bruised Ribs | Ушибленные рёбра |
| Disadvantage 1 on Stamina. | Помеха 1 на Выносливость. |
| Cracked Ribs | Треснувшие рёбра |
| Disadvantage 1 on Strength rolls. | Помеха 1 на броски Силы. |
| Torn Muscles | Порванные мышцы |
| Disadvantage 1 on Strength rolls and Weight Manipulation, Physical Defence -1. | Помеха 1 на броски Силы и Управление весом, физическая защита -1. |
| Punctured Lung | Пробитое лёгкое |
| Disadvantage 1 on Stamina and Physical Saves. Starts with Bleeding 1. | Помеха 1 на Выносливость и физические спасброски. Начинается с «Кровотечение 1». |
| Crushed Chest | Раздробленная грудь |
| Maximum AP -1. | Максимум ОД -1. |
| Jammed Fingers | Выбитые пальцы |
| -1 to attacks with what this hand holds. | -1 к атакам тем, что держит эта рука. |
| Sprained Wrist | Растянутое запястье |
| -2 to attacks with what this hand holds. | -2 к атакам тем, что держит эта рука. |
| Deep Gash | Глубокий порез |
| -2 to attacks with what this hand holds. Starts with Bleeding 1. | -2 к атакам тем, что держит эта рука. Начинается с «Кровотечение 1». |
| Broken Fingers | Сломанные пальцы |
| Disadvantage 1 on attacks with what this hand holds; it cannot help hold a two-handed item. | Помеха 1 на атаки тем, что держит эта рука; она не может помогать держать двуручный предмет. |
| Shattered Arm | Раздробленная рука |
| Drops what this hand holds; the hand cannot hold anything until healed (worn items stay). | Рука роняет то, что держит, и ничего не может держать до излечения (надетые предметы остаются). |
| Twisted Ankle | Вывихнутая лодыжка |
| Movement -1. | Движение -1. |
| Torn Calf | Порванная икра |
| Movement -1, Disadvantage 1 on Dexterity rolls. | Движение -1, помеха 1 на броски Ловкости. |
| Deep Thigh Cut | Глубокий порез бедра |
| Movement -2. | Движение -2. |
| Dislocated Knee | Вывихнутое колено |
| Movement -2, Disadvantage 1 on Dexterity rolls. | Движение -2, помеха 1 на броски Ловкости. |
| Shattered Leg | Раздробленная нога |
| Movement -3. | Движение -3. |
| Scorched Skin | Опалённая кожа |
| Fire vulnerability 1. | Уязвимость к огню 1. |
| Blistered Burns | Ожоги с волдырями |
| Disadvantage 1 on Stamina. Starts with Burning 1. | Помеха 1 на Выносливость. Начинается с «Горение 1». |
| Charred Flesh | Обугленная плоть |
| Physical Defence -1, maximum HP -2. | Физическая защита -1, максимум ОЗ -2. |
| Seared Nerves | Сожжённые нервы |
| Disadvantage 1 on all attacks. Starts with Burning 2. | Помеха 1 на все атаки. Начинается с «Горение 2». |
| Immolated | Объят пламенем |
| Maximum HP -5. Starts with Burning 3 and Exhaustion 1. | Максимум ОЗ -5. Начинается с «Горение 3» и «Истощение 1». |
| Frostnip | Обморожение кожи |
| Disadvantage 1 on Fine Motor Skills. | Помеха 1 на Мелкую моторику. |
| Numb Limbs | Онемевшие конечности |
| Frostbite | Обморожение |
| Maximum HP -2. Starts with Slowed 1. | Максимум ОЗ -2. Начинается с «Замедлен 1». |
| Frozen Blood | Застывшая кровь |
| Disadvantage 1 on Physical Saves and Speed. | Помеха 1 на физические спасброски и Скорость. |
| Deep Freeze | Глубокая заморозка |
| Maximum AP -1. Starts with Immobilized (1 Minute). | Максимум ОД -1. Начинается с «Обездвижен» (1 минута). |
| Etched Skin | Разъеденная кожа |
| Acid vulnerability 1. | Уязвимость к кислоте 1. |
| Corroded Gear | Разъеденное снаряжение |
| Physical Defence -1. | Физическая защита -1. |
| Melting Flesh | Тающая плоть |
| Disadvantage 1 on Stamina. Starts with Bleeding 1. | Помеха 1 на Выносливость. Начинается с «Кровотечение 1». |
| Burned Eyes | Обожжённые глаза |
| Disadvantage 1 on Awareness. Starts with Blinded (1 Minute). | Помеха 1 на Внимательность. Начинается с «Ослеплён» (1 минута). |
| Dissolving | Растворение |
| Maximum HP -4, Physical Defence -2. Starts with Blood Oxidization 1. | Максимум ОЗ -4, физическая защита -2. Начинается с «Окисление крови 1». |
| Nausea | Тошнота |
| Tainted Blood | Отравленная кровь |
| Starts with Weakened 1. | Начинается с «Ослаблен 1». |
| Fever | Жар |
| Disadvantage 1 on Intelligence and Spirit rolls. | Помеха 1 на броски Интеллекта и Духа. |
| Toxic Shock | Токсический шок |
| Disadvantage 1 on Physical Saves. Starts with Dazed 1. | Помеха 1 на физические спасброски. Начинается с «Ошеломлён 1». |
| Lethal Dose | Смертельная доза |
| Maximum HP -3. Starts with Doomed 1 and Weakened 2. | Максимум ОЗ -3. Начинается с «Обречён 1» и «Ослаблен 2». |
| Static Jolt | Статический разряд |
| Disadvantage 1 on Initiative. | Помеха 1 на Инициативу. |
| Twitching Muscles | Подёргивание мышц |
| Disadvantage 1 on Fine Motor Skills and Speed. | Помеха 1 на Мелкую моторику и Скорость. |
| Arc Burns | Ожоги от дуги |
| Lightning vulnerability 1, maximum HP -2. | Уязвимость к молнии 1, максимум ОЗ -2. |
| Seizure | Судороги |
| Starts with Stunned 1. | Начинается с «Оглушён 1». |
| Arrhythmia | Аритмия |
| Maximum AP -1. Starts with Stunned 2. | Максимум ОД -1. Начинается с «Оглушён 2». |
| Ringing | Звон |
| Burst Eardrum | Лопнувшая барабанная перепонка |
| Starts with Deafened. | Начинается с «Оглох». |
| Rattled Bones | Сотрясённые кости |
| Disadvantage 1 on Physical Saves. | Помеха 1 на физические спасброски. |
| Disorientation | Дезориентация |
| Disadvantage 1 on all attacks. Starts with Disoriented 1. | Помеха 1 на все атаки. Начинается с «Дезориентирован 1». |
| Shattered Resonance | Разрушительный резонанс |
| Maximum HP -3. Starts with Deafened and Stunned 1. | Максимум ОЗ -3. Начинается с «Оглох» и «Оглушён 1». |
| Bruise | Синяк |
| Deep Bruise | Глубокий ушиб |
| Fractured Bone | Трещина в кости |
| Disadvantage 1 on Strength rolls, Physical Defence -1. | Помеха 1 на броски Силы, физическая защита -1. |
| Dazing Blow | Ошеломляющий удар |
| Starts with Dazed 2. | Начинается с «Ошеломлён 2». |
| Crushed | Раздавлен |
| Maximum HP -3. Starts with Prone and Impaired 2. | Максимум ОЗ -3. Начинается с «Сбит с ног» и «Стеснён 2». |
| Shallow Cut | Неглубокий порез |
| Starts with Bleeding 1. | Начинается с «Кровотечение 1». |
| Gash | Рваная рана |
| Starts with Bleeding 2. | Начинается с «Кровотечение 2». |
| Torn Muscle | Порванная мышца |
| Disadvantage 1 on Strength rolls. Starts with Bleeding 1. | Помеха 1 на броски Силы. Начинается с «Кровотечение 1». |
| Severed Tendon | Перерезанное сухожилие |
| Movement -2, Disadvantage 2 on Speed. Starts with Bleeding 2. | Движение -2, помеха 2 на Скорость. Начинается с «Кровотечение 2». |
| Mangled | Изувечен |
| Maximum HP -4. Starts with Bleeding 3 and Impaired 1. | Максимум ОЗ -4. Начинается с «Кровотечение 3» и «Стеснён 1». |
| Puncture | Прокол |
| Embedded Shard | Застрявший осколок |
| Disadvantage 1 on Speed and Body Movement. | Помеха 1 на Скорость и Движение тела. |
| Deep Puncture | Глубокий прокол |
| Physical Defence -1. Starts with Bleeding 2. | Физическая защита -1. Начинается с «Кровотечение 2». |
| Pierced Organ | Пробитый орган |
| Disadvantage 1 on Stamina and Physical Saves. Starts with Bleeding 2. | Помеха 1 на Выносливость и физические спасброски. Начинается с «Кровотечение 2». |
| Impaled | Пронзён |
| Maximum HP -3. Starts with Immobilized (1 Minute) and Bleeding 3. | Максимум ОЗ -3. Начинается с «Обездвижен» (1 минута) и «Кровотечение 3». |
| Faded Spirit | Угасший дух |
| Disadvantage 1 on Soul Control. | Помеха 1 на Контроль души. |
| Hollow Echo | Пустое эхо |
| Disadvantage 1 on Spirit rolls. | Помеха 1 на броски Духа. |
| Withering | Увядание |
| Maximum HP -3. Starts with Weakened 1. | Максимум ОЗ -3. Начинается с «Ослаблен 1». |
| Soul Tear | Разрыв души |
| Mental Defence -1, Disadvantage 1 on Magic and Manifest attacks. | Ментальная защита -1, помеха 1 на магические атаки и атаки проявления. |
| Soul Rend | Раскол души |
| Mental Defence -2, Disadvantage 2 on Spirit rolls. Starts with Doomed 1. | Ментальная защита -2, помеха 2 на броски Духа. Начинается с «Обречён 1». |
| Grey Patches | Серые пятна |
| Disadvantage 1 on Likability. | Помеха 1 на Обаяние. |
| Rot | Гниль |
| Decay vulnerability 1, maximum HP -1. | Уязвимость к распаду 1, максимум ОЗ -1. |
| Necrosis | Некроз |
| Needs twice its damage healed to close. Maximum HP -2. | Чтобы закрыться, нужно вылечить вдвое больше её урона. Максимум ОЗ -2. |
| Wasting | Истощение плоти |
| Disadvantage 1 on Stamina. Starts with Exhaustion 1. | Помеха 1 на Выносливость. Начинается с «Истощение 1». |
| Decomposing | Разложение |
| Maximum HP -5, needs twice its damage healed to close. Starts with Doomed 1 and Weakened 1. | Максимум ОЗ -5, чтобы закрыться, нужно вылечить вдвое больше её урона. Начинается с «Обречён 1» и «Ослаблен 1». |
| Headache | Головная боль |
| Disadvantage 1 on Intelligence rolls. | Помеха 1 на броски Интеллекта. |
| Intrusive Thoughts | Навязчивые мысли |
| Disadvantage 1 on Astrology and Symbolism. | Помеха 1 на Астрологию и Символизм. |
| Paranoia | Паранойя |
| Mental Defence -1. Starts with Frightened (1 Minute). | Ментальная защита -1. Начинается с «Испуган» (1 минута). |
| Fractured Mind | Расколотый разум |
| Disadvantage 1 on Mental Saves. Starts with Dazed 1. | Помеха 1 на ментальные спасброски. Начинается с «Ошеломлён 1». |
| Mind Break | Слом разума |
| Disadvantage 2 on Intelligence and Spirit rolls, Mental Defence -2. Starts with Terrified (1 Minute). | Помеха 2 на броски Интеллекта и Духа, ментальная защита -2. Начинается с «Охвачен ужасом» (1 минута). |

## Unused (no longer in the app)

| English | Russian |
| --- | --- |
| Only the rules document was tidied up; nothing changed in the app. | Приведён в порядок только документ с правилами; в самом приложении ничего не изменилось. |
| Names of tokens standing side by side no longer cover each other; hold the mouse over a token to read its whole name. | Имена стоящих рядом фишек больше не закрывают друг друга; наведите мышь на фишку, чтобы прочитать имя целиком. |
| Progress tab for player characters (points that raise Stats, Skills and Masteries, and custom bars) and Races for NPCs (Elf, Iarch). | Вкладка «Прогресс» для персонажей игроков (очки, которые повышают характеристики, навыки и мастерства, и свои шкалы) и расы для НПС (эльф, иарх). |
| Interface pass: signs on buttons are drawn and centred, and texts and buttons that overlapped or were cut (also in Russian) are fixed. | Проверка интерфейса: знаки на кнопках нарисованы и стоят по центру; исправлены тексты и кнопки, которые накладывались или обрезались (в том числе на русском). |
| Damage figure: a wound opened after the figure has left no longer brings it back. | Фигура урона: рана, открывшаяся после исчезновения фигуры, больше не возвращает её. |
| Damage figure: whoever loses HP shows their body beside their token or stage figure, with the hit on the part it landed on. Targets left on another scene no longer count. | Фигура урона: у того, кто теряет ОЗ, рядом с жетоном или фигурой на сцене появляется тело, и удар приходится на ту часть, в которую попал. Цели, оставшиеся на другой сцене, больше не учитываются. |
| Stone Balancing: an orb of Ether beside the spell name; hold a stone to pour it in (locked for players until the GM opens it). | Балансировка камней: сфера эфира рядом с названием заклинания; удерживайте камень, чтобы влить эфир (закрыто для игроков, пока Мастер не откроет). |
| Targets follow who acts: the GM using a PC's action or attack uses the GM's own map targets. | Цели следуют за тем, кто действует: Мастер, используя действие или атаку персонажа игрока, бьёт по своим собственным целям на карте. |
| Faster first load: the picker comes first and each page is fetched when it is opened; Russian loads only for Russian. | Быстрая первая загрузка: сначала приходит выбор персонажа, а каждая страница загружается, когда её открывают; русский язык загружается только для русского. |
| Contested Basic Actions: the target defends (its player picks the roll), the winner is shown and the result lands on its own; DC actions are judged too. | Состязательные базовые действия: цель защищается (её игрок выбирает бросок), победитель показан, а результат накладывается сам; действия со Сл тоже оцениваются. |
| The combat card shows every Basic Action at once as small tiles: no scrolling; tap one for its text, Store and Use. | Карточка боя показывает все базовые действия сразу маленькими плитками: без прокрутки; нажмите на одну, чтобы увидеть её текст, «Отложить» и «Использовать». |
| Status texts reviewed: 17 of them now say exactly what the app does, in English and Russian. | Тексты статусов проверены: 17 из них теперь говорят ровно то, что делает приложение, на английском и русском. |
| Advantage from an Enhancement or a Stance now shows under its own name on the roll, not as Manual. | Преимущество от Усиления или Стойки теперь показано на броске под своим именем, а не как «Вручную». |
| Phone sheet: the Sheet \| Arcane bar stays pinned and forms a gilded frame with the section rail; the Arcane footer fits the screen; the Action Builder names the chosen Action and shows Stance Effects by name. | Лист на телефоне: панель «Лист \| Аркана» закреплена и вместе с полосой разделов образует золочёную рамку; нижняя панель Арканы помещается на экране; Конструктор действий называет выбранное действие и показывает Эффекты Стоек по имени. |
| A test now waits for the status list to finish opening before measuring it; nothing in the app changed. | Тест теперь ждёт, пока список состояний откроется, прежде чем его измерять; в приложении ничего не изменилось. |
| Animations setting (Off, Subtle, Theatrical): tokens walk their path, the turn order glows and slides, and Theatrical adds ink and sparkles. | Настройка анимаций (Выкл., Сдержанно, Театрально): фишки идут по пути, порядок ходов светится и сдвигается, а «Театрально» добавляет чернила и искры. |
| Stored actions: prepare an attack, Improvised Action, Basic Action or Stance with a trigger, pay its AP now and release it later at whoever is targeted then. | Отложенные действия: подготовьте атаку, импровизированное действие, базовое действие или Стойку с условием, потратьте ОД сейчас и выпустите позже по тем, кто тогда выбран целью. |
| Reactions: leaving an enemy's reach on your turn waits for its Opportunity Attack, Disengage counts, and actions made outside your turn are marked as Reactions. | Реакции: выход из досягаемости врага в свой ход ждёт его атаки по возможности, Отход учитывается, а действия вне своего хода помечаются как Реакции. |
| More statuses work on their own: Doomed lowers HP and healing, healing ends Bleeding, Petrified resists and takes no new statuses, flanking with Deafened and Unheard, and checks against the source of fear and charm. | Ещё больше статусов работают сами: статус «Обречён» снижает ОЗ и лечение, лечение останавливает Кровотечение, «Окаменел» даёт сопротивления и защищает от новых статусов, окружение с «Оглох» и «Бесшумен», и проверки против источника страха и очарования. |
| Statuses now stop actions and moves: Incapacitated and the like cannot act, Physical Saves fail on their own, Slowed, Prone and Blinded cost Movement, Tethered and fear limit where you go, and Prone has Stand up. | Статусы теперь останавливают действия и перемещения: недееспособные не могут действовать, физические спасброски проваливаются сами, Замедление, Сбит с ног и Ослеплён стоят Движения, Привязь и страх ограничивают, куда можно идти, а у «Сбит с ног» есть «Встать». |
| The whole app now wears the grimoire look in plum and gold: navigation, the character sheet, dialogs, chat, the combat card and the scene tools. | Всё приложение теперь в стиле гримуара, в сливовом и золотом: навигация, лист персонажа, диалоги, чат, боевая карточка и инструменты сцены. |
| The Arcane tab now looks like a grimoire: gilded frames and engraved lettering, a zodiac wheel for Stances, tall Tarot Cards, spell scrolls with wax seals and gem stones. | Вкладка «Аркана» теперь выглядит как гримуар: позолоченные рамки и гравированные буквы, зодиакальный круг для Стоек, высокие карты Таро, свитки заклинаний с сургучными печатями и камни-самоцветы. |
| Stances and Enhancements can now cost an Attack roll penalty, Disadvantage, less damage or range, or an Effect on yourself; Effects pick the targets or the user with a clear choice; windows no longer shrink when you switch tabs or bands. | Стойки и Усиления теперь могут стоить штраф к броску атаки, помеху, меньше урона или дальности или Эффект на себя; Эффекты выбирают цели или пользователя явным выбором; окна больше не сжимаются при переключении вкладок и полос. |
| A status added by hand that works against its source asks who put it on, and an attack with no Range asks melee or ranged when a target is Prone. | Статус, добавленный вручную и работающий против своего источника, спрашивает, кто его наложил, а атака без дальности спрашивает, ближняя она или дальняя, когда цель сбита с ног. |
| Statuses now change attacks by themselves: Blinded, Prone, Hidden, Invisible, cover, the helpless and more, and Taunted, Frightened, Intimidated and Charmed against whoever put them on. | Статусы теперь сами меняют атаки: Ослеплён, Лежит, Скрыт, Невидим, укрытие, беспомощные цели и другое, а Спровоцирован, Испуган, Запуган и Очарован работают против того, кто их наложил. |
| A called shot is now -2 and a generic attack has no bonus; Exposed gives attackers Advantage; hands show what they hold; the healing bar fills as points are placed. | Прицельный удар теперь -2, а обычная атака без бонуса; статус «Раскрыт» даёт атакующим Преимущество; на руках видно, что в них; полоса лечения заполняется по мере распределения. |
| The healing popup shows HP and what it will reach, every wound beside the figure with a line to its part, damage on each part, Place all and Undo last point. | Окно лечения показывает ОЗ и до скольки они дойдут, все раны рядом с фигурой с линией к их части тела, урон на каждой части, «Распределить всё» и «Отменить последний пункт». |
| Pick a part for a called shot, or make a generic attack: +2 to hit, it lands on a random part. Armor on a part makes it harder to hit. | Выберите часть тела для прицельного удара или проведите обычную атаку: +2 к попаданию, она приходится в случайную часть тела. Броня на части тела затрудняет попадание. |
| Generic attack (+2) | Обычная атака (+2) |
| no bonus | без бонуса |
| generic +2 | обычная +2 |
| On the combat card a tap on a status or a running Effect shows what it does. | На боевой карточке нажатие на состояние или действующий Эффект показывает, что он делает. |
| Tap a hurt part to place 1 point of healing there. A wound closes when all its damage is healed. | Нажмите на раненую часть тела, чтобы направить туда 1 очко лечения. Рана закрывается, когда весь её урон вылечен. |
| Which wound? Tap its part of the bar. | Какую рану? Нажмите на её часть полосы. |
| A wound that lowers max HP now takes that HP off with the maximum (10/10 hit for 3 with -2 max is 5/8; healing the 3 leaves 8/10); the Action Builder shows what each card does and the damage of a hit. | Рана, снижающая макс. ОЗ, теперь отнимает эти ОЗ вместе с максимумом (10/10, удар на 3 с -2 к максимуму даёт 5/8; лечение этих 3 оставляет 8/10); Конструктор действий показывает, что делает каждая карточка, и урон при попадании. |
| Spontaneous Action is now Improvised Action; Heal and Temp HP (fixed or rolled against a DC) can be given by Improvised Actions, Stance bands, Enhancements and weapons. | Спонтанное действие теперь называется Импровизированным действием; лечение и врем. ОЗ (фиксированные или по броску против Сл) дают Импровизированные действия, полосы Стоек, Усиления и оружие. |
| A Help Die can be added afterwards to one of the last 5 rolls in the chat, and whatever that roll decided is redone as if it had been rolled that way. | Кубик помощи можно добавить задним числом к одному из последних 5 бросков в чате, и всё, что решал этот бросок, переигрывается, как будто он сразу так и выпал. |
| Temp HP value | Значение врем. ОЗ |
| New Action Builder (Arcane tab, sheet and combat card) with costs as icons and presets of action Stances; players can make Spontaneous Actions; smaller presets on the combat card; Combat Masteries and the Resistances, Statuses and Effects moved to the middle column on a computer. | Новый Конструктор действий (вкладка Аркана, лист и боевая карточка) с затратами в виде значков и заготовками Стоек-действий; игроки могут совершать Спонтанные действия; заготовки на боевой карточке стали меньше; Боевые мастерства, Сопротивления, Состояния и Эффекты на компьютере перенесены в средний столбец. |
| The GM can hide the details of Spells, Stances and Manifestations on the players' chat cards, and the Fine Tuning values and Imbalance; a long rune row no longer widens the page on phones. | Ведущий может скрыть подробности Заклинаний, Стоек и Проявлений в карточках чата игроков, а также значения Тонкой настройки и Дисбаланс; длинный ряд рун больше не расширяет страницу на телефонах. |
| Stance bands show every option again and can hold Effects built with the full Effect editor; an action Stance keeps its attack numbers for the next attack; any Effect can Apply Once. | Полосы Стоек снова показывают все поля и могут содержать Эффекты, созданные полным редактором Эффектов; самостоятельная Стойка сохраняет свои числа атаки для следующей атаки; любой Эффект может срабатывать один раз. |
| Stances can be actions on their own, the Stance editor is a roomy dialog in steps, runes have their plain look back and brackets are thin marks. | Стойки могут быть самостоятельными действиями, редактор Стоек стал просторным пошаговым окном, руны вернули прежний вид, а скобки стали тонкими пометками. |
| The GM now types the Fine Tuning of granted spells, with a Spell Stone in every Circle, so granted spells carry Imbalance too. | Мастер теперь набирает Тонкую настройку выдаваемых заклинаний, с Камнем заклинания в каждом Круге, так что у выданных заклинаний тоже есть Дисбаланс. |
| Learned by (can use it in attacks) | Изучили (могут использовать в атаках) |
| A spell's backlash now goes through the caster's resistances to its damage type. | Отдача заклинания теперь учитывает сопротивления заклинателя к её типу урона. |
| Fine Tuning is now balanced: runes have values, Logic and Modifiers combine them, every Circle must name a Spell Stone, and Imbalance makes spells harder to keep and can lash back. Older drafts and Created Spells were cleared. | Тонкая настройка теперь уравновешивается: у рун есть значения, Логика и Модификаторы их объединяют, в каждом Круге должен быть назван Камень заклинания, а Дисбаланс усложняет удержание заклинаний и может ударить отдачей. Старые черновики и созданные заклинания удалены. |
| Sliding along the section rail now jumps from section to section, like the A-Z index of a phone's contacts. | Скольжение по панели разделов теперь перескакивает от раздела к разделу, как алфавитный указатель в контактах телефона. |
| The section rail stays steady while a finger drags it, and an iPhone ticks when the finger lifts. | Панель разделов больше не дёргается, пока её ведёт палец, а iPhone даёт отклик, когда палец отпускают. |
| A phone polish: an iPhone-style sheet with a smoother section rail, icons across the app, square portrait cards in the roster, areas placed on a clear map, and pop-ups that close on a tap outside. | Доработка для телефона: лист в стиле iPhone с более плавной панелью разделов, значки по всему приложению, квадратные карточки с портретами в списке персонажей, размещение областей на свободной карте и окна, закрывающиеся касанием снаружи. |
| A pass over the interface: a section rail on the phone sheet, a foldable map tool bar, targets beside Done, a roster grid with search, (i) help, loading placeholders and clearer hover, focus and touch targets. | Доработка интерфейса: панель разделов на листе в телефоне, сворачиваемая панель инструментов карты, цели рядом с «Готово», сетка персонажей с поиском, подсказки (i), заглушки при загрузке и более заметные наведение, фокус и зоны нажатия. |
| Open sheet | Открыть лист |
| A pop-out button on the portrait of every sheet opens it in a window of its own, and a dropped token no longer jumps back before it moves. | Кнопка на портрете каждого листа открывает его в отдельном окне, а отпущенный токен больше не отскакивает назад перед перемещением. |
| Select a target first (in General). | Сначала выберите цель (во вкладке «Общее»). |
| Targeting from the map with right click and T, coloured target markers for every user, your own colour in Settings and the chat, targets on the small sheet, and centred numbers on the bars. | Выбор целей на карте правой кнопкой и клавишей T, цветные метки целей для каждого пользователя, свой цвет в настройках и в чате, цели на малом листе и выровненные числа на полосах. |
| Pop out the character sheet (a new tab) | Открыть лист персонажа отдельно (новая вкладка) |
| The body figure is now the puppet picture itself, with its six parts traced over it. | Фигура тела теперь — сама картинка куклы, на которой обведены шесть частей тела. |
| Names can be written in a race script: the GM picks Human (claw-scratched runes), Elven or Dwarven when summoning, and players see the name in that script on the stage and the battle token. | Имена можно писать письмом расы: мастер выбирает человеческое (руны, процарапанные когтем), эльфийское или гномье при призыве, и игроки видят имя этим письмом на сцене и на боевом токене. |
| A double tap on a token opens the small sheet on phones again, and there it fills the screen but for a thin margin that closes it. | Двойное касание токена снова открывает малый лист на телефонах; там он занимает весь экран, кроме узкой полосы по краю, касание которой его закрывает. |
| A Save against every wound: Physical, or Mental against Psychic, Soul, Sound and Decay, at DC 10 + twice the HP the hit took; a pass leaves plain damage. | Спасбросок против каждой раны: физический, или ментальный против психического урона, урона души, звука и распада, со СЛ 10 + удвоенные ОЗ, отнятые ударом; при успехе остаётся обычный урон. |
| Items have uses only when you switch them on, the small sheet has the Attack Presets and a Basic Actions panel, and a double click no longer selects text. | У предметов есть использования, только если их включить, на малом листе есть пресеты атак и панель базовых действий, а двойной щелчок больше не выделяет текст. |
| Healing on the body: healed points are placed on hurt parts from a popup, wounds close when their damage is healed, HP held by max-HP wounds flows back, and the combat card shows the body. | Лечение тела: вылеченные очки распределяются по раненым частям во всплывающем окне, раны закрываются, когда их урон вылечен, ОЗ, удержанные ранами, уменьшающими максимум ОЗ, возвращаются, а боевая карточка показывает тело. |
| Called shots and wounds: one target lets you pick a body part or attack generically for +2, armor on the part adds to its Defence, damage is recorded on body parts, Heavy Hits open wounds, and the GM can edit the Wounds library. | Прицельные удары и раны: при одной цели можно выбрать часть тела или провести обычную атаку с +2, броня на части тела добавляется к её защите, урон записывается на части тела, сильные попадания открывают раны, а мастер может менять библиотеку ран. |
| A new body figure in a bold, flat style, the same for every character. | Новая фигура тела в чётком плоском стиле, одна для всех персонажей. |
| Figure | Фигура |
| Male | Мужская |
| Female | Женская |
| A body for every character: a vitruvian figure on the sheet, items worn or held on its parts, armor with Physical and Mental scores, Effects while equipped, and weapons that must be held to attack. | Тело у каждого персонажа: витрувианская фигура на листе, предметы, надетые на части тела или взятые в руки, броня с физическим и ментальным показателем, эффекты, пока предмет надет, и оружие, которое нужно держать в руке, чтобы атаковать. |
| Choose one weapon. Weapons are items with the Weapon switch on (see the Inventory on the sheet). A weapon is used only while held: choosing one that is not held puts it in a free hand. | Выберите одно оружие. Оружие — это предметы с включённым переключателем «Оружие» (см. инвентарь на листе). Оружие используется, только когда его держат: выбор оружия, которое не в руке, кладёт его в свободную руку. |
| Choose one weapon. Weapons are items with the Weapon switch on (see the Inventory on the sheet). | Выберите одно оружие. Оружие — это предметы с включённым переключателем «Оружие» (см. Инвентарь на листе). |
| Mental Resolve | Ментальная стойкость |
| Mastery: Mental Resolve | Мастерство: Ментальная стойкость |
| Mental Resolve (Skill Roll) | Ментальная стойкость (проверка навыка) |
| Spell tattoo | Татуировка-заклинание |
| No uses | Без использований |
| Spell tattoo (no uses; durability is a Strength Save) | Татуировка-заклинание (без использований; прочность — спасбросок Силы) |
| {spell} bites {name}: Blood Oxidization {n}. | {spell} жжёт {name}: Окисление крови {n}. |
| The blood becomes much more acidic (from a failed Strength Save against a Spell tattoo). Not automated. | Кровь становится гораздо более кислотной (из-за проваленного спасброска Силы против татуировки-заклинания). Не автоматизировано. |
| This scene has no battle map yet. Open Scenes, choose the scene and add a Battle map. | У этой сцены пока нет боевой карты. Откройте «Сцены», выберите сцену и добавьте боевую карту. |
| Reset spot | Сбросить место |
| No pictures yet. Add one with the Pictures button. | Картинок пока нет. Добавьте одну кнопкой «Картинки». |
| Pictures: {name} | Картинки: {name} |
| Remove Portrait | Убрать портрет |
| A scheme can have at most {n} stones. | В схеме может быть не больше {n} камней. |
| Swap Card | Сменить карту |
| Choose the card that becomes active. | Выберите карту, которая станет активной. |
| Select a target below first. | Сначала выберите цель ниже. |
| Areas (picking one targets everyone inside it) | Области (выбор области выбирает всех внутри неё) |
| Using an action spends its AP and does what it says. Actions that aim at others use the selected targets. | Использование действия тратит его ОД и делает то, что в нём сказано. Действия, направленные на других, используют выбранные цели. |
| One | Одна |
| Several | Несколько |
| Nobody is targeted: it is for the acting character. | Целей нет: действие для самого персонажа. |
| Selected targets: {n}. Select them in the Targets list of the General tab first. | Выбрано целей: {n}. Сначала выберите их в списке целей во вкладке «Общее». |
| Choose how many targets it has. | Выберите, сколько у него целей. |
| Select exactly one target first. | Сначала выберите ровно одну цель. |
| Runes are a placeholder for now: put them in the order you want. | Руны пока заглушка: расставьте их в нужном порядке. |
| {name} gains a Help Die (d{sides}). | {name} получает кубик помощи (d{sides}). |
| {name} gains a Help Die (d{sides}) in place of a d{old}. | {name} получает кубик помощи (d{sides}) вместо d{old}. |
| {name} holds too many Help Dice: the new d{sides} is lost. | У {name} слишком много кубиков помощи: новый d{sides} пропадает. |
| {name} gains {n} Temp HP. | {name} получает {n} врем. ОЗ. |
| {name} already has {have} Temp HP, so the new {n} does not stack. | У {name} уже {have} врем. ОЗ, поэтому новые {n} не суммируются. |
| {attacker} attacks {target} with {weapon}: {total} vs {defence} {value}, {result}. | {attacker} атакует {target} ({weapon}): {total} против {defence} {value}, {result}. |
| Damage {formula}. | Урон {formula}. |
| Damage {formula} {kind}. | Урон {formula} ({kind}). |
| Heals {n}. | Лечит на {n}. |
| HP {from} to {to}. | ОЗ {from} → {to}. |
| Adds {list}. | Накладывает: {list}. |
| {name} takes {n} {kind} damage as a cost (HP {from} to {to}). | {name} получает {n} урона ({kind}) в качестве цены (ОЗ {from} → {to}). |
| {name} gains {status} as a cost. | {name} получает {status} в качестве цены. |
| {name} spends {n} uses of {item}. | {name} тратит {n} исп. предмета {item}. |
| {name} spends {n} AP. | {name} тратит ОД: {n}. |
| {name} gains Exposed 1 (natural 1). | {name} получает состояние «Раскрыт» 1 (натуральная 1). |
| {name} crafts the spell {spell}. | {name} создаёт заклинание {spell}. |
| Current AP | Текущие ОД |
| {cols} x {rows} squares. Line the grid up with the map; sizes are a share of the picture's width. | {cols} x {rows} клеток. Совместите сетку с картой; размеры заданы долей от ширины картинки. |
| Square size | Размер клетки |
| Shift right | Сдвиг вправо |
| Shift down | Сдвиг вниз |
| This part of the Arcane tab is not built yet. | Эта часть вкладки Аркана ещё не готова. |
| Open a character's Arcane tab to work with its Magic. | Откройте вкладку Аркана персонажа, чтобы работать с его Магией. |
| Targets: | Цели: |
| Roll attack | Бросить атаку |
| {name} attacks ({mastery}) | {name} атакует ({mastery}) |
| {attacker} attacks {target} ({mastery}): {total} vs {defence} {value}, {result}. | {attacker} атакует цель {target} ({mastery}): {total} против {defence} {value}, {result}. |
| Choose a Combat Mastery. | Выберите боевое мастерство. |
| A basic attack costs 1 or 2 AP. | Базовая атака стоит 1 или 2 ОД. |

