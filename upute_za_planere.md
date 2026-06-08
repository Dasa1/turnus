# 📋 SOTA Turnus — Priručnik za Planere i Administratore

Dobrodošli u **SOTA Turnus**, pametniji "digitalni Excel" namijenjen hrvatskim timovima koji rade u cikličkim i turnusnim rotacijama. Ovaj sustav spaja automatizaciju, fleksibilnost i potpunu usklađenost sa Zakonom o radu (ZOR).

Ovaj priručnik pruža detaljne korake i najbolje prakse za planere, administratore i voditelje smjena kako bi bez stresa kreirali, prilagodili i objavili optimalne rasporede.

---

## 🗺️ Sadržaj
1. [Core Koncept: Pametniji Excel](#1-core-koncept-pametniji-excel)
2. [Brzo Učitavanje Zaposlenika (CSV Importer)](#2-brzo-učitavanje-zaposlenika-csv-importer)
3. [Postavke: Lokacije, Timovi i Smjene](#3-postavke-lokacije-timovi-i-smjene)
4. [Evidencija Odsutnosti (Godišnji i Bolovanja)](#4-evidencija-odsutnosti-godišnji-i-bolovanja)
5. [Čarobnjak za Turnuse (Wizard za Rotacije)](#5-čarobnjak-za-turnuse-wizard-za-rotacije)
6. [Glavna Ploča za Planiranje (Interactive Grid)](#6-glavna-ploča-za-planiranje-interactive-grid)
   - [Automatsko Generiranje Nacrta](#automatsko-generiranje-nacrta)
   - [Drag & Drop Premještanje](#drag--drop-premještanje)
   - [Zaključavanje Smjena (Shift Locking)](#zaključavanje-smjena-shift-locking)
   - [Ručne Izmjene (Shift Edit Drawer)](#ručne-izmjene-shift-edit-drawer)
7. [Hrvatska ZOR Pravila i Konflikti](#7-hrvatska-zor-pravila-i-konflikti)
   - [Aktivna Pravila](#aktivna-pravila)
   - [Premošćivanje Konflikata (Override)](#premošćivanje-konflikata-override)
8. [Proces Objave i Audit Log](#8-proces-objave-i-audit-log)

---

## 1. Core Koncept: Pametniji Excel

Klasične tablice u Excelu pate od tri velika problema: ne znaju tko je na bolovanju, ne znaju tko je u kojoj rotaciji i nemaju pojma o hrvatskom Zakonu o radu. 
SOTA Turnus rješava te probleme u **tri koraka**:
1. **Definirate pravila igre** (tko radi, kada radi i gdje).
2. **Turnus Wizard** razvlači automatsku rotaciju (npr. *12h-24h-12h-48h*).
3. **Pametni Grid** provjerava zakonsku ispravnost u realnom vremenu i omogućava vam da rukama (Drag & Drop) "uglancate" raspored do savršenstva.

---

## 2. Brzo Učitavanje Zaposlenika (CSV Importer)

Kada prvi put postavljate sustav, ne morate ručno unositi 50 zaposlenika. SOTA ima integrirani **Batch CSV Importer**.

### Koraci za uvoz:
1. Otvorite stranicu **Zaposlenici** (`/employees`) u glavnom izborniku.
2. Kliknite na gumb **"Grupni uvoz (CSV)"** kako biste otvorili prozor za uvoz.
3. Pripremite podatke u Excelu ili bilježnici u sljedećem formatu (sa zarezom kao razdjelnikom):
   ```csv
   Ime,Prezime,Email,Telefon,UgovoreniSatiTjedno
   Ivan,Horvat,ivan.horvat@tvrtka.hr,0912345678,40
   Marko,Marić,marko.maric@tvrtka.hr,0958765432,40
   Ana,Kralj,ana.kralj@tvrtka.hr,0981122334,40
   ```
4. Jednostavno kopirajte te retke i zalijepite ih u veliko tekstualno polje u prozoru.
5. Kliknite **"Parsiraj i uvezi"**. Sustav će trenutačno validirati podatke, prepoznati radnike i dodati ih na popis sa statusom "Aktivni".

---

## 3. Postavke: Lokacije, Timovi i Smjene

U izborniku **Postavke** (`/settings`) konfigurirate osnovne građevne blokove vašeg rasporeda.

### A. Vrste Smjena (Shift Types)
Prilikom kreiranja smjena, odredite:
- **Kôd smjene:** Jednoslovna ili dvoslovna oznaka (npr. **D** za Dnevnu, **N** za Noćnu, **J** za Jutarnju).
- **Vremenski raspon:** Početak i kraj rada. 
- **Boja smjene:** Odaberite premium nijansu iz ugrađenog paletnog birača (npr. Sunčano žuta za dnevnu, Indigo plava za noćnu).

> [!TIP]
> **Noćne smjene (preko ponoći):** Ako smjena počinje u 19:00, a završava u 07:00 idućeg dana, sustav automatski detektira noćni rad i ispravno računa dnevni odmor za sljedeći dan!

### B. Timovi i Lokacije
Grupirajte zaposlenike u logičke cjeline (npr. *Tim A*, *Dojavni Centar*) te definirajte lokacije rada radi lakšeg filtriranja.

---

## 4. Evidencija Odsutnosti (Godišnji i Bolovanja)

Prije generiranja bilo kakvog rasporeda, ključno je unijeti planirane odsutnosti na stranici **Odsutnosti** (`/absences`).

### Vrste odsutnosti koje sustav prepoznaje:
* 🩺 **Bolovanje (SICK):** Označava se crvenim tonom, automatski blokira rad i isključuje zaposlenika iz svih generiranja.
* ✈️ **Godišnji odmor (VACATION):** Označava se smaragdnim tonom, služi za planirane ljetne/zimske odmore.
* 🏠 **Ostalo (OTHER):** Slobodni dani, plaćeni dopusti i sl.

### Provjera preklapanja:
Sustav ne dopušta unos datuma završetka koji je kronološki prije datuma početka. Jednom unesena odsutnost automatski se šalje u sustav pravila (*Rules Engine*) i postaje "štit" radnika.

---

## 5. Čarobnjak za Turnuse (Wizard za Rotacije)

Turnus predstavlja ciklus rada i odmora koji se ponavlja u beskonačnost. Čarobnjak (`/rotations`) omogućava kreiranje turnusa u **5 jednostavnih koraka**:

1. **Predložak (Template):** Odaberite standardni turnus (npr. *12/24/12/48* za zaštitare, policiju ili vatrogasce).
2. **Ciklus (Steps):** Definirajte što se radi koji dan. Na primjer:
   - Dan 1: Dnevna (D)
   - Dan 2: Slobodno (S)
   - Dan 3: Noćna (N)
   - Dan 4: Slobodno (S)
3. **Grupe i Offseti:** Kreirajte rotacijske grupe (Grupa A, B, C, D) i postavite im *pomake (offset days)*. Ako Grupa A kreće s Dnevnom danas, Grupa B kreće sutra (offset +1), Grupa C prekosutra (offset +2) i tako dalje.
4. **Zaposlenici:** Jednostavno dodijelite radnike u odgovarajuće grupe.
5. **Kalendarski Preview:** Pogledajte dinamički izračunatu matricu za sljedećih 14 dana kako biste provjerili jesu li grupe u savršenoj ravnoteži (pokrivaju li sve dane 24/7).

---

## 6. Glavna Ploča za Planiranje (Interactive Grid)

Glavno sučelje planera (`/schedules`) predstavlja srce aplikacije.

```
+-------------------------------------------------------------------------------+
|  Zaposlenici   | Dan 1 (Pon)  | Dan 2 (Uto)  | Dan 3 (Sri)  | Dan 4 (Čet)  ...|
+-------------------------------------------------------------------------------+
|  Ivan Horvat   |      D       |     [+]      |      N       |      B       ...|
|  Marko Marić   |     [+]      |      D       |     [+]      |      N       ...|
+-------------------------------------------------------------------------------+
```

```

### 📊 Dinamički obračun mjesečnog fonda sati (Norma - Odsutnosti)
Ispod imena svakog radnika sustav u realnom vremenu prikazuje omjer sati:
$$\text{Planirano sati} \ / \ \text{Korigirani fond} \ (\text{Norma} - \text{Odsutnosti})$$
- **Mjesečna norma:** Zadana je standardna norma za tekući mjesec (npr. **176 sati** za 22 radna dana u Lipnju 2026.).
- **Umanjenje za odsutnosti:** Svaki dan bolovanja (🩺) ili godišnjeg (✈️) koji pada na radni dan (pon-pet) automatski umanjuje mjesečnu normu za **8 sati** (opravdano izbivanje).
- **Primjer:** Ako radnik ima unesen tjedan dana bolovanja (-40h), njegov korigirani fond iznosi **136h**. Planer ga u smjenama treba rasporediti na točno 136h. Ako je raspoređen na 136h, sustav ispisuje `136h / 136h (-40h)`.

### 🤖 Automatsko Generiranje Nacrta
Kliknite na gumb **"Automatski generiraj"** u gornjem desnom kutu. Otvorit će se modal gdje možete definirati:
- **Opseg rada:** Generiranje za cijeli tim ili samo dio tima.
- **Poštivanje zaključanih smjena:** Ako ste neke smjene ručno fiksirali, označite ovo kako ih generator ne bi prepisao.
- **Poštivanje odsutnosti:** Automatski preskače generiranje turnusa na dane kada radnik ima bolovanje ili godišnji.

### 🖱️ Drag & Drop Premještanje
Želite presložiti smjenu?
1. Kliknite i držite smjenu koju želite premjestiti (npr. karticu **D** kod Ivana).
2. Odvucite je na slobodnu ćeliju drugog radnika ili drugog datuma.
3. Ispustite je. Sustav će je trenutačno premjestiti, **označiti je kao zaključanu (🔒)** i ponovno pokrenuti provjeru zakonskih pravila.

### 🔒 Zaključavanje Smjena i Slobodnih Dana (Locking)
Zaključana ćelija (prikazuje ikonu lokota Lock 🔒 u donjem desnom kutu) zaštićena je od automatskog generatora. 
- Ako ponovno pokrenete generator za to razdoblje, sustav će **zadržati** sve zaključane ćelije upravo onako kako ste ih vi ručno postavili, a turnuse ostalih zaposlenika prilagoditi oko njih.
- **Fiksiranje slobodnih dana:** Ako radnik zatraži slobodan dan (npr. petak zbog privatnog događaja), a ne želi trošiti dane godišnjeg, planer mu može dodijeliti "Slobodan dan" (DAY_OFF) i zaključati ga (🔒). Generator ga tada garantira ostaviti slobodnim.

### ✏️ Ručne Izmjene (Shift Edit Drawer)
Klikom na bilo koju ćeliju (bila ona popunjena ili prazna) otvara se desni klizni panel (**Shift Edit Drawer**). Ovdje možete:
- Dodati ili promijeniti vrstu smjene.
- Odabrati **Slobodan dan (DAY_OFF)** (prikazuje se kao elegantan sivi kôd **"S"** u gridu).
- Označiti smjenu/slobodan dan kao zaključanu ili je otključati.
- Obrisati smjenu (ćelija postaje prazan gumb `[+]`).

---

## 7. Hrvatska ZOR Pravila i Konflikti

SOTA Turnus ima ugrađen **Rules Engine v1** koji u pozadini neprekidno provjerava svaku izmjenu prema hrvatskom Zakonu o radu (ZOR).

### Aktivna Pravila:
* 🔴 **Preklapanje smjena (SHIFT_OVERLAP) [Severity: ERROR]:** Radnik ne može biti u dvije smjene u isto vrijeme na isti datum.
* 🔴 **Rad na odsutnostima (ABSENCE_CONFLICT) [Severity: ERROR]:** Radnik ne može biti raspoređen na smjenu ako ima evidentirano bolovanje ili godišnji.
* ⚠️ **Minimalni dnevni odmor (MIN_DAILY_REST) [Severity: CONDITIONAL_BLOCKER]:** Između kraja jedne i početka druge smjene mora proći propisani odmor.
  - 🔄 **Segmentirani preklopnik (11h vs 12h):** U vrhu glavne ploče nalazi se brza kontrola **"Dnevni odmor: 11h / 12h"**. 
  - Pleneri mogu jednim klikom prebacivati između općeg ZOR standarda (min 12h za redovne timove) i smjenskog standarda (min 11h za turnuse). Cijela tablica se trenutno revalidira u pozadini i ažurira prekršaje!
* ⚠️ **Minimalna pokrivenost smjena (MIN_SHIFT_COVERAGE) [Severity: WARNING]:** Provjerava ima li svaka planirana smjena dovoljan broj ljudi na određeni dan kako bi poslovanje teklo sigurno i legalno.
  - 🔄 **Potpuno opcionalno i podesivo (Bez hardkodiranja):** U vrhu glavne ploče (i unutar Conflict Drawera) nalazi se brzi preklopnik **"Min. pokrivenost: Uklj. / Isklj."**. Planeri mogu jednim klikom potpuno onemogućiti ili omogućiti ovu provjeru kako bi uklonili umjetne konflikte za smjene koje tim uopće ne koristi (poput J i P smjena).
  - **Ugrađene norme:** Dnevna smjena (D) i Noćna smjena (N) traže **minimalno 2 zaposlenika** na radu svakog dana. Jutarnja (J) i Popodnevna (P) su inicijalno postavljene na **min 0** (planer može dinamički postaviti bilo koji broj).
  - **Vizualni indikator (Header dot):** Ako je pravilo uključeno i na bilo koji dan padne broj radnika ispod minimuma, u zaglavlju tablice pokraj broja datuma pojavit će se **pulsirajuća narančasta točkica 🟡**. Ako se pravilo isključi, točkice i upozorenja trenutačno nestaju!
  - Detaljan prekršaj o tome koja točno smjena pati od manjka ljudi i koliko točno ljudi nedostaje ispisuje se u **Conflict Drawer-u** (npr. *"Nedostaje 1 zaposlenik u smjeni D"*), gdje također možete mijenjati željeni minimum za svaku smjenu u realnom vremenu.

### 🎯 Rješavanje konflikata (Conflict Drawer)
Ako u tablici postoje zakonski prekršaji, u vrhu će se pojaviti traka s upozorenjem. Klikom na **"Pregledaj konflikte"** otvara se panel sa svim prekršajima.
- **Skoči na ćeliju (Jump to Cell):** Kliknite na ikonu ciljnika 🎯 pokraj prekršaja i sustav će vam odmah otvoriti tu ćeliju kako biste je ispravili.
- **Odobri premoštenje (Override s razlogom):** Ako je prekršaj tipa *Dnevni odmor*, a situacija na terenu je izvanredna (npr. hitna intervencija, manjak ljudi), planer može kliknuti na gumb **"Override"**, upisati službeno obrazloženje (npr. *"Izvanredna zamjena zbog iznenadnog bolovanja"*). Konflikt se tada arhivira, a točka u tablici prestaje svijetliti crveno.

---

## 8. Proces Objave i Audit Log

Kada ste raspored očistili od kritičnih grešaka i zadovoljni ste nacrtom, vrijeme je za objavu.

### 📢 Objava rasporeda
Klikom na **"Objavi raspored"** otvara se potvrdni prozor:
- **Blokator grešaka (Block on Error):** Ako raspored ima ijednu aktivnu crvenu grešku (npr. rad na bolovanju ili preklapanje), sustav će **blokirati** objavu dok to ne ispravite. Upozorenja o dnevnom odmoru dopuštaju objavu.
- **Obavještavanje tima:** Možete označiti kvačicu za slanje e-mail obavijesti. Zaposlenici će dobiti personaliziranu poveznicu na svoj mobilni portal.

### ✏️ Izmjene nakon objave
Ako nakon službene objave rasporeda ručno promijenite neku smjenu, ta ćelija će dobiti ljubičasti bedž s olovkom (`✏️`). To signalizira da je raspored naknadno mijenjan i služi za lakše praćenje izvanrednih operativnih promjena.

### 🕵️ Audit Log (Povijest Događaja)
Desni panel na glavnoj ploči bilježi svaku ključnu odluku planera u realnom vremenu:
- Tko je generirao raspored i kada.
- Koje su smjene ručno dodane, obrisane ili premještene metodom Drag & Drop.
- Tko je odobrio premoštenje zakonskog pravila i s kojim točnim tekstualnim obrazloženjem.

Ovaj log pruža stopostotnu transparentnost i služi kao službeni trag za sve revizije i interne provjere unutar organizacije.
