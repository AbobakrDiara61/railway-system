-- ============================================================
-- Rail Egypt — demo seed data
-- Runs automatically on the FIRST `docker compose up` (empty volume), as
-- 02-seed.sql: after schema.sql and BEFORE migrations 004/005.
--
-- Every date is relative to the day the database is initialised
-- (CURDATE()/NOW()), so the demo always has upcoming trips, a trip history
-- and six months of bookings.
--
-- Test accounts (all verified):
--   super_admin : admin@rail.eg        / Admin123!
--   admin       : manager@rail.eg      / Admin123!
--   admin       : omar.farouk@rail.eg  / Admin123!
--   admin       : hoda.mostafa@rail.eg / Admin123!
--   passenger   : passenger@rail.eg    / Passenger123!
--   passenger   : <name>@demo.rail.eg  / Passenger123!   (10 more, see section 1)
--
-- Contents (journey/booking counts vary slightly with the time it is loaded):
--   17 stations, 56 routes (28 corridors, both directions), 30 trains,
--   106 carriages, 4,560 seats, ~1,930 journeys (~1,050 upcoming, ~870
--   completed with delay history, 3 cancelled), ~620 bookings with ~1,000 tickets.
--
-- Helper tables are named _seed_* and dropped at the end.
-- ============================================================

USE railway;

-- ── 0. Columns from migration 004 ───────────────────────────
-- This file runs before 03-migration004.sql, but the delay history and the
-- station coordinates need those columns now. Same idempotent checks as
-- migration 004, so the migration becomes a no-op afterwards.
SET @has_delay = (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'journey_instance' AND COLUMN_NAME = 'delay_minutes');
SET @sql_delay = IF(@has_delay = 0,
    'ALTER TABLE journey_instance ADD COLUMN delay_minutes SMALLINT UNSIGNED NOT NULL DEFAULT 0',
    'DO 0');
PREPARE stmt FROM @sql_delay; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has_actual = (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'journey_instance' AND COLUMN_NAME = 'actual_arrival_date_time');
SET @sql_actual = IF(@has_actual = 0,
    'ALTER TABLE journey_instance ADD COLUMN actual_arrival_date_time DATETIME NULL',
    'DO 0');
PREPARE stmt FROM @sql_actual; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has_lat = (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'station' AND COLUMN_NAME = 'latitude');
SET @sql_lat = IF(@has_lat = 0,
    'ALTER TABLE station ADD COLUMN latitude DECIMAL(9,6) NULL, ADD COLUMN longitude DECIMAL(9,6) NULL',
    'DO 0');
PREPARE stmt FROM @sql_lat; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Number helper 0..399 (used to generate seats, days and tickets).
DROP TABLE IF EXISTS _seed_seq;
CREATE TABLE _seed_seq (n INT PRIMARY KEY);
INSERT INTO _seed_seq (n)
WITH RECURSIVE seq AS (SELECT 0 AS n UNION ALL SELECT n + 1 FROM seq WHERE n < 399)
SELECT n FROM seq;

-- ============================================================
-- 1. Users
-- Password hashes (bcrypt): Admin123! for staff, Passenger123! for passengers.
-- National IDs follow the Egyptian format: century digit (2 = 1900s,
-- 3 = 2000s) + YYMMDD + governorate code + serial + check digit = 14 digits.
-- ============================================================
INSERT INTO users (user_id, first_name, last_name, email, password_hash, phone, birth_date, national_id,
                   role, city, street, building, is_verified, created_at)
VALUES
  -- the three original demo accounts (unchanged credentials, roles and IDs)
  (1, 'Super', 'Admin',   'admin@rail.eg',     '$2b$10$aZoLs6qjxmrlUt2gPwWySejEsazzpFaJ.UUJkEOOxayl0C1uPNPa6', '+201000000001', '1990-01-01', '27701011234567', 'super_admin', 'Cairo',      'Ramses Square',          '1',  1, NOW() - INTERVAL 365 DAY),
  (2, 'Sara',  'Manager', 'manager@rail.eg',   '$2b$10$aZoLs6qjxmrlUt2gPwWySejEsazzpFaJ.UUJkEOOxayl0C1uPNPa6', '+201000000002', '1992-05-05', '28801011234567', 'admin',       'Cairo',      'Ramses Square',          '1',  1, NOW() - INTERVAL 330 DAY),
  (3, 'Ahmed', 'Hassan',  'passenger@rail.eg', '$2b$10$zizxL8.l8tWn5fbdmwP3FuJC9c1IEHuPiytIIPanK1U0xtK56Hrre', '+201000000003', '1999-09-09', '29901011234567', 'passenger',   'Alexandria', 'El Horreya Road',        '42', 1, NOW() - INTERVAL 240 DAY),
  -- more staff
  (4, 'Omar',  'Farouk',  'omar.farouk@rail.eg',  '$2b$10$aZoLs6qjxmrlUt2gPwWySejEsazzpFaJ.UUJkEOOxayl0C1uPNPa6', '+201005551201', '1986-03-15', '28603150101234', 'admin', 'Cairo',    'Galaa Street',     '12', 1, NOW() - INTERVAL 300 DAY),
  (5, 'Hoda',  'Mostafa', 'hoda.mostafa@rail.eg', '$2b$10$aZoLs6qjxmrlUt2gPwWySejEsazzpFaJ.UUJkEOOxayl0C1uPNPa6', '+201115551202', '1991-07-22', '29107221201457', 'admin', 'Mansoura', 'El Gomhoreya Street', '7', 1, NOW() - INTERVAL 280 DAY),
  -- more passengers
  (6,  'Mona',     'Ibrahim',     'mona.ibrahim@demo.rail.eg',     '$2b$10$zizxL8.l8tWn5fbdmwP3FuJC9c1IEHuPiytIIPanK1U0xtK56Hrre', '+201012345678', '1995-03-14', '29503142102348', 'passenger', 'Giza',       'Haram Street',          '15', 1, NOW() - INTERVAL 220 DAY),
  (7,  'Youssef',  'Abdelrahman', 'youssef.abdelrahman@demo.rail.eg', '$2b$10$zizxL8.l8tWn5fbdmwP3FuJC9c1IEHuPiytIIPanK1U0xtK56Hrre', '+201223456789', '1998-06-02', '29806020205613', 'passenger', 'Alexandria', 'Fouad Street',          '88', 1, NOW() - INTERVAL 215 DAY),
  (8,  'Nour',     'Salah',       'nour.salah@demo.rail.eg',       '$2b$10$zizxL8.l8tWn5fbdmwP3FuJC9c1IEHuPiytIIPanK1U0xtK56Hrre', '+201098765432', '2000-11-09', '30011091603781', 'passenger', 'Tanta',      'El Bahr Street',        '23', 1, NOW() - INTERVAL 210 DAY),
  (9,  'Mariam',   'Adel',        'mariam.adel@demo.rail.eg',      '$2b$10$zizxL8.l8tWn5fbdmwP3FuJC9c1IEHuPiytIIPanK1U0xtK56Hrre', '+201554433221', '1997-08-25', '29708251204426', 'passenger', 'Mansoura',   'Saad Zaghloul Street',  '9',  1, NOW() - INTERVAL 205 DAY),
  (10, 'Khaled',   'Mansour',     'khaled.mansour@demo.rail.eg',   '$2b$10$zizxL8.l8tWn5fbdmwP3FuJC9c1IEHuPiytIIPanK1U0xtK56Hrre', '+201067788990', '1988-01-30', '28801302901572', 'passenger', 'Luxor',      'Corniche El Nile',      '31', 1, NOW() - INTERVAL 200 DAY),
  (11, 'Salma',    'Tarek',       'salma.tarek@demo.rail.eg',      '$2b$10$zizxL8.l8tWn5fbdmwP3FuJC9c1IEHuPiytIIPanK1U0xtK56Hrre', '+201145566778', '2002-04-17', '30204170108895', 'passenger', 'Cairo',      'Abbas El Akkad Street', '56', 1, NOW() - INTERVAL 195 DAY),
  (12, 'Mostafa',  'Kamal',       'mostafa.kamal@demo.rail.eg',    '$2b$10$zizxL8.l8tWn5fbdmwP3FuJC9c1IEHuPiytIIPanK1U0xtK56Hrre', '+201203344556', '1993-09-11', '29309112503119', 'passenger', 'Asyut',      'El Gomhoreya Street',   '4',  1, NOW() - INTERVAL 190 DAY),
  (13, 'Aya',      'Samir',       'aya.samir@demo.rail.eg',        '$2b$10$zizxL8.l8tWn5fbdmwP3FuJC9c1IEHuPiytIIPanK1U0xtK56Hrre', '+201001122334', '1996-02-03', '29602031907264', 'passenger', 'Ismailia',   'Mohamed Ali Street',    '17', 1, NOW() - INTERVAL 188 DAY),
  (14, 'Hassan',   'El-Sayed',    'hassan.elsayed@demo.rail.eg',   '$2b$10$zizxL8.l8tWn5fbdmwP3FuJC9c1IEHuPiytIIPanK1U0xtK56Hrre', '+201278899001', '1985-05-18', '28505182800937', 'passenger', 'Aswan',      'Abtal El Tahrir Street','62', 1, NOW() - INTERVAL 186 DAY),
  (15, 'Rana',     'Fathy',       'rana.fathy@demo.rail.eg',       '$2b$10$zizxL8.l8tWn5fbdmwP3FuJC9c1IEHuPiytIIPanK1U0xtK56Hrre', '+201509988776', '1999-07-27', '29907270306182', 'passenger', 'Port Said',  'El Gomhoreya Street',   '11', 1, NOW() - INTERVAL 184 DAY);

-- Travel companions named on multi-seat tickets (not app users).
DROP TABLE IF EXISTS _seed_names;
CREATE TABLE _seed_names (id INT PRIMARY KEY, name VARCHAR(200), national_id CHAR(14));
INSERT INTO _seed_names VALUES
  (0,  'Laila Mahmoud',      '29604120104512'),
  (1,  'Tamer Shawky',       '28911030201876'),
  (2,  'Heba Ragab',         '29302171602331'),
  (3,  'Amr Gamal',          '29012251203458'),
  (4,  'Dina Fawzy',         '29705090108763'),
  (5,  'Sherif Naguib',      '28408142101297'),
  (6,  'Yasmin Hosny',       '30103061904425'),
  (7,  'Karim Lotfy',        '29210300209914'),
  (8,  'Nada Ezzat',         '30008191206648'),
  (9,  'Hany Barakat',       '28206222500172'),
  (10, 'Malak Ahmed',        '31205140100563'),
  (11, 'Ziad Hamdy',         '31409270203385'),
  (12, 'Eman Soliman',       '29401152800241'),
  (13, 'Walid Abdallah',     '28707082901118'),
  (14, 'Reem Atef',          '29911111603527'),
  (15, 'Mahmoud Fekry',      '29103041207790'),
  (16, 'Farida Osman',       '31002280108836'),
  (17, 'Ibrahim Zaki',       '28312190302654'),
  (18, 'Shahd Magdy',        '30306012105971'),
  (19, 'Adham Saad',         '29508231901409'),
  (20, 'Ola Hegazy',         '29211062506283'),
  (21, 'Ali Sherif',         '31107170204017'),
  (22, 'Nesma Galal',        '29802021204738'),
  (23, 'Sameh Wahba',        '28610252800356');

-- ============================================================
-- 2. Stations (real Egyptian National Railways stations; WGS84 coordinates)
-- ============================================================
INSERT INTO station (station_id, station_name, city, state, latitude, longitude) VALUES
  (1,  'Cairo Ramses',           'Cairo',      'Cairo Governorate',      30.062600, 31.246700),
  (2,  'Alexandria Sidi Gaber',  'Alexandria', 'Alexandria Governorate', 31.218600, 29.942500),
  (3,  'Alexandria Misr Station','Alexandria', 'Alexandria Governorate', 31.192500, 29.905000),
  (4,  'Giza',                   'Giza',       'Giza Governorate',       30.008100, 31.210900),
  (5,  'Tanta',                  'Tanta',      'Gharbia Governorate',    30.786500, 31.000400),
  (6,  'Mansoura',               'Mansoura',   'Dakahlia Governorate',   31.040900, 31.378500),
  (7,  'Zagazig',                'Zagazig',    'Sharqia Governorate',    30.587700, 31.502000),
  (8,  'Ismailia',               'Ismailia',   'Ismailia Governorate',   30.604300, 32.272300),
  (9,  'Port Said',              'Port Said',  'Port Said Governorate',  31.265300, 32.301900),
  (10, 'Suez',                   'Suez',       'Suez Governorate',       29.966800, 32.549800),
  (11, 'Beni Suef',              'Beni Suef',  'Beni Suef Governorate',  29.066100, 31.099400),
  (12, 'Minya',                  'Minya',      'Minya Governorate',      28.087100, 30.761800),
  (13, 'Asyut',                  'Asyut',      'Asyut Governorate',      27.178300, 31.185900),
  (14, 'Sohag',                  'Sohag',      'Sohag Governorate',      26.559100, 31.695700),
  (15, 'Qena',                   'Qena',       'Qena Governorate',       26.155100, 32.716000),
  (16, 'Luxor',                  'Luxor',      'Luxor Governorate',      25.687200, 32.639600),
  (17, 'Aswan',                  'Aswan',      'Aswan Governorate',      24.088900, 32.899800);

-- ============================================================
-- 3. Routes — every corridor in both directions (odd id = outbound).
-- Routes 41-56 link the remaining stations straight to Cairo Ramses, so every
-- station has a direct line to Cairo (the hub of the daily wave in section 6).
-- Distances are approximate rail kilometres. Route 1 stays Cairo -> Alexandria.
-- The Smart Route planner can chain these, e.g. Cairo -> Tanta -> Alexandria,
-- Cairo -> Tanta -> Mansoura, Cairo -> Zagazig -> Ismailia -> Port Said,
-- Cairo -> Luxor -> Aswan, Giza -> Beni Suef -> Minya -> Asyut.
-- ============================================================
INSERT INTO route (route_id, route_name, origin_station_id, destination_station_id, distance_km) VALUES
  (1,  'Cairo - Alexandria',      1,  2,  208.00),
  (2,  'Alexandria - Cairo',      2,  1,  208.00),
  (3,  'Cairo - Tanta',           1,  5,   93.00),
  (4,  'Tanta - Cairo',           5,  1,   93.00),
  (5,  'Tanta - Alexandria',      5,  3,  115.00),
  (6,  'Alexandria - Tanta',      3,  5,  115.00),
  (7,  'Tanta - Mansoura',        5,  6,   57.00),
  (8,  'Mansoura - Tanta',        6,  5,   57.00),
  (9,  'Cairo - Mansoura',        1,  6,  140.00),
  (10, 'Mansoura - Cairo',        6,  1,  140.00),
  (11, 'Cairo - Zagazig',         1,  7,   84.00),
  (12, 'Zagazig - Cairo',         7,  1,   84.00),
  (13, 'Zagazig - Ismailia',      7,  8,   77.00),
  (14, 'Ismailia - Zagazig',      8,  7,   77.00),
  (15, 'Ismailia - Port Said',    8,  9,   80.00),
  (16, 'Port Said - Ismailia',    9,  8,   80.00),
  (17, 'Cairo - Suez',            1,  10, 127.00),
  (18, 'Suez - Cairo',            10, 1,  127.00),
  (19, 'Cairo - Luxor',           1,  16, 671.00),
  (20, 'Luxor - Cairo',           16, 1,  671.00),
  (21, 'Cairo - Aswan',           1,  17, 879.00),
  (22, 'Aswan - Cairo',           17, 1,  879.00),
  (23, 'Luxor - Aswan',           16, 17, 208.00),
  (24, 'Aswan - Luxor',           17, 16, 208.00),
  (25, 'Giza - Beni Suef',        4,  11, 115.00),
  (26, 'Beni Suef - Giza',        11, 4,  115.00),
  (27, 'Beni Suef - Minya',       11, 12, 123.00),
  (28, 'Minya - Beni Suef',       12, 11, 123.00),
  (29, 'Minya - Asyut',           12, 13, 128.00),
  (30, 'Asyut - Minya',           13, 12, 128.00),
  (31, 'Asyut - Sohag',           13, 14,  95.00),
  (32, 'Sohag - Asyut',           14, 13,  95.00),
  (33, 'Sohag - Qena',            14, 15, 139.00),
  (34, 'Qena - Sohag',            15, 14, 139.00),
  (35, 'Qena - Luxor',            15, 16,  62.00),
  (36, 'Luxor - Qena',            16, 15,  62.00),
  (37, 'Cairo - Asyut',           1,  13, 375.00),
  (38, 'Asyut - Cairo',           13, 1,  375.00),
  (39, 'Ismailia - Suez',         8,  10,  88.00),
  (40, 'Suez - Ismailia',         10, 8,   88.00),
  -- Cairo hub corridors (direct trains to every station, see section 6)
  (41, 'Cairo - Alexandria Misr', 1,  3,  208.00),
  (42, 'Alexandria Misr - Cairo', 3,  1,  208.00),
  (43, 'Cairo - Giza',            1,  4,   12.00),
  (44, 'Giza - Cairo',            4,  1,   12.00),
  (45, 'Cairo - Ismailia',        1,  8,  125.00),
  (46, 'Ismailia - Cairo',        8,  1,  125.00),
  (47, 'Cairo - Port Said',       1,  9,  205.00),
  (48, 'Port Said - Cairo',       9,  1,  205.00),
  (49, 'Cairo - Beni Suef',       1,  11, 124.00),
  (50, 'Beni Suef - Cairo',       11, 1,  124.00),
  (51, 'Cairo - Minya',           1,  12, 247.00),
  (52, 'Minya - Cairo',           12, 1,  247.00),
  (53, 'Cairo - Sohag',           1,  14, 467.00),
  (54, 'Sohag - Cairo',           14, 1,  467.00),
  (55, 'Cairo - Qena',            1,  15, 609.00),
  (56, 'Qena - Cairo',            15, 1,  609.00);

-- ============================================================
-- 4. Trains (one in maintenance, one delayed)
-- Note: the Smart Route planner only uses trains with status 'active';
-- journey search (FR-07) lists every scheduled journey.
-- ============================================================
INSERT INTO train (train_id, train_number, type, driver_name, status) VALUES
  (1,  'EX-901',  'express', 'Mahmoud Ali',        'active'),       -- Cairo <-> Alexandria
  (2,  'RG-934',  'normal',  'Fatma Nabil',        'delayed'),      -- Cairo <-> Alexandria
  (3,  'RG-612',  'normal',  'Sayed Abdelaziz',    'active'),       -- Cairo / Tanta / Mansoura
  (4,  'RG-655',  'normal',  'Ashraf Ramadan',     'active'),       -- Tanta <-> Alexandria
  (5,  'EX-947',  'express', 'Tarek Shehata',      'active'),       -- Cairo <-> Mansoura / Asyut
  (6,  'RG-713',  'normal',  'Hamdy Abdelhamid',   'active'),       -- Canal line
  (7,  'EX-2008', 'express', 'Mohamed Fathallah',  'active'),       -- Cairo -> Aswan (night)
  (8,  'EX-2007', 'express', 'Gamal Saleh',        'active'),       -- Aswan -> Cairo (night)
  (9,  'EX-980',  'express', 'Essam Badawy',       'active'),       -- Cairo <-> Luxor
  (10, 'RG-1902', 'normal',  'Ragab El-Sherbiny',  'active'),       -- Luxor <-> Aswan
  (11, 'RG-751',  'normal',  'Nabil Hegazy',       'active'),       -- Suez lines
  (12, 'RG-1004', 'normal',  'Adel Abdelmoneim',   'active'),       -- Upper Egypt local
  (13, 'EX-905',  'express', 'Karim Samy',         'maintenance'),  -- out of service
  -- Cairo hub wave (section 6): one train per station, two for Aswan
  (14, 'EX-3004', 'express', 'Hany Fouad', 'active'),
  (15, 'EX-3006', 'express', 'Samir Lotfy', 'active'),
  (16, 'RG-3008', 'normal', 'Wael Mansour', 'active'),
  (17, 'RG-3010', 'normal', 'Ayman Kamal', 'active'),
  (18, 'RG-3012', 'normal', 'Sherif Adel', 'active'),
  (19, 'RG-3014', 'normal', 'Khaled Mostafa', 'active'),
  (20, 'RG-3016', 'normal', 'Yasser Hamed', 'active'),
  (21, 'EX-3018', 'express', 'Osama Zaki', 'active'),
  (22, 'RG-3020', 'normal', 'Reda Ibrahim', 'active'),
  (23, 'RG-3022', 'normal', 'Hesham Anwar', 'active'),
  (24, 'EX-3024', 'express', 'Ibrahim Saad', 'active'),
  (25, 'EX-3026', 'express', 'Emad Hosny', 'active'),
  (26, 'EX-3028', 'express', 'Mostafa Rashad', 'active'),
  (27, 'EX-3030', 'express', 'Alaa Fawzy', 'active'),
  (28, 'EX-3032', 'express', 'Magdy Tawfik', 'active'),
  (29, 'EX-3034', 'express', 'Hassan Shawky', 'active'),
  (30, 'EX-3036', 'express', 'Walid Sabry', 'active');

-- ============================================================
-- 5. Carriages and seats
-- Express: first (32) + business (40) + 2 x economy (48)
-- Night express (EX-2007/2008): 2 x first (32) + business (40) + economy (48)
-- Normal: business (40) + 2 x economy (48)
-- ============================================================
INSERT INTO carriage (train_id, carriage_number, class, capacity)
SELECT t.train_id, c.carriage_number, c.class, c.capacity
FROM train t
JOIN (
          SELECT 'express' AS kind, '1' AS carriage_number, 'first'    AS class, 32 AS capacity
    UNION ALL SELECT 'express', '2', 'business', 40
    UNION ALL SELECT 'express', '3', 'economy',  48
    UNION ALL SELECT 'express', '4', 'economy',  48
    UNION ALL SELECT 'night',   '1', 'first',    32
    UNION ALL SELECT 'night',   '2', 'first',    32
    UNION ALL SELECT 'night',   '3', 'business', 40
    UNION ALL SELECT 'night',   '4', 'economy',  48
    UNION ALL SELECT 'normal',  '1', 'business', 40
    UNION ALL SELECT 'normal',  '2', 'economy',  48
    UNION ALL SELECT 'normal',  '3', 'economy',  48
) c ON c.kind = CASE WHEN t.train_id IN (7, 8) THEN 'night' ELSE t.type END
ORDER BY t.train_id, c.carriage_number;

-- Same layout as carriage.repository buildSeatRows and the seat map:
-- rows of 4 — A window | B aisle | C aisle | D window (1A, 1B, ... 12D).
INSERT INTO seat (carriage_id, seat_number, seat_type)
SELECT c.carriage_id,
       CONCAT(FLOOR(q.n / 4) + 1, ELT(MOD(q.n, 4) + 1, 'A', 'B', 'C', 'D')),
       ELT(MOD(q.n, 4) + 1, 'window', 'aisle', 'aisle', 'window')
FROM carriage c
JOIN _seed_seq q ON q.n < c.capacity
ORDER BY c.carriage_id, q.n;

-- ============================================================
-- 6. Journeys
-- A timetable (_seed_legs) is rolled out over:
--   * today .. today+20    core lines every day, other lines until today+13
--   * today-60 .. today-1  each daily leg every 9th day, the others
--                          every 5th run           -> recent history
--   * today-165 .. today-61 core legs every 12th day -> older history
-- A leg runs on day d when MOD(d + 720, modv) = remv (modv 1 = daily); the
-- history samples are staggered by leg_id so every weekday is represented.
-- Status: future = scheduled, running now = active, past = completed.
-- Completed trips get a delay (minutes) that grows with distance, rush hour
-- (07-09, 16-19), normal trains, the delayed train RG-934 and Thursdays —
-- this is what the delay heatmap fallback and the AI model learn from.
-- ============================================================
DROP TABLE IF EXISTS _seed_legs;
CREATE TABLE _seed_legs (
    leg_id   INT PRIMARY KEY,
    train_id INT, route_id INT, dep TIME, dur_min INT,
    modv INT, remv INT,
    scope VARCHAR(10)   -- 'core': also in older history, 'main': not in older history, 'past': history only
);
INSERT INTO _seed_legs VALUES
  -- Cairo <-> Alexandria (3 per direction per day)
  (1,  1,  1,  '07:00', 150, 1, 0, 'core'),
  (2,  1,  2,  '11:00', 150, 1, 0, 'core'),
  (3,  1,  1,  '17:00', 150, 1, 0, 'core'),
  (4,  2,  2,  '06:30', 210, 1, 0, 'core'),
  (5,  2,  1,  '12:30', 210, 1, 0, 'core'),
  (6,  2,  2,  '18:30', 210, 1, 0, 'core'),
  -- Delta: Cairo -> Tanta -> Mansoura and back; Tanta <-> Alexandria Misr
  (7,  3,  3,  '07:30',  90, 1, 0, 'main'),
  (8,  3,  7,  '09:45',  60, 1, 0, 'main'),
  (9,  3,  8,  '12:00',  60, 1, 0, 'main'),
  (10, 3,  4,  '14:00',  90, 1, 0, 'main'),
  (11, 4,  5,  '09:30', 120, 1, 0, 'main'),
  (12, 4,  6,  '14:30', 120, 1, 0, 'main'),
  -- Cairo <-> Mansoura (d mod 4 = 0) / Cairo <-> Asyut (d mod 4 = 2)
  (13, 5,  9,  '08:00', 135, 4, 0, 'main'),
  (14, 5,  10, '16:00', 135, 4, 0, 'main'),
  (15, 5,  37, '07:00', 330, 4, 2, 'main'),
  (16, 5,  38, '14:00', 330, 4, 2, 'main'),
  -- Canal: Cairo -> Zagazig -> Ismailia -> Port Said (d mod 4 = 1) and back (d mod 4 = 3)
  (17, 6,  11, '06:30',  75, 4, 1, 'main'),
  (18, 6,  13, '08:15',  75, 4, 1, 'main'),
  (19, 6,  15, '10:00',  90, 4, 1, 'main'),
  (20, 6,  16, '07:00',  90, 4, 3, 'main'),
  (21, 6,  14, '09:00',  75, 4, 3, 'main'),
  (22, 6,  12, '10:45',  75, 4, 3, 'main'),
  -- Suez: Cairo -> Suez -> Ismailia (d mod 4 = 0), Ismailia -> Suez -> Cairo (d mod 4 = 2)
  (23, 11, 17, '07:00', 135, 4, 0, 'main'),
  (24, 11, 40, '10:00',  90, 4, 0, 'main'),
  (25, 11, 39, '08:00',  90, 4, 2, 'main'),
  (26, 11, 18, '16:00', 135, 4, 2, 'main'),
  -- Upper Egypt express and night trains
  (27, 9,  19, '08:00', 540, 1, 0, 'core'),
  (28, 9,  20, '21:00', 540, 1, 0, 'core'),
  (29, 7,  21, '20:00', 750, 1, 0, 'core'),
  (30, 8,  22, '17:30', 750, 1, 0, 'core'),
  (31, 10, 23, '08:00', 180, 1, 0, 'core'),
  (32, 10, 24, '13:00', 180, 1, 0, 'core'),
  -- Upper Egypt local: Giza -> ... -> Luxor (d mod 4 = 1), Luxor -> ... -> Giza (d mod 4 = 3)
  (33, 12, 25, '06:00', 105, 4, 1, 'main'),
  (34, 12, 27, '08:15', 120, 4, 1, 'main'),
  (35, 12, 29, '10:45', 120, 4, 1, 'main'),
  (36, 12, 31, '13:15',  90, 4, 1, 'main'),
  (37, 12, 33, '15:15', 135, 4, 1, 'main'),
  (38, 12, 35, '18:00',  60, 4, 1, 'main'),
  (39, 12, 36, '06:00',  60, 4, 3, 'main'),
  (40, 12, 34, '07:30', 135, 4, 3, 'main'),
  (41, 12, 32, '10:15',  90, 4, 3, 'main'),
  (42, 12, 30, '12:15', 120, 4, 3, 'main'),
  (43, 12, 28, '14:45', 120, 4, 3, 'main'),
  (44, 12, 26, '17:15', 105, 4, 3, 'main'),
  -- EX-905 ran Cairo <-> Alexandria before going into maintenance (history only)
  (45, 13, 1,  '09:00', 150, 1, 0, 'past'),
  (46, 13, 2,  '13:00', 150, 1, 0, 'past'),
  -- Cairo hub wave, every day: a train from every station arrives at Cairo
  -- Ramses at 10:30 and one leaves for every station at 11:15, so any station
  -- reaches any other with at most one change (45 min at Cairo). One train per
  -- station turns round at Cairo; Aswan (12.5 h each way) needs two trains on
  -- alternate days. Times before 10:30 - duration wrap to the previous day.
  (47, 14, 2, '08:00', 150, 1, 0, 'core'),  -- Alexandria Sidi Gaber -> Cairo
  (48, 14, 1, '11:15', 150, 1, 0, 'core'),  -- Cairo -> Alexandria Sidi Gaber
  (49, 15, 42, '07:50', 160, 1, 0, 'core'),  -- Alexandria Misr -> Cairo
  (50, 15, 41, '11:15', 160, 1, 0, 'core'),  -- Cairo -> Alexandria Misr
  (51, 16, 44, '10:10', 20, 1, 0, 'core'),  -- Giza -> Cairo
  (52, 16, 43, '11:15', 20, 1, 0, 'core'),  -- Cairo -> Giza
  (53, 17, 4, '09:00', 90, 1, 0, 'core'),  -- Tanta -> Cairo
  (54, 17, 3, '11:15', 90, 1, 0, 'core'),  -- Cairo -> Tanta
  (55, 18, 10, '08:15', 135, 1, 0, 'core'),  -- Mansoura -> Cairo
  (56, 18, 9, '11:15', 135, 1, 0, 'core'),  -- Cairo -> Mansoura
  (57, 19, 12, '09:15', 75, 1, 0, 'core'),  -- Zagazig -> Cairo
  (58, 19, 11, '11:15', 75, 1, 0, 'core'),  -- Cairo -> Zagazig
  (59, 20, 46, '08:30', 120, 1, 0, 'core'),  -- Ismailia -> Cairo
  (60, 20, 45, '11:15', 120, 1, 0, 'core'),  -- Cairo -> Ismailia
  (61, 21, 48, '07:30', 180, 1, 0, 'core'),  -- Port Said -> Cairo
  (62, 21, 47, '11:15', 180, 1, 0, 'core'),  -- Cairo -> Port Said
  (63, 22, 18, '08:15', 135, 1, 0, 'core'),  -- Suez -> Cairo
  (64, 22, 17, '11:15', 135, 1, 0, 'core'),  -- Cairo -> Suez
  (65, 23, 50, '08:45', 105, 1, 0, 'core'),  -- Beni Suef -> Cairo
  (66, 23, 49, '11:15', 105, 1, 0, 'core'),  -- Cairo -> Beni Suef
  (67, 24, 52, '07:10', 200, 1, 0, 'core'),  -- Minya -> Cairo
  (68, 24, 51, '11:15', 200, 1, 0, 'core'),  -- Cairo -> Minya
  (69, 25, 38, '05:00', 330, 1, 0, 'core'),  -- Asyut -> Cairo
  (70, 25, 37, '11:15', 330, 1, 0, 'core'),  -- Cairo -> Asyut
  (71, 26, 54, '03:50', 400, 1, 0, 'core'),  -- Sohag -> Cairo
  (72, 26, 53, '11:15', 400, 1, 0, 'core'),  -- Cairo -> Sohag
  (73, 27, 56, '02:00', 510, 1, 0, 'core'),  -- Qena -> Cairo
  (74, 27, 55, '11:15', 510, 1, 0, 'core'),  -- Cairo -> Qena
  (75, 28, 20, '01:30', 540, 1, 0, 'core'),  -- Luxor -> Cairo
  (76, 28, 19, '11:15', 540, 1, 0, 'core'),  -- Cairo -> Luxor
  (77, 29, 22, '22:00', 750, 2, 0, 'core'),
  (78, 29, 21, '11:15', 750, 2, 1, 'core'),
  (79, 30, 22, '22:00', 750, 2, 1, 'core'),
  (80, 30, 21, '11:15', 750, 2, 0, 'core');

DROP TABLE IF EXISTS _seed_days;
CREATE TABLE _seed_days (d INT PRIMARY KEY, period VARCHAR(10));
INSERT INTO _seed_days
SELECT n, 'upcoming' FROM _seed_seq WHERE n <= 20
UNION ALL
SELECT -n, 'recent' FROM _seed_seq WHERE n BETWEEN 1 AND 60
UNION ALL
SELECT -n, 'older' FROM _seed_seq WHERE n BETWEEN 61 AND 165;

INSERT INTO journey_instance (train_id, route_id, departure_date_time, arrival_date_time, status,
                              delay_minutes, actual_arrival_date_time)
SELECT x.train_id, x.route_id, x.dep_dt, x.arr_dt, x.status,
       IF(x.status = 'completed', x.delay, 0),
       IF(x.status = 'completed', x.arr_dt + INTERVAL x.delay MINUTE, NULL)
FROM (
    SELECT l.leg_id, l.train_id, l.route_id, s.d,
           TIMESTAMP(CURDATE() + INTERVAL s.d DAY, l.dep)                                     AS dep_dt,
           TIMESTAMP(CURDATE() + INTERVAL s.d DAY, l.dep) + INTERVAL l.dur_min MINUTE         AS arr_dt,
           CASE
               WHEN TIMESTAMP(CURDATE() + INTERVAL s.d DAY, l.dep) > NOW() THEN 'scheduled'
               WHEN TIMESTAMP(CURDATE() + INTERVAL s.d DAY, l.dep) + INTERVAL l.dur_min MINUTE > NOW() THEN 'active'
               ELSE 'completed'
           END AS status,
           GREATEST(0, ROUND(
               (3 + r.distance_km * 0.04
                  + IF(t.type = 'normal', 5, 0)
                  + IF(t.train_id = 2, 12, 0))
               * IF(HOUR(l.dep) BETWEEN 7 AND 9 OR HOUR(l.dep) BETWEEN 16 AND 19, 1.5, 1.0)
               + IF(WEEKDAY(CURDATE() + INTERVAL s.d DAY) = 3, 4, 0)
               + CAST(MOD(CRC32(CONCAT(l.leg_id, ':', s.d)), 13) AS SIGNED) - 6
           )) AS delay
    FROM _seed_legs l
    JOIN _seed_days s ON MOD(s.d + 720, l.modv) = l.remv
    JOIN route r      ON r.route_id = l.route_id
    JOIN train t      ON t.train_id = l.train_id
    WHERE (s.period = 'upcoming' AND l.scope = 'core')
       OR (s.period = 'upcoming' AND l.scope = 'main' AND s.d <= 13)
       OR (s.period = 'recent'   AND l.scope IN ('core', 'main', 'past') AND MOD(s.d + 720 + l.leg_id, IF(l.modv = 4, 5, 9)) = 0)
       OR (s.period = 'older'    AND l.scope IN ('core', 'past')         AND MOD(s.d + 720 + l.leg_id, 12) = 0)
) x
ORDER BY x.dep_dt, x.leg_id;

-- A few journeys are on time (the noise term above never reaches zero).
UPDATE journey_instance
SET delay_minutes = 0, actual_arrival_date_time = arrival_date_time
WHERE status = 'completed' AND MOD(CRC32(CONCAT('ontime', journey_id)), 9) = 0;

-- Cancelled journeys: EX-905's last run before maintenance, and two of its
-- trips in two days' time (cancelled because the train is in the workshop).
UPDATE journey_instance
SET status = 'cancelled', delay_minutes = 0, actual_arrival_date_time = NULL
WHERE train_id = 13 AND departure_date_time = TIMESTAMP(CURDATE() - INTERVAL 10 DAY, '13:00');

INSERT INTO journey_instance (train_id, route_id, departure_date_time, arrival_date_time, status) VALUES
  (13, 1, TIMESTAMP(CURDATE() + INTERVAL 2 DAY, '09:00'), TIMESTAMP(CURDATE() + INTERVAL 2 DAY, '11:30'), 'cancelled'),
  (13, 2, TIMESTAMP(CURDATE() + INTERVAL 2 DAY, '13:00'), TIMESTAMP(CURDATE() + INTERVAL 2 DAY, '15:30'), 'cancelled');

-- ============================================================
-- 7. Bookings and tickets
-- Mirrors what the API writes (booking.controller / booking.repository):
--   * price per seat = MAX(10, distance_km x 0.5) (flat economy rate, C-09);
--     total_amount = seats x price per seat
--   * booking.status 'pending' while live, 'cancelled' after cancellation
--   * payment_status 'paid' for credit_card / wallet, 'pending' for cash;
--     past cash trips were settled at the station ('paid'); cancelled
--     bookings 'cancelled' (some card payments 'refunded' by an admin)
--   * ticket.status 'valid', or 'cancelled' together with its booking
-- Seats never collide on a journey: each booking takes the next block of
-- seats from a journey-specific starting point.
-- ============================================================
DROP TABLE IF EXISTS _seed_req;
CREATE TABLE _seed_req (
    req_id       INT AUTO_INCREMENT PRIMARY KEY,
    journey_id   INT UNSIGNED NOT NULL,
    user_id      INT UNSIGNED NOT NULL,
    n_seats      INT NOT NULL,
    method       VARCHAR(20) NOT NULL,
    cancelled    TINYINT NOT NULL DEFAULT 0,
    refunded     TINYINT NOT NULL DEFAULT 0,
    booking_date DATETIME NOT NULL
);

-- 7a. passenger@rail.eg (user 3) — a curated history for the demo:
-- upcoming (card, wallet, cash, a two-leg transfer trip), completed and cancelled.
INSERT INTO _seed_req (journey_id, user_id, n_seats, method, cancelled, refunded, booking_date)
SELECT j.journey_id, 3, b.n_seats, b.method, b.cancelled, b.refunded, b.booked
FROM (
              SELECT 1 AS route_id, 1   AS d, '07:00' AS dep, 2 AS n_seats, 'credit_card' AS method, 0 AS cancelled, 0 AS refunded, NOW() - INTERVAL 3 DAY  AS booked
    UNION ALL SELECT 3,   3,   '07:30', 1, 'wallet',      0, 0, NOW() - INTERVAL 2 DAY
    UNION ALL SELECT 5,   3,   '09:30', 1, 'wallet',      0, 0, NOW() - INTERVAL 2 DAY
    UNION ALL SELECT 19,  5,   '08:00', 1, 'wallet',      0, 0, NOW() - INTERVAL 6 DAY
    UNION ALL SELECT 2,   8,   '11:00', 1, 'cash',        0, 0, NOW() - INTERVAL 1 DAY
    UNION ALL SELECT 21,  10,  '20:00', 2, 'credit_card', 1, 1, NOW() - INTERVAL 9 DAY
    UNION ALL SELECT 1,   -10, '07:00', 1, 'credit_card', 0, 0, NOW() - INTERVAL 16 DAY
    UNION ALL SELECT 2,   -24, '18:30', 1, 'credit_card', 1, 0, NOW() - INTERVAL 33 DAY
    UNION ALL SELECT 23,  -40, '08:00', 3, 'wallet',      0, 0, NOW() - INTERVAL 52 DAY
    UNION ALL SELECT 20,  -88, '21:00', 1, 'cash',        0, 0, NOW() - INTERVAL 97 DAY
    UNION ALL SELECT 1,   -123,'17:00', 2, 'credit_card', 0, 0, NOW() - INTERVAL 131 DAY
) b
JOIN journey_instance j
  ON j.route_id = b.route_id
 AND j.departure_date_time = TIMESTAMP(CURDATE() + INTERVAL b.d DAY, b.dep)
ORDER BY b.booked;

-- 7b. Bookings on the cancelled EX-905 journeys (cancelled with the trip).
INSERT INTO _seed_req (journey_id, user_id, n_seats, method, cancelled, refunded, booking_date)
SELECT j.journey_id, b.user_id, b.n_seats, b.method, 1, b.refunded, b.booked
FROM (
              SELECT 1 AS route_id, 2 AS d, '09:00' AS dep, 7 AS user_id, 2 AS n_seats, 'credit_card' AS method, 1 AS refunded, NOW() - INTERVAL 8 DAY AS booked
    UNION ALL SELECT 2,  2, '13:00', 11, 1, 'wallet', 1, NOW() - INTERVAL 4 DAY
    UNION ALL SELECT 2, -10, '13:00', 6,  1, 'cash',   0, NOW() - INTERVAL 17 DAY
) b
JOIN journey_instance j
  ON j.route_id = b.route_id AND j.train_id = 13
 AND j.departure_date_time = TIMESTAMP(CURDATE() + INTERVAL b.d DAY, b.dep);

-- 7c. Everyone else: deterministic pseudo-random bookings on past and upcoming
-- journeys (busier on Cairo <-> Alexandria in the coming week).
INSERT INTO _seed_req (journey_id, user_id, n_seats, method, cancelled, refunded, booking_date)
SELECT x.journey_id,
       6 + MOD(x.h, 10),                                                  -- users 6..15
       CASE WHEN MOD(x.h >> 4, 20) < 12 THEN 1
            WHEN MOD(x.h >> 4, 20) < 17 THEN 2
            WHEN MOD(x.h >> 4, 20) < 19 THEN 3 ELSE 4 END,
       CASE WHEN MOD(x.h >> 9, 10) < 5 THEN 'credit_card'
            WHEN MOD(x.h >> 9, 10) < 8 THEN 'wallet' ELSE 'cash' END,
       IF(MOD(x.h >> 13, 100) < 9, 1, 0),
       IF(MOD(x.h >> 13, 100) < 4, 1, 0),
       LEAST(x.departure_date_time - INTERVAL (1 + MOD(x.h >> 17, 21)) DAY - INTERVAL MOD(x.h >> 3, 600) MINUTE,
             NOW() - INTERVAL (1 + MOD(x.h >> 5, 36)) HOUR)
FROM (
    SELECT j.journey_id, j.departure_date_time, k.n AS k,
           CRC32(CONCAT('bk', j.journey_id, '-', k.n)) AS h,
           MOD(CRC32(CONCAT('pick', j.journey_id)), 100) AS pick,
           j.route_id, j.departure_date_time > NOW() AS upcoming,
           j.departure_date_time < NOW() + INTERVAL 7 DAY AS this_week
    FROM journey_instance j
    JOIN _seed_seq k ON k.n IN (1, 2, 3)
    WHERE j.status <> 'cancelled'
) x
WHERE (x.upcoming = 0 AND ((x.k = 1 AND x.pick < 40) OR (x.k = 2 AND x.pick < 12)))
   OR (x.upcoming = 1 AND x.route_id IN (1, 2) AND x.this_week = 1 AND x.k = 1 AND x.pick < 75)
   OR (x.upcoming = 1 AND x.route_id IN (1, 2) AND x.this_week = 1 AND x.k = 2 AND x.pick < 40)
   OR (x.upcoming = 1 AND x.route_id IN (1, 2) AND x.this_week = 1 AND x.k = 3 AND x.pick < 15)
   OR (x.upcoming = 1 AND x.k = 1 AND x.pick < 8)
ORDER BY x.journey_id, x.k;

-- Booking ids follow booking date; each request gets its seat block.
DROP TABLE IF EXISTS _seed_bk;
CREATE TABLE _seed_bk AS
SELECT r.*,
       ROW_NUMBER() OVER (ORDER BY r.booking_date, r.req_id) AS booking_id,
       SUM(r.n_seats) OVER (PARTITION BY r.journey_id ORDER BY r.req_id) - r.n_seats AS seat_offset,
       j.train_id,
       j.departure_date_time,
       GREATEST(10.00, ROUND(ro.distance_km * 0.5, 2)) AS price
FROM _seed_req r
JOIN journey_instance j ON j.journey_id = r.journey_id
JOIN route ro           ON ro.route_id = j.route_id;

-- Seats of each train ranked 0..N-1 (carriage by carriage).
DROP TABLE IF EXISTS _seed_train_seat;
CREATE TABLE _seed_train_seat AS
SELECT c.train_id, s.seat_id,
       ROW_NUMBER() OVER (PARTITION BY c.train_id ORDER BY c.carriage_number, s.seat_id) - 1 AS rnk,
       COUNT(*)     OVER (PARTITION BY c.train_id) AS total
FROM seat s
JOIN carriage c ON c.carriage_id = s.carriage_id;
ALTER TABLE _seed_train_seat ADD PRIMARY KEY (train_id, rnk);

INSERT INTO booking (booking_id, user_id, booking_date, total_amount, payment_status, payment_method,
                     payment_transaction_id, status)
SELECT b.booking_id, b.user_id, b.booking_date,
       b.n_seats * b.price,
       CASE
           WHEN b.cancelled = 1 AND b.refunded = 1 AND b.method <> 'cash' THEN 'refunded'
           WHEN b.cancelled = 1                                          THEN 'cancelled'
           WHEN b.method = 'cash' AND b.departure_date_time > NOW()      THEN 'pending'
           ELSE 'paid'
       END,
       b.method,
       CONCAT('TXN-', FLOOR(UNIX_TIMESTAMP(b.booking_date) * 1000), '-', LEFT(MD5(CONCAT('txn', b.req_id)), 6)),
       IF(b.cancelled = 1, 'cancelled', 'pending')
FROM _seed_bk b
ORDER BY b.booking_id;

-- One ticket per seat. Seat 1 carries the booker's own name and national ID
-- (except for passenger@rail.eg's family trips, named below); further seats
-- carry travel companions.
INSERT INTO ticket (booking_id, journey_id, seat_id, passenger_name, passenger_national_id, price_paid, status)
SELECT b.booking_id, b.journey_id, ts.seat_id,
       IF(k.n = 0, u.full_name, nm.name),
       IF(k.n = 0, u.national_id, nm.national_id),
       b.price,
       IF(b.cancelled = 1, 'cancelled', 'valid')
FROM _seed_bk b
JOIN users u     ON u.user_id = b.user_id
JOIN _seed_seq k ON k.n < b.n_seats
JOIN _seed_train_seat ts
  ON ts.train_id = b.train_id
 AND ts.rnk = MOD(MOD(CRC32(CONCAT('seat', b.journey_id)), 97) + b.seat_offset + k.n, ts.total)
LEFT JOIN _seed_names nm ON nm.id = MOD(CRC32(CONCAT('pax', b.req_id)) + k.n, 24)
ORDER BY b.booking_id, k.n;

-- passenger@rail.eg travels with his family on multi-seat bookings.
UPDATE ticket tk
JOIN booking b ON b.booking_id = tk.booking_id AND b.user_id = 3
JOIN (
    SELECT tk2.ticket_id,
           ROW_NUMBER() OVER (PARTITION BY tk2.booking_id ORDER BY tk2.ticket_id) AS pos
    FROM ticket tk2 JOIN booking b2 ON b2.booking_id = tk2.booking_id AND b2.user_id = 3
) p ON p.ticket_id = tk.ticket_id
SET tk.passenger_name        = ELT(p.pos, 'Ahmed Hassan',   'Laila Hassan',   'Omar Ahmed Hassan'),
    tk.passenger_national_id = ELT(p.pos, '29901011234567', '30002140201563', '31508060200847')
WHERE p.pos <= 3;

-- ── Clean up helper tables ──────────────────────────────────
DROP TABLE IF EXISTS _seed_train_seat;
DROP TABLE IF EXISTS _seed_bk;
DROP TABLE IF EXISTS _seed_req;
DROP TABLE IF EXISTS _seed_days;
DROP TABLE IF EXISTS _seed_legs;
DROP TABLE IF EXISTS _seed_names;
DROP TABLE IF EXISTS _seed_seq;
