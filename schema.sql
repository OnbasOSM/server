CREATE TABLE IF NOT EXISTS routes (
    route_id VARCHAR(50) PRIMARY KEY,
    agency_id VARCHAR(50),
    route_short_name VARCHAR(50),
    route_long_name VARCHAR(255),
    route_type INT
);

CREATE TABLE IF NOT EXISTS stops (
    stop_id VARCHAR(50) PRIMARY KEY,
    stop_name VARCHAR(255) NOT NULL,
    stop_lat DOUBLE PRECISION,
    stop_lon DOUBLE PRECISION
);

CREATE TABLE IF NOT EXISTS calendar (
    service_id VARCHAR(50) PRIMARY KEY,
    monday INT, tuesday INT, wednesday INT, thursday INT, friday INT, saturday INT, sunday INT,
    start_date DATE,
    end_date DATE
);

CREATE TABLE IF NOT EXISTS calendar_dates (
    service_id VARCHAR(50),
    date DATE,
    exception_type INT,
    PRIMARY KEY (service_id, date)
);

CREATE TABLE IF NOT EXISTS trips (
    trip_id VARCHAR(100) PRIMARY KEY,
    route_id VARCHAR(50) REFERENCES routes(route_id),
    service_id VARCHAR(50),
    trip_headsign VARCHAR(255),
    direction_id INT
);

CREATE TABLE IF NOT EXISTS stop_times (
    trip_id VARCHAR(100) REFERENCES trips(trip_id) ON DELETE CASCADE,
    arrival_time TIME,
    departure_time TIME,
    stop_id VARCHAR(50) REFERENCES stops(stop_id),
    stop_sequence INT,
    PRIMARY KEY (trip_id, stop_sequence)
);

CREATE INDEX IF NOT EXISTS idx_stop_times_stop_id ON stop_times(stop_id);
CREATE INDEX IF NOT EXISTS idx_stop_times_departure ON stop_times(departure_time);
CREATE INDEX IF NOT EXISTS idx_trips_service_id ON trips(service_id);

CREATE TABLE IF NOT EXISTS gtfs_metadata (
    key VARCHAR(50) PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);