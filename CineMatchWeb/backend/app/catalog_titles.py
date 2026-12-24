"""Seed metadata in English, Russian and Kazakh. Posters are supplied locally."""

from dataclasses import dataclass

from .models.catalog import CatalogKind


@dataclass(frozen=True)
class CatalogTitle:
    titles: tuple[str, str, str]
    descriptions: tuple[str, str, str]
    year: int
    poster_filename: str
    creator: str
    kind: CatalogKind = "movie"
    premium_only: bool = False


DRAMA = ("Drama", "Драма", "Драма")
ANIMATION = ("Animation", "Анимация", "Анимация")
CRIME = ("Crime", "Криминал", "Қылмыс")
MYSTERY = ("Mystery", "Детектив", "Детектив")
SCI_FI = ("Science Fiction", "Научная фантастика", "Ғылыми фантастика")
COMEDY = ("Comedy", "Комедия", "Комедия")
FANTASY = ("Fantasy", "Фэнтези", "Фэнтези")
ROMANCE = ("Romance", "Мелодрама", "Мелодрама")
ACTION = ("Action", "Боевик", "Экшн")
ADVENTURE = ("Adventure", "Приключения", "Шытырман оқиға")
HORROR = ("Horror", "Ужасы", "Қорқынышты фильм")
MUSICAL = ("Musical", "Мюзикл", "Мюзикл")


TITLES = (
    (CatalogTitle(
        ("Fight Club", "Бойцовский клуб", "Жекпе-жек клубы"),
        ("An insomniac office worker and a soap salesman start an underground fight club.",
         "Офисный служащий с бессонницей и продавец мыла открывают подпольный бойцовский клуб.",
         "Ұйқысыздықтан қиналған кеңсе қызметкері мен сабын сатушы жасырын жекпе-жек клубын ашады."),
        1999, "fight-club.webp", "David Fincher",
    ), DRAMA),
    (CatalogTitle(
        ("The Shawshank Redemption", "Побег из Шоушенка", "Шоушенктен қашу"),
        ("A banker finds friendship and a reason to hope inside Shawshank prison.",
         "В тюрьме Шоушенк банкир обретает друга и повод надеяться на лучшее.",
         "Шоушенк түрмесінде банкир дос тауып, болашаққа үмітпен қарай бастайды."),
        1994, "shawshank-redemption.webp", "Frank Darabont",
    ), DRAMA),
    (CatalogTitle(
        ("Pulp Fiction", "Криминальное чтиво", "Қылмыстық хикаялар"),
        ("Two hitmen, a boxer and a pair of robbers cross paths in Los Angeles.",
         "В Лос-Анджелесе пересекаются пути двух киллеров, боксёра и пары грабителей.",
         "Лос-Анджелесте екі жалдамалы кісі өлтірушінің, боксшы мен екі тонаушының жолдары тоғысады."),
        1994, "pulp-fiction.webp", "Quentin Tarantino",
    ), CRIME),
    (CatalogTitle(
        ("Se7en", "Семь", "Жеті"),
        ("Two detectives investigate murders linked to the seven deadly sins.",
         "Два детектива расследуют убийства, связанные с семью смертными грехами.",
         "Екі детектив жеті ауыр күнәмен байланысты кісі өлтіру оқиғаларын тергейді."),
        1995, "se7en.webp", "David Fincher",
    ), MYSTERY),
    (CatalogTitle(
        ("Inception", "Начало", "Бастау"),
        ("A thief who steals secrets in dreams must learn to plant an idea.",
         "Похитителю чужих тайн предстоит внедрить идею в сознание спящего человека.",
         "Адамдардың түсіне еніп, құпияларын ұрлайтын шебер енді біреудің санасына ой салуға тиіс."),
        2010, "inception.webp", "Christopher Nolan",
    ), SCI_FI),
    (CatalogTitle(
        ("La La Land", "Ла-Ла Ленд", "Ла-Ла Ленд"),
        ("A jazz pianist and an aspiring actress fall in love while pursuing their dreams in Los Angeles.",
         "Джазовый пианист и начинающая актриса влюбляются, пока идут к своей мечте в Лос-Анджелесе.",
         "Лос-Анджелесте арман қуған джаз пианисі мен жас актриса бір-біріне ғашық болады."),
        2016, "la-la-land.webp", "Damien Chazelle",
    ), MUSICAL),
    (CatalogTitle(
        ("The Devil Wears Prada 2", "Дьявол носит Prada 2", "Ібіліс Prada киеді 2"),
        ("Andy and Miranda face a changing fashion industry at Runway magazine.",
         "Энди и Миранда сталкиваются с переменами в мире моды в редакции журнала «Подиум».",
         "Runway журналында Энди мен Миранда сән әлеміндегі өзгерістерге бейімделуге тырысады."),
        2026, "devil-wears-prada-2.webp", "David Frankel",
    ), COMEDY),
    (CatalogTitle(
        ("The Dark Knight", "Тёмный рыцарь", "Қара рыцарь"),
        ("Batman and his allies face the Joker as he spreads chaos across Gotham.",
         "Бэтмен и его союзники пытаются остановить Джокера, сеющего хаос в Готэме.",
         "Бэтмен мен оның одақтастары Готэмді дүрліктірген Джокерді тоқтатуға тырысады."),
        2008, "dark-knight.webp", "Christopher Nolan",
    ), ACTION),
    (CatalogTitle(
        ("Harry Potter and the Philosopher's Stone", "Гарри Поттер и философский камень", "Хәрри Поттер мен пәлсапа тас"),
        ("Harry discovers he is a wizard and begins his first year at Hogwarts.",
         "Гарри узнаёт, что он волшебник, и отправляется учиться в Хогвартс.",
         "Хәрри өзінің сиқыршы екенін біліп, Хогвартсқа оқуға аттанады."),
        2001, "harry-potter-philosophers-stone.webp", "Chris Columbus",
    ), FANTASY),
    (CatalogTitle(
        ("The Conjuring", "Заклятие", "Арбау"),
        ("Paranormal investigators visit a family haunted by strange events in a farmhouse.",
         "Исследователи паранормальных явлений приезжают к семье, напуганной странностями в доме на ферме.",
         "Тылсым құбылыстарды зерттеушілер фермадағы үйде оғаш оқиғаларға тап болған отбасына келеді."),
        2013, "conjuring.webp", "James Wan",
    ), HORROR),
    (CatalogTitle(
        ("Tangled", "Рапунцель: Запутанная история", "Рапунцель: Шатасқан хикая"),
        ("Rapunzel leaves her tower with a runaway thief to see the floating lights.",
         "Рапунцель покидает башню вместе с беглым вором, чтобы увидеть парящие огни.",
         "Рапунцель аспанда қалықтаған шамдарды көру үшін қашқын ұрымен бірге мұнарадан шығады."),
        2010, "tangled.webp", "Nathan Greno, Byron Howard",
    ), ANIMATION),
    (CatalogTitle(
        ("Inside Out", "Головоломка", "Ойжұмбақ"),
        ("Riley's emotions try to guide her through a move to a new city.",
         "Эмоции Райли помогают ей привыкнуть к жизни в новом городе.",
         "Райлидің сезімдері оған жаңа қаладағы өмірге үйренуге көмектеседі."),
        2015, "inside-out.webp", "Pete Docter, Ronnie del Carmen",
    ), ANIMATION),
    (CatalogTitle(
        ("The Grand Budapest Hotel", "Отель «Гранд Будапешт»", "«Гранд Будапешт» қонақүйі"),
        ("A concierge and a lobby boy get caught up in a dispute over a priceless painting.",
         "Консьерж и коридорный оказываются в центре спора о бесценной картине.",
         "Қонақүй консьержі мен жас көмекшісі баға жетпес картинаға қатысты дауға тап болады."),
        2014, "grand-budapest-hotel.webp", "Wes Anderson",
    ), COMEDY),
    (CatalogTitle(
        ("Pride & Prejudice", "Гордость и предубеждение", "Тәкаппарлық пен жаңсақ пікір"),
        ("Elizabeth Bennet questions her first impression of the reserved Mr Darcy.",
         "Элизабет Беннет сомневается в своём первом впечатлении о сдержанном мистере Дарси.",
         "Элизабет Беннет тұйық мінезді Дарси мырза туралы алғашқы пікіріне күмәндана бастайды."),
        2005, "pride-and-prejudice.webp", "Joe Wright",
    ), ROMANCE),
    (CatalogTitle(
        ("Titanic", "Титаник", "Титаник"),
        ("A young artist and a first-class passenger meet on the Titanic's maiden voyage.",
         "Молодой художник и пассажирка первого класса знакомятся во время первого рейса «Титаника».",
         "«Титаниктің» алғашқы сапарында жас суретші бірінші кластағы жолаушы қызбен танысады."),
        1997, "titanic.webp", "James Cameron",
    ), ROMANCE),
    (CatalogTitle(
        ("Avatar", "Аватар", "Аватар"),
        ("A former marine explores Pandora through an avatar and learns the ways of the Na'vi.",
         "Бывший морпех исследует Пандору с помощью аватара и знакомится с обычаями народа на’ви.",
         "Бұрынғы теңіз жаяу әскері аватар арқылы Пандораны зерттеп, на’ви халқының дәстүрлерімен танысады."),
        2009, "avatar.webp", "James Cameron",
    ), SCI_FI),
    (CatalogTitle(
        ("The Hunger Games", "Голодные игры", "Аштық ойындары"),
        ("Katniss volunteers to take her sister's place in a televised survival contest.",
         "Китнисс вызывается заменить сестру в игре на выживание, которую показывают по телевидению.",
         "Китнисс теледидардан көрсетілетін аман қалу сайысына сіңлісінің орнына қатысуға бел буады."),
        2012, "hunger-games.webp", "Gary Ross",
    ), ADVENTURE),
    (CatalogTitle(
        ("Home Alone", "Один дома", "Үйде жалғыз"),
        ("Left behind at Christmas, Kevin devises a plan to keep two burglars out.",
         "Оставшись дома один на Рождество, Кевин придумывает, как перехитрить двух грабителей.",
         "Рождествода үйде жалғыз қалған Кевин екі ұрыны алдаудың амалын ойластырады."),
        1990, "home-alone.webp", "Chris Columbus",
    ), COMEDY),
    (CatalogTitle(
        ("Flipped", "Привет, Джули!", "Сәлем, Джули!"),
        ("Two neighbours tell very different versions of the same first love.",
         "Двое соседей по-разному рассказывают историю своей первой любви.",
         "Екі көрші алғашқы махаббат хикаясын әрқайсысы өз көзқарасымен баяндайды."),
        2010, "flipped.webp", "Rob Reiner",
    ), ROMANCE),
    (CatalogTitle(
        ("Stranger Things", "Очень странные дела", "Тылсым оқиғалар"),
        ("A boy vanishes in Hawkins, drawing his friends into a supernatural mystery.",
         "После исчезновения мальчика в Хоукинсе его друзья сталкиваются со сверхъестественным.",
         "Хоукинсте бір бала жоғалып кеткен соң, достары тылсым құбылыстарға тап болады."),
        2016, "stranger-things.webp", "Matt Duffer, Ross Duffer", "series",
    ), SCI_FI),
    (CatalogTitle(
        ("Wednesday", "Уэнсдэй", "Уэнсдэй"),
        ("Wednesday Addams investigates a string of attacks near Nevermore Academy.",
         "Уэнсдэй Аддамс расследует серию нападений в окрестностях академии «Невермор».",
         "Уэнсдэй Аддамс Невермор академиясының маңындағы бірнеше шабуылды тергейді."),
        2022, "wednesday.webp", "Alfred Gough, Miles Millar", "series",
    ), MYSTERY),
    (CatalogTitle(
        ("Friends", "Друзья", "Достар"),
        ("Six friends share the joys and mishaps of adult life in New York.",
         "Шестеро друзей вместе переживают радости и неудачи взрослой жизни в Нью-Йорке.",
         "Алты дос Нью-Йорктегі ересек өмірдің қуанышы мен қиындығын бірге бөліседі."),
        1994, "friends.webp", "David Crane, Marta Kauffman", "series",
    ), COMEDY),
    (CatalogTitle(
        ("Sherlock", "Шерлок", "Шерлок"),
        ("Sherlock Holmes and John Watson tackle puzzling cases in modern London.",
         "Шерлок Холмс и Джон Ватсон распутывают сложные дела в современном Лондоне.",
         "Шерлок Холмс пен Джон Ватсон қазіргі Лондонда күрделі қылмыстардың сырын ашады."),
        2010, "sherlock.webp", "Steven Moffat, Mark Gatiss", "series",
    ), MYSTERY),
    (CatalogTitle(
        ("The Queen's Gambit", "Ход королевы", "Ханшайым гамбиті"),
        ("A young chess prodigy enters the competitive world of international tournaments.",
         "Юная шахматистка с редким талантом вступает в борьбу на международных турнирах.",
         "Ерекше дарынды жас шахматшы қыз халықаралық турнирлерде бақ сынайды."),
        2020, "queens-gambit.webp", "Scott Frank, Allan Scott", "series",
    ), DRAMA),
    (CatalogTitle(
        ("Game of Thrones", "Игра престолов", "Тақтар ойыны"),
        ("Noble houses vie for the Iron Throne as a threat gathers in the north.",
         "Знатные дома борются за Железный трон, пока на севере нарастает угроза.",
         "Солтүстікте қауіп күшейіп жатқанда, ақсүйек әулеттер Темір таққа таласады."),
        2011, "game-of-thrones.webp", "David Benioff, D. B. Weiss", "series",
    ), FANTASY),
)
