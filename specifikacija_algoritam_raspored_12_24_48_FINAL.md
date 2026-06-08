# Specifikacija algoritma za automatsko generiranje rasporeda 12-24-48

**Verzija:** 1.2 FINAL  
**Namjena:** tehnička i funkcionalna specifikacija za dev tim  
**Kontekst:** web aplikacija za automatsko generiranje rasporeda rada u turnusima 12-24-48 u Hrvatskoj  
**Status:** finalni radni nacrt za dev tim; zakonske i kolektivno-ugovorne parametre treba potvrditi s pravnikom/HR-om prije produkcije

---

## 1. Cilj sustava

Sustav treba automatski generirati mjesečni raspored rada za radnike koji rade u turnusu 12-24-48, uz poštivanje:

- ugovorenog fonda sati,
- kontinuiteta rotacije iz prethodnog mjeseca,
- odmora između smjena,
- tjednih i referentnih ograničenja radnog vremena,
- pravila noćnog, smjenskog, prekovremenog, blagdanskog i neradnog rada,
- odsutnosti, godišnjih odmora, bolovanja i zaključanih smjena,
- operativne pokrivenosti po lokaciji, radnom mjestu i kvalifikaciji,
- evidencijskih zahtjeva za obračun i zakonsku evidenciju radnog vremena.

Algoritam ne smije samo “napuniti fond sati”. Fond sati je cilj, ali zakonska i operativna ograničenja su tvrd uvjet.

---

## 2. Ključna odluka arhitekture

### Ne generirati raspored po danima, nego po vremenskim intervalima

Turnus 12-24-48 nije dnevni obrazac, nego vremenski obrazac:

```text
12h rada
24h odmora
12h rada
48h odmora
ponovi
```

Zato se rotacija mora voditi po `datetime` vrijednostima, ne po `date` vrijednostima.

Loš pristup:

```pseudo
Trenutni_Datum = 1. dan mjeseca
DOK Trenutni_Datum <= zadnji dan mjeseca:
    Ako je dan za smjenu:
        Dodaj 12h smjenu
    Trenutni_Datum++
```

Ispravan pristup:

```pseudo
cursor = stanje_rotacije.next_shift_start_at
pattern = [
  { work: 12h, rest_after: 24h },
  { work: 12h, rest_after: 48h }
]

DOK cursor < period.end:
    shift.start = cursor
    shift.end = cursor + 12h
    dodaj(shift)

    cursor = shift.end + pattern[index].rest_after
    index = (index + 1) % pattern.length
```

---

## 3. Zakonski i evidencijski okvir koji sustav mora podržati

> Napomena: ovo nije pravno mišljenje. Ovo je tehnički sažetak pravila koja algoritam treba podržati kao konfigurabilne validatore. Konačne vrijednosti i iznimke treba potvrditi prema važećem Zakonu o radu, kolektivnom ugovoru, pravilniku o radu, ugovorima o radu i internim aktima poslodavca.

### 3.1. Raspored radnog vremena

Raspored radnog vremena mora definirati dane i sate početka i završetka rada. Raspored može biti jednak ili nejednak, a radnik se o rasporedu ili promjeni rasporeda u pravilu mora obavijestiti najmanje tjedan dana unaprijed, osim u slučaju prijeke potrebe.  
**Izvor:** Zakon o radu, čl. 60.a  
https://www.zakon.hr/z/307/zakon-o-radu

### 3.2. Puno radno vrijeme

Puno radno vrijeme ne može biti duže od 40 sati tjedno, osim ako je za konkretan model rada dopušten nejednaki raspored, preraspodjela ili prekovremeni rad prema pravilima koja se primjenjuju na poslodavca.  
**Izvor:** Zakon o radu, čl. 61  
https://www.zakon.hr/z/307/zakon-o-radu

### 3.3. Prekovremeni rad

Ako radnik radi prekovremeno, ukupno trajanje rada radnika ne smije biti duže od 50 sati tjedno. Prekovremeni rad pojedinog radnika ne smije trajati duže od 180 sati godišnje, osim ako je kolektivnim ugovorom ugovoreno do 250 sati godišnje.  
**Izvor:** Zakon o radu, čl. 65  
https://www.zakon.hr/z/307/zakon-o-radu

### 3.4. Nejednaki raspored radnog vremena

Kod nejednakog rasporeda:

- razdoblje nejednakog rasporeda ne može biti kraće od mjesec dana ni duže od jedne godine,
- radnik u tjednu može raditi najviše do 50 sati, uključujući prekovremeni rad,
- radnik može raditi do 60 sati tjedno ako je tako ugovoreno kolektivnim ugovorom,
- u svakom razdoblju od četiri uzastopna mjeseca radnik ne smije raditi duže od prosječno 48 sati tjedno, uključujući prekovremeni rad,
- razdoblje od četiri mjeseca može se kolektivnim ugovorom ugovoriti kao šest mjeseci.

**Izvor:** Zakon o radu, čl. 66  
https://www.zakon.hr/z/307/zakon-o-radu

### 3.5. Preraspodjela radnog vremena

Preraspodijeljeno radno vrijeme ne smatra se prekovremenim radom, ali mora biti uređeno prema pravilima iz Zakona o radu, kolektivnog ugovora, sporazuma s radničkim vijećem ili plana preraspodjele, ovisno o slučaju. Tijekom razdoblja u kojem traje duže od punog ili nepunog radnog vremena, ne smije prijeći propisane limite.  
**Izvor:** Zakon o radu, čl. 67  
https://www.zakon.hr/z/307/zakon-o-radu

### 3.6. Dnevni i tjedni odmor

Radnik tijekom svakog razdoblja od 24 sata ima pravo na najmanje 12 sati neprekidnog dnevnog odmora. Radnik ima pravo i na tjedni odmor od najmanje 24 sata, kojem se u pravilu pribraja dnevni odmor. Za smjenski rad i objektivne organizacijske razloge postoje iznimke koje treba konfigurirati samo ako su stvarno primjenjive.  
**Izvor:** Zakon o radu, čl. 74 i 75  
https://www.zakon.hr/z/307/zakon-o-radu

### 3.7. Stanka

Radnik koji radi najmanje šest sati dnevno ima pravo na stanku od najmanje 30 minuta, a vrijeme stanke ubraja se u radno vrijeme. Ako narav posla ne omogućuje prekid rada radi stanke, način korištenja treba biti uređen odgovarajućim aktom.  
**Izvor:** Zakon o radu, čl. 73  
https://www.zakon.hr/z/307/zakon-o-radu

### 3.8. Noćni rad i smjenski rad

Noćni rad je u pravilu rad između 22:00 i 06:00. Noćni radnik je radnik koji redovito radi najmanje tri sata u vremenu noćnog rada ili u dvanaest mjeseci radi najmanje trećinu radnog vremena noću. Noćni radnik ne smije tijekom razdoblja od četiri mjeseca u noćnom radu raditi duže od prosječnih osam sati tijekom svakih 24 sata. Kod smjena koje uključuju noćni rad treba osigurati izmjenu smjena tako da radnik u noćnoj smjeni ne radi uzastopce duže od jednog tjedna.  
**Izvor:** Zakon o radu, čl. 69, 71 i 72  
https://www.zakon.hr/z/307/zakon-o-radu

### 3.9. Evidencija radnog vremena

Evidencija radnog vremena treba sadržavati, među ostalim, ime i prezime radnika, datum u mjesecu, početak rada, završetak rada, ukupno dnevno radno vrijeme, vrijeme nenazočnosti te posebne podatke od kojih ovise prava iz radnog odnosa, npr. noćni rad, prekovremeni rad, smjenski rad, dvokratni rad, rad blagdanom ili neradnim danom. Evidencija se vodi za obračunsko razdoblje plaće, mora biti točna i ažurna, a podaci se unose najkasnije sedmog dana od dana za koji se popunjavaju. Podatke iz evidencije radnog vremena treba zaštititi i čuvati najmanje šest godina od isteka godine u kojoj je dokumentacija nastala, odnosno dulje ako postoji radni spor.  
**Izvor:** Pravilnik o sadržaju i načinu vođenja evidencije o radnicima zaposlenim kod poslodavca, NN 55/2024  
https://narodne-novine.nn.hr/clanci/sluzbeni/2024_05_55_969.html

---

## 4. Osnovni principi algoritma

### 4.1. Hard constraints i soft constraints

Algoritam mora jasno razlikovati:

#### Hard constraints

Ako se prekrše, raspored je nevažeći:

- preklapanje smjena istog radnika,
- nedovoljan dnevni odmor,
- nedovoljan tjedni odmor,
- prekoračenje tjednog limita,
- prekoračenje referentnog prosjeka,
- kršenje pravila noćnog rada,
- rad tijekom odsutnosti, bolovanja ili godišnjeg odmora,
- nedostatak kvalifikacije za radno mjesto,
- kršenje zaključanog ili već odobrenog rasporeda,
- nepokrivenost obvezne smjene ako je pokrivenost označena kao obvezna.

#### Soft constraints

Ako se prekrše, raspored može biti važeći, ali dobiva lošiji score:

- odstupanje od ciljanog fonda sati,
- neravnomjeran broj noćnih smjena,
- neravnomjeran broj vikenda,
- neravnomjeran broj blagdana,
- nepotrebno mijenjanje osnovnog turnusa,
- previše korekcijskih smjena,
- previše kratkih smjena,
- previše promjena u zadnjih 7 dana prije rada,
- neravnomjerna raspodjela slobodnih dana.

### 4.2. Koristiti poluotvorene intervale

Svi vremenski intervali trebaju se modelirati kao:

```text
[start_at, end_at)
```

Primjer:

```text
2026-06-30 19:00 do 2026-07-01 07:00
```

Sati za lipanj nisu “do 23:59”, nego presjek intervala smjene s intervalom mjeseca:

```pseudo
sati_u_mjesecu = overlap(
  [shift.start_at, shift.end_at),
  [month.start_at, month.end_at)
)
```

Time se izbjegava gubitak minuta i greške na granicama dana, mjeseca i godine.

### 4.3. Generirati širi period od mjeseca

Za mjesečni raspored ne smije se gledati samo mjesec.

Za generiranje i validaciju koristi se prošireni period:

```pseudo
generation_period = [month.start - 96h, month.end + 96h)
```

Razlozi:

- smjena iz prethodnog mjeseca može završiti u ovom mjesecu,
- zadnja smjena ovog mjeseca utječe na odmor u idućem mjesecu,
- turnus 12-24-48 ima ciklus od 96 sati,
- validacija odmora i tjednih limita mora vidjeti rubne smjene.

### 4.4. Rotacija mora imati trajno stanje

Za svakog radnika treba čuvati stanje rotacije:

```text
rotation_state
- worker_id
- rotation_pattern_id
- next_shift_start_at
- next_pattern_index
- timezone
- valid_from
- valid_to
```

Ne smije se svaki mjesec kretati od nule, jer bi se time prekinuo stvarni turnus.

### 4.5. Vremenska zona i ljetno/zimsko računanje vremena

Sustav mora raditi u vremenskoj zoni `Europe/Zagreb`.

Preporuka:

- u bazi čuvati UTC timestamp,
- uz svaki zapis čuvati i lokalnu vremensku zonu,
- sve prikaze i obračune po danu/mjesecu raditi u lokalnoj zoni,
- posebno testirati dane promjene sata.

---

## 5. Domenski model

### 5.1. Glavni entiteti

```mermaid
erDiagram
    WORKER ||--o{ SHIFT_INSTANCE : has
    WORKER ||--o{ ABSENCE : has
    WORKER ||--o{ ROTATION_STATE : has
    SHIFT_INSTANCE ||--o{ SHIFT_SEGMENT : splits_into
    SHIFT_INSTANCE ||--o{ SHIFT_VALIDATION_RESULT : validates
    SCHEDULE_RUN ||--o{ SHIFT_INSTANCE : generates
    SCHEDULE_RUN ||--o{ SCHEDULE_ALERT : produces
    COVERAGE_REQUIREMENT ||--o{ SHIFT_INSTANCE : covered_by
```

### 5.2. Worker

```text
worker
- id
- employee_number / internal_ref
- display_name
- contract_hours_per_week
- employment_start_date
- employment_end_date
- qualification_ids
- work_location_ids
- protected_category_flags
- active
```

Napomena za privatnost: algoritam za generiranje ne treba obrađivati više osobnih podataka nego što je nužno. Za generiranje je dovoljan `worker_id`, ugovoreni fond, kvalifikacije, dostupnost i odsutnosti. Osjetljivije podatke treba držati odvojeno i ograničiti pristup.

### 5.3. ShiftInstance

```text
shift_instance
- id
- worker_id
- schedule_run_id
- start_at_utc
- end_at_utc
- timezone
- type: TURNUS | CORRECTION | SWAP | MANUAL | ABSENCE_PLACEHOLDER
- status: DRAFT | PROPOSED | PUBLISHED | LOCKED | CANCELLED
- source_rotation_id
- location_id
- role_id
- required_qualification_id
- created_by
- approved_by
- locked_reason
```

### 5.4. ShiftSegment

Smjena se segmentira po obračunskim i zakonskim granicama.

```text
shift_segment
- id
- shift_instance_id
- worker_id
- local_date
- start_at_utc
- end_at_utc
- minutes
- tags: REGULAR | NIGHT | OVERTIME | SUNDAY | HOLIDAY | NON_WORKING_DAY | SHIFT_WORK | CORRECTION
- payroll_code
- month_key
- week_key
```

Primjer jedne noćne smjene:

```text
Smjena: 2026-06-30 19:00 - 2026-07-01 07:00

Segmenti:
- 2026-06-30 19:00 - 2026-06-30 22:00 | REGULAR | lipanj
- 2026-06-30 22:00 - 2026-07-01 00:00 | NIGHT   | lipanj
- 2026-07-01 00:00 - 2026-07-01 06:00 | NIGHT   | srpanj
- 2026-07-01 06:00 - 2026-07-01 07:00 | REGULAR | srpanj
```

### 5.5. CoverageRequirement

```text
coverage_requirement
- id
- start_at_utc
- end_at_utc
- location_id
- role_id
- required_qualification_id
- required_count
- priority: REQUIRED | PREFERRED
```

### 5.6. Absence

```text
absence
- id
- worker_id
- start_at_utc
- end_at_utc
- type: VACATION | SICK_LEAVE | PAID_LEAVE | UNPAID_LEAVE | TRAINING | OTHER
- status: APPROVED | PENDING | CANCELLED
```

### 5.7. ScheduleRun

```text
schedule_run
- id
- month_key
- generation_started_at
- generation_finished_at
- algorithm_version
- config_version
- status: VALID | INVALID | PARTIAL | FAILED
- generated_by
- notes
```

### 5.8. ScheduleAlert

```text
schedule_alert
- id
- schedule_run_id
- worker_id
- severity: INFO | WARNING | ERROR | BLOCKER
- code
- message
- affected_interval_start
- affected_interval_end
- suggested_action
```

---

## 6. Konfiguracija pravila

Zakonska i interna pravila ne smiju biti tvrdo upisana u kod. Treba ih definirati kroz verzioniranu konfiguraciju.

Primjer:

```json
{
  "timezone": "Europe/Zagreb",
  "default_shift_duration_hours": 12,
  "rotation_pattern": [
    { "work_hours": 12, "rest_after_hours": 24 },
    { "work_hours": 12, "rest_after_hours": 48 }
  ],
  "generation_buffer_hours": 96,
  "min_daily_rest_hours": 12,
  "min_weekly_rest_hours": 24,
  "weekly_rest_adds_daily_rest": true,
  "allow_shift_work_weekly_rest_exception": false,
  "full_time_weekly_hours": 40,
  "max_weekly_hours_uneven": 50,
  "max_weekly_hours_uneven_with_collective_agreement": 60,
  "max_average_hours_reference_period": 48,
  "reference_period_months": 4,
  "reference_period_months_if_collective_agreement": 6,
  "max_overtime_weekly_total_hours": 50,
  "max_overtime_yearly_hours": 180,
  "max_overtime_yearly_hours_if_collective_agreement": 250,
  "night_work_start": "22:00",
  "night_work_end": "06:00",
  "night_worker_average_limit_hours_per_24h": 8,
  "night_worker_reference_period_months": 4,
  "max_consecutive_night_shift_days": 7,
  "publish_notice_days": 7,
  "correction_shift_allowed_durations_hours": [4, 8],
  "allow_shortening_turnus_shift": true,
  "allow_adding_correction_shift": true,
  "max_correction_shift_hours": 8,
  "fund_tolerance_minutes": 0,
  "fund_balancing": {
    "enabled": true,
    "allowed_correction_durations_minutes": [240, 480],
    "prefer_4h_over_8h_when_less_disruptive": true,
    "allow_correction_inside_48h_rest": false,
    "allow_admin_override_48h_rest": true,
    "max_correction_shifts_per_worker_per_month": 2,
    "min_notice_days_for_correction": 7,
    "protected_rest_penalty": 100000,
    "long_48h_rest_penalty": 30000,
    "split_48h_rest_extreme_penalty": 50000,
    "weekly_rest_penalty": 70000,
    "short_extra_commute_penalty": 20000
  }
}
```

---

## 7. Ulazi i izlazi algoritma

### 7.1. Ulazi

```text
GenerateScheduleInput
- month_key
- workers[]
- rotation_states[]
- coverage_requirements[]
- absences[]
- existing_shifts[]
- locked_shifts[]
- holidays_and_non_working_days[]
- config
- carryover_minutes_to_recover_by_worker[]
- baseline_schedule_for_absence_accounting[]
```

### 7.2. Izlazi

```text
GenerateScheduleOutput
- schedule_run_id
- status: VALID | INVALID | PARTIAL | FAILED
- shifts[]
- segments[]
- worker_summaries[]
- coverage_summary
- validation_results[]
- alerts[]
```

### 7.3. Sažetak po radniku

```text
worker_summary
- worker_id
- target_month_minutes
- planned_month_minutes
- difference_minutes
- regular_minutes
- night_minutes
- overtime_minutes
- sunday_minutes
- holiday_minutes
- correction_minutes
- number_of_shifts
- number_of_night_shifts
- number_of_weekend_shifts
- hard_errors_count
- warnings_count
```

---

## 8. Preporučeni algoritam

### 8.1. Visoka razina

```pseudo
FUNKCIJA GenerateSchedule(month, workers, requirements, config):

    period = expand(month, config.generation_buffer_hours)

    context = LoadContext(
        period,
        workers,
        requirements,
        absences,
        existing_shifts,
        locked_shifts,
        holidays,
        config
    )

    base_candidates = []

    ZA SVAKOG worker U workers:
        base_shifts = GenerateBaseRotation(worker, period, context.rotation_state, config)
        base_shifts = ApplyAbsencesAndLocks(worker, base_shifts, context)
        base_segments = SegmentShifts(base_shifts, context.calendar, config)

        validation = ValidateWorkerSchedule(worker, base_shifts, base_segments, context, config)

        AKO validation.has_blockers:
            AddAlert(worker, validation)
            NASTAVI

        base_candidates.add(worker, base_shifts, base_segments, validation)

    schedule = BuildCoverageSchedule(base_candidates, requirements, context, config)

    schedule = OptimizeFundAndFairness(schedule, context, config)

    final_segments = SegmentShifts(schedule.shifts, context.calendar, config)

    final_validation = ValidateGlobalSchedule(schedule.shifts, final_segments, context, config)

    AKO final_validation.has_blockers:
        SaveDraftWithAlerts(schedule, final_validation)
        VRATI status INVALID ili PARTIAL

    SaveSchedule(schedule, final_segments, final_validation)
    SaveAuditLog(schedule)

    VRATI status VALID
```

---

## 9. Faza A: generiranje baznog turnusa

### 9.1. Svrha

Generirati osnovne smjene iz 12-24-48 obrasca bez pokušaja poravnanja fonda.

### 9.2. Pseudokod

```pseudo
FUNKCIJA GenerateBaseRotation(worker, period, rotation_state, config):

    shifts = []

    cursor = rotation_state.next_shift_start_at
    pattern_index = rotation_state.next_pattern_index
    pattern = config.rotation_pattern

    DOK cursor < period.start:
        work_hours = pattern[pattern_index].work_hours
        rest_after = pattern[pattern_index].rest_after_hours
        cursor = cursor + work_hours + rest_after
        pattern_index = (pattern_index + 1) % pattern.length

    DOK cursor < period.end:
        work_hours = pattern[pattern_index].work_hours
        rest_after = pattern[pattern_index].rest_after_hours

        shift = ShiftInstance(
            worker_id = worker.id,
            start_at = cursor,
            end_at = cursor + work_hours,
            type = TURNUS,
            source_rotation_id = rotation_state.id
        )

        shifts.add(shift)

        cursor = shift.end_at + rest_after
        pattern_index = (pattern_index + 1) % pattern.length

    VRATI shifts
```

### 9.3. Važno

Bazni turnus se ne reže po mjesecu na razini `ShiftInstance`. Reže se samo obračunski kroz `ShiftSegment`.

---

## 10. Faza B: segmentacija smjena

### 10.1. Zašto segmentirati

Jedna smjena može prelaziti:

- ponoć,
- kraj mjeseca,
- kraj tjedna,
- početak ili kraj noćnog rada,
- blagdan ili neradni dan,
- promjenu ljetnog/zimskog računanja vremena.

Zato se svaka smjena mora rastaviti na segmente koji imaju jednake obračunske oznake.

### 10.2. Pseudokod

```pseudo
FUNKCIJA SegmentShifts(shifts, calendar, config):

    segments = []

    ZA SVAKU shift U shifts:
        boundaries = []

        boundaries.add(shift.start_at)
        boundaries.add(shift.end_at)
        boundaries.add(all_midnights_between(shift.start_at, shift.end_at, config.timezone))
        boundaries.add(month_boundaries_between(shift.start_at, shift.end_at, config.timezone))
        boundaries.add(week_boundaries_between(shift.start_at, shift.end_at, config.timezone))
        boundaries.add(night_work_boundaries_between(shift.start_at, shift.end_at, config))
        boundaries.add(dst_boundaries_between(shift.start_at, shift.end_at, config.timezone))
        boundaries = sort_unique(boundaries)

        ZA SVAKI par [a, b) U consecutive_pairs(boundaries):
            tags = DetermineTags(a, b, calendar, config)
            segment = ShiftSegment(
                shift_id = shift.id,
                worker_id = shift.worker_id,
                start_at = a,
                end_at = b,
                minutes = minutes_between(a, b),
                local_date = local_date(a, config.timezone),
                month_key = local_month(a, config.timezone),
                week_key = local_week(a, config.timezone),
                tags = tags
            )
            segments.add(segment)

    VRATI segments
```

---

## 11. Faza C: validacija

### 11.1. Validator mora vratiti strukturiran rezultat

```text
validation_result
- scope: WORKER | GLOBAL | COVERAGE | PAYROLL
- severity: INFO | WARNING | ERROR | BLOCKER
- code
- message
- worker_id
- shift_id
- interval_start
- interval_end
- legal_basis
- suggested_action
```

### 11.2. Validatori radnika

#### V001: nema preklapanja smjena

```pseudo
ZA svakog radnika:
    sortiraj smjene po start_at
    AKO shift[i].end_at > shift[i+1].start_at:
        BLOCKER: SHIFT_OVERLAP
```

#### V002: minimalni dnevni odmor

```pseudo
ZA svakog radnika:
    sortiraj smjene po start_at
    ZA svaki susjedni par smjena:
        rest = next.start_at - current.end_at
        AKO rest < config.min_daily_rest_hours:
            BLOCKER: DAILY_REST_TOO_SHORT
```

Napomena: za naprednu validaciju treba podržati provjeru u svakom kliznom razdoblju od 24 sata, ne samo između dvije susjedne smjene.

#### V003: tjedni odmor

```pseudo
ZA svakog radnika:
    ZA svaki klizni period od 7 dana ili definirani radni tjedan:
        pronađi najduži neprekidni odmor
        required = config.min_weekly_rest_hours
        AKO config.weekly_rest_adds_daily_rest:
            required += config.min_daily_rest_hours
        AKO najduži_odmor < required:
            BLOCKER: WEEKLY_REST_TOO_SHORT
```

Ako je uključena iznimka za smjenski rad, konfiguracija može smanjiti zahtjev na 24h, ali samo ako je pravno i interno dopušteno.

#### V004: tjedni limit sati

```pseudo
ZA svakog radnika:
    ZA svaki tjedan:
        total = sum(segment.minutes)
        AKO total > config.max_weekly_hours_uneven * 60:
            BLOCKER: WEEKLY_LIMIT_EXCEEDED
```

Ako kolektivni ugovor dopušta viši limit, koristiti odgovarajući konfiguracijski parametar.

#### V005: referentni prosjek

```pseudo
ZA svakog radnika:
    ZA svaki referentni period od 4 ili 6 mjeseci:
        average_weekly = total_minutes / number_of_weeks
        AKO average_weekly > config.max_average_hours_reference_period * 60:
            BLOCKER: REFERENCE_AVERAGE_EXCEEDED
```

#### V006: prekovremeni rad

```pseudo
ZA svakog radnika:
    weekly_total = planned_minutes_in_week
    AKO includes_overtime AND weekly_total > config.max_overtime_weekly_total_hours * 60:
        BLOCKER: OVERTIME_WEEKLY_LIMIT_EXCEEDED

    yearly_overtime = sum(overtime_minutes_in_year)
    AKO yearly_overtime > allowed_yearly_overtime:
        BLOCKER: OVERTIME_YEARLY_LIMIT_EXCEEDED
```

#### V007: noćni rad

```pseudo
ZA svakog radnika:
    night_minutes = sum(segments where NIGHT)
    detect_night_worker_status(worker, rolling_12_months)

    AKO worker_is_night_worker:
        ZA svaki referentni period noćnog rada:
            avg_night_work_per_24h = calculate_average(...)
            AKO avg_night_work_per_24h > config.night_worker_average_limit_hours_per_24h:
                BLOCKER: NIGHT_WORKER_AVERAGE_EXCEEDED

    AKO consecutive_night_shift_days > config.max_consecutive_night_shift_days:
        BLOCKER: CONSECUTIVE_NIGHT_SHIFTS_EXCEEDED
```

#### V008: odsutnosti i zabrane rada

```pseudo
ZA svaku smjenu:
    AKO overlaps(shift, approved_absence):
        BLOCKER: SHIFT_DURING_ABSENCE
```

#### V009: zaključane smjene

```pseudo
AKO shift.status == LOCKED:
    optimizer ne smije mijenjati start_at, end_at, worker_id, location_id, role_id
```

#### V010: kvalifikacije

```pseudo
AKO shift.required_qualification_id NOT IN worker.qualification_ids:
    BLOCKER: MISSING_QUALIFICATION
```

---

## 12. Faza D: pokrivenost smjena

### 12.1. Cilj

Provjeriti i osigurati da su sve potrebne pozicije pokrivene.

```pseudo
FUNKCIJA ValidateCoverage(schedule, requirements):

    ZA svaki requirement:
        assigned = count(shifts overlapping requirement with matching role/location/qualification)

        AKO assigned < requirement.required_count AND requirement.priority == REQUIRED:
            BLOCKER: COVERAGE_UNDERSTAFFED

        AKO assigned > requirement.required_count:
            WARNING: COVERAGE_OVERSTAFFED
```

### 12.2. Važno

Ako se postojeća 12h smjena skrati na 8h ili 4h, preostali dio smjene mora ostati pokriven drugim radnikom ili novom smjenom. Nije dovoljno “skinuti sate” s radnika.

---

## 13. Faza E: poravnanje fonda sati

### 13.1. Problem u početnom algoritmu

Početni pristup:

```pseudo
DOK Razlika != 0:
    ako manjak: dodaj 4h ili 8h
    ako višak: skrati zadnju smjenu
```

Rizici:

- može prekršiti dnevni odmor,
- može prekršiti tjedni odmor,
- može prekršiti tjedni limit sati,
- može poremetiti pokrivenost,
- može proizvesti nedopuštenu promjenu već objavljenog rasporeda,
- može zapeti ako razlika nije djeljiva dopuštenim trajanjem korekcije,
- može neravnomjerno rasporediti noćne, vikende i blagdane.

### 13.2. Ispravan pristup: optimizacija kandidata

Umjesto greedy petlje, algoritam treba generirati sve legalne ili potencijalno legalne korekcije, validirati ih i izabrati najbolju kombinaciju.

```pseudo
FUNKCIJA OptimizeFundAndFairness(schedule, context, config):

    candidates = []

    ZA svakog radnika:
        diff = planned_month_minutes(worker) - target_month_minutes(worker)

        AKO diff < 0:
            candidates.add(GenerateAddShiftCandidates(worker, abs(diff), schedule, context, config))

        AKO diff > 0:
            candidates.add(GenerateShortenShiftCandidates(worker, diff, schedule, context, config))
            candidates.add(GenerateSwapCandidates(worker, diff, schedule, context, config))

    legal_candidates = []

    ZA svaki candidate U candidates:
        simulated_schedule = apply(schedule, candidate)
        validation = ValidateGlobalSchedule(simulated_schedule, context, config)

        AKO NOT validation.has_blockers:
            candidate.score = ScoreCandidate(candidate, simulated_schedule, context, config)
            legal_candidates.add(candidate)

    best_solution = SelectBestCombination(legal_candidates, objective_function)

    AKO best_solution nije pronađen:
        AddAlert("Fund cannot be fully balanced automatically")
        VRATI schedule with warnings

    VRATI apply(schedule, best_solution)
```

### 13.3. Kandidati za manjak sati

Kada radnik ima manjak sati, mogući kandidati su:

- dodatna korekcijska smjena od 4h,
- dodatna korekcijska smjena od 8h,
- zamjena smjene s drugim radnikom,
- produženje postojeće smjene samo ako je dopušteno i legalno,
- pokrivanje nepokrivenog dijela smjene.

Kandidat je legalan samo ako:

- ne preklapa postojeću smjenu,
- ne pada u odobrenu odsutnost,
- poštuje dnevni odmor prije i poslije,
- poštuje tjedni odmor,
- ne prekoračuje tjedne i referentne limite,
- ne proizvodi nedopušten prekovremeni rad,
- ne krši pravila noćnog rada,
- radnik ima potrebnu kvalifikaciju,
- postoji operativna potreba ili administrator dopušta korekciju.


### 13.3.1. Pravila za umetanje korekcijskih smjena 4h/8h

Korekcijske smjene od 4h ili 8h koriste se samo za poravnanje fonda sati kada bazni turnus 12-24-48 ne ostvaruje ciljani mjesečni fond. Korekcija nije osnovni turnus i ne smije se tretirati kao običan slobodan prostor u kalendaru.

Sustav mora razlikovati:

```text
UNASSIGNED_FREE_TIME
- običan slobodan interval koji nije dio zaštićenog oporavka

REST_24_AFTER_SHIFT
- redovni odmor nakon 12h smjene

REST_48_LONG_RECOVERY
- dugi oporavak u 12-24-48 turnusu

WEEKLY_REST
- tjedni odmor

PROTECTED_REST
- zaključani slobodni dan, odobreni odmor, godišnji odmor, bolovanje ili drugi zaštićeni interval
```

Automatski solver ne smije preferirati umetanje korekcije unutar 48h odmora samo zato što je taj interval tehnički slobodan. Dugi 48h odmor treba tretirati kao kvalitetni oporavak zaposlenika.

#### Prioritet umetanja korekcije

Kada radnik ima manjak sati, korekcije se biraju ovim redoslijedom:

1. nepokriveni operativni slot koji ionako treba popuniti,
2. korekcija uz postojeći radni blok, ako ne ruši maksimalno trajanje rada i odmor,
3. zamjena smjene s drugim radnikom kojom se izbjegava dodatni dolazak,
4. običan slobodan interval koji nije 48h oporavak ni tjedni odmor,
5. dio 48h odmora samo kao zadnja opcija, uz administratorsko odobrenje i audit log.

Zabranjeno je automatski umetati korekciju u:

- godišnji odmor,
- bolovanje,
- plaćeni ili neplaćeni dopust,
- zaključani slobodni dan,
- već objavljeni zaštićeni odmor bez dopuštene procedure promjene,
- interval koji bi srušio dnevni ili tjedni odmor,
- interval koji bi probio tjedne, referentne ili noćne limite.

Preporučeno pravilo:

```pseudo
AKO candidate pada unutar PROTECTED_REST:
    odbaci candidate

AKO candidate pada unutar REST_48_LONG_RECOVERY I config.fund_balancing.allow_correction_inside_48h_rest == false:
    odbaci candidate osim ako postoji eksplicitni admin override

AKO candidate dijeli 48h odmor na dva odmora kraća od 24h:
    candidate.score += config.fund_balancing.split_48h_rest_extreme_penalty

AKO postoji bilo koji drugi legalan kandidat izvan 48h odmora:
    ne biraj kandidata koji razbija 48h odmor
```

#### Generiranje kandidata

```pseudo
FUNKCIJA GenerateAddShiftCandidates(worker, missing_minutes, schedule, context, config):

    candidates = []
    free_intervals = FindFreeIntervals(worker, schedule, context.period)

    ZA svaki interval U free_intervals:

        rest_type = ClassifyRestInterval(interval, worker.rotation_state, schedule)

        AKO rest_type == PROTECTED_REST:
            NASTAVI

        AKO rest_type == REST_48_LONG_RECOVERY I
           NOT config.fund_balancing.allow_correction_inside_48h_rest:
            NASTAVI

        ZA duration U config.fund_balancing.allowed_correction_durations_minutes:
            AKO duration <= missing_minutes I interval.length >= duration:
                candidate = CreateCorrectionShiftCandidate(worker, interval, duration)
                candidate.rest_type = rest_type
                candidates.add(candidate)

    VRATI candidates
```

Ako je `prefer_4h_over_8h_when_less_disruptive = true`, solver smije izabrati 4h korekciju umjesto 8h korekcije kada time čuva 48h odmor, tjedni odmor ili smanjuje dodatni teret zaposlenika.


### 13.4. Kandidati za višak sati

Kada radnik ima višak sati, mogući kandidati su:

- skraćivanje smjene s 12h na 8h,
- skraćivanje smjene s 12h na 4h,
- prebacivanje dijela smjene na drugog radnika,
- zamjena smjene,
- označavanje viška kao prekovremenog, ako je dopušteno i opravdano.

Ne smije se uvijek skidati sate s kraja mjeseca. Skraćivanje se bira prema scoreu i uz provjeru pokrivenosti.

---

## 14. Scoring funkcija

Primjer scoringa:

```pseudo
FUNKCIJA ScoreCandidate(candidate, schedule, context, config):

    score = 0

    score += 100000 ako dira LOCKED smjenu
    score += 50000 ako stvara promjenu unutar publish_notice_days
    score += 20000 ako stvara prekovremeni rad
    score += 10000 ako povećava odstupanje od fonda
    score += 70000 ako dira tjedni odmor
    score += 50000 ako razbija 48h odmor na dva odmora kraća od 24h
    score += 30000 ako korekcija pada unutar 48h odmora
    score += 20000 ako stvara dodatni dolazak na posao s malom operativnom koristi
    score += 10000 ako korekcija pada između dvije noćne smjene
    score += 5000 ako smanjuje tjedni odmor, ali ne ispod minimuma
    score += 3000 ako dodaje noćni rad
    score += 2000 ako dodaje rad blagdanom
    score += 1000 ako dodaje rad nedjeljom
    score += 500 po korekcijskoj smjeni
    score += 100 po satu odstupanja od ciljanog fonda

    score -= 5000 ako pokriva REQUIRED coverage gap
    score -= 3000 ako korekcija ide uz postojeći radni blok bez rušenja odmora
    score -= 2000 ako smanjuje odstupanje od fonda
    score -= 1000 ako poboljšava ravnomjernost noćnih smjena
    score -= 1000 ako poboljšava ravnomjernost vikenda

    VRATI score
```

Niži score je bolji.

---

## 15. Ciljana funkcija optimizacije

Minimalizirati:

```text
1. hard constraint violations = 0
2. coverage gaps
3. odstupanje od fonda sati
4. prekovremeni rad
5. broj korekcijskih smjena
6. izmjene zaključanih ili objavljenih smjena
7. neravnomjernost noćnih smjena
8. neravnomjernost vikenda i blagdana
9. ručno interveniranje administratora
```

Preporučena tehnička implementacija:

- za početnu verziju: heuristika + lokalna optimizacija,
- za naprednu verziju: constraint solver, npr. OR-Tools CP-SAT,
- za enterprise verziju: verzionirani solver s audit logom i objašnjivim razlozima odluke.

---

## 16. Revidirani pseudokod cijelog algoritma

```pseudo
FUNKCIJA GenerirajRaspored(Mjesec, Radnici, Potrebe, Konfiguracija):

    Period = ProsiriPeriod(Mjesec, Konfiguracija.GenerationBufferHours)

    Kontekst = UcitajKontekst(
        Period,
        Radnici,
        Potrebe,
        Odsutnosti,
        PostojeceSmjene,
        ZakljucaneSmjene,
        Blagdane,
        Konfiguracija
    )

    KandidatiPoRadniku = PraznaLista()
    Alerti = PraznaLista()

    ZA SVAKOG Radnik U Radnici:

        CiljaniFond = IzracunajCiljaniFond(Mjesec, Radnik, Konfiguracija)

        BazneSmjene = GenerirajBazniTurnus12_24_48(
            Radnik,
            Period,
            Kontekst.StanjeRotacije[Radnik.Id],
            Konfiguracija
        )

        BazneSmjene = PrimijeniOdsutnostiIZakljucaneSmjene(
            Radnik,
            BazneSmjene,
            Kontekst
        )

        Segmenti = SegmentirajSmjene(BazneSmjene, Kontekst.Kalendar, Konfiguracija)

        ValidacijaRadnika = ValidirajRadnika(
            Radnik,
            BazneSmjene,
            Segmenti,
            Kontekst,
            Konfiguracija
        )

        AKO ValidacijaRadnika.ImaBlockere:
            Alerti.Dodaj(ValidacijaRadnika.Alerti)
            NASTAVI

        KandidatiPoRadniku.Dodaj({
            Radnik,
            CiljaniFond,
            BazneSmjene,
            Segmenti,
            ValidacijaRadnika
        })

    Raspored = SastaviRasporedZaPokrivenost(
        KandidatiPoRadniku,
        Potrebe,
        Kontekst,
        Konfiguracija
    )

    Raspored = OptimizirajFondIRavnomjernost(
        Raspored,
        Kontekst,
        Konfiguracija
    )

    FinalniSegmenti = SegmentirajSmjene(Raspored.Smjene, Kontekst.Kalendar, Konfiguracija)

    FinalnaValidacija = ValidirajGlobalno(
        Raspored.Smjene,
        FinalniSegmenti,
        Kontekst,
        Konfiguracija
    )

    AKO FinalnaValidacija.ImaBlockere:
        SpremiNacrtIAlarme(Raspored, FinalnaValidacija, Alerti)
        VRATI {
            Status: "INVALID",
            Raspored,
            Segmenti: FinalniSegmenti,
            Alerti: Alerti + FinalnaValidacija.Alerti
        }

    SpremiRaspored(Raspored, FinalniSegmenti)
    SpremiAuditLog(Raspored, Konfiguracija)
    ObjaviAkoJeOdobreno(Raspored)

    VRATI {
        Status: "VALID",
        Raspored,
        Segmenti: FinalniSegmenti,
        Sažetak: IzradiSažetak(Raspored, FinalniSegmenti)
    }
```

---

## 17. Izračun fonda sati

### 17.1. Ciljani mjesečni fond

Fond ne smije biti obična konstanta. Treba uzeti u obzir:

- ugovorene tjedne sate,
- radne dane u mjesecu,
- blagdane i neradne dane,
- početak ili prestanak radnog odnosa usred mjeseca,
- nepuno radno vrijeme,
- odsutnosti koje umanjuju ili drukčije tretiraju fond,
- interna pravila obračuna.

```pseudo
FUNKCIJA IzracunajCiljaniFond(month, worker, config):

    active_period = overlap(
        [month.start, month.end),
        [worker.employment_start, worker.employment_end || infinity)
    )

    base_working_days = count_working_days(active_period, calendar)
    daily_norm = worker.contract_hours_per_week / standard_working_days_per_week

    target = base_working_days * daily_norm

    target = adjust_for_absences(target, worker.absences, config)

    VRATI target_minutes
```

### 17.2. Ostvareni fond

Ostvareni fond za mjesec računa se iz segmenata, ne iz smjena:

```pseudo
planned_month_minutes = SUM(segment.minutes WHERE segment.month_key == month_key)
```

---

## 18. API prijedlog

### 18.1. Pokretanje generiranja

```http
POST /api/schedules/generate
```

```json
{
  "month": "2026-06",
  "worker_ids": ["w1", "w2", "w3"],
  "mode": "draft",
  "config_version": "hr-turnus-12-24-48-v1",
  "respect_locked_shifts": true,
  "optimize_fund": true,
  "optimize_fairness": true
}
```

### 18.2. Odgovor

```json
{
  "schedule_run_id": "sr_123",
  "status": "PARTIAL",
  "summary": {
    "workers": 12,
    "valid_workers": 10,
    "workers_with_alerts": 2,
    "coverage_gaps": 1,
    "hard_errors": 1,
    "warnings": 8
  }
}
```

### 18.3. Pregled rezultata

```http
GET /api/schedules/{schedule_run_id}
```

### 18.4. Ručna korekcija

```http
PATCH /api/shifts/{shift_id}
```

Svaka ručna korekcija mora automatski pokrenuti validaciju zahvaćenog radnika i zahvaćenog perioda.

### 18.5. Validacija prije objave

```http
POST /api/schedules/{schedule_run_id}/validate
```

### 18.6. Objava rasporeda

```http
POST /api/schedules/{schedule_run_id}/publish
```

Objava mora provjeriti pravilo obavijesti radnika i označiti smjene kao `PUBLISHED` ili `LOCKED`, ovisno o poslovnom procesu.

---

## 19. Baza podataka - minimalni prijedlog tablica

### 19.1. `workers`

```sql
CREATE TABLE workers (
    id UUID PRIMARY KEY,
    employee_ref TEXT UNIQUE,
    display_name TEXT NOT NULL,
    contract_hours_per_week NUMERIC(5,2) NOT NULL,
    employment_start_date DATE NOT NULL,
    employment_end_date DATE,
    active BOOLEAN NOT NULL DEFAULT TRUE
);
```

### 19.2. `rotation_states`

```sql
CREATE TABLE rotation_states (
    id UUID PRIMARY KEY,
    worker_id UUID NOT NULL REFERENCES workers(id),
    rotation_pattern_id TEXT NOT NULL,
    next_shift_start_at TIMESTAMPTZ NOT NULL,
    next_pattern_index INT NOT NULL,
    timezone TEXT NOT NULL DEFAULT 'Europe/Zagreb',
    valid_from TIMESTAMPTZ NOT NULL,
    valid_to TIMESTAMPTZ
);
```

### 19.3. `shift_instances`

```sql
CREATE TABLE shift_instances (
    id UUID PRIMARY KEY,
    worker_id UUID NOT NULL REFERENCES workers(id),
    schedule_run_id UUID,
    start_at TIMESTAMPTZ NOT NULL,
    end_at TIMESTAMPTZ NOT NULL,
    timezone TEXT NOT NULL DEFAULT 'Europe/Zagreb',
    type TEXT NOT NULL,
    status TEXT NOT NULL,
    location_id UUID,
    role_id UUID,
    required_qualification_id UUID,
    source_rotation_id UUID,
    locked_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (end_at > start_at)
);
```

### 19.4. `shift_segments`

```sql
CREATE TABLE shift_segments (
    id UUID PRIMARY KEY,
    shift_instance_id UUID NOT NULL REFERENCES shift_instances(id),
    worker_id UUID NOT NULL REFERENCES workers(id),
    local_date DATE NOT NULL,
    start_at TIMESTAMPTZ NOT NULL,
    end_at TIMESTAMPTZ NOT NULL,
    minutes INT NOT NULL,
    month_key TEXT NOT NULL,
    week_key TEXT NOT NULL,
    tags TEXT[] NOT NULL,
    payroll_code TEXT,
    CHECK (end_at > start_at),
    CHECK (minutes > 0)
);
```

### 19.5. `schedule_alerts`

```sql
CREATE TABLE schedule_alerts (
    id UUID PRIMARY KEY,
    schedule_run_id UUID NOT NULL,
    worker_id UUID,
    shift_instance_id UUID,
    severity TEXT NOT NULL,
    code TEXT NOT NULL,
    message TEXT NOT NULL,
    interval_start TIMESTAMPTZ,
    interval_end TIMESTAMPTZ,
    suggested_action TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

---

## 20. Frontend zahtjevi

### 20.1. Ekrani

Minimalni ekrani:

1. pregled mjesečnog rasporeda,
2. pregled po radniku,
3. pregled po lokaciji/radnom mjestu,
4. generator rasporeda,
5. validacijski alarmi,
6. ručna korekcija smjene,
7. objava rasporeda,
8. audit log promjena.

### 20.2. Vizualne oznake

Smjene označiti po tipu:

- bazni turnus,
- korekcija,
- ručna izmjena,
- zamjena,
- zaključano,
- konflikt,
- noćni rad,
- blagdan,
- nedjelja,
- prekovremeni rad.

### 20.3. Validacijski UX

Kod svake greške prikazati:

```text
- radnik
- smjena ili interval
- tip greške
- zašto je problem
- prijedlog rješenja
- može li admin overrideati ili ne
```

Primjer:

```text
BLOCKER: DAILY_REST_TOO_SHORT
Radnik: W-104
Interval: 2026-06-12 07:00 - 2026-06-12 15:00
Problem: između dvije smjene ima samo 8h odmora, minimum je 12h.
Prijedlog: ukloniti korekcijsku smjenu ili je dodijeliti drugom radniku.
Override: nije dopušten bez posebne pravne osnove.
```

---

## 21. Testni slučajevi

### TC01: smjena prelazi kraj mjeseca

**Ulaz:** smjena 2026-06-30 19:00 - 2026-07-01 07:00  
**Očekivanje:** segmenti se dijele na lipanj i srpanj; lipanj dobiva samo sate do 2026-07-01 00:00.

### TC02: rotacija ne kreće od prvog dana mjeseca

**Ulaz:** `rotation_state.next_shift_start_at` iz prethodnog mjeseca  
**Očekivanje:** algoritam nastavlja rotaciju bez resetiranja.

### TC03: dnevni odmor prekratak

**Ulaz:** smjena završava u 07:00, korekcijska smjena počinje u 15:00  
**Očekivanje:** `DAILY_REST_TOO_SHORT` ako je minimum 12h.

### TC04: višak sati na kraju mjeseca

**Ulaz:** radnik ima višak 8h, zadnja smjena je zaključana  
**Očekivanje:** algoritam ne dira zaključanu smjenu, nego traži drugu legalnu opciju ili vraća alert.

### TC05: manjak sati bez legalnog mjesta za korekciju

**Ulaz:** radnik ima manjak 8h, ali svi slobodni intervali krše odmor ili odsutnost  
**Očekivanje:** raspored ostaje validan, a sustav vraća alert da automatsko poravnanje nije moguće.

### TC06: noćni rad

**Ulaz:** smjena 19:00 - 07:00  
**Očekivanje:** segment 22:00 - 06:00 ima tag `NIGHT`.

### TC07: blagdan usred smjene

**Ulaz:** smjena počinje dan prije blagdana i završava na blagdan  
**Očekivanje:** segmenti na blagdan imaju tag `HOLIDAY`.

### TC08: promjena sata

**Ulaz:** smjena prelazi kroz noć promjene ljetnog/zimskog računanja vremena  
**Očekivanje:** stvarno trajanje u minutama računa se točno prema vremenskoj zoni.

### TC09: pokrivenost nakon skraćivanja

**Ulaz:** smjena od 12h se skraćuje na 8h  
**Očekivanje:** preostala 4h moraju biti pokrivena drugim radnikom ili se javlja `COVERAGE_UNDERSTAFFED`.

### TC10: objavljena smjena unutar 7 dana

**Ulaz:** algoritam predlaže promjenu smjene koja počinje za 3 dana  
**Očekivanje:** upozorenje ili blocker, ovisno o konfiguraciji i poslovnim pravilima.

---

## 22. Sigurnost, privatnost i audit

### 22.1. Minimalna obrada podataka

Za generiranje rasporeda koristiti samo nužne podatke:

- interni ID radnika,
- ugovoreni fond,
- kvalifikacije,
- dostupnost,
- odsutnosti,
- postojeće smjene.

Ne obrađivati nepotrebne osobne, zdravstvene ili druge osjetljive podatke u samom solveru. Ako je razlog odsutnosti osjetljiv, solveru je dovoljan tip koji utječe na raspoloživost ili fond, bez detalja.

### 22.2. Role-based access control

Preporučene uloge:

```text
ADMIN
SCHEDULER
MANAGER
PAYROLL
WORKER_READONLY
AUDITOR
```

### 22.3. Audit log

Svaka promjena mora spremiti:

```text
- tko je promijenio
- kada je promijenio
- što je promijenio
- stara vrijednost
- nova vrijednost
- razlog promjene
- je li promjenu predložio algoritam ili čovjek
```

---

## 23. Error i alert kodovi

```text
SHIFT_OVERLAP
DAILY_REST_TOO_SHORT
WEEKLY_REST_TOO_SHORT
WEEKLY_LIMIT_EXCEEDED
REFERENCE_AVERAGE_EXCEEDED
OVERTIME_WEEKLY_LIMIT_EXCEEDED
OVERTIME_YEARLY_LIMIT_EXCEEDED
NIGHT_WORKER_AVERAGE_EXCEEDED
CONSECUTIVE_NIGHT_SHIFTS_EXCEEDED
SHIFT_DURING_ABSENCE
LOCKED_SHIFT_CHANGE_ATTEMPT
MISSING_QUALIFICATION
COVERAGE_UNDERSTAFFED
COVERAGE_OVERSTAFFED
FUND_UNDER_TARGET
FUND_OVER_TARGET
FUND_BALANCING_NOT_POSSIBLE
PUBLISH_NOTICE_TOO_SHORT
ROTATION_STATE_MISSING
ROTATION_STATE_INCONSISTENT
DST_BOUNDARY_REQUIRES_REVIEW
```

---

## 24. Što treba izbaciti iz početnog algoritma

### 24.1. Ne koristiti `23:59`

Zamijeniti s poluotvorenim intervalima `[start, end)`.

### 24.2. Ne pomicati rotaciju po danima

Zamijeniti s vremenskim cursorom koji skače za `work + rest_after`.

### 24.3. Ne poravnavati fond greedy petljom

Zamijeniti optimizacijom kandidata i globalnom validacijom.

### 24.4. Ne skidati sate uvijek s kraja mjeseca

Zamijeniti scoringom koji uzima u obzir pokrivenost, zaključane smjene, odmor, pravednost i obračunske oznake.

### 24.5. Ne spremati samo smjenu

Spremati i smjenu i segmente smjene.

---

## 25. Definition of Done za MVP

MVP je spreman kada sustav može:

- nastaviti 12-24-48 rotaciju iz prethodnog mjeseca,
- generirati raspored za mjesec uz buffer prije i poslije mjeseca,
- segmentirati smjene po danu, mjesecu, noći, blagdanu i tjednu,
- izračunati ciljani i planirani fond po radniku,
- validirati dnevni odmor,
- validirati tjedni odmor,
- validirati tjedne limite,
- validirati odsutnosti,
- validirati pokrivenost,
- prikazati alarme s jasnim objašnjenjem,
- napraviti korekcije fonda samo ako ne krše hard constraints,
- spremiti audit log,
- izvesti evidencijske podatke potrebne za obračun.

---

## 26. Otvorena pitanja za HR/pravnika prije produkcije

1. Je li model 12-24-48 kod poslodavca tretiran kao nejednaki raspored, preraspodjela ili nešto treće?
2. Postoji li kolektivni ugovor koji dopušta tjedni limit do 60 sati kod nejednakog rasporeda?
3. Primjenjuje li se referentni period od 4 ili 6 mjeseci?
4. Kako se interno tretira višak sati: prekovremeni rad, preraspodjela, slobodni dani ili korekcija rasporeda?
5. Smije li algoritam skraćivati 12h smjene na 8h/4h ili samo predlagati administratoru?
6. Koja je službena definicija radnog tjedna za validaciju?
7. Koja su pravila za blagdane, nedjelje i neradne dane u obračunu?
8. Koje kategorije radnika imaju posebna ograničenja?
9. Kada smjena postaje zaključana?
10. Koja je procedura za promjenu već objavljenog rasporeda?

---

## 27. Sažetak za dev tim

Najvažnije implementacijske smjernice:

1. Modelirati vrijeme kao intervale, ne kao dane.
2. Nastavljati rotaciju iz trajnog `rotation_state` zapisa.
3. Generirati širi period od mjeseca zbog rubnih smjena i odmora.
4. Smjene ne rezati fizički po mjesecu; rezati ih kroz `ShiftSegment`.
5. Zakonska pravila implementirati kao konfigurabilne validatore.
6. Poravnanje fonda rješavati optimizacijom, ne greedy petljom.
7. Korekcije 4h/8h koristiti za fond samo ako ne razbijaju zaštićeni odmor, posebno 48h oporavak.
8. Nikada ne mijenjati smjenu bez ponovne globalne validacije.
9. Ne skraćivati smjenu ako preostali dio nije pokriven.
10. Svaka automatska i ručna promjena mora imati audit log.
11. Raspored može biti objavljen samo ako nema `BLOCKER` grešaka.


---

# Dodatak v1.1: odluke nakon povratne informacije

**Status preporuke:** izmjene se uglavnom usvajaju, uz dvije bitne korekcije:

1. stanka se ne smije automatski oduzimati iz zakonskog radnog vremena jer se prema ZOR-u vrijeme stanke ubraja u radno vrijeme; može se oduzimati samo iz zasebne metrike efektivnog/proizvodnog rada ako je to interno potrebno,
2. preneseni saldo sati mora imati jasno definiran predznak kako ne bi došlo do obrnutog izračuna fonda.

## A1. Dinamičko računanje stanke

### Odluka

Usvojiti djelomično.

Treba uvesti `break_rules` kao konfigurabilnu matricu, ali ne tvrditi da je 45 minuta univerzalni zakonski minimum za svaku smjenu od 12 sati. Osnovni zakonski minimum prema ZOR-u je najmanje 30 minuta za radni dan od najmanje 6 sati, osim ako poseban zakon, kolektivni ugovor, pravilnik o radu, ugovor o radu ili interna praksa daju povoljnije pravo. Ako poslodavac za 12h smjene primjenjuje 45 ili 60 minuta, to treba biti konfiguracija, ne hardcode.

Važno: stanka se za potrebe zakonske evidencije radnog vremena i limita radnog vremena računa kao radno vrijeme. Zato ne smije smanjivati `worked_minutes_legal`. Ako treba obračunati efektivni rad za operativnu produktivnost, uvedi odvojeno polje `effective_work_minutes`.

### Konfiguracija

```json
{
  "break_rules": [
    {
      "min_shift_duration_hours": 6,
      "max_shift_duration_hours": 10,
      "break_duration_minutes": 30,
      "source": "ZOR_minimum_or_internal_rule"
    },
    {
      "min_shift_duration_hours": 10,
      "max_shift_duration_hours": 24,
      "break_duration_minutes": 45,
      "source": "collective_agreement_or_internal_rule"
    }
  ],
  "break_counts_as_working_time": true,
  "calculate_effective_work_minutes": true
}
```

### Pravilo obračuna

```pseudo
break_minutes = resolve_break_duration(shift.total_duration, config.break_rules)

shift.worked_minutes_legal = shift.duration_minutes
shift.break_minutes = break_minutes
shift.effective_work_minutes = shift.duration_minutes - break_minutes
```

`worked_minutes_legal` se koristi za fond, tjedne limite, referentni prosjek i evidenciju. `effective_work_minutes` se koristi samo ako poslovni proces želi mjeriti neto operativnu pokrivenost.

## A2. Validator V003: tjedni odmor kod smjenskog rada

### Odluka

Usvojiti, ali strogo kontrolirano.

Validator mora podržati iznimku 24h bez pribrajanja dnevnog odmora za smjenski rad ili objektivno nužne tehničke/organizacijske razloge. Međutim, iznimka se ne smije koristiti kao standardno trajno pravilo za sve smjene samo zato što je radnik u turnusu. Default treba ostati 36h, a spuštanje na 24h dopustiti samo ako je za konkretnu lokaciju/radno mjesto uključena i obrazložena iznimka.

### Konfiguracija

```json
{
  "min_weekly_rest_hours": 24,
  "min_daily_rest_hours": 12,
  "weekly_rest_adds_daily_rest": true,
  "weekly_rest_exception": {
    "enabled": false,
    "allowed_for_shift_workers": true,
    "requires_objective_reason": true,
    "allowed_location_ids": [],
    "allowed_job_position_ids": []
  }
}
```

### Validator

```pseudo
required = config.min_weekly_rest_hours

exception_allowed =
    config.weekly_rest_exception.enabled AND
    worker.is_shift_worker AND
    worker.location_id IN config.weekly_rest_exception.allowed_location_ids AND
    worker.job_position_id IN config.weekly_rest_exception.allowed_job_position_ids AND
    objective_reason_exists(worker, period)

AKO config.weekly_rest_adds_daily_rest AND NOT exception_allowed:
    required += config.min_daily_rest_hours

AKO longest_continuous_rest_in_week < required:
    BLOCKER: WEEKLY_REST_TOO_SHORT
```

### Audit zahtjev

Ako se primijeni iznimka, zapisati razlog:

```text
weekly_rest_exception_applied
- worker_id
- period_start
- period_end
- required_rest_hours: 24
- reason_code
- approved_by
- legal_basis_reference
```

## A3. Validator V007: noćni rad kroz referentno razdoblje

### Odluka

Usvojiti.

Treba eksplicitno naglasiti da se ograničenje za običnog noćnog radnika validira kao prosjek kroz referentno razdoblje, ne kao zabrana svake pojedine noćne smjene dulje od 8 sati. U protivnom bi algoritam pogrešno blokirao redovne 12h smjene koje djelomično padaju u noćni rad.

Iznimka: ako je noćni radnik na poslovima s posebnim uvjetima rada, osobitom opasnošću ili teškim fizičkim/mentalnim naporom, može vrijediti stroži dnevni limit koji treba biti poseban validator.

### Konfiguracija

```json
{
  "night_work_start": "22:00",
  "night_work_end": "06:00",
  "night_worker_average_limit_minutes_per_24h": 480,
  "night_worker_reference_period_months": 4,
  "night_worker_reference_period_months_if_collective_agreement": 6,
  "hazardous_night_work_daily_limit_minutes": 480
}
```

### Validator

```pseudo
night_minutes = sum_night_minutes(worker, reference_period)
days = count_calendar_days(reference_period)
avg_night_minutes_per_24h = night_minutes / days

AKO worker.is_night_worker AND avg_night_minutes_per_24h > config.night_worker_average_limit_minutes_per_24h:
    BLOCKER: NIGHT_WORKER_AVERAGE_EXCEEDED

AKO worker.is_hazardous_night_worker:
    ZA svaki 24h period u kojem radnik radi noću:
        AKO planned_work_minutes_in_that_24h > config.hazardous_night_work_daily_limit_minutes:
            BLOCKER: HAZARDOUS_NIGHT_WORK_DAILY_LIMIT_EXCEEDED
```

## A4. Preneseni saldo sati kroz referentno razdoblje

### Odluka

Usvojiti, ali promijeniti naziv i predznak da ne bude dvosmisleno.

Predloženi naziv `Preneseni_Saldo_Sati` može biti opasan jer nije jasno znači li pozitivan broj plus ili minus radnika. Dev tim treba koristiti jedno od ova dva rješenja.

### Preporučeni model

Koristiti dvije odvojene vrijednosti:

```text
cross_month_shift_minutes
- minute fizički odrađene u ovom mjesecu iz smjene koja je počela u prethodnom mjesecu

carryover_minutes_to_recover
- pozitivno ako radnik treba odraditi dodatne minute jer je iz prethodnog razdoblja u minusu
- negativno ako radnik treba odraditi manje jer je iz prethodnog razdoblja u plusu
```

### Formula

```pseudo
target_minutes =
    monthly_base_fund_minutes
    - cross_month_shift_minutes
    + carryover_minutes_to_recover
```

Primjeri:

```text
Fond mjeseca: 168h
Smjena iz prethodnog mjeseca ulazi u ovaj mjesec: 7h
Radnik prenosi minus: +4h to_recover
Cilj = 168 - 7 + 4 = 165h

Fond mjeseca: 168h
Smjena iz prethodnog mjeseca ulazi u ovaj mjesec: 7h
Radnik prenosi plus: -4h to_recover
Cilj = 168 - 7 - 4 = 157h
```

Napomena: ako se želi koristiti polje `carryover_balance_minutes`, tada preporučeni predznak treba biti obrnut: pozitivan saldo znači da je radnik u plusu, pa se oduzima od cilja.

```pseudo
target_minutes = monthly_base_fund_minutes - cross_month_shift_minutes - carryover_balance_minutes
```

## A5. Godišnji odmor u satima

### Odluka

Usvojiti kao konfigurabilni model, ne kao jedan univerzalni model.

ZOR definira godišnji odmor u danima ovisno o tjednom rasporedu radnog vremena. Za turnuse 12-24-48 poslovno i obračunski se mora odlučiti kako se dan GO-a prevodi u sate fonda. Sustav treba podržati barem dva modela, a aktivni model mora potvrditi HR/pravnik/obračun plaće.

### Konfiguracija

```json
{
  "annual_leave_accounting_model": "FIXED_DAILY_NORM",
  "annual_leave_fixed_daily_hours": 8,
  "annual_leave_counts_only_scheduled_work_days": true
}
```

Dopuštene vrijednosti:

```text
FIXED_DAILY_NORM
- svaki dan GO-a umanjuje fond za fiksnu dnevnu normu, npr. 8h
- ako je radnik trebao raditi 12h, razlika se rješava kroz korekcije ili saldo referentnog razdoblja

SCHEDULED_SHIFT_HOURS
- dan GO-a umanjuje fond za planirane sate baznog turnusa na taj dan, npr. 12h
- jednostavnije za turnus, ali treba potvrditi usklađenost s internim obračunom
```

### Pseudokod

```pseudo
FUNKCIJA absence_minutes(absence_day, worker, baseline_schedule, config):

    AKO absence_day.type == "ANNUAL_LEAVE":
        AKO config.annual_leave_accounting_model == "FIXED_DAILY_NORM":
            VRATI config.annual_leave_fixed_daily_hours * 60

        AKO config.annual_leave_accounting_model == "SCHEDULED_SHIFT_HOURS":
            VRATI planned_minutes_on_day(baseline_schedule, absence_day)

    INAČE:
        VRATI resolve_other_absence_minutes(absence_day, worker, config)
```

## A6. Atomska transakcija za zamjenu smjena

### Odluka

Usvojiti.

Ručna korekcija pojedinačne smjene i zamjena dviju smjena nisu ista operacija. Zamjena mora biti atomska operacija koja validira oba radnika i sve zahvaćene periode u istoj transakciji. Inače sustav može privremeno vidjeti nevažeće međustanje i odbiti zamjenu koja je kao cjelina legalna.

### API

```http
POST /api/schedules/swap-shifts
```

```json
{
  "schedule_run_id": "uuid-schedule-run",
  "worker_a_id": "uuid-worker-a",
  "shift_a_id": "uuid-shift-a",
  "worker_b_id": "uuid-worker-b",
  "shift_b_id": "uuid-shift-b",
  "reason": "dogovorena_zamjena",
  "requested_by": "uuid-user"
}
```

### Transakcijski tok

```pseudo
BEGIN TRANSACTION

lock shift_a, shift_b
lock affected worker schedule windows

original_state = snapshot(worker_a, worker_b, affected_period)
proposed_state = swap_shift_owners(original_state, shift_a, shift_b)

validate(proposed_state.worker_a)
validate(proposed_state.worker_b)
validate_coverage(proposed_state)
validate_fund_and_reference_period(proposed_state)

AKO postoje BLOCKER greške:
    ROLLBACK
    VRATI 409 CONFLICT + validation_results

save proposed_state
write audit_log
COMMIT

VRATI 200 OK
```

### Dodatni uvjeti

```text
- obje smjene moraju biti iste ili kompatibilne kvalifikacije
- zamjena ne smije kršiti odmor prije i poslije obje smjene
- mora se provjeriti tjedni i referentni prosjek za oba radnika
- mora se provjeriti noćni rad za oba radnika
- mora se provjeriti godišnji/prekovremeni saldo za oba radnika
- ako je raspored već objavljen, promjena mora imati razlog i audit trag
```


## A7. Korekcijske smjene 4h/8h i zaštita 48h odmora

### Odluka

Usvojiti kao obveznu dopunu specifikacije.

Korekcije od 4h ili 8h već postoje u osnovnoj fazi poravnanja fonda sati, ali finalna specifikacija mora eksplicitno reći da 48h odmor u turnusu 12-24-48 nije običan slobodan interval. To je dugi oporavak zaposlenika i algoritam ga ne smije automatski razbijati radi manjka sati.

### Poslovno pravilo

```text
48h odmor = zaštićeni oporavak, ne običan slobodan prostor.
```

Korekcija unutar 48h odmora dopuštena je samo ako su ispunjeni svi uvjeti:

1. nema drugog legalnog i manje štetnog kandidata,
2. ne ruši dnevni ili tjedni odmor,
3. ne ruši tjedne, referentne, noćne ili prekovremene limite,
4. postoji stvarna operativna potreba ili administrator odobrava iznimku,
5. promjena ima razlog i audit log,
6. poštuje se minimalni rok najave, osim ako postoji izvanredna opravdana potreba.

### Konfiguracija

```json
{
  "fund_balancing": {
    "enabled": true,
    "allowed_correction_durations_minutes": [240, 480],
    "prefer_4h_over_8h_when_less_disruptive": true,
    "allow_correction_inside_48h_rest": false,
    "allow_admin_override_48h_rest": true,
    "max_correction_shifts_per_worker_per_month": 2,
    "min_notice_days_for_correction": 7,
    "protected_rest_penalty": 100000,
    "long_48h_rest_penalty": 30000,
    "split_48h_rest_extreme_penalty": 50000,
    "weekly_rest_penalty": 70000,
    "short_extra_commute_penalty": 20000
  }
}
```

### Najmanje štetna strategija

Solver treba koristiti ovaj redoslijed:

```text
1. zamjene smjena bez dodatnog dolaska
2. nepokriveni operativni slotovi
3. korekcija uz postojeći radni blok
4. običan slobodan interval koji nije 48h oporavak
5. 48h odmor samo uz override i audit
```

### Obvezni audit zapis

Ako se ipak koristi korekcija unutar 48h odmora, zapisati:

```text
correction_inside_48h_rest
- worker_id
- original_rest_start
- original_rest_end
- correction_shift_start
- correction_shift_end
- reason_code
- approved_by
- alternative_candidates_checked
- validation_result_id
```


## A8. Sažetak odluka

| Točka | Preporuka | Napomena |
|---|---|---|
| 1. Dinamička stanka | Usvojiti djelomično | Matrica da; 45/60 min samo ako proizlazi iz kolektivnog/internog pravila. Ne oduzimati iz zakonskog radnog vremena. |
| 2. Tjedni odmor 24h za smjenski rad | Usvojiti uz kontrolu | Default 36h; iznimka 24h samo za opravdan i konfiguriran slučaj. |
| 3. Noćni rad kao prosjek | Usvojiti | Za običnog noćnog radnika validacija ide kroz prosjek referentnog razdoblja. |
| 4. Preneseni saldo | Usvojiti uz jasniji predznak | Preporuka: `carryover_minutes_to_recover`, pozitivan broj znači treba nadoknaditi. |
| 5. GO u sate | Usvojiti kao konfiguraciju | Sustav podržava Model A i Model B; aktivni model potvrđuje HR/pravnik/obračun. |
| 6. Shift Swap API | Usvojiti | Mora biti atomska transakcija s validacijom oba radnika. |
| 7. Korekcije 4h/8h i 48h odmor | Usvojiti | Korekcije ostaju dio poravnanja fonda, ali 48h odmor se štiti i koristi samo kao zadnja opcija uz override. |
