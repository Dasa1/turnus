# Korisnički vodič za planere — Kako sustav gradi i balansira raspored

Dobrodošli u vodič za planiranje rasporeda u aplikaciji **Turnus.ai**. Ovaj dokument je napisan jednostavnim jezikom kako bi svaki planer (bez tehničkog predznanja) mogao razumjeti cijeli proces izrade mjesečnog rasporeda — od početka do kraja — te shvatiti kako pojedine postavke utječu jedna na drugu.

---

## 1. Tri ključna koraka u izradi rasporeda

Izrada rasporeda za bilo koji mjesec sastoji se od tri povezana koraka koja sustav odrađuje u pozadini:

```mermaid
graph TD
    A[Korak 1: Automatsko generiranje] -->|Gradi osnovni turnus| B[Korak 2: Provjera ZOR pravila]
    B -->|Prikazuje konflikte i upozorenja| C[Korak 3: Uravnoteženje sati - ZOR Balanser]
    C -->|Dovodi radnike na točan fond sati| D[Konačni raspored spreman za objavu]
```

### Korak 1: Automatsko generiranje (Osnovni turnus)
Kada kliknete **"Automatski generiraj"**, sustav za svakog radnika gradi osnovni kostur rasporeda. 
* **Rotacije (Turnus):** Sustav gleda u kojoj je grupi radnik (A, B, C ili D) i primjenjuje njegov rotacijski ciklus (npr. dnevna 12h $\rightarrow$ 24h odmora $\rightarrow$ noćna 12h $\rightarrow$ 48h odmora).
* **Poštivanje odsutnosti:** Ako radnik na određene dane ima upisan godišnji odmor ili bolovanje, sustav mu na te dane **neće** dodijeliti smjene.
* **Zaključane smjene:** Bilo koja smjena koju ste ranije sami upisali i zaključali (označena ikonom katanca) ostaje netaknuta — sustav je ne smije dirati.

### Korak 2: Provjera ZOR pravila (Konflikti)
Nakon što se raspored postavi, sustav u realnom vremenu provjerava krši li raspored Zakon o radu (ZOR) ili vaša interna pravila. Ako nešto nije u redu, pojavit će se žuto ili crveno upozorenje:
* **Dnevni odmor:** Provjerava ima li radnik barem 12 sati neprekidnog odmora između dvije smjene.
* **Tjedni odmor:** Provjerava ima li radnik barem jedan neprekidni odmor od 24 sata u svakom kalendarskom tjednu.
* **Minimalna pokrivenost:** Provjerava radi li u svakoj smjeni dovoljno ljudi (zadano je da na objektu moraju biti barem **3 radnika** u dnevnoj i noćnoj smjeni).

### Korak 3: Uravnoteženje sati (ZOR Balanser)
Budući da radni turnus (12/24/12/48) prirodno stvara više sati nego što iznosi mjesečna norma, radnici će nakon prvog koraka imati višak sati. 
Kada pokrenete opciju **"Uravnoteži sate (ZOR)"** (u izborniku "Više"), sustav automatski prilagođava sate svakom radniku:
* **Ako radnik ima višak sati:** Sustav mu briše neku smjenu od 12h ili je zamjenjuje kraćom smjenom od 8h (`J8` / `P8`).
* **Ako radnik ima manjak sati:** Sustav mu dodaje dopunske jutarnje smjene (`J8`, `J7`, `J6`, `J5` ili `J4`) na dane kada je slobodan.
* **Cilj:** Dovesti svakog radnika što je bliže moguće njegovoj mjesečnoj normi (odstupanje manje od 0.5h, prikazano zelenom kvačicom).

---

## 2. Što utječe na što? (Ključne ovisnosti)

Kako biste znali donijeti pravu odluku tijekom planiranja, važno je razumjeti kako se pojedini parametri međusobno uvjetuju.

### A. Državni blagdani i praznici vs. Pokrivenost objekta
Ovo je najčešći izvor nesporazuma pri planiranju:
* **Utjecaj na fond (normu):** Svaki praznik koji pada na radni dan (pon-pet) **smanjuje** ciljani fond sati radnika za 8 sati (npr. u kolovozu je fond 160h umjesto 176h).
* **Utjecaj na objekt:** Iako je praznik i norma je manja, objekt se mora čuvati **24 sata** i na taj praznik. Dakle, i dalje nam trebaju minimalno 3 radnika u smjeni.
* **Konflikt:** Budući da moramo pokriti isti broj smjena na praznik, a radnici imaju manji fond sati, u mjesecima s puno praznika se pojavljuje **matematički manjak radne snage**.
* **Rješenje:** Da bi se sati uravnotežili na manju normu (npr. 160h), moramo obrisati smjene. No, ako ih obrišemo, past ćemo ispod minimalne pokrivenosti (na 2 radnika). Zato je preporuka u takvim mjesecima **isključiti opciju "Min. pokrivenost"**, pokrenuti "Uravnoteži sate", te zatim ručno korigirati dane gdje je nastala rupa.

### B. Godišnji odmori i bolovanja vs. Fond sati
* **Smanjenje norme:** Za svaki dan godišnjeg odmora (koji pada na radni dan), ciljani fond sati tog zaposlenika smanjuje se za **8 sati**.
* **Primjer:** Ako je mjesečna norma 168h, a radnik je bio 5 dana na godišnjem, njegov osobni cilj za taj mjesec postaje $168 - (5 \times 8) = 128\text{ sati}$. Sustav će ga prilikom balansiranja pokušati dovesti na točno 128 sati.

### C. Zaključavanje smjena (Katanac) vs. Fleksibilnost optimizatora
* Ako ručno dodate smjenu i zaključate je, ili ako zaključate neku generiranu smjenu, optimizator je **ne smije mijenjati niti brisati**.
* **Upozorenje:** Ako zaključate previše smjena zaposleniku koji ima višak sati, optimizator mu neće moći smanjiti sate jer mu ne smije dirati zaključane dane. Zaključavanje koristite samo za smjene koje su apsolutno fiksne (npr. unaprijed dogovorene edukacije ili posebna dežurstva).

---

## 3. Praktični savjeti za uspješan rad (Korak-po-korak)

Za najbržu i najlakšu izradu rasporeda preporučujemo ovaj tok rada:

1. **Unesite odsutnosti:** Prije bilo kakvog generiranja, unesite sve poznate godišnje odmore, bolovanja i slobodne dane za taj mjesec.
2. **Generirajte raspored:** Kliknite na gumb **"Automatski generiraj"**. Sustav će postaviti osnovne turnuse poštujući unesene godišnje odmore.
3. **Prvo balansiranje:** Kliknite na **"Više"** $\rightarrow$ **"Uravnoteži sate (ZOR)"**.
   * *Ako sustav javi da je raspored uspješno uravnotežen, vaš posao je gotov!*
   * *Ako sustav javi da je raspored već maksimalno uravnotežen, a i dalje imate radnike s viškom/manjkom sati, to znači da pravilo minimalne pokrivenosti blokira promjene.*
4. **Rješavanje konflikata (Ako ima viška/manjka):**
   * Isključite opciju **"Min. pokrivenost"** na vrhu ekrana.
   * Ponovno kliknite **"Uravnoteži sate (ZOR)"**. Sustav će sada bez blokada izbalansirati sate svim radnicima na točnu normu.
   * Ponovno uključite **"Min. pokrivenost"** kako biste na ekranu vidjeli na koje dane je pokrivenost pala ispod 3 radnika.
   * Te dane ručno popunite (npr. preraspodjelom, dovođenjem ispomoći iz drugog tima ili ostavljanjem prekovremenih sati onim radnicima koji žele raditi više).
