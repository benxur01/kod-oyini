-- Xona sozlamalari va avtomatik davom etish. Faqat qo'shiladi, hamma yangi ustunning odatdagi qiymati bor yoki bo'sh
-- qolishi mumkin: oldingi versiyadagi kod shu bazada ishlayveradi (docs/server.md, "Orqaga qaytarish"). Turgan
-- o'yinlarda sozlamalar odatdagidek, ya'ni o'yin oldingidek o'tadi.

ALTER TABLE game ADD COLUMN show_text boolean NOT NULL DEFAULT true;
ALTER TABLE game ADD COLUMN shuffle_tasks boolean NOT NULL DEFAULT false;
ALTER TABLE game ADD COLUMN shuffle_answers boolean NOT NULL DEFAULT false;
ALTER TABLE game ADD COLUMN autoplay boolean NOT NULL DEFAULT false;
ALTER TABLE game ADD COLUMN give_nicknames boolean NOT NULL DEFAULT false;
-- Avtomatik davom etishda keyingi bosqichga o'tish vaqti, faqat REVEAL va SCOREBOARD da.
ALTER TABLE game ADD COLUMN autoplay_at timestamptz;

-- Mijoz bergan kalit: javobi yo'qolgan "yaratish" so'rovi qaytarilsa, ikkinchi o'yin paydo bo'lmaydi.
ALTER TABLE quiz ADD COLUMN client_key uuid;
CREATE UNIQUE INDEX quiz_client_key_uq ON quiz (teacher_id, client_key);
