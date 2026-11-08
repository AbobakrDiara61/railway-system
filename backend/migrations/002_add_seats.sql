-- ============================================================
-- Migration 002 — Add seats to all carriages
-- Adds rows 3–12 (A/B/C/D) for every existing carriage,
-- skipping any seat_number that already exists in that carriage.
-- Safe to re-run (uses INSERT IGNORE).
-- ============================================================

USE railway;

-- ── Carriage 1  (T001 / C1 / first class) — target: 48 seats ──
INSERT IGNORE INTO seat (carriage_id, seat_number, seat_type) VALUES
-- Row 1 & 2 already exist (1A,1B,2A,2B); C/D columns added
(1,'1C','aisle'),(1,'1D','window'),
(1,'2C','aisle'),(1,'2D','window'),
-- Rows 3-12
(1,'3A','window'),(1,'3B','aisle'),(1,'3C','aisle'),(1,'3D','window'),
(1,'4A','window'),(1,'4B','aisle'),(1,'4C','aisle'),(1,'4D','window'),
(1,'5A','window'),(1,'5B','aisle'),(1,'5C','aisle'),(1,'5D','window'),
(1,'6A','window'),(1,'6B','aisle'),(1,'6C','aisle'),(1,'6D','window'),
(1,'7A','window'),(1,'7B','aisle'),(1,'7C','aisle'),(1,'7D','window'),
(1,'8A','window'),(1,'8B','aisle'),(1,'8C','aisle'),(1,'8D','window'),
(1,'9A','window'),(1,'9B','aisle'),(1,'9C','aisle'),(1,'9D','window'),
(1,'10A','window'),(1,'10B','aisle'),(1,'10C','aisle'),(1,'10D','window'),
(1,'11A','window'),(1,'11B','aisle'),(1,'11C','aisle'),(1,'11D','window'),
(1,'12A','window'),(1,'12B','aisle'),(1,'12C','aisle'),(1,'12D','window');

-- ── Carriage 2  (T001 / C2 / economy) — target: 48 seats ──────
INSERT IGNORE INTO seat (carriage_id, seat_number, seat_type) VALUES
-- Row 1 already has 1A,1B; add C/D + all remaining rows
(2,'1C','aisle'),(2,'1D','window'),
(2,'2A','window'),(2,'2B','aisle'),(2,'2C','aisle'),(2,'2D','window'),
(2,'3A','window'),(2,'3B','aisle'),(2,'3C','aisle'),(2,'3D','window'),
(2,'4A','window'),(2,'4B','aisle'),(2,'4C','aisle'),(2,'4D','window'),
(2,'5A','window'),(2,'5B','aisle'),(2,'5C','aisle'),(2,'5D','window'),
(2,'6A','window'),(2,'6B','aisle'),(2,'6C','aisle'),(2,'6D','window'),
(2,'7A','window'),(2,'7B','aisle'),(2,'7C','aisle'),(2,'7D','window'),
(2,'8A','window'),(2,'8B','aisle'),(2,'8C','aisle'),(2,'8D','window'),
(2,'9A','window'),(2,'9B','aisle'),(2,'9C','aisle'),(2,'9D','window'),
(2,'10A','window'),(2,'10B','aisle'),(2,'10C','aisle'),(2,'10D','window'),
(2,'11A','window'),(2,'11B','aisle'),(2,'11C','aisle'),(2,'11D','window'),
(2,'12A','window'),(2,'12B','aisle'),(2,'12C','aisle'),(2,'12D','window');

-- ── Carriage 3  (T002 / C1 / economy) — target: 48 seats ──────
INSERT IGNORE INTO seat (carriage_id, seat_number, seat_type) VALUES
(3,'1C','aisle'),(3,'1D','window'),
(3,'2A','window'),(3,'2B','aisle'),(3,'2C','aisle'),(3,'2D','window'),
(3,'3A','window'),(3,'3B','aisle'),(3,'3C','aisle'),(3,'3D','window'),
(3,'4A','window'),(3,'4B','aisle'),(3,'4C','aisle'),(3,'4D','window'),
(3,'5A','window'),(3,'5B','aisle'),(3,'5C','aisle'),(3,'5D','window'),
(3,'6A','window'),(3,'6B','aisle'),(3,'6C','aisle'),(3,'6D','window'),
(3,'7A','window'),(3,'7B','aisle'),(3,'7C','aisle'),(3,'7D','window'),
(3,'8A','window'),(3,'8B','aisle'),(3,'8C','aisle'),(3,'8D','window'),
(3,'9A','window'),(3,'9B','aisle'),(3,'9C','aisle'),(3,'9D','window'),
(3,'10A','window'),(3,'10B','aisle'),(3,'10C','aisle'),(3,'10D','window'),
(3,'11A','window'),(3,'11B','aisle'),(3,'11C','aisle'),(3,'11D','window'),
(3,'12A','window'),(3,'12B','aisle'),(3,'12C','aisle'),(3,'12D','window');

-- ── Carriage 4  (T003 / C1 / first class) — target: 48 seats ──
INSERT IGNORE INTO seat (carriage_id, seat_number, seat_type) VALUES
(4,'1B','aisle'),(4,'1C','aisle'),(4,'1D','window'),
(4,'2A','window'),(4,'2B','aisle'),(4,'2C','aisle'),(4,'2D','window'),
(4,'3A','window'),(4,'3B','aisle'),(4,'3C','aisle'),(4,'3D','window'),
(4,'4A','window'),(4,'4B','aisle'),(4,'4C','aisle'),(4,'4D','window'),
(4,'5A','window'),(4,'5B','aisle'),(4,'5C','aisle'),(4,'5D','window'),
(4,'6A','window'),(4,'6B','aisle'),(4,'6C','aisle'),(4,'6D','window'),
(4,'7A','window'),(4,'7B','aisle'),(4,'7C','aisle'),(4,'7D','window'),
(4,'8A','window'),(4,'8B','aisle'),(4,'8C','aisle'),(4,'8D','window'),
(4,'9A','window'),(4,'9B','aisle'),(4,'9C','aisle'),(4,'9D','window'),
(4,'10A','window'),(4,'10B','aisle'),(4,'10C','aisle'),(4,'10D','window'),
(4,'11A','window'),(4,'11B','aisle'),(4,'11C','aisle'),(4,'11D','window'),
(4,'12A','window'),(4,'12B','aisle'),(4,'12C','aisle'),(4,'12D','window');

-- ── Carriage 5  (T003 / C2 / economy) — target: 48 seats ──────
INSERT IGNORE INTO seat (carriage_id, seat_number, seat_type) VALUES
(5,'1B','aisle'),(5,'1C','aisle'),(5,'1D','window'),
(5,'2A','window'),(5,'2B','aisle'),(5,'2C','aisle'),(5,'2D','window'),
(5,'3A','window'),(5,'3B','aisle'),(5,'3C','aisle'),(5,'3D','window'),
(5,'4A','window'),(5,'4B','aisle'),(5,'4C','aisle'),(5,'4D','window'),
(5,'5A','window'),(5,'5B','aisle'),(5,'5C','aisle'),(5,'5D','window'),
(5,'6A','window'),(5,'6B','aisle'),(5,'6C','aisle'),(5,'6D','window'),
(5,'7A','window'),(5,'7B','aisle'),(5,'7C','aisle'),(5,'7D','window'),
(5,'8A','window'),(5,'8B','aisle'),(5,'8C','aisle'),(5,'8D','window'),
(5,'9A','window'),(5,'9B','aisle'),(5,'9C','aisle'),(5,'9D','window'),
(5,'10A','window'),(5,'10B','aisle'),(5,'10C','aisle'),(5,'10D','window'),
(5,'11A','window'),(5,'11B','aisle'),(5,'11C','aisle'),(5,'11D','window'),
(5,'12A','window'),(5,'12B','aisle'),(5,'12C','aisle'),(5,'12D','window');

-- ── Done ──────────────────────────────────────────────────────
SELECT
    c.carriage_id,
    t.train_number,
    c.carriage_number,
    c.class,
    COUNT(s.seat_id) AS total_seats
FROM carriage c
JOIN train t ON c.train_id = t.train_id
LEFT JOIN seat s ON s.carriage_id = c.carriage_id
GROUP BY c.carriage_id
ORDER BY t.train_number, c.carriage_number;

