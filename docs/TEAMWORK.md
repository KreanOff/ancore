# Workspace, zespół i uprawnienia

[Dokumentacja](README.md) · [Przestrzenie](SPACES.md) · [Filtry](FILTERS.md) · [Dysk i Dokumenty](OFFICE.md)

Workspace łączy osoby i moduły jednego zespołu. W jego obrębie możesz
udostępnić wybraną Przestrzeń, zadanie, Dysk, Pulpit lub Filtr węższej grupie.
**Dostęp do Workspace jest pierwszym warunkiem.** Kolejne zależą od
widoczności zasobu i uprawnień do jego rodziców.

## Pierwsze wejście i zmiana Workspace

- **Tworzysz zespół.** Po rejestracji nadaj Workspace nazwę. Przy tworzeniu
  Ancore ustawia Cię jako właściciela, przygotowuje pulpit domyślny z gadżetem
  „Postęp pracy” i otwiera „Dla ciebie”.
- **Dołączasz do zespołu.** Otwórz otrzymany link i potwierdź dołączenie.
  Jeśli ktoś dodał już Twoje konto, wybierz **Wybierz Workspace**.
  Lista na `/accounts/workspaces/` obejmuje własne Workspace i aktywne członkostwa.
- **Pracujesz w kilku zespołach.** Do przełączania użyj menu Workspace.
  Domyślny Workspace to osobiste ustawienie na kolejne logowanie.
  Ustawienie go ani otwarcie cudzego panelu ustawień, do którego masz
  dostęp, nie przełącza bieżącego miejsca pracy.

W **Ustawienia Ancore → Workspace** wybierz nazwę, żeby otworzyć ustawienia,
lub liczbę osób, żeby przejść do udostępnień. Znacznik „Bieżący” wskazuje
aktywny Workspace. Jego nazwę można zmienić bez zmiany identyfikatora w adresach.

## Role Workspace

| Rola | Co możesz zrobić |
| --- | --- |
| Właściciel | Zarządzać ustawieniami, modułami, linkami, członkami i administratorami. Zmieniać role i usuwać Workspace. |
| Administrator | Zarządzać ustawieniami, modułami i linkami. Dodawać członków i gości oraz odbierać im dostęp. Zmiany ról i zarządzanie administratorami pozostają u właściciela. |
| Członek | Pracować na wspólnych danych zgodnie z prawami w poszczególnych modułach. Oglądać ustawienia i skład zespołu. |
| Gość | Przeglądać dostępne dane, zarządzać swoim kontem i osobistymi gwiazdkami. Wspólne dane pozostają tylko do odczytu, nawet przy wyższej roli w zasobie. |

Właściciel i administrator Workspace również potrzebują osobnego dostępu
do prywatnych Przestrzeni i zadań. Rola administratora Workspace dotyczy
tego zespołu. Kontami administratorów serwera zarządzasz w
[panelu instalacji](PRODUCTION.md).

W ustawieniach można włączyć lub wyłączyć **Przestrzenie i zadania**,
**Kalendarz**, **Dysk**, **Dokumenty**, **Pulpity** i **Filtry**.
Wyłączenie ukrywa moduł w nawigacji i blokuje jego adresy oraz API.
Po ponownym włączeniu dane nadal są dostępne.

## Dodawanie osób i linki do dołączenia

### Jeśli osoba ma już konto

1. Otwórz **Udostępnienia → Dodaj osoby** w wybranym Workspace.
2. Wpisz przynajmniej dwa znaki imienia, nazwiska, ID Ancore lub e-maila.
   Wybierz konto z podpowiedzi. Jeśli wśród pierwszych dziesięciu wyników
   brakuje właściwej osoby, doprecyzuj zapytanie.
3. Możesz dodać kolejne osoby. Wybierz wspólną rolę i zatwierdź.
   Dostęp działa od razu. Jeśli choć jednego konta nie można dodać,
   cała grupa pozostaje bez zmian.

Sam wpisany adres e-mail nie tworzy zaproszenia. Formularz bez JavaScriptu
przyjmuje dokładne ID pojedynczej osoby, np. `@jan.nowak`.

### Jeśli chcesz przekazać link

Wybierz **Linki do dołączenia → Utwórz link do dołączenia**. Ustaw rolę,
ważność od 1 do 30 dni i limit od 1 do 1000 użyć. Domyślne wartości to
7 dni i 10 użyć. Zaznacz jeden link, skopiuj jego adres i przekaż go
wybranym osobom. W tej samej tabeli możesz go unieważnić.

| Obiekt linku | Rola z linku | Co musi zrobić odbiorca |
| --- | --- | --- |
| Workspace | Członek lub gość | Zalogować się lub zarejestrować, jeśli rejestracja jest włączona, i potwierdzić dołączenie |
| Prywatna Przestrzeń, samodzielny prywatny Dysk, prywatny Pulpit lub Filtr | Członek lub obserwator | Mieć aktywny dostęp do odpowiedniego Workspace, zalogować się i potwierdzić dołączenie do zasobu |

> [!IMPORTANT]
> Link do Workspace nie jest związany z adresem ani domeną e-mail.
> Dla jednej osoby ustaw limit jednego użycia. Unieważnienie linku
> blokuje kolejne dołączenia. Aby odebrać już nadany dostęp, zmień
> członkostwo w **Udostępnieniach**.

Samo otwarcie linku nie nadaje roli. Po potwierdzeniu Ancore przełącza
odbiorcę do właściwego Workspace. Limit zużywa się przy nadaniu nowego
członkostwa. Obecny członek zachowuje swoją rolę. Wykorzystany link
nie przywróci tej samej osobie odebranego dostępu. Przy nieaktywnym
członkostwie Workspace poproś zarządzającego o ręczne przywrócenie dostępu.

## Udostępnianie Przestrzeni, Dysków, Pulpitów i Filtrów

W ustawieniach zasobu przejdź do **Udostępnień**. Jeśli tabela pokazuje
dostęp z całego Workspace, zmień widoczność w ustawieniach zasobu, żeby
wskazywać konkretne osoby. Przejście na widoczność całego Workspace
unieważnia wcześniejsze linki do zasobu.

Właściciel prywatnego zasobu może nadać rolę administratora.
Administrator zasobu zarządza członkami i obserwatorami.
Zaznacz jeden wiersz, żeby zmienić rolę lub odebrać dostęp z paska
narzędzi. Wiersz właściciela jest chroniony.

| Zasób | Jak działa dostęp |
| --- | --- |
| Publiczna Przestrzeń | Dostęp dziedziczony z Workspace. Zarządzają nią właściciel lub administrator Workspace oraz osoba odpowiedzialna za Przestrzeń, o ile ma prawo zapisu. |
| Prywatna Przestrzeń | Zarządzają nią jej właściciel i administratorzy. Członek może pracować nad widocznymi zadaniami. Obserwator odczytuje wspólne dane, może też konfigurować własne Podsumowanie i raporty, o ile nie jest gościem. |
| Dysk przypisany do Przestrzeni | Dziedziczy dostęp z Przestrzeni. Osoby i linki zmieniasz w Przestrzeni. Wyłączenie modułu Przestrzeni ukrywa te Dyski. |
| Samodzielny Dysk | Wspólny Dysk korzysta z uprawnień Workspace. Na prywatnym Dysku członek może zapisywać pliki, a obserwator tylko je odczytuje. |

### Role Pulpitów

Właściciel Pulpitu to jego twórca. Może zmieniać widoczność i usuwać
Pulpit. Administrator edytuje ustawienia, dostęp członków i obserwatorów
oraz gadżety. Członek dodaje, zmienia, układa i usuwa gadżety.
Obserwator przegląda Pulpit. Przy widoczności dla całego Workspace
pozostałe osoby mają odczyt. Każdy widzi w gadżetach tylko dostępne
dla siebie dane.

### Role Filtrów

Właściciel Filtra to jego twórca. Decyduje o widoczności i usunięciu.
Administrator może zmieniać ustawienia, warunki i dostęp członków
oraz obserwatorów. Członek może zapisywać warunki, obserwator uruchamia
wyszukiwanie. Widoczność dla całego Workspace daje innym osobom odczyt.
[Wyniki Filtra](FILTERS.md) zależą od uprawnień osoby, która go otwiera.

## Prywatne zadania i podzadania

Przykładowo w prywatnej Przestrzeni **Premiera** istnieje prywatne zadanie
`APP-7` z podzadaniem `APP-7-16`. Aby nowa osoba widziała podzadanie,
sprawdź kolejno dostęp do Workspace, Przestrzeni i zadania `APP-7`.
Jeśli samo podzadanie jest prywatne, ono także wymaga osobnego dostępu.
Przypisanie wykonawcy, wzmianka lub link do szczegółów nie zastępują żadnego
z tych kroków.

- W **Udostępnieniach** prywatnego zadania jego właściciel zarządza
  administratorami i widocznością. Administrator zarządza członkami
  i obserwatorami. Osobę trzeba wybrać spośród uczestników mających
  dostęp do Przestrzeni i wszystkich zadań nadrzędnych.
- Rola obserwatora w prywatnej Przestrzeni albo na dowolnym poziomie
  zadania ogranicza edycję także w podzadaniach.
- Zmiana widoczności zadania na dziedziczoną czyści jego bezpośrednie
  członkostwa. Prywatne podzadania zachowują własne ograniczenia.
- Możesz zmienić rolę jednej zaznaczonej osoby lub odebrać dostęp kilku.
  Ancore przed zapisem sprawdza uprawnienia do wszystkich zaznaczonych osób.

## Cofnięcie dostępu i usuwanie

W **Udostępnieniach** Workspace zaznacz jedną osobę, wybierz działanie
na pasku i potwierdź. Po odebraniu dostępu treści zespołu pozostają
w Workspace. Usunięcie lub wyłączenie członkostwa usuwa bezpośrednie
udostępnienia Przestrzeni i zadań, Pulpitów oraz Filtrów. Samo ponowne
dołączenie nie odtwarza tych ról. Usunięcie członkostwa w prywatnej
Przestrzeni lub prywatnym zadaniu usuwa również zależne członkostwa zadań.

Odebranie dostępu do Workspace albo obniżenie roli osoby z prawem
zapisu do gościa unieważnia wspólne sesje ONLYOFFICE na Dysku
i w Dokumentach. Współautorzy muszą ponownie otworzyć pliki.

> [!WARNING]
> Usunięcie Workspace jest trwałe. Właściciel musi mieć jeszcze jeden
> **własny** Workspace i wpisać aktualną nazwę usuwanego. Członkostwo
> w cudzym Workspace nie wystarczy. Po usunięciu aktywnego Workspace
> Ancore przełączy właściciela do innego własnego Workspace.

## Jak sprawdzić dostęp w kodzie

1. [Middleware](../backend/workplaces/middleware.py) rozpoznaje aktywny
   Workspace z sesji lub adresu `/workplaces/<slug>/…`.
   [Usługi Workspace](../backend/workplaces/services.py) sprawdzają członkostwo.
   Zakres danych wyznaczają `workspace_owner(request)` i `request.workplace`.
   Autorem zmiany pozostaje `request.user`.
2. [Polityka modułów](../backend/workplaces/policy.py) ogranicza dostęp
   gości i wyłączonych modułów. Dla Przestrzeni, zadań i ich zawartości
   zastosuj jeszcze [visible_to i editable_to](../backend/spaces/access.py).
   Sprawdzaj też dostępne relacje w formularzach i stan po założeniu blokady.
3. [Obsługa członków](../backend/workplaces/team_views.py),
   [linki do Workspace](../backend/workplaces/invitations.py) i
   [udostępnienia zasobów](../backend/workplaces/sharing.py) sprawdzają
   uprawnienia przy zapisie w transakcji. Kontrolki widoku w
   [TeamTable](../frontend/app/src/workspaces/TeamTable.tsx)
   korzystają z uprawnień zwróconych przez serwer.
4. [Zespół zadania](../backend/spaces/task_team.py) stosuje osobne role.
   [Sygnały Przestrzeni](../backend/spaces/signals.py) usuwają zależne
   udostępnienia. `QuerySet.update()` omija sygnały modelu.

Przy zmianach sprawdź zwykły adres, adres z identyfikatorem Workspace i API.
Powtórz próbę po odebraniu uprawnień w drugiej sesji. Scenariusze obejmują
[role i moduły](../backend/workplaces/test_workspace_system.py),
[linki do zasobów](../backend/workplaces/test_resource_sharing.py),
[prywatne zadania](../backend/spaces/test_independent_tasks.py)
oraz [sesje edytora](../backend/workplaces/test_read_only_documents.py).
