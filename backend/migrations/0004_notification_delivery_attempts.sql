-- Track reminder claims separately from successful deliveries.
-- This allows safe retries after temporary push-service failures and recovery
-- when a Cron invocation stops while holding a claim.
CREATE TABLE notification_delivery_attempts (
    user_id TEXT NOT NULL,
    local_date TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('processing', 'pending', 'sent')),
    attempted_at TEXT NOT NULL,
    next_attempt_at TEXT NOT NULL,
    last_error TEXT,
    PRIMARY KEY (user_id, local_date),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX idx_notification_attempts_retry
    ON notification_delivery_attempts(status, next_attempt_at);
