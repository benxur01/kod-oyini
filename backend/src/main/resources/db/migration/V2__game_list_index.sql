-- O'qituvchining o'yinlari ro'yxati (GET /api/games) yangisidan boshlab o'qiladi. Eski indeks shuning bosh qismi.
CREATE INDEX game_teacher_created_idx ON game (teacher_id, created_at DESC);
DROP INDEX game_teacher_idx;
