package uz.kodoyini;

import static org.assertj.core.api.Assertions.assertThat;

import jakarta.persistence.EntityManagerFactory;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.hibernate.engine.spi.SessionFactoryImplementor;
import org.hibernate.persister.entity.EntityPersister;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.core.io.ClassPathResource;
import org.springframework.test.context.ActiveProfiles;

/** Migratsiya va entity'lar ustun nomlari mosligi. Turlarini haqiqiy bazada ddl-auto=validate (*IT) tekshiradi. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles({"test", "nodb"})
class SchemaTest {

    @Autowired
    private EntityManagerFactory factory;

    @Test
    void entityColumnsEqualMigrationColumns() throws IOException {
        String sql = migration("V1__init.sql");
        String later = migration("V3__task_closed_at.sql") + migration("V4__question_types.sql")
                + migration("V5__game_settings.sql");
        Set<String> tables = new HashSet<>();
        factory.unwrap(SessionFactoryImplementor.class).getMappingMetamodel().forEachEntityDescriptor(entity -> {
            String table = entity.getIdentifierTableName();
            tables.add(table);
            assertThat(columnsOf(entity)).as(table).isEqualTo(columnsIn(sql, later, table));
        });
        assertThat(tables).containsExactlyInAnyOrder("teacher", "refresh_token", "password_reset", "quiz", "task",
                "game", "game_task", "player", "submission");
    }

    private static String migration(String name) throws IOException {
        return new ClassPathResource("db/migration/" + name).getContentAsString(StandardCharsets.UTF_8);
    }

    private static Set<String> columnsOf(EntityPersister entity) {
        Set<String> columns = new HashSet<>();
        entity.forEachSelectable((index, selectable) -> columns.add(selectable.getSelectionExpression()));
        entity.getIdentifierMapping().forEachSelectable(
                (index, selectable) -> columns.add(selectable.getSelectionExpression()));
        return columns;
    }

    private static Set<String> columnsIn(String sql, String later, String table) {
        Matcher create = Pattern.compile("CREATE TABLE " + table + " \\((.*?)\\n\\);", Pattern.DOTALL).matcher(sql);
        assertThat(create.find()).as(table).isTrue();
        Set<String> columns = new HashSet<>();
        Matcher column = Pattern.compile("(?m)^ {4}([a-z_]+) ").matcher(create.group(1));
        while (column.find()) {
            columns.add(column.group(1));
        }
        Matcher added = Pattern.compile("ALTER TABLE " + table + " ADD COLUMN ([a-z_]+)").matcher(later);
        while (added.find()) {
            columns.add(added.group(1));
        }
        return columns;
    }
}
