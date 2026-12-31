package uz.kodoyini;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.Map;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;

/** V3 dagi haqiqiyga o'xshash ma'lumot ustida V4. Alohida sxemada, boshqa testlarning bazasiga tegmaydi. */
class MigrationIT extends IntegrationTest {

    private static final String SCHEMA = "eski_versiya";
    private static final String OLD_DATA = """
            set search_path to eski_versiya;
            insert into teacher values ('00000000-0000-0000-0000-000000000001', 'eski@maktab.example', 'x', 'Dilnoza', now());
            insert into quiz values ('00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000001',
                'Klass metodlari', now(), now());
            insert into task values
                ('00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000002', 0, 'Bank hisobi', 'Shart',
                 'class A:', 'print(1)', '1', '[{"check": "print(2)", "output": "2"}]', 'x = 1', 20, 4),
                ('00000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000002', 1, 'Meros', 'Shart',
                 '', 'print(1)', '1', '[]', '', 600, 0);
            insert into game values ('00000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-000000000001',
                '00000000-0000-0000-0000-000000000002', 'Klass metodlari', '482913', 'FINISHED', 0, 1, false, null, null,
                null, now(), now(), now(), now(), 9);
            insert into game_task values ('00000000-0000-0000-0000-000000000006', '00000000-0000-0000-0000-000000000005', 0,
                'Bank hisobi', 'Shart', 'class A:', 'print(1)', '1', '[{"check": "print(2)", "output": "2"}]', 'x = 1', 20,
                now(), now(), null);
            insert into player values ('00000000-0000-0000-0000-000000000007', '00000000-0000-0000-0000-000000000005',
                'Ali', 'hash', 850, 1, now(), null);
            insert into submission values ('00000000-0000-0000-0000-000000000008', '00000000-0000-0000-0000-000000000005',
                '00000000-0000-0000-0000-000000000007', '00000000-0000-0000-0000-000000000006', 'x = 1', 'CORRECT', 2, 2,
                850, now());
            """;

    @Autowired
    private DataSource database;
    private JdbcTemplate old;

    private Flyway flyway(String target) {
        return Flyway.configure().dataSource(database).schemas(SCHEMA).defaultSchema(SCHEMA)
                .locations("classpath:db/migration").target(target).cleanDisabled(false).load();
    }

    @BeforeEach
    void setUp() {
        old = new JdbcTemplate(database);
        flyway("3").clean();
        flyway("3").migrate();
        old.execute(OLD_DATA + "set search_path to default;");
    }

    @AfterEach
    void cleanUp() {
        flyway("5").clean();
    }

    @Test
    void oldRowsBecomeCodeQuestionsWithStandardPoints() {
        assertThat(flyway("4").migrate().migrationsExecuted).isEqualTo(1);

        for (String table : new String[] {"task", "game_task"}) {
            assertThat(old.queryForList("select type, points, answers::text as answers, code_block, statement, time_limit, "
                    + "hidden_tests::text as tests from eski_versiya." + table + " where title = 'Bank hisobi'"))
                    .containsExactly(Map.of("type", "CODE", "points", "STANDARD", "answers", "[]", "code_block", "",
                            "statement", "Shart", "time_limit", 20,
                            "tests", "[{\"check\": \"print(2)\", \"output\": \"2\"}]"));
        }
        assertThat(old.queryForObject("select description from eski_versiya.quiz", String.class)).isEmpty();
        assertThat(old.queryForMap("select answer, status, points, code from eski_versiya.submission"))
                .containsEntry("answer", null).containsEntry("status", "CORRECT").containsEntry("points", 850)
                .containsEntry("code", "x = 1");
    }

    /** Orqaga qaytarilganda V3 dagi kod shu ustunlarni bilmasdan yozadi. */
    @Test
    void previousVersionCanStillWrite() {
        flyway("4").migrate();

        old.update("""
                insert into eski_versiya.quiz (id, teacher_id, title, created_at, updated_at)
                select gen_random_uuid(), id, 'Yangi', now(), now() from eski_versiya.teacher""");
        old.update("""
                insert into eski_versiya.task (id, quiz_id, position, title, statement, starter_code, sample_check, sample_output,
                    hidden_tests, solution, time_limit, version)
                select gen_random_uuid(), quiz_id, 2, title, statement, starter_code, sample_check, sample_output, hidden_tests,
                    solution, 60, 0 from eski_versiya.task where position = 0""");
        // 5 soniyalik test savolini eski kod turisiz ko'chiradi
        old.update("""
                insert into eski_versiya.game_task (id, game_id, position, title, statement, starter_code, sample_check,
                    sample_output, hidden_tests, solution, time_limit)
                select gen_random_uuid(), game_id, 1, 'Test?', 'Test?', '', '', '', '[]', '', 5 from eski_versiya.game_task""");
        assertThat(old.queryForList("select distinct type from eski_versiya.game_task", String.class)).containsExactly("CODE");
    }

    @Test
    void timeLimitDependsOnTheType() {
        flyway("4").migrate();
        String set = "update eski_versiya.task set type = ?, time_limit = ? where position = 0";
        assertThat(old.update(set, "QUIZ", 5)).isEqualTo(1);
        assertThat(old.update(set, "TRUE_FALSE", 240)).isEqualTo(1);
        assertThat(old.update(set, "CODE", 600)).isEqualTo(1);
        for (Object[] bad : new Object[][] {{"QUIZ", 4}, {"QUIZ", 241}, {"CODE", 19}, {"CODE", 601}, {"BOSHQA", 30}}) {
            assertThatThrownBy(() -> old.update(set, bad)).isInstanceOf(DataIntegrityViolationException.class);
        }
    }

    /** V4 dagi o'yin: sozlamalari odatdagidek, davom etadi. */
    @Test
    void existingGamesGetDefaultRoomSettings() {
        flyway("4").migrate();
        assertThat(flyway("5").migrate().migrationsExecuted).isEqualTo(1);

        assertThat(old.queryForList("select show_text, shuffle_tasks, shuffle_answers, autoplay, give_nicknames from eski_versiya.game"))
                .containsExactly(Map.of("show_text", true, "shuffle_tasks", false, "shuffle_answers", false, "autoplay", false,
                        "give_nicknames", false));
        assertThat(old.queryForMap("select autoplay_at from eski_versiya.game")).containsEntry("autoplay_at", null);
        assertThat(old.queryForMap("select client_key from eski_versiya.quiz")).containsEntry("client_key", null);
    }

    /** Orqaga qaytarilganda V4 dagi kod shu ustunlarni bilmasdan yozadi, kalitsiz o'yinlar bir-biriga xalaqit bermaydi. */
    @Test
    void versionFourCanStillWrite() {
        flyway("5").migrate();

        for (int i = 0; i < 2; i++) {
            old.update("""
                    insert into eski_versiya.quiz (id, teacher_id, title, description, created_at, updated_at)
                    select gen_random_uuid(), id, 'Yangi', '', now(), now() from eski_versiya.teacher""");
        }
        assertThat(old.update("""
                insert into eski_versiya.game (id, teacher_id, quiz_id, quiz_title, pin, status, current_index, task_count, locked,
                    created_at, last_activity_at, seq)
                select gen_random_uuid(), teacher_id, quiz_id, quiz_title, '555555', 'LOBBY', -1, 0, false, now(), now(), 0
                from eski_versiya.game""")).isEqualTo(1);
    }
}
