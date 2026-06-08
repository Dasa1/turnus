# ZOR optimizator — automatsko planiranje i balansiranje turnusnog rasporeda

Cjelokupni proces automatskog planiranja i balansiranja rasporeda temelji se na tri ključna koraka:

1. generiranje inicijalnog turnusa
2. zakonska i operativna provjera rasporeda
3. optimizacija i balansiranje sati prema mjesečnom fondu

Cilj sustava je automatski izraditi raspored koji:

- osigurava minimalnu operativnu pokrivenost turnusnih smjena
- poštuje odsutnosti i ručno zaključane smjene
- provjerava dnevni i tjedni odmor
- sprječava izmjene izvan ciljanog mjeseca
- svakog zaposlenika dovodi na točan mjesečni fond sati ili na definiranu dopuštenu toleranciju
- jasno prikazuje prijelazne noćne smjene između dva mjeseca

---

## 1. Inicijalno generiranje turnusa

Sustav najprije gradi osnovni kostur rasporeda za svakog zaposlenika.

Raspored se generira na temelju definiranog turnusnog ciklusa u bazi.

Primjer turnusa:

```text
12 / 24 / 12 / 48
```

To znači:

| Korak | Smjena |
|---|---|
| 1 | dnevna smjena 12 h |
| 2 | 24 h odmora |
| 3 | noćna smjena 12 h |
| 4 | 48 h odmora |

Generiranje uzima u obzir:

- datum ulaska zaposlenika u smjensku grupu
- pripadajući offset grupe
- smjensku grupu, npr. A, B, C ili D
- definirani turnusni obrazac
- evidentirane odsutnosti
- ručno zaključane smjene
- granice ciljanog mjeseca
- dodatni vremenski buffer za validaciju odmora

Ako je za zaposlenika evidentirana odsutnost, primjerice godišnji odmor, bolovanje, plaćeni dopust ili druga blokirajuća odsutnost, sustav na taj dan ne generira redovnu turnusnu smjenu.

Zaključane smjene koje je planer ručno postavio i označio katancem u UI-ju ostaju netaknute. Optimizer ih ne smije mijenjati, brisati, skraćivati niti zamjenjivati.

---

## 2. Vremenski buffer na granicama mjeseca

Za ispravnu provjeru odmora na granicama mjeseca sustav učitava dodatni vremenski buffer, primjerice:

```text
4 dana prije početka ciljanog mjeseca i 4 dana nakon završetka ciljanog mjeseca
```

Odnosno:

```text
±96 h
```

Buffer se koristi zato da se mogu ispravno provjeriti:

- dnevni odmor između smjena koje prelaze granicu mjeseca
- tjedni odmor u tjednima koji počinju prije ili završavaju nakon ciljanog mjeseca
- kontinuitet noćnih i dnevnih smjena
- utjecaj prethodnog i sljedećeg rasporeda na ciljani mjesec

Važno pravilo:

> Buffer smjene se koriste samo za čitanje i validaciju. Optimizer ne smije mijenjati, brisati, skraćivati ni dodavati smjene izvan ciljanog mjeseca.

Sve optimizacijske izmjene moraju biti ograničene na razdoblje:

```text
prvi dan mjeseca 00:00 — zadnji dan mjeseca 24:00
```

Na taj način se sprječava neželjeno prelijevanje izmjena na dane izvan mjeseca.

---

## 3. Zakonska i operativna provjera rasporeda

Svaka generirana ili izmijenjena smjena prolazi kroz validator pravila.

Validator provjerava najmanje sljedeće:

| Pravilo | Opis provjere |
|---|---|
| Dnevni odmor | provjerava se ima li zaposlenik potreban neprekidni odmor između smjena |
| Tjedni odmor | provjerava se ima li zaposlenik propisani tjedni odmor |
| Pokrivenost smjene | provjerava se minimalan broj zaposlenika po ključnoj smjeni |
| Odsutnosti | smjena se ne smije generirati preko odsutnosti |
| Zaključane smjene | zaključane smjene se ne smiju mijenjati |
| Granice mjeseca | optimizer ne smije mijenjati smjene izvan ciljanog mjeseca |
| Prijelazne noćne | smjene koje prelaze iz mjeseca u mjesec obračunski se dijele |
| Maksimalno radno vrijeme | provjerava se da izmjene ne stvaraju nedopušteno opterećenje |
| Noćni rad | posebno se označavaju sati noćnog rada radi evidencije i dodataka |

Za potrebe validatora preporučeno je imati konfigurabilne parametre, jer točna pravila mogu ovisiti o Zakonu o radu, kolektivnom ugovoru, pravilniku o radu, internim aktima ili posebnim pravilima organizacije.

Osnovni parametri mogu biti:

| Parametar | Preporučena početna vrijednost |
|---|---:|
| dnevni odmor | 12 h |
| tjedni odmor | 24 h + dnevni odmor |
| minimalna pokrivenost dnevne smjene | 3 zaposlenika |
| minimalna pokrivenost noćne smjene | 3 zaposlenika |
| noćni rad | 22:00–06:00 |
| izmjene izvan mjeseca | zabranjene |
| samostalne dopunske smjene kraće od 4 h | optimizer ih ne generira |

Napomena:

> Pravilo da optimizer ne generira samostalne smjene kraće od 4 sata treba tretirati kao interno operativno pravilo planiranja, a ne kao univerzalni zakonski minimum trajanja smjene.

---

## 4. Pokrivenost turnusnih smjena

Sustav mora osigurati minimalnu operativnu pokrivenost ključnih smjena.

Primjer pravila:

> U svakoj dnevnoj i noćnoj turnusnoj smjeni moraju biti planirana najmanje 3 zaposlenika.

Ključne smjene:

| Smjena | Oznaka | Minimalna pokrivenost |
|---|---|---:|
| dnevna turnusna | D12 | 3 |
| noćna turnusna | N12 | 3 |

Ako bi brisanje, zamjena ili skraćivanje smjene dovelo do pada pokrivenosti ispod minimuma, ta izmjena se odbija.

Primjer:

| Dan | Smjena | Pokrivenost prije | Izmjena | Pokrivenost nakon | Status |
|---|---|---:|---|---:|---|
| 12.6. | D12 | 3 | brisanje jednog radnika | 2 | odbijeno |
| 13.6. | N12 | 4 | brisanje jednog radnika | 3 | dopušteno |

---

## 5. Mjesečni cilj sati

Za svakog zaposlenika sustav računa ciljani mjesečni broj sati.

Osnovna formula:

```text
Cilj = mjesečni fond sati - (dani godišnjeg odmora × 8)
```

Primjer:

| Stavka | Sati |
|---|---:|
| Mjesečni fond sati | 168 |
| Godišnji odmor 1 dan | -8 |
| Cilj zaposlenika | 160 |

Nakon inicijalnog generiranja sustav računa:

```text
Delta = planirani sati - cilj
```

Tumačenje delte:

| Delta | Značenje |
|---:|---|
| 0 | zaposlenik je točno na cilju |
| pozitivna | zaposlenik ima višak sati |
| negativna | zaposleniku nedostaju sati |

Primjer:

| Zaposlenik | Cilj | Planirano | Delta |
|---|---:|---:|---:|
| A | 160 | 160 | 0 |
| B | 160 | 172 | +12 |
| C | 160 | 153 | -7 |

---

## 6. Prijelazne noćne smjene između mjeseci

Noćne smjene koje prelaze iz jednog mjeseca u drugi treba posebno prikazivati i obračunski razdvajati.

Ako se koristi smjena `19:00–07:00`, tada se na prijelazu mjeseca dijeli ovako:

| Dio smjene | Vrijeme | Oznaka | Sati | Mjesec |
|---|---|---|---:|---|
| prvi dio | 19:00–24:00 | N5 | 5 h | prethodni mjesec |
| drugi dio | 00:00–07:00 | N7 | 7 h | sljedeći mjesec |

Dakle:

```text
N5 + N7 = 12 h
```

Ako se koristi smjena `20:00–08:00`, tada se dijeli ovako:

| Dio smjene | Vrijeme | Oznaka | Sati | Mjesec |
|---|---|---|---:|---|
| prvi dio | 20:00–24:00 | N4 | 4 h | prethodni mjesec |
| drugi dio | 00:00–08:00 | N8 | 8 h | sljedeći mjesec |

Dakle:

```text
N4 + N8 = 12 h
```

Ovaj prikaz je važan jer prijelazne noćne smjene mogu stvoriti neparne mjesečne ostatke sati, posebno kod modela `19:00–07:00`.

Primjer:

| Datum | Prikaz | Sati u mjesecu |
|---|---|---:|
| 31.1. | N5 | 5 |
| 1.2. | N7 | 7 |

Iako se vizualno prikazuju kao dva dijela, sustav mora znati da se radi o jednoj stvarnoj noćnoj smjeni koja je prešla granicu mjeseca.

---

## 7. Model oznaka smjena za vizualni prikaz

Za pregledan UI koristi se jedinstveni model oznaka.

### 7.1. Turnusne smjene

| Oznaka | Opis | Primjer vremena | Sati |
|---|---|---|---:|
| D12 | dnevna turnusna smjena | 07:00–19:00 ili 08:00–20:00 | 12 |
| N12 | noćna turnusna smjena | 19:00–07:00 ili 20:00–08:00 | 12 |

### 7.2. Prijelazne noćne smjene

Za model `19:00–07:00`:

| Oznaka | Opis | Vrijeme | Sati |
|---|---|---|---:|
| N5 | prvi dio prijelazne noćne | 19:00–24:00 | 5 |
| N7 | drugi dio prijelazne noćne | 00:00–07:00 | 7 |

Za model `20:00–08:00`:

| Oznaka | Opis | Vrijeme | Sati |
|---|---|---|---:|
| N4 | prvi dio prijelazne noćne | 20:00–24:00 | 4 |
| N8 | drugi dio prijelazne noćne | 00:00–08:00 | 8 |

### 7.3. Dopunske jutarnje smjene

Posebne korekcijske smjene se ne koriste kao zasebna vizualna kategorija.

Umjesto toga koristi se jedinstvena kategorija:

> dopunska jutarnja smjena

Dopunska jutarnja smjena služi za popunjavanje i balansiranje mjesečnog fonda sati.

Standardno traje 8 sati, ali se po potrebi može skratiti na 4–7 sati.

| Oznaka | Opis | Primjer vremena | Sati |
|---|---|---|---:|
| J8 | puna dopunska jutarnja smjena | 08:00–16:00 | 8 |
| J7 | skraćena dopunska jutarnja smjena | 08:00–15:00 | 7 |
| J6 | skraćena dopunska jutarnja smjena | 08:00–14:00 | 6 |
| J5 | skraćena dopunska jutarnja smjena | 08:00–13:00 | 5 |
| J4 | skraćena dopunska jutarnja smjena | 08:00–12:00 | 4 |

Smjene J1, J2 i J3 optimizer ne generira kao samostalne smjene.

Ako se pojavi potreba za povećanjem fonda za 1, 2 ili 3 sata, sustav to rješava kombinacijom zamjene 12-satne smjene s 8-satnom smjenom i dodavanjem odgovarajuće J5, J6 ili J7 smjene.

### 7.4. Odsutnosti i neradni dani

| Oznaka | Opis | Obračun |
|---|---|---|
| S | slobodan dan | 0 h |
| G | godišnji odmor | najčešće 8 h po danu |
| B | bolovanje | prema evidenciji |
| P | plaćeni dopust | prema evidenciji |
| NER | neradni dan / blagdan | prema pravilima fonda |

---

## 8. Razlog nastanka smjene

Iako se u vizualnom prikazu koristi samo oznaka J4–J8, sustav u pozadini treba spremati razlog nastanka smjene.

Primjer internih atributa:

| Polje | Primjer |
|---|---|
| `shift_type` | `J` |
| `duration_hours` | `6` |
| `start_time` | `08:00` |
| `end_time` | `14:00` |
| `source` | `optimizer` |
| `reason` | `balance_fund` |

Mogući razlozi:

| Reason | Značenje |
|---|---|
| `balance_fund` | smjena dodana radi balansiranja mjesečnog fonda |
| `coverage` | smjena dodana radi operativne potrebe |
| `manual` | smjena ručno dodana |
| `training` | edukacija |
| `admin` | administrativni ili pomoćni poslovi |

Tako UI ostaje jednostavan, a sustav i dalje zna je li J-smjena nastala zbog fonda, pokrivenosti ili ručnog unosa.

---

## 9. Rješavanje viška sati

Ako zaposlenik ima višak sati, optimizer pokušava smanjiti broj sati bez narušavanja pokrivenosti i odmora.

Primjer:

| Zaposlenik | Cilj | Planirano | Delta |
|---|---:|---:|---:|
| A | 160 | 172 | +12 |

Sustav višak rješava sljedećim redoslijedom.

### 9.1. Brisanje 12-satne turnusne smjene

Prvi pokušaj je brisanje jedne redovne 12-satne turnusne smjene.

Brisanje je dopušteno samo ako:

- smjena nije zaključana
- smjena nije na dan odsutnosti
- smjena se nalazi unutar ciljanog mjeseca
- brisanjem se ne ruši minimalna pokrivenost
- brisanje ne narušava dnevni ili tjedni odmor
- brisanje ne stvara nelogičan raspored

Primjer:

| Prije | Izmjena | Nakon |
|---|---|---:|
| 172 h | obrisana jedna D12/N12 | 160 h |

### 9.2. Zamjena 12-satne smjene s 8-satnom smjenom

Ako brisanje nije moguće zbog pokrivenosti, optimizer pokušava zamijeniti 12-satnu smjenu kraćom 8-satnom smjenom.

Primjeri:

| Zamjena | Efekt |
|---|---:|
| D12 → J8 | -4 h |
| N12 → P8 ili druga dopuštena 8 h smjena | -4 h |

Ova metoda je korisna kada treba smanjiti fond za 4 sata, ali se radnika ne može potpuno ukloniti iz rasporeda.

### 9.3. Skraćivanje postojeće J-smjene

Ako radnik već ima dopunsku jutarnju smjenu, ona se može skratiti radi točnog dolaska na fond.

Primjer:

| Prije | Potrebno umanjenje | Nakon |
|---|---:|---|
| J8 | -3 h | J5 |
| J8 | -1 h | J7 |
| J6 | -2 h | J4 |

Optimizer ne smije skratiti J-smjenu ispod internog minimuma od 4 sata.

---

## 10. Rješavanje manjka sati

Ako zaposleniku nedostaju sati, optimizer dodaje dopunske jutarnje smjene J4–J8.

Primjer:

| Zaposlenik | Cilj | Planirano | Manjak |
|---|---:|---:|---:|
| B | 160 | 153 | -7 |

Rješenje:

| Dodana smjena | Efekt |
|---|---:|
| J7 | +7 h |

Konačno:

| Stavka | Sati |
|---|---:|
| Prije dopune | 153 |
| Dodano J7 | +7 |
| Ukupno | 160 |

---

## 11. Pravilo za male manjke od 1, 2 ili 3 sata

Budući da optimizer ne generira samostalne J1, J2 ili J3 smjene, manjkovi od 1, 2 ili 3 sata rješavaju se indirektno.

Metoda:

1. pronađe se postojeća 12-satna smjena koju je dopušteno zamijeniti s 8-satnom
2. time se broj sati smanji za 4
3. zatim se doda J5, J6 ili J7
4. neto učinak bude +1, +2 ili +3 sata

Tablica:

| Manjak | Zamjena | Dodavanje | Neto efekt |
|---:|---|---|---:|
| 1 h | 12 h → 8 h | J5 | +1 |
| 2 h | 12 h → 8 h | J6 | +2 |
| 3 h | 12 h → 8 h | J7 | +3 |

Primjer za manjak od 3 sata:

| Korak | Efekt |
|---|---:|
| početno stanje | 157 h |
| cilj | 160 h |
| manjak | 3 h |
| jedna D12/N12 zamijenjena s J8/P8 | -4 h |
| dodana J7 | +7 h |
| konačno | 160 h |

Na ovaj način sustav ne mora generirati samostalne mikro-smjene kraće od 4 sata, a ipak može točno zatvoriti mjesečni fond.

Ako nije moguće pronaći 12-satnu smjenu za zamjenu, sustav mora označiti problem kao neriješen ili tražiti ručnu intervenciju planera.

---

## 12. Opća logika dodavanja J-smjena

Ako zaposleniku nedostaje više od 8 sati, sustav dodaje kombinacije J8 i jedne skraćene J-smjene.

Primjeri:

| Manjak | Rješenje |
|---:|---|
| 4 h | J4 |
| 5 h | J5 |
| 6 h | J6 |
| 7 h | J7 |
| 8 h | J8 |
| 9 h | J8 + metoda za 1 h |
| 10 h | J8 + metoda za 2 h |
| 11 h | J8 + metoda za 3 h |
| 12 h | D12/N12 ako treba pokrivenost, ili J8 + J4 |
| 13 h | J8 + J5 |
| 14 h | J8 + J6 |
| 15 h | J8 + J7 |
| 16 h | J8 + J8 |

Praktično pravilo:

> Zadnja dopunska J-smjena planira se odmah u trajanju koje je potrebno za zatvaranje fonda, ali samo ako je trajanje između 4 i 8 sati.

Ako je ostatak 1–3 sata, koristi se metoda 12 h → 8 h + J5/J6/J7.

---

## 13. Smještaj dopunskih J-smjena

Dopunske J-smjene se ne postavljaju nasumično, nego se biraju prema sustavu bodovanja.

Sustav traži najbolji mogući dan, uz poštivanje odmora, pokrivenosti i kvalitete rasporeda.

Najbolje lokacije:

- sredina duljeg slobodnog intervala
- dan koji ne dira zaštićeni tjedni odmor
- dan koji nije nedjelja
- dan koji nije blagdan
- dan koji nije neposredno nakon noćne smjene
- dan koji nije neposredno prije noćne smjene
- dan gdje J-smjena ne narušava dnevni ili tjedni odmor

Primjer bodovanja:

| Situacija | Kazna |
|---|---:|
| J-smjena u sredini dugog slobodnog intervala | 0 |
| J-smjena neposredno nakon noćne | visoka |
| J-smjena neposredno prije noćne | visoka |
| J-smjena na subotu | srednja |
| J-smjena na nedjelju | visoka |
| J-smjena na blagdan | visoka |
| J-smjena koja narušava dnevni odmor | blokada |
| J-smjena koja narušava tjedni odmor | blokada |

Sustav bira opciju s najmanjim brojem kaznenih bodova.

---

## 14. Preporučeni vizualni prikazi

Za pregledan rad planera preporučuju se tri povezana prikaza.

### 14.1. Raspored po zaposleniku

| Zaposlenik | 1. | 2. | 3. | 4. | 5. | 6. | 7. | Ukupno | Fond | Delta |
|---|---|---|---|---|---|---|---|---:|---:|---:|
| A | D12 | N12 | S | S | J8 | S | J4 | 160 | 160 | 0 |
| B | S | D12 | N12 | S | J6 | S | S | 160 | 160 | 0 |
| C | N7 | S | D12 | N12 | S | J8 | S | 160 | 160 | 0 |

Ovaj prikaz je najkorisniji za planere i zaposlenike.

### 14.2. Pokrivenost po danu i smjeni

| Dan | D12 | N12 | J-smjene | Status |
|---|---:|---:|---:|---|
| 1. | 3 | 3 | 2 | OK |
| 2. | 3 | 3 | 1 | OK |
| 3. | 4 | 3 | 0 | OK |
| 4. | 2 | 3 | 2 | blokada — D12 ispod minimuma |

Ovaj prikaz pokazuje ispunjava li se minimalna operativna pokrivenost.

### 14.3. Sažetak sati po zaposleniku

| Zaposlenik | Turnus sati | Prijelazne noćne | J-smjene | Odsutnosti | Ukupno rada | Fond | Delta |
|---|---:|---:|---:|---:|---:|---:|---:|
| A | 144 | 0 | 16 | 0 | 160 | 160 | 0 |
| B | 132 | 0 | 28 | 0 | 160 | 160 | 0 |
| C | 148 | 7 | 5 | 0 | 160 | 160 | 0 |

Ovaj prikaz je najvažniji za obračun i kontrolu fonda.

---

## 15. Pravilo završetka optimizacije

Optimizacija se smatra uspješnom ako su ispunjeni sljedeći uvjeti:

| Uvjet | Status |
|---|---|
| svi zaposlenici su na mjesečnom cilju ili unutar dopuštene tolerancije | OK |
| nema narušavanja dnevnog odmora | OK |
| nema narušavanja tjednog odmora | OK |
| nema pada pokrivenosti ispod minimuma | OK |
| nema izmjena zaključanih smjena | OK |
| nema izmjena izvan ciljanog mjeseca | OK |
| nema samostalnih J1–J3 smjena koje je generirao optimizer | OK |
| prijelazne noćne smjene su pravilno podijeljene | OK |

Preporučena završna formulacija:

> Sustav nema detektiranih blokirajućih povreda prema implementiranim pravilima ZOR validatora i internim pravilima planiranja.

Ne preporučuje se formulacija:

> Sustav je u potpunosti usklađen sa zakonom.

Razlog je što konačna usklađenost može ovisiti i o kolektivnom ugovoru, pravilniku o radu, internim aktima, posebnim propisima i načinu evidentiranja radnog vremena.

---

## 16. Sažetak konačne logike

ZOR optimizator radi prema sljedećoj logici:

1. generira osnovni turnus prema grupi i offsetu
2. poštuje odsutnosti i zaključane smjene
3. učitava buffer od ±96 h samo za validaciju
4. izračunava mjesečni cilj svakog zaposlenika
5. provjerava dnevni i tjedni odmor
6. provjerava minimalnu pokrivenost D12 i N12 smjena
7. prijelazne noćne smjene prikazuje i obračunava kao N5/N7 ili N4/N8
8. zaposlenicima s viškom sati briše, zamjenjuje ili skraćuje smjene
9. zaposlenicima s manjkom sati dodaje dopunske J-smjene
10. J-smjene koristi u rasponu J4–J8
11. ne generira samostalne J1–J3 smjene
12. male manjke od 1–3 h rješava metodom 12 h → 8 h + J5/J6/J7
13. sve izmjene radi isključivo unutar ciljanog mjeseca
14. na kraju prikazuje ukupan fond, planirane sate i deltu po zaposleniku

Ovaj model daje jednostavniji i čišći sustav jer se ne uvodi posebna kategorija korekcijskih smjena. Sve dopune fonda vode se kroz J-smjene, dok se razlog nastanka smjene sprema u pozadini kroz atribute poput `source` i `reason`.

Tako raspored ostaje vizualno razumljiv, a optimizator i dalje zadržava dovoljno informacija za analitiku, reviziju i objašnjenje zašto je određena smjena dodana ili skraćena.

---

## 17. Nadogradnje i rješenja za specifične situacije (Kolovoz 2026 i buduće faze)

Tijekom razvoja i testiranja rasporeda za četiri mjeseca u 2026. godini, uočene su specifične situacije i implementirana su rješenja koja služe kao temelj za daljnji razvoj sustava.

### 17.1. Problem smanjenog fonda sati i ograničenog kapaciteta (Kolovoz 2026.)
* **Problem**: U mjesecima s više državnih blagdana koji padaju na radni dan (poput kolovoza koji ima 2 blagdana i normu od 160h), ciljani fond sati zaposlenika se značajno smanjuje. Međutim, potreba za pokrivanjem objekta 24/7 ostaje identična. To stvara matematički jaz u kojem je ukupni potreban broj sati za pokrivanje smjena veći od ukupnog raspoloživog fonda radnika pod pravilom minimalne pokrivenosti.
* **Rješenje**: 
  - Proširen je prostor pretraživanja optimizatora na maksimalno **3 brisanja** (`deletions <= 3`) i **5 zamjena** (`swaps <= 5`) po zaposleniku. To je omogućilo optimizatoru pronalaženje rješenja s manje ukupnih radnih dana u malim grupama (npr. Grupa D).
  - Plonerima je omogućeno isključivanje opcije "Min. pokrivenost" kako bi se sati mogli uravnotežiti na cilj (160h) dopuštajući privremene padove pokrivenosti na kritične dane, koje planer potom ručno korigira ili rješava ispomoću.

### 17.2. Prijedlog za buduću fazu: Prioritetna noćna pokrivenost i fleksibilna dnevna pokrivenost (Brainstorming)
Ako se u budućnosti odluči dalje razvijati algoritam, predlaže se implementacija koncepta **"Pokrivnih grupa" (Coverage Groups)** kako bi se riješio konflikt između blagdanskih normi i pokrivenosti:

#### A. Koncept pokrivnih grupa
Umjesto krute provjere pokrivenosti po pojedinačnom tipu smjene, smjene se grupiraju prema dobu dana:
* **Noćna pokrivna grupa (Night Group)**:
  - Sadrži isključivo 12-satne noćne smjene (`N12`).
  - **Uvjet**: Strogo i bez iznimke mora imati planirano minimalno 3 zaposlenika svaku večer.
* **Dnevna pokrivna grupa (Day Group)**:
  - Sadrži 12-satne dnevne smjene (`D12`), ali i sve dopunske smjene (`J8`, `J7`, `J6`, `J5`, `J4`).
  - **Uvjet**: Zbroj radnika u ovoj grupi tijekom dana mora iznositi minimalno 3 (ili se računa preklapanje u satima).

#### B. Kako to pomaže optimizatoru?
U mjesecima s manjim fondom sati (npr. 160h), optimizator može zamijeniti jednu `D12` smjenu (12h) s dopunskom `J8` smjenom (8h) za bilo kojeg zaposlenika.
* **Neto efekt na sate**: Zaposlenik gubi 4 sata rada, što mu pomaže da se spusti prema normi od 160h.
* **Neto efekt na pokrivenost**: Budući da `J8` (npr. od 08:00 do 16:00) i dalje pripada Dnevnoj pokrivnoj grupi, objekt je tijekom najaktivnijeg dijela dana pokriven s 3 čovjeka (2 na `D12` + 1 na `J8`).
* **Matematička ušteda**: Ovakvim "hibridnim" pokrivanjem dnevne smjene štedi se 4 sata dnevno bez potpunog ostavljanja smjene nepokrivenom.

#### C. Kompleksnost implementacije
Ovo rješenje bi zahtijevalo srednje teške izmjene u kodu:
1. U **Validatoru pravila** bi se pravilo pokrivenosti prilagodilo da provjerava zbroj radnika po grupama (`Day Group` i `Night Group`), umjesto po fiksnim ID-ovima smjena.
2. U **Optimizatoru** bi se omogućila zamjena `D12` $\rightarrow$ `J8` bez odbijanja zbog pada `D12` pokrivenosti, sve dok je zbroj u `Day Group` zadovoljen.

