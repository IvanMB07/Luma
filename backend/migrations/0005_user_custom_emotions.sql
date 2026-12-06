ALTER TABLE user_settings
ADD COLUMN custom_emotions_json TEXT NOT NULL DEFAULT '[]'
CHECK (json_valid(custom_emotions_json));
