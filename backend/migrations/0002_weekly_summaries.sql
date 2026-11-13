-- Persist one AI-generated weekly home reflection per user and week.
-- A changed context hash schedules a new version; unchanged data reuses the stored text.

CREATE TABLE weekly_summaries (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    week_start TEXT NOT NULL,
    week_end TEXT NOT NULL,
    context_hash TEXT NOT NULL,
    prompt_version TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    content TEXT,
    generated_at TEXT,
    requested_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,

    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    UNIQUE (user_id, week_start),
    CHECK (status IN ('pending', 'generating', 'completed', 'error'))
);

CREATE INDEX idx_weekly_summaries_user_week
    ON weekly_summaries(user_id, week_start DESC);
