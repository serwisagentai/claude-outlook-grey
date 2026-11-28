# outlook-grey

Mod (motyw) do aplikacji Claude (zakładka Code, desktop i telefon) w kolorystyce ciemnoszarego Outlooka, z licznikami kontekstu, limitów planu i kosztu sesji.

## Co robi
- **Motyw ciemnoszary:** tło czatu #333333, panel boczny #262626, pola i kod #2e2e2e, tekst #e6e6e6, akcent #0f6cbd.
- **Odpowiedzi w kartach** z cienką ramką, nagłówki pogrubione na jasnoniebiesko, wiadomości użytkownika w granatowej bańce.
- **Przyciski** w niebieskim Outlooka (#0f6cbd) z jasnym napisem.
- **Liczniki nad polem wpisywania:** kontekst, limit 5h, limit 7d, koszt (szacunek), każdy z paskiem postępu (np. `▰▰▰▱▱ 62%`). Kolor paska: niebieski < 60%, żółty od 60%, czerwony od 85% – te same kolory co w motywie.
- **Jednorazowe powiadomienie**, gdy kontekst lub limit przekroczy 85%. Po kompresji kontekstu albo w nowym oknie limitu ostrzega od nowa.
- **Po resecie limitu** licznik od razu pokazuje 0% („zresetowany”), zamiast starej wartości.
- **Okno szczegółów** po kliknięciu licznika lub poleceniem `/liczniki`: składniki kontekstu, reset i prognoza limitów, koszt na godzinę (po 15 min sesji) i na wiadomość. Prognoza pojawia się dopiero po upływie 15% okna, żeby nie straszyć wynikami typu „600%” tuż po resecie.

## Instalacja
```
/plugin marketplace add <WŁAŚCICIEL>/<REPOZYTORIUM>
/plugin install outlook-grey@outlook-grey
```

## Wyłączenie
- `/plugin` → wybierz `outlook-grey` → wyłącz lub odinstaluj.
- Po wyłączeniu aplikacja wraca do domyślnego wyglądu.

## Ograniczenia
- Działa tylko w Claude Code (nie w zwykłym czacie claude.ai).
- Nie zmienia koloru pogrubień, linków, kodu w linii, tła bloków kodu ani okien uprawnień.
- Tylko tryb ciemny; w trybie jasnym aplikacja wygląda domyślnie.
- Koszt to szacunek po cenach katalogowych, nie faktura.

Mod nie wysyła żadnych danych na zewnątrz: czyta tylko liczniki sesji udostępniane przez Claude Code.
