-- ============================================================
-- Migration 003 — Schedule active & future journeys (November 2026 onwards)
-- Updates outdated sample dates and adds upcoming journeys for all routes.
-- Safe to re-run.
-- ============================================================

USE railway;

-- Update original 4 sample journeys to active dates
UPDATE journey_instance 
SET departure_date_time = '2026-11-11 09:00:00', arrival_date_time = '2026-11-11 12:30:00', status = 'scheduled' 
WHERE journey_id = 1;

UPDATE journey_instance 
SET departure_date_time = '2026-11-11 08:00:00', arrival_date_time = '2026-11-11 20:00:00', status = 'scheduled' 
WHERE journey_id = 2;

UPDATE journey_instance 
SET departure_date_time = '2026-11-11 10:00:00', arrival_date_time = '2026-11-11 19:00:00', status = 'scheduled' 
WHERE journey_id = 3;

UPDATE journey_instance 
SET departure_date_time = '2026-11-11 11:00:00', arrival_date_time = '2026-11-11 13:30:00', status = 'scheduled' 
WHERE journey_id = 4;

-- Add future journeys for subsequent days
INSERT IGNORE INTO journey_instance (journey_id, train_id, route_id, departure_date_time, arrival_date_time, status) VALUES
(5, 1, 1, '2026-11-12 08:00:00', '2026-11-12 11:30:00', 'scheduled'),
(6, 1, 2, '2026-11-12 07:00:00', '2026-11-12 19:00:00', 'scheduled'),
(7, 2, 3, '2026-11-12 09:00:00', '2026-11-12 18:00:00', 'scheduled'),
(8, 3, 4, '2026-11-12 10:00:00', '2026-11-12 12:30:00', 'scheduled'),
(9, 1, 1, '2026-11-13 08:00:00', '2026-11-13 11:30:00', 'scheduled'),
(10, 1, 2, '2026-11-13 07:00:00', '2026-11-13 19:00:00', 'scheduled')
ON DUPLICATE KEY UPDATE 
    departure_date_time = VALUES(departure_date_time),
    arrival_date_time = VALUES(arrival_date_time),
    status = VALUES(status);

