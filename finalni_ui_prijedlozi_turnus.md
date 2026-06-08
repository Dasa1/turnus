# Finalni prijedlog izmjena za UI stranice rasporeda smjena

## Cilj dokumenta

Ovaj dokument sadrži objedinjene prijedloge za poboljšanje UI/UX-a stranice za raspored smjena u aplikaciji Turnus.ai.

Fokus prijedloga je na:

- desktop layoutu,
- header akcijama,
- gridu rasporeda,
- desnom pomoćnom panelu,
- mobile viewu,
- responzivnosti,
- prioritetima implementacije.

Glavni cilj je da korisnik brzo i jasno može:

- pregledati raspored,
- vidjeti zaposlenike i dane,
- razumjeti smjene,
- prepoznati konflikte,
- provjeriti usklađenost,
- objaviti raspored,
- raditi jednako dobro na desktopu, tabletu i mobitelu.

---

# 1. Trenutni dojam UI-ja

Trenutni UI ima vrlo dobru osnovu.

## Što već dobro funkcionira

- Dark theme izgleda profesionalno.
- Ljubičasti akcenti su konzistentni.
- Lijevi sidebar je jasan i pregledan.
- Grid rasporeda je vizualno razumljiv.
- Oznake smjena poput `D12`, `N12` i `J7` su dobro istaknute.
- Status usklađenosti daje korisniku sigurnost.
- Desni panel s dodatnim informacijama ima smisla.
- Cijela aplikacija izgleda kao ozbiljan SaaS/internal tool, a ne kao prototip.

## Glavni problemi koje treba riješiti

- Horizontalni scroll se pojavljuje na cijeloj stranici.
- Header akcije su prenatrpane.
- Desni panel zauzima dosta širine.
- Grid treba sticky header i sticky kolonu zaposlenika.
- Mobile view ne bi trebao kopirati desktop grid kao glavni prikaz.
- Statusni banner može biti kompaktniji.
- Potrebna je legenda za smjene.
- Scrollbarovi vizualno odskaču od ostatka dizajna.

---

# 2. Desktop layout

## Trenutna struktura

Desktop layout je dobro zamišljen:

```txt
Sidebar | Glavni sadržaj | Desni pomoćni panel
```

## Preporučena struktura

```txt
┌──────────────┬──────────────────────────────────────────────┬────────────────────┐
│ Sidebar      │ Glavni sadržaj / raspored                    │ Desni panel         │
│              │ Header + status + grid                       │ Zamjene / logovi    │
└──────────────┴──────────────────────────────────────────────┴────────────────────┘
```

## Preporuka

Zadržati postojeću osnovnu strukturu, ali doraditi ponašanje layouta.

### Desktop pravila

- Sidebar ostaje fiksan.
- Glavni sadržaj mora biti primarni fokus.
- Desni panel treba biti sklopiv.
- Horizontalni scroll treba biti samo unutar grid tablice.
- Header treba ostati u jednom redu.
- Sekundarne akcije treba premjestiti u meni `Više`.

---

# 3. Horizontalni scroll

## Problem

Na screenshotu se vidi horizontalni scrollbar preko cijele stranice.

To nije idealno jer korisnik može izgubiti kontekst stranice, sidebar, header ili desni panel.

## Prijedlog

Horizontalni scroll treba biti ograničen samo na grid rasporeda.

```txt
Stranica: bez horizontalnog scrolla
Grid rasporeda: horizontalno skrolabilan
```

## Primjer CSS logike

```css
.page {
  overflow-x: hidden;
}

.content {
  min-width: 0;
}

.schedule-grid-wrapper {
  max-width: 100%;
  overflow-x: auto;
  overflow-y: auto;
}
```

## Prioritet

Visok

---

# 4. Sticky kolona za zaposlenike

## Problem

Kod velikog broja dana korisnik horizontalnim scrollom može izgubiti informaciju kojem zaposleniku pripada red.

## Prijedlog

Kolona `Zaposlenici / Dani` treba ostati sticky.

```txt
┌─────────────────────┬───────────────────────────────────────────────┐
│ Zaposlenici / Dani  │ Dani u mjesecu                                │
│ sticky              │ horizontalno skrolabilno                      │
└─────────────────────┴───────────────────────────────────────────────┘
```

## Što treba ostati vidljivo

- inicijali zaposlenika,
- ime i prezime,
- planirani sati,
- cilj sati,
- odstupanje,
- eventualna upozorenja.

## Primjer CSS logike

```css
.employee-column {
  position: sticky;
  left: 0;
  z-index: 3;
  background: #111827;
}
```

## Prioritet

Visok

---

# 5. Sticky header za dane

## Problem

Kod vertikalnog scrollanja korisnik može izgubiti informaciju koji stupac predstavlja koji dan.

## Prijedlog

Header s danima i datumima treba ostati sticky na vrhu grida.

```txt
PON 1 | UTO 2 | SRI 3 | ČET 4 | PET 5 | SUB 6 | NED 7
```

## Primjer CSS logike

```css
.days-header {
  position: sticky;
  top: 0;
  z-index: 4;
  background: #111827;
}
```

## Prioritet

Visok

---

# 6. Header akcijski gumbi

## Trenutni problem

Header trenutno ima dosta akcija:

- `Objavi raspored`
- `Puni zaslon`
- `Obriši raspored`
- `Urav...`
- `Postavke pravila`
- statusi i kontrole pravila

To na većim ekranima može funkcionirati, ali na manjim desktop/tablet širinama brzo postaje prenatrpano.

## Važna odluka

Ne preporučuje se raditi header u dva reda kao primarno rješenje.

## Zašto ne dva reda

Dva reda bi riješila problem širine, ali bi napravila novi problem: zauzela bi više vertikalnog prostora i gurnula grid prema dolje.

Kod aplikacije za planiranje smjena najvažniji dio ekrana je grid, pa treba čuvati vertikalni prostor.

## Preporučeno rješenje

Zadržati header u jednom redu.

```txt
Primarne akcije ostaju vidljive.
Sekundarne akcije idu u meni Više.
Destruktivne akcije idu u meni Više + potvrda.
```

---

# 7. Predložena organizacija header akcija

## Uvijek vidljivo

```txt
Objavi raspored
```

Ovo je glavna akcija i treba biti najvidljivija.

## Vidljivo na desktopu ako ima mjesta

```txt
Puni zaslon
Status usklađenosti
Postavke pravila
```

## Premjestiti u meni `Više`

```txt
Obriši raspored
Regeneriraj raspored
Export
Import
Povijest promjena
Napredne postavke
Audit logovi
```

## Primjer desktop headera

```txt
[Status: Nacrt] [Dnevni odmor: 11h] [Min. pokrivenost: Uklj.]
                                      [Objavi raspored] [Puni zaslon] [Više]
```

## Primjer menija `Više`

```txt
Više
├─ Regeneriraj raspored
├─ Export
├─ Import
├─ Povijest promjena
├─ Postavke pravila
└─ Obriši raspored
```

## Pravilo za destruktivne akcije

`Obriši raspored` ne treba stalno biti vizualno dominantan.

Bolje ga je staviti u meni `Više` i tražiti potvrdu.

```txt
Jeste li sigurni da želite obrisati raspored?
Ova radnja se ne može lako poništiti.

[Odustani] [Obriši raspored]
```

## Prioritet

Visok

---

# 8. Status usklađenosti

## Trenutno dobro

Statusna poruka je korisna jer jasno govori korisniku da raspored nema konflikata.

Primjer trenutnog značenja:

```txt
Raspored nema pronađenih konflikata prema trenutno konfiguriranim pravilima.
```

## Problem

Banner zauzima dosta vertikalnog prostora.

## Prijedlog

Koristiti dva oblika statusa:

1. Veliki banner.
2. Kompaktni status.

## Veliki banner koristiti kada

- postoje konflikti,
- postoje upozorenja,
- raspored nije provjeren,
- pravila su promijenjena,
- generiranje je upravo završeno,
- korisniku treba jasno objasniti stanje.

## Kompaktni status koristiti kada je sve u redu

```txt
✓ Usklađeno — nema pronađenih konflikata
[Detalji] [Postavke pravila]
```

## Primjeri stanja

### Sve je u redu

```txt
✓ Usklađeno
Nema pronađenih konflikata.
```

### Postoje upozorenja

```txt
⚠ 3 upozorenja u rasporedu
[Pogledaj detalje]
```

### Postoje greške

```txt
✕ Raspored nije usklađen
Pronađeno je 5 konflikata.
[Pogledaj konflikte]
```

## Prioritet

Srednji

---

# 9. Desni panel

## Trenutno stanje

Desni panel sadrži:

- zahtjeve za zamjenu,
- audit događaje,
- logove aktivnosti.

To je korisno, ali zauzima dosta horizontalnog prostora.

## Prijedlog

Desni panel treba biti sklopiv.

## Otvoreni panel

```txt
┌────────────────────┐
│ Zahtjevi za zamjenu│
│ Audit događaji     │
│ Upozorenja         │
│ Aktivnosti         │
└────────────────────┘
```

## Zatvoreni panel

```txt
| Aktivnosti |
```

ili ikona:

```txt
[≡]
```

## Dva moda rada

```txt
Fokus mode:
Sidebar + grid

Review mode:
Sidebar + grid + desni panel
```

## Preporuka

Na desktopu panel može biti otvoren po defaultu ako ima dovoljno širine.

Na manjim širinama panel treba biti zatvoren po defaultu.

## Prioritet

Srednji

---

# 10. Legenda smjena

## Problem

Oznake smjena su jasne korisniku koji poznaje sustav, ali novi korisnik možda neće odmah znati što znače.

Primjeri oznaka:

```txt
D12
N12
J7
```

## Prijedlog

Dodati legendu smjena.

## Primjer legende

```txt
Legenda:
D12 — dnevna smjena, 12h
N12 — noćna smjena, 12h
J7  — jutarnja smjena, 7h
```

## Gdje smjestiti legendu

Moguće opcije:

- iznad tablice,
- pored statusa usklađenosti,
- u popoveru,
- u meniju `Legenda smjena`,
- kao tooltip na oznaku smjene.

## Preporuka

Koristiti kompaktni gumb:

```txt
[Legenda smjena]
```

Klik otvara mali popover.

## Prioritet

Srednji

---

# 11. Stiliziranje scrollbarova

## Problem

Default browser scrollbarovi vizualno odskaču od dark UI-ja.

## Prijedlog

Scrollbar treba biti:

- taman,
- diskretan,
- dovoljno vidljiv,
- usklađen s ostatkom aplikacije.

## Primjer CSS-a

```css
.schedule-grid-wrapper::-webkit-scrollbar {
  height: 10px;
  width: 10px;
}

.schedule-grid-wrapper::-webkit-scrollbar-track {
  background: #0f172a;
}

.schedule-grid-wrapper::-webkit-scrollbar-thumb {
  background: #334155;
  border-radius: 999px;
}

.schedule-grid-wrapper::-webkit-scrollbar-thumb:hover {
  background: #475569;
}
```

## Prioritet

Nizak do srednji

---

# 12. Responzivni breakpointi

## Preporučeni breakpointi

```txt
>= 1280px    Desktop
1024-1279px  Compact desktop / tablet landscape
768-1023px   Tablet
< 768px      Mobile
```

---

# 13. Desktop ponašanje

## Layout

```txt
Sidebar otvoren
Desni panel otvoren ili sklopiv
Grid centralni fokus
Header u jednom redu
```

## Header

```txt
[Status] [Pravila] [Objavi raspored] [Puni zaslon] [Više]
```

## Grid

```txt
Sticky zaposlenici
Sticky dani
Horizontalni scroll samo unutar tablice
```

---

# 14. Compact desktop / tablet landscape

## Layout

```txt
Sidebar može biti uži
Desni panel defaultno zatvoren
Header akcije djelomično u meniju Više
Grid ostaje glavni fokus
```

## Header

```txt
[Status] [Objavi raspored] [Više]
```

## Pravila

- Sakriti manje važne kontrole.
- Desni panel otvoriti kroz drawer.
- Ne koristiti dva reda headera osim kao krajnji fallback.

---

# 15. Tablet portrait

## Preporuka

Tablet portrait treba biti bliži mobile prikazu nego desktop prikazu.

```txt
Top header
Tabovi za prikaz
Grid ili dnevni prikaz
Bottom sheet za akcije
```

## Mogući prikazi

```txt
Dan | Zaposlenik | Problemi | Tablica
```

## Prioritet

Srednji

---

# 16. Mobile view - osnovni princip

## Najvažnija odluka

Na mobileu ne treba forsirati puni desktop grid kao primarni prikaz.

Desktop grid je preširok i zahtijeva previše horizontalnog i vertikalnog scrollanja.

## Mobile treba biti optimiziran za

- brzu provjeru rasporeda,
- pregled smjena po danu,
- pregled rasporeda po zaposleniku,
- pregled konflikata,
- odobravanje ili provjeru zamjena,
- objavu rasporeda.

## Glavni mobile princip

```txt
Mobile default = prikaz po danu
Desktop default = grid prikaz
```

---

# 17. Mobile navigacija

## Problem

Desktop sidebar nije prikladan za mobile.

## Preporuka

Na mobileu koristiti bottom navigation ili hamburger/drawer.

## Opcija 1: Bottom navigation

```txt
[Raspored] [Zaposlenici] [Odsutnosti] [Više]
```

Pod `Više` staviti:

```txt
Turnusi
Postavke
Audit logovi
```

## Opcija 2: Hamburger drawer

```txt
☰
- Raspored
- Zaposlenici
- Odsutnosti
- Turnusi
- Postavke
```

## Preporuka

Za mobile bih koristio bottom navigation jer su glavne sekcije odmah dostupne.

## Prioritet

Visok

---

# 18. Mobile header

## Cilj

Mobile header treba biti kratak, jasan i ne smije zauzimati previše visine.

## Predloženi mobile header

```txt
┌──────────────────────────────┐
│ Javna vatrogasna...      ⋯   │
│ Lipanj 2026                  │
│ ✓ Usklađeno                  │
└──────────────────────────────┘
```

## Što header treba sadržavati

- organizaciju/lokaciju,
- mjesec,
- status rasporeda,
- meni s dodatnim akcijama.

## Što ne treba biti stalno vidljivo

- svi akcijski gumbi,
- svi filteri,
- svi detalji pravila.

## Prioritet

Visok

---

# 19. Mobile akcije

## Problem

Na mobileu nema dovoljno prostora za sve akcijske gumbe.

## Prijedlog

Koristiti meni `⋯` koji otvara bottom sheet.

## Primjer bottom sheeta

```txt
Akcije rasporeda

- Objavi raspored
- Provjeri usklađenost
- Postavke pravila
- Puni zaslon
- Regeneriraj raspored
- Export
- Obriši raspored
```

## Destruktivne akcije

`Obriši raspored` uvijek treba imati potvrdu.

```txt
Jeste li sigurni da želite obrisati raspored?

[Odustani] [Obriši]
```

## Prioritet

Visok

---

# 20. Mobile prikazi rasporeda

## Predloženi tabovi

```txt
[Dan] [Zaposlenik] [Problemi] [Tablica]
```

## Objašnjenje

### Dan

Default prikaz za mobile.

Korisnik vidi sve smjene za odabrani dan.

### Zaposlenik

Korisnik vidi raspored jednog zaposlenika kroz mjesec.

### Problemi

Korisnik vidi konflikte, upozorenja i manjkove pokrivenosti.

### Tablica

Napredni prikaz za korisnike koji žele puni grid.

---

# 21. Mobile default prikaz: Dan

## Preporuka

Prikaz po danu treba biti default mobile prikaz.

## Primjer

```txt
PON, 1. lipnja

D12 — Dnevna smjena, 12h
- Marko Horvat
- Ivan Kovač
- Josip Babić

N12 — Noćna smjena, 12h
- Ana Petrović
- Stjepan Marić

J7 — Jutarnja smjena, 7h
- Luka Novak
```

## Prednosti

- prirodno se čita na mobitelu,
- nema nepotrebnog horizontalnog scrollanja,
- korisnik brzo vidi tko radi određeni dan,
- lako se prikazuju konflikti i upozorenja.

## Prioritet

Visok

---

# 22. Mobile horizontalni izbor dana

## Prijedlog

Na vrhu prikaza dodati horizontalni date picker.

```txt
[1 Pon] [2 Uto] [3 Sri] [4 Čet] [5 Pet] [6 Sub] [7 Ned]
```

## Indikatori

Dan bez problema:

```txt
[5 Pet ✓]
```

Dan s upozorenjem:

```txt
[4 Čet !]
```

Dan s nepotpunom pokrivenošću:

```txt
[6 Sub •]
```

Trenutno odabrani dan treba biti jasno označen.

## Prioritet

Visok

---

# 23. Mobile kartice smjena

## Prijedlog

Umjesto ćelija u gridu koristiti kartice smjena.

## Primjer kartice bez problema

```txt
D12 — Dnevna smjena, 12h
07:00-19:00
Zaposlenici: 3/3

Marko Horvat
Ivan Kovač
Josip Babić

[Uredi smjenu]
```

## Primjer kartice s problemom

```txt
N12 — Noćna smjena, 12h
19:00-07:00
Zaposlenici: 2/3

⚠ Nedostaje 1 zaposlenik

[Dodaj zaposlenika]
```

## Pravila za kartice

- Kartica treba imati jasan naziv smjene.
- Treba prikazati vrijeme smjene.
- Treba prikazati popunjenost.
- Treba prikazati zaposlenike.
- Konflikti trebaju biti jasno označeni.
- Akcije trebaju biti dostupne, ali ne prenatrpane.

## Prioritet

Visok

---

# 24. Mobile prikaz po zaposleniku

## Svrha

Ovaj prikaz je koristan kada planer želi provjeriti raspored jednog zaposlenika kroz mjesec.

## Primjer

```txt
Marko Horvat
Plan: 160h / Cilj: 160h
Odstupanje: 0h

1 Pon — D12
2 Uto — Slobodno
3 Sri — Slobodno
4 Čet — N12
5 Pet — Slobodno
6 Sub — Slobodno
7 Ned — D12
```

## Dodatno prikazati

- ukupne planirane sate,
- cilj sati,
- odstupanje,
- prekovremene sate,
- upozorenja,
- dane odmora.

## Prioritet

Srednji

---

# 25. Mobile prikaz problema

## Svrha

Na mobileu je često najvažnije brzo znati postoje li problemi u rasporedu.

## Primjer bez problema

```txt
Problemi u rasporedu

✓ Nema konflikata
Raspored je usklađen prema trenutnim pravilima.
```

## Primjer s problemima

```txt
Problemi u rasporedu

3 upozorenja:

- 4. lipnja: nedostaje 1 zaposlenik za N12
- 8. lipnja: Marko Horvat nema minimalni dnevni odmor
- 12. lipnja: preklapanje smjena kod Ivana Kovača
```

## Akcije

Svaki problem može imati akciju:

```txt
[Pogledaj dan]
[Uredi smjenu]
[Riješi problem]
```

## Prioritet

Visok

---

# 26. Mobile tablični prikaz

## Svrha

Puni grid može ostati dostupan kao napredna opcija.

Ne treba biti default mobile prikaz.

## Ulaz u tablični prikaz

```txt
[Tablica]
```

ili

```txt
Prikaži tablični prikaz
```

## Pravila za mobile grid

- sticky prva kolona,
- sticky header dana,
- horizontalni scroll samo unutar grida,
- veće touch mete,
- minimalno 44px visina ćelije,
- jasno označen trenutni dan,
- bez previše sitnog teksta.

## Prioritet

Srednji

---

# 27. Mobile status usklađenosti

## Prijedlog

Na mobileu koristiti kompaktni status.

## Bez konflikata

```txt
✓ Raspored usklađen
Nema pronađenih konflikata.
```

## S konfliktima

```txt
⚠ 3 problema u rasporedu
[Pogledaj probleme]
```

## Upozorenje

```txt
⚠ Raspored ima upozorenja
Objava je moguća, ali preporučuje se provjera.
```

## Prioritet

Visok

---

# 28. Mobile sticky CTA za objavu

## Prijedlog

Na mobileu glavna akcija treba biti dostupna kao sticky bottom CTA.

## Kada je sve u redu

```txt
┌──────────────────────────────┐
│ ✓ Usklađeno        [Objavi]  │
└──────────────────────────────┘
```

## Kada postoje problemi

```txt
┌──────────────────────────────┐
│ ⚠ 3 problema       [Pogledaj]│
└──────────────────────────────┘
```

## Kada je objava onemogućena

```txt
┌──────────────────────────────┐
│ ✕ Nije usklađeno   [Riješi]  │
└──────────────────────────────┘
```

## Prioritet

Visok

---

# 29. Mobile desni panel

## Problem

Desni panel ne može postojati kao stalna kolona na mobileu.

## Prijedlog

Sadržaj desnog panela pretvoriti u:

- zasebne tabove,
- zasebne ekrane,
- bottom sheet,
- stavke unutar menija `Više`.

## Zahtjevi za zamjenu

Mogu biti zaseban tab:

```txt
[Raspored] [Zamjene] [Problemi]
```

## Audit logovi

Audit logove staviti pod `Više`, jer nisu primarna svakodnevna akcija.

```txt
Više
- Audit logovi
- Povijest promjena
```

## Prioritet

Srednji

---

# 30. Mobile uređivanje smjene

## Prijedlog

Klik na smjenu otvara bottom sheet.

## Primjer bottom sheeta

```txt
D12 — 1. lipnja
Dnevna smjena, 12h
07:00-19:00

Zaposlenici:
- Marko Horvat
- Ivan Kovač
- Josip Babić

Akcije:
[Dodaj zaposlenika]
[Zamijeni zaposlenika]
[Ukloni zaposlenika]
[Uredi smjenu]
```

## Zašto bottom sheet

Bottom sheet je bolji od klasičnog modala na mobileu jer:

- prirodniji je za touch,
- ne prekriva nepotrebno cijeli kontekst,
- lakše se zatvara swipe gestom,
- dobro radi za kratke akcije.

## Prioritet

Visok

---

# 31. Mobile primjer konačnog prikaza

```txt
┌──────────────────────────────┐
│ Javna vatrogasna...      ⋯   │
│ Lipanj 2026                  │
│ ✓ Usklađeno                  │
├──────────────────────────────┤
│ [Dan] [Zaposlenik] [Problemi]│
├──────────────────────────────┤
│ [1 Pon] [2 Uto] [3 Sri] ...  │
├──────────────────────────────┤
│ PON, 1. lipnja               │
│                              │
│ D12 — Dnevna 12h             │
│ 07:00-19:00                  │
│ Marko Horvat                 │
│ Ivan Kovač                   │
│ Josip Babić                  │
│                              │
│ N12 — Noćna 12h              │
│ 19:00-07:00                  │
│ Ana Petrović                 │
│ Stjepan Marić                │
│                              │
├──────────────────────────────┤
│ ✓ Usklađeno        [Objavi]  │
└──────────────────────────────┘
```

---

# 32. Tablet view

## Tablet landscape

Tablet landscape može biti bliži desktopu.

```txt
Sidebar kao ikone
Desni panel defaultno zatvoren
Grid ostaje glavni prikaz
Header je kompaktniji
```

## Tablet portrait

Tablet portrait treba biti bliži mobileu.

```txt
Header
Tabovi
Dnevni prikaz
Bottom sheet za akcije
Opcionalni tablični prikaz
```

## Prioritet

Srednji

---

# 33. Prazna stanja

## Zahtjevi za zamjenu

Trenutno stanje:

```txt
Nema zahtjeva za zamjenu.
```

To je jasno, ali može biti malo korisnije.

## Prijedlog

```txt
Nema zahtjeva za zamjenu
Kada zaposlenici pošalju zahtjev, prikazat će se ovdje.
```

## Audit logovi

Ako nema logova:

```txt
Nema aktivnosti
Promjene rasporeda prikazat će se ovdje.
```

## Problemi

Ako nema problema:

```txt
✓ Nema problema
Raspored je trenutno usklađen.
```

## Prioritet

Nizak do srednji

---

# 34. Hover, focus i active stanja

## Desktop

Dodati jasna stanja za:

- hover na ćeliji smjene,
- hover na zaposleniku,
- hover na danu,
- aktivni odabrani dan,
- odabranu smjenu,
- fokus putem tipkovnice.

## Mobile

Dodati jasna touch stanja za:

- pritisnutu karticu smjene,
- odabrani dan,
- otvoreni bottom sheet,
- disabled stanje gumba.

## Prioritet

Srednji

---

# 35. Accessibility preporuke

## Kontrast

Provjeriti kontrast za:

- ljubičaste gumbe,
- zelene statuse,
- žute oznake smjena,
- tekst u ćelijama,
- sekundarni tekst.

## Tipkovnica

Na desktopu omogućiti:

- navigaciju kroz grid tipkovnicom,
- focus ring,
- otvaranje ćelije Enterom,
- zatvaranje modala Escapeom.

## Touch mete

Na mobileu minimalne dodirne površine trebaju biti oko 44px.

## Prioritet

Srednji

---

# 36. Predloženi prioriteti implementacije

## Faza 1 - Kritični UX popravci

Cilj: učiniti desktop layout stabilnim i ugodnim za rad.

- Ograničiti horizontalni scroll samo na grid.
- Dodati sticky kolonu za zaposlenike.
- Dodati sticky header za dane.
- Srediti header akcije u jedan red.
- Sekundarne akcije staviti u meni `Više`.
- Destruktivne akcije staviti u `Više` + potvrda.
- Desni panel učiniti sklopivim.

## Faza 2 - Mobile osnovni prikaz

Cilj: napraviti mobile UX koji nije samo smanjeni desktop.

- Napraviti mobile prikaz po danu.
- Dodati horizontalni picker dana.
- Dodati kartice smjena.
- Dodati kompaktni mobile status usklađenosti.
- Dodati sticky bottom CTA za objavu.
- Premjestiti akcije u bottom sheet.
- Sidebar zamijeniti bottom navigationom ili drawerom.

## Faza 3 - Mobile napredni prikazi

Cilj: dodati funkcije koje planer stvarno treba na mobitelu.

- Dodati prikaz po zaposleniku.
- Dodati prikaz problema i konflikata.
- Dodati zahtjeve za zamjenu kao mobile tab ili ekran.
- Dodati napredni tablični prikaz za korisnike koji žele puni grid.

## Faza 4 - Poliranje

Cilj: podići dojam kvalitete proizvoda.

- Stilizirati scrollbarove.
- Dodati legendu smjena.
- Kompaktirati statusni banner.
- Doraditi responsive breakpointe.
- Dodati prazna stanja.
- Doraditi hover, focus i active stanja.
- Provjeriti accessibility.

---

# 37. Konačna preporuka za desktop

Na desktopu zadržati postojeći koncept:

```txt
Sidebar + header + status + veliki grid + sklopivi desni panel
```

Najvažnije izmjene:

- header ostaviti u jednom redu,
- sekundarne akcije premjestiti u `Više`,
- destruktivne akcije ne držati stalno vidljivima,
- grid učiniti boljim kroz sticky header i sticky zaposlenike,
- horizontalni scroll ograničiti samo na grid,
- desni panel učiniti sklopivim,
- status usklađenosti prikazivati kompaktnije kada je sve u redu.

---

# 38. Konačna preporuka za mobile

Na mobileu ne kopirati desktop grid kao glavni prikaz.

Mobile treba imati poseban UX:

```txt
Prikaz po danu kao default
Kartice smjena
Horizontalni izbor dana
Bottom sheet za akcije
Sticky CTA za objavu
Poseban tab za probleme
Poseban prikaz po zaposleniku
Opcionalni tablični prikaz
```

## Mobile hijerarhija

```txt
1. Dan
2. Smjene za taj dan
3. Status/pokrivenost
4. Problemi
5. Akcije
```

---

# 39. Konačna odluka za header akcije

## Ne preporučuje se

```txt
Header u dva reda kao primarno rješenje
```

## Preporučuje se

```txt
Jedan red + primarna akcija + meni Više
```

## Razlog

- čuva vertikalni prostor,
- grid ostaje glavni fokus,
- layout izgleda čišće,
- bolje skalira na tablet i mobile,
- rjeđe akcije nisu stalno u prvom planu,
- destruktivne akcije nisu previše istaknute.

## Pravilo

```txt
Primarne akcije su vidljive.
Sekundarne akcije idu u Više.
Destruktivne akcije idu u Više + potvrda.
```

---

# 40. Sažetak prioriteta

## Visoki prioritet

- Horizontalni scroll samo unutar grida.
- Sticky kolona za zaposlenike.
- Sticky header za dane.
- Header u jednom redu.
- Sekundarne akcije u `Više`.
- Mobile prikaz po danu.
- Mobile kartice smjena.
- Mobile horizontalni izbor dana.
- Mobile sticky CTA.
- Mobile bottom sheet za akcije.
- Mobile prikaz problema.

## Srednji prioritet

- Desni panel sklopiv.
- Legenda smjena.
- Kompaktni status usklađenosti.
- Prikaz po zaposleniku na mobileu.
- Zahtjevi za zamjenu kao mobile tab.
- Tablet layout.
- Hover/focus/active stanja.
- Accessibility dorade.

## Nizak do srednji prioritet

- Stilizirani scrollbarovi.
- Prazna stanja.
- Dodatno poliranje vizuala.
- Napredni mobile tablični prikaz.
