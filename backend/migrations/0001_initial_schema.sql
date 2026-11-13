
-- ============================================================
-- LUMA - Initial database schema
-- Migration: 0001_initial_schema
-- ============================================================

-- ------------------------------------------------------------
-- 1. USERS
-- ------------------------------------------------------------

CREATE TABLE users (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL COLLATE NOCASE UNIQUE,
    password_hash TEXT NOT NULL,
    password_salt TEXT NOT NULL,
    password_iterations INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,

    CHECK (length(trim(username)) BETWEEN 3 AND 32),
    CHECK (password_iterations > 0)
);

-- ------------------------------------------------------------
-- 2. USER SESSIONS
-- ------------------------------------------------------------

CREATE TABLE user_sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at TEXT NOT NULL,
    last_used_at TEXT,
    created_at TEXT NOT NULL,
    revoked_at TEXT,

    FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE CASCADE
);

CREATE INDEX idx_user_sessions_user
    ON user_sessions(user_id);

CREATE INDEX idx_user_sessions_expiration
    ON user_sessions(expires_at);

-- ------------------------------------------------------------
-- 3. USER SETTINGS
-- ------------------------------------------------------------

CREATE TABLE user_settings (
    user_id TEXT PRIMARY KEY,
    timezone TEXT NOT NULL DEFAULT 'Europe/Madrid',
    theme TEXT NOT NULL DEFAULT 'auto',
    notifications_enabled INTEGER NOT NULL DEFAULT 0,
    notification_time TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,

    FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE CASCADE,

    CHECK (theme IN ('auto', 'light', 'dark')),
    CHECK (notifications_enabled IN (0, 1))
);

-- ------------------------------------------------------------
-- 4. QUESTIONS
-- ------------------------------------------------------------

CREATE TABLE questions (
    id TEXT PRIMARY KEY,
    user_id TEXT,
    question_key TEXT NOT NULL,
    question_type TEXT NOT NULL,
    section TEXT NOT NULL,
    is_base INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1,
    position INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,

    FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE CASCADE,

    CHECK (is_base IN (0, 1)),
    CHECK (is_active IN (0, 1))
);

CREATE UNIQUE INDEX idx_questions_system_key
    ON questions(question_key)
    WHERE user_id IS NULL;

CREATE UNIQUE INDEX idx_questions_user_key
    ON questions(user_id, question_key)
    WHERE user_id IS NOT NULL;

CREATE INDEX idx_questions_user_active
    ON questions(user_id, is_active, position);

-- ------------------------------------------------------------
-- 5. QUESTION VERSIONS
-- ------------------------------------------------------------

CREATE TABLE question_versions (
    id TEXT PRIMARY KEY,
    question_id TEXT NOT NULL,
    version INTEGER NOT NULL,
    wording TEXT NOT NULL,
    config_json TEXT,
    created_at TEXT NOT NULL,

    FOREIGN KEY (question_id)
        REFERENCES questions(id)
        ON DELETE CASCADE,

    UNIQUE (question_id, version),
    UNIQUE (id, question_id),

    CHECK (version > 0),
    CHECK (config_json IS NULL OR json_valid(config_json))
);

-- ------------------------------------------------------------
-- 6. DAILY REVIEWS
-- ------------------------------------------------------------

CREATE TABLE daily_reviews (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    review_date TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'draft',
    started_at TEXT NOT NULL,
    completed_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,

    FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE CASCADE,

    UNIQUE (user_id, review_date),
    UNIQUE (id, user_id),

    CHECK (status IN ('draft', 'completed'))
);

CREATE INDEX idx_daily_reviews_user_date
    ON daily_reviews(user_id, review_date DESC);

CREATE INDEX idx_daily_reviews_user_status
    ON daily_reviews(user_id, status);

-- ------------------------------------------------------------
-- 7. ANSWERS
-- ------------------------------------------------------------

CREATE TABLE answers (
    id TEXT PRIMARY KEY,
    review_id TEXT NOT NULL,
    question_id TEXT NOT NULL,
    question_version_id TEXT NOT NULL,
    value_json TEXT NOT NULL,
    detail TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,

    FOREIGN KEY (review_id)
        REFERENCES daily_reviews(id)
        ON DELETE CASCADE,

    FOREIGN KEY (question_id)
        REFERENCES questions(id),

    FOREIGN KEY (question_version_id, question_id)
        REFERENCES question_versions(id, question_id),

    UNIQUE (review_id, question_id),

    CHECK (json_valid(value_json))
);

CREATE INDEX idx_answers_review
    ON answers(review_id);

CREATE INDEX idx_answers_question
    ON answers(question_id);

-- ------------------------------------------------------------
-- 8. DAILY ANALYSES
-- ------------------------------------------------------------

CREATE TABLE daily_analyses (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    review_id TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,

    FOREIGN KEY (review_id, user_id)
        REFERENCES daily_reviews(id, user_id)
        ON DELETE CASCADE,

    UNIQUE (id, user_id),

    CHECK (
        status IN (
            'pending',
            'generating',
            'completed',
            'error',
            'insufficient_data'
        )
    )
);

CREATE INDEX idx_daily_analyses_user
    ON daily_analyses(user_id, created_at DESC);

-- ------------------------------------------------------------
-- 9. ANALYSIS VERSIONS
-- ------------------------------------------------------------

CREATE TABLE analysis_versions (
    id TEXT PRIMARY KEY,
    analysis_id TEXT NOT NULL,
    version INTEGER NOT NULL,
    content TEXT NOT NULL,
    provider TEXT NOT NULL,
    model TEXT NOT NULL,
    prompt_version TEXT NOT NULL,
    context_review_ids_json TEXT NOT NULL,
    context_hash TEXT,
    generated_at TEXT NOT NULL,

    FOREIGN KEY (analysis_id)
        REFERENCES daily_analyses(id)
        ON DELETE CASCADE,

    UNIQUE (analysis_id, version),

    CHECK (version > 0),
    CHECK (json_valid(context_review_ids_json))
);

CREATE INDEX idx_analysis_versions_analysis
    ON analysis_versions(analysis_id, version DESC);

-- ------------------------------------------------------------
-- 10. ANALYSIS FEEDBACK
-- ------------------------------------------------------------

CREATE TABLE analysis_feedback (
    id TEXT PRIMARY KEY,
    analysis_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    rating TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,

    FOREIGN KEY (analysis_id, user_id)
        REFERENCES daily_analyses(id, user_id)
        ON DELETE CASCADE,

    UNIQUE (analysis_id),

    CHECK (rating IN ('positive', 'negative'))
);

-- ------------------------------------------------------------
-- 11. ANALYSIS GENERATIONS
-- ------------------------------------------------------------

CREATE TABLE analysis_generations (
    id TEXT PRIMARY KEY,
    analysis_id TEXT NOT NULL,
    requested_by TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    started_at TEXT,
    finished_at TEXT,
    error_code TEXT,
    created_at TEXT NOT NULL,

    FOREIGN KEY (analysis_id)
        REFERENCES daily_analyses(id)
        ON DELETE CASCADE,

    CHECK (requested_by IN ('system', 'user')),
    CHECK (
        status IN (
            'pending',
            'running',
            'succeeded',
            'failed'
        )
    )
);

CREATE INDEX idx_analysis_generations_analysis
    ON analysis_generations(analysis_id, created_at DESC);
