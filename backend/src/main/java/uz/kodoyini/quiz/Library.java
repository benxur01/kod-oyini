package uz.kodoyini.quiz;

import java.io.IOException;
import java.io.InputStream;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;
import uz.kodoyini.quiz.QuizDtos.CatalogItem;
import uz.kodoyini.quiz.QuizDtos.LibraryItem;

/** Tayyor 50 topshiriq. Fayl tools/build_library.py bilan yasaladi. */
@Component
class Library {

    record Entry(String id, int lesson, String lessonTitle, String title, String statement, String starterCode,
            String sampleCheck, String sampleOutput, List<HiddenTest> hiddenTests, String solution,
            int timeLimitSeconds) {

        TaskContent toContent() {
            return TaskContent.code(title, statement, starterCode, sampleCheck, sampleOutput, hiddenTests, solution,
                    PointsMode.STANDARD, timeLimitSeconds);
        }

        LibraryItem toItem() {
            return new LibraryItem(id, lesson, lessonTitle, title, statement, starterCode, sampleCheck, sampleOutput,
                    timeLimitSeconds);
        }
    }

    private final Map<String, Entry> entries = new LinkedHashMap<>();

    Library(JsonMapper json) throws IOException {
        try (InputStream in = new ClassPathResource("library/tasks-50.json").getInputStream()) {
            json.readValue(in, new TypeReference<List<Entry>>() {
            }).forEach(e -> entries.put(e.id(), e));
        }
    }

    List<LibraryItem> list(Integer lesson) {
        return entries.values().stream()
                .filter(e -> lesson == null || e.lesson() == lesson)
                .map(Entry::toItem)
                .toList();
    }

    List<CatalogItem> catalog() {
        return entries.values().stream()
                .map(e -> new CatalogItem(e.id(), e.lesson(), e.lessonTitle(), e.title()))
                .toList();
    }

    Optional<TaskContent> find(String id) {
        return Optional.ofNullable(entries.get(id)).map(Entry::toContent);
    }
}
