-- Savol yopilgan (javob olish tugagan) vaqt. Baholash paytida kirgan o'quvchiga savol "javobsiz" deb yozilmaydi.
-- Eski o'yinlarda bo'sh: ularda natija chiqqan vaqt (revealed_at) olinadi.
ALTER TABLE game_task ADD COLUMN closed_at timestamptz;
