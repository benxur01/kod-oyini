-- Har jadvalning qatorlari soni va mazmunining yig'indisi. Zaxiraga birga yoziladi, tiklangan baza shu bilan solishtiriladi.
SELECT format('SELECT %L, count(*), coalesce(sum(hashtextextended(t::text, 0)), 0) FROM %I.%I t',
              tablename, schemaname, tablename)
FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename \gexec
