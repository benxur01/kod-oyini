-- Savol turlari: kod yozishdan tashqari test (QUIZ) va to'g'ri/noto'g'ri (TRUE_FALSE), ball turi, o'yin tavsifi.
-- Faqat qo'shiladi, hamma yangi ustunning odatdagi qiymati bor: oldingi versiyadagi kod shu bazada ishlayveradi
-- (docs/server.md, "Orqaga qaytarish"). Turgan savollar CODE va STANDARD bo'ladi.

ALTER TABLE quiz ADD COLUMN description text NOT NULL DEFAULT ''
    CONSTRAINT quiz_description_check CHECK (char_length(description) <= 500);

ALTER TABLE task ADD COLUMN type text NOT NULL DEFAULT 'CODE'
    CONSTRAINT task_type_check CHECK (type IN ('CODE', 'QUIZ', 'TRUE_FALSE'));
ALTER TABLE task ADD COLUMN points text NOT NULL DEFAULT 'STANDARD'
    CONSTRAINT task_points_check CHECK (points IN ('STANDARD', 'DOUBLE', 'NONE'));
-- [{"text": "...", "correct": true}], tartibi ekrandagi tartib. CODE da bo'sh.
ALTER TABLE task ADD COLUMN answers jsonb NOT NULL DEFAULT '[]';
-- Test savolida ko'rsatiladigan Python kodi, bo'lmasa bo'sh.
ALTER TABLE task ADD COLUMN code_block text NOT NULL DEFAULT '';
ALTER TABLE task DROP CONSTRAINT task_time_limit_check;
ALTER TABLE task ADD CONSTRAINT task_time_limit_check CHECK (
    CASE WHEN type = 'CODE' THEN time_limit BETWEEN 20 AND 600 ELSE time_limit BETWEEN 5 AND 240 END);

-- O'yindagi nusxasi: javoblar va to'g'ri belgilari ham o'yin boshlangan paytda ko'chiriladi.
ALTER TABLE game_task ADD COLUMN type text NOT NULL DEFAULT 'CODE'
    CONSTRAINT game_task_type_check CHECK (type IN ('CODE', 'QUIZ', 'TRUE_FALSE'));
ALTER TABLE game_task ADD COLUMN points text NOT NULL DEFAULT 'STANDARD'
    CONSTRAINT game_task_points_check CHECK (points IN ('STANDARD', 'DOUBLE', 'NONE'));
ALTER TABLE game_task ADD COLUMN answers jsonb NOT NULL DEFAULT '[]';
ALTER TABLE game_task ADD COLUMN code_block text NOT NULL DEFAULT '';
ALTER TABLE game_task DROP CONSTRAINT game_task_time_limit_check;
-- Turga bog'lanmagan: oldingi versiya test savolini turisiz ko'chirsa ham o'yin boshlanaveradi.
ALTER TABLE game_task ADD CONSTRAINT game_task_time_limit_check CHECK (time_limit BETWEEN 5 AND 600);

-- Tanlangan javobning tartib raqami (0 dan), faqat test savollarida.
ALTER TABLE submission ADD COLUMN answer integer
    CONSTRAINT submission_answer_check CHECK (answer BETWEEN 0 AND 3);
