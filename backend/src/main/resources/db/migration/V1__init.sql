-- Kod o'yini: boshlang'ich jadvallar. UUID larni dastur beradi, vaqtlar UTC.

CREATE TABLE teacher (
    id            uuid PRIMARY KEY,
    email         text        NOT NULL,
    password_hash text        NOT NULL,
    name          text        NOT NULL,
    created_at    timestamptz NOT NULL
);
CREATE UNIQUE INDEX teacher_email_uq ON teacher (lower(email));

CREATE TABLE refresh_token (
    id         uuid PRIMARY KEY,
    teacher_id uuid        NOT NULL REFERENCES teacher (id) ON DELETE CASCADE,
    family_id  uuid        NOT NULL,
    token_hash text        NOT NULL UNIQUE,
    created_at timestamptz NOT NULL,
    expires_at timestamptz NOT NULL,
    used_at    timestamptz,
    revoked_at timestamptz
);
CREATE INDEX refresh_token_teacher_idx ON refresh_token (teacher_id);
CREATE INDEX refresh_token_family_idx ON refresh_token (family_id);
CREATE INDEX refresh_token_expires_idx ON refresh_token (expires_at);

CREATE TABLE password_reset (
    id         uuid PRIMARY KEY,
    teacher_id uuid        NOT NULL REFERENCES teacher (id) ON DELETE CASCADE,
    token_hash text        NOT NULL UNIQUE,
    created_at timestamptz NOT NULL,
    expires_at timestamptz NOT NULL,
    used_at    timestamptz
);
CREATE INDEX password_reset_teacher_idx ON password_reset (teacher_id);
CREATE INDEX password_reset_expires_idx ON password_reset (expires_at);

CREATE TABLE quiz (
    id         uuid PRIMARY KEY,
    teacher_id uuid        NOT NULL REFERENCES teacher (id) ON DELETE CASCADE,
    title      text        NOT NULL CHECK (char_length(title) BETWEEN 1 AND 80),
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL
);
CREATE INDEX quiz_teacher_idx ON quiz (teacher_id, updated_at DESC);

CREATE TABLE task (
    id            uuid PRIMARY KEY,
    quiz_id       uuid    NOT NULL REFERENCES quiz (id) ON DELETE CASCADE,
    position      integer NOT NULL CHECK (position >= 0),
    title         text    NOT NULL,
    statement     text    NOT NULL,
    starter_code  text    NOT NULL,
    sample_check  text    NOT NULL,
    sample_output text    NOT NULL,
    hidden_tests  jsonb   NOT NULL,
    solution      text    NOT NULL,
    time_limit    integer NOT NULL CHECK (time_limit BETWEEN 20 AND 600),
    version       integer NOT NULL,
    -- Tartib almashganda qatorlar birma-bir yangilanadi, shuning uchun tekshiruv commit paytida.
    CONSTRAINT task_position_uq UNIQUE (quiz_id, position) DEFERRABLE INITIALLY DEFERRED
);

CREATE TABLE game (
    id                 uuid PRIMARY KEY,
    teacher_id         uuid        NOT NULL REFERENCES teacher (id) ON DELETE CASCADE,
    quiz_id            uuid        REFERENCES quiz (id) ON DELETE SET NULL,
    quiz_title         text        NOT NULL,
    pin                text        NOT NULL CHECK (pin ~ '^[1-9][0-9]{5}$'),
    status             text        NOT NULL CHECK (status IN
        ('LOBBY', 'COUNTDOWN', 'QUESTION', 'GRADING', 'REVEAL', 'SCOREBOARD', 'PODIUM', 'FINISHED')),
    current_index      integer     NOT NULL CHECK (current_index >= -1),
    task_count         integer     NOT NULL CHECK (task_count >= 0),
    locked             boolean     NOT NULL,
    countdown_ends_at  timestamptz,
    ends_at            timestamptz,
    grading_started_at timestamptz,
    created_at         timestamptz NOT NULL,
    started_at         timestamptz,
    finished_at        timestamptz,
    last_activity_at   timestamptz NOT NULL,
    seq                bigint      NOT NULL
);
CREATE UNIQUE INDEX game_open_pin_uq ON game (pin) WHERE status <> 'FINISHED';
CREATE INDEX game_open_idx ON game (id) WHERE status <> 'FINISHED';
CREATE INDEX game_teacher_idx ON game (teacher_id);
CREATE INDEX game_quiz_idx ON game (quiz_id);

-- Savollarning o'yin boshlangan paytdagi nusxasi: keyin quiz o'zgarsa ham o'yin va hisobot o'zgarmaydi.
CREATE TABLE game_task (
    id            uuid PRIMARY KEY,
    game_id       uuid    NOT NULL REFERENCES game (id) ON DELETE CASCADE,
    position      integer NOT NULL CHECK (position >= 0),
    title         text    NOT NULL,
    statement     text    NOT NULL,
    starter_code  text    NOT NULL,
    sample_check  text    NOT NULL,
    sample_output text    NOT NULL,
    hidden_tests  jsonb   NOT NULL,
    solution      text    NOT NULL,
    time_limit    integer NOT NULL CHECK (time_limit BETWEEN 20 AND 600),
    opened_at     timestamptz,
    revealed_at   timestamptz,
    UNIQUE (game_id, position)
);

CREATE TABLE player (
    id         uuid PRIMARY KEY,
    game_id    uuid        NOT NULL REFERENCES game (id) ON DELETE CASCADE,
    nickname   text        NOT NULL,
    token_hash text        NOT NULL UNIQUE,
    score      integer     NOT NULL CHECK (score >= 0),
    streak     integer     NOT NULL CHECK (streak >= 0),
    joined_at  timestamptz NOT NULL,
    kicked_at  timestamptz
);
CREATE UNIQUE INDEX player_nickname_uq ON player (game_id, lower(nickname));

CREATE TABLE submission (
    id           uuid PRIMARY KEY,
    game_id      uuid        NOT NULL REFERENCES game (id) ON DELETE CASCADE,
    player_id    uuid        NOT NULL REFERENCES player (id) ON DELETE CASCADE,
    game_task_id uuid        NOT NULL REFERENCES game_task (id) ON DELETE CASCADE,
    code         text        NOT NULL,
    status       text        NOT NULL CHECK (status IN
        ('PENDING', 'CORRECT', 'PARTIAL', 'WRONG', 'SKIPPED', 'UNGRADED')),
    passed       integer     NOT NULL CHECK (passed >= 0),
    total        integer     NOT NULL CHECK (total >= passed),
    points       integer     NOT NULL CHECK (points >= 0),
    received_at  timestamptz NOT NULL,
    CONSTRAINT submission_once_uq UNIQUE (game_id, player_id, game_task_id)
);
CREATE INDEX submission_player_idx ON submission (player_id);
CREATE INDEX submission_task_idx ON submission (game_task_id);
CREATE INDEX submission_pending_idx ON submission (game_id) WHERE status = 'PENDING';
