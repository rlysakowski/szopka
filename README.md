# 🛒 Szopka — Rodzinna Aplikacja Zakupowa (PWA dla iPhone 15 Pro Max i iPhone 12)

Wspólna, lekka i działająca **100% za darmo** aplikacja zakupowa dla **Roberta**, **Ewy** i **Agi** — zbudowana w tej samej technologii PWA co `Training app` (bez konta deweloperskiego Apple, z działaniem offline w sklepie i prywatną synchronizacją na GitHubie).

---

## Jak zainstalować na iPhone 15 Pro Max i iPhone 12 (w 2 minuty)

### Krok 1 — Opublikuj na GitHub Pages (raz, na zawsze za darmo)
1. Załóż repozytorium na swoim koncie GitHub (np. `szopka`) i wrzuć zawartość folderu **`Shopping app`**.
2. W zakładce *Settings → Pages* wybierz gałąź `main` (folder `/root`).
3. Po chwili aplikacja będzie dostępna pod adresem `https://rlysakowski.github.io/szopka/`.

### Krok 2 — Zainstaluj na iPhone 15 Pro Max (Robert) i podłącz chmurę
1. Otwórz adres w **Safari** na iPhone 15 Pro Max.
2. Kliknij **Udostępnij** → **„Dodaj do ekranu początkowego”** → **Dodaj**.
3. Otwórz **Szopkę**, kliknij **⚙️ (Ustawienia)** w prawym górnym rogu.
4. W sekcji **☁️ Współdzielenie (GitHub)** wpisz nazwę prywatnego repozytorium (domyślnie `szopka-data` — utworzy się samo jako **prywatne**!) i wklej swój **GitHub Token** → kliknij **„🔌 Połącz i przetestuj”**.

### Krok 3 — Podłącz Ewę (iPhone 12) i Agę (Link bez instalacji) w 1 kliknięciu!
1. W **⚙️ Ustawieniach** kliknij **„👩 Kopiuj link zaproszenia dla Ewy (iPhone 12)”** i wyślij jej na Messengerze.
   - Ewa otwiera link w Safari → automatycznie ustawia jej się profil **Ewa** i wspólna synchronizacja → klika **Udostępnij → Dodaj do ekranu początkowego** i gotowe!
2. Kliknij **„👧 Kopiuj link «Lista życzeń» dla Agi”** i wyślij Adze na Messengerze.
   - Aga nie musi nic instalować ani konfigurować — klika link, wpisuje czego potrzebuje i od razu widzi status swoich próśb (`⏳ W kolejce`, `📅 Zaplanowane`, `🎉 Kupione!`).

---

## Podgląd lokalny na Macu
```bash
python3 -m http.server 8090
```
Następnie otwórz `http://localhost:8090` w przeglądarce.

---

## Najważniejsze funkcje Szopki

- **📥 Backlog („Wspólny worek”) + Wasza lista przedświąteczna na start**:
  - Szybkie dodawanie z polską normalizacją i tolerancją literówek (`jakblka`, `losos`, `oplatek`), szybkie pigułki ilości, etykieta `❓ Ile?` przypominająca o doprecyzowaniu ilości przed wyjściem do sklepu.
  - **🛡️ Detektor duplikatów** (koniec z wpisywaniem osobno *„sól i tabletki do zmywarki”* i niżej znowu *„sól do zmywarki”*!).
  - **📋 Importer z Messengera** — wklejasz luźny tekst linia po linii, a Szopka parsuje go na produkty i wyłapuje powtórki.
  - **🗓️ Planer zakupów** — rozkładanie Backlogu na wielosklepowe wyprawy (np. *Wtorek – zakupy przedświąteczne*), sklepy i osoby kupujące, z automatyczną podpowiedzią najlepszego sklepu.
- **🛒 Tryb sklepowy**:
  - 8 gotowych miejsc: **Delikatesy Domowe**, **Lewiatan**, **Auchan**, **Lidl**, **Żabka**, **Rossmann**, **Plac Imbramowski**, **Allegro** (+ dodawanie kolejnych).
  - Grupowanie po kategoriach (alejkach), widoczny autor dodania (`R`, `E`, `A`), przenoszenie brakujących rzeczy między sklepami jednym kliknięciem (`⇄`), przypisanie osoby kupującej (*Robert / Ewa / Razem*) oraz opcja utrzymania włączonego ekranu.
  - **✅ Zakupy zakończone** — jeśli zostaną niekupione produkty, aplikacja pozwala zaznaczyć, które mają trafić do nowej/innej listy, a pozostałe automatycznie odkłada do Backlogu.
- **🧠 Uczenie się nawyków + 🕰️ Historia**:
  - Zapamiętuje rytm zużycia produktów, ulubione sklepy, pary koszykowe oraz ostatnie ilości — i podpowiada co dorzucić do Backlogu.
  - Pobieranie całych dawnych list lub pojedynczych produktów z Historii do nowej listy/Backlogu.
- **✨ Raporty i Humor (ZERO rywalizacji!)**:
  - Wspólne statystyki Waszego domu (ulubione sklepy, Złota Dziesiątka produktów, rytm tygodnia, produkty-wędrowniczki, wspólne odznaki Co-op) bez żadnych rankingów „kto więcej”.
  - Niezależny wybór motywu (**Jasny / Ciemny**) i rozmiaru czcionki na każdym iPhonie.
