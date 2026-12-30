package uz.kodoyini.quiz;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;
import uz.kodoyini.quiz.QuizDtos.LibraryItem;

class LibraryTest {

    private final JsonMapper json = JsonMapper.builder().build();
    private final Library library = load();

    private Library load() {
        try {
            return new Library(json);
        } catch (java.io.IOException e) {
            throw new IllegalStateException(e);
        }
    }

    @Test
    void hasFiftyTasksInElevenLessons() {
        assertThat(library.list(null)).hasSize(50);
        assertThat(library.list(null).stream().map(LibraryItem::lesson).distinct())
                .containsExactlyElementsOf(IntStream.rangeClosed(49, 59).boxed().toList());
        assertThat(library.list(null)).allMatch(t -> t.timeLimitSeconds() == 120 && !t.lessonTitle().isBlank());
    }

    @Test
    void idsRestartInEachLesson() {
        assertThat(library.list(51)).extracting(LibraryItem::id).containsExactly("51-1", "51-2", "51-3", "51-4", "51-5");
        assertThat(library.list(51)).extracting(LibraryItem::lessonTitle).containsOnly("Klass metodlari");
        assertThat(library.list(99)).isEmpty();
    }

    @Test
    void listHasNoSolutionButImportHas() {
        assertThat(json.writeValueAsString(library.list(null))).doesNotContain("\"solution\"", "\"hiddenTests\"");

        TaskContent bank = library.find("51-3").orElseThrow();
        assertThat(bank.title()).isEqualTo("Bank hisobi");
        assertThat(bank.solution()).contains("def withdraw");
        assertThat(bank.hiddenTests()).extracting(HiddenTest::output).contains("True 0", "False 40");
        assertThat(library.find("49-6")).isEmpty();
    }

    @Test
    void everyTaskHasHiddenTestsThatDifferFromSample() {
        assertThat(library.list(null)).allSatisfy(t -> {
            TaskContent task = library.find(t.id()).orElseThrow();
            assertThat(task.hiddenTests()).hasSizeBetween(2, 4).allSatisfy(h -> {
                assertThat(h.check()).isNotBlank();
                assertThat(h.output()).isNotBlank().isNotEqualTo(task.sampleOutput());
            });
        });
    }

    @Test
    void everyTaskFitsApiLimits() {
        assertThat(library.list(null)).allSatisfy(t -> {
            assertThat(t.title().length()).isBetween(1, 80);
            assertThat(t.statement().length()).isBetween(1, 2000);
            assertThat(t.sampleOutput()).isNotBlank();
        });
    }

    @Test
    void searchTextIsEscapedForLike() {
        assertThat(QuizService.likePattern(null)).isEqualTo("%%");
        assertThat(QuizService.likePattern(" 100%_A! ")).isEqualTo("%100!%!_a!!%");
    }
}
