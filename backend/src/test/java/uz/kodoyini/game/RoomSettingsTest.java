package uz.kodoyini.game;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Duration;
import java.util.List;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;
import uz.kodoyini.common.ApiException;
import uz.kodoyini.common.ErrorCode;
import uz.kodoyini.game.GameEvent.AnswerStat;
import uz.kodoyini.game.GameEvent.HostReveal;
import uz.kodoyini.game.GameEvent.HostSettings;
import uz.kodoyini.game.GameEvent.PlayerResult;
import uz.kodoyini.quiz.Answer;
import uz.kodoyini.quiz.PointsMode;
import uz.kodoyini.quiz.TaskContent;
import uz.kodoyini.quiz.TaskType;
import uz.kodoyini.submission.Submission;
import uz.kodoyini.submission.SubmissionStatus;

/** Aralashtirish va avtomatik davom etish, bazasiz. */
class RoomSettingsTest {

    private static final GameSettings SHUFFLE_TASKS = new GameSettings(true, true, false, false, false);
    private static final GameSettings SHUFFLE_ANSWERS = new GameSettings(true, false, true, false, false);
    private static final GameSettings AUTOPLAY = GameSettings.DEFAULT.withAutoplay(true);

    private static List<TaskContent> contents() {
        return IntStream.range(0, 6).mapToObj(i -> Fixtures.quiz("Savol " + i, PointsMode.STANDARD, 20, 0)).toList();
    }

    private static List<TaskContent> played(EngineHarness h) {
        h.engine.start(h.game);
        return h.tasks.stream().map(GameTask::getContent).toList();
    }

    @Test
    void defaultSettingsKeepTheOriginalOrder() {
        assertThat(played(new EngineHarness(contents()))).isEqualTo(contents());
    }

    @Test
    void tasksAreShuffledWithoutLosingAny() {
        List<TaskContent> played = played(new EngineHarness(contents(), SHUFFLE_TASKS, 3));

        assertThat(played).containsExactlyInAnyOrderElementsOf(contents()).isNotEqualTo(contents());
    }

    /** To'g'ri javob har o'ringa teng tushadi: tartibdan uni bilib bo'lmaydi. */
    @Test
    void everyPlaceIsEquallyLikelyForTheCorrectAnswer() {
        List<TaskContent> many = IntStream.range(0, 1200)
                .mapToObj(i -> Fixtures.quiz("Savol " + i, PointsMode.STANDARD, 20, 0)).toList();
        int[] places = new int[4];
        for (TaskContent content : played(new EngineHarness(many, SHUFFLE_ANSWERS, 1))) {
            assertThat(content.answers()).containsExactlyInAnyOrderElementsOf(many.getFirst().answers());
            places[content.answers().indexOf(new Answer("Javob 0", true))]++;
        }
        // 1200 savol, har o'ringa 300 atrofida
        assertThat(places).satisfies(p -> assertThat(IntStream.of(p).boxed()).allMatch(n -> n > 240 && n < 360));
    }

    @Test
    void trueFalseAndCodeAreNeverShuffled() {
        List<TaskContent> source = List.of(TaskContent.trueFalse("Shundaymi?", "", false, PointsMode.STANDARD, 20),
                Fixtures.content("Kod"));
        for (int seed = 0; seed < 20; seed++) {
            assertThat(played(new EngineHarness(source, SHUFFLE_ANSWERS, seed))).isEqualTo(source);
        }
    }

    /** O'quvchi ekranidagi raqam aralashtirilgan tartibniki: baho, sonlar va to'g'ri javob matni shunga mos. */
    @Test
    void answersAreGradedAndCountedInTheShuffledOrder() {
        for (int seed = 0; seed < 10; seed++) {
            EngineHarness h = new EngineHarness(List.of(Fixtures.quiz("Savol", PointsMode.STANDARD, 20, 0)),
                    SHUFFLE_ANSWERS, seed);
            Player ali = h.join("Ali");
            Player vali = h.join("Vali");
            h.engine.start(h.game);
            h.advance(8);
            List<String> shown = h.last(GameEvent.Question.class).task().answers();
            int right = shown.indexOf("Javob 0");
            int wrong = shown.indexOf("Javob 2");
            Submission first = h.choose(ali, right);
            h.choose(vali, wrong);

            assertThat(first.getStatus()).isEqualTo(SubmissionStatus.CORRECT);
            List<AnswerStat> stats = h.last(HostReveal.class).answers();
            assertThat(stats).extracting(AnswerStat::text).isEqualTo(shown);
            assertThat(stats.get(right)).isEqualTo(new AnswerStat("Javob 0", true, 1));
            assertThat(stats.get(wrong)).isEqualTo(new AnswerStat("Javob 2", false, 1));
            assertThat(h.last(PlayerResult.class).correctAnswers())
                    .containsExactly(new GameEvent.CorrectAnswer(right, "Javob 0"));
        }
    }

    // ---- avtomatik davom etish

    @Test
    void withoutAutoplayTheGameWaitsForTheTeacher() {
        EngineHarness h = new EngineHarness(1);
        h.join("Ali");
        h.engine.start(h.game);
        h.advance(3);
        h.answer(h.players.getFirst(), SubmissionStatus.SKIPPED);

        h.advance(3600);
        assertThat(h.game.getStatus()).isEqualTo(GameStatus.REVEAL);
        assertThat(h.game.getAutoplayAt()).isNull();
        assertThat(h.sent).noneMatch(o -> o.envelope().data() instanceof HostSettings);
    }

    /** Test, kod, oxirgi savol: hech kim tugma bosmaydi. Shohsupada to'xtaydi, o'yinni o'qituvchi yakunlaydi. */
    @Test
    void autoplayRunsTheWholeGameToThePodium() {
        EngineHarness h = new EngineHarness(List.of(Fixtures.quiz("Savol", PointsMode.STANDARD, 20, 0),
                Fixtures.content("Kod")), AUTOPLAY, 1);
        Player ali = h.join("Ali");
        h.engine.start(h.game);
        h.advance(8);
        h.choose(ali, 0);
        assertThat(h.game.getStatus()).isEqualTo(GameStatus.REVEAL);
        assertThat(h.last(HostSettings.class)).isEqualTo(new HostSettings(AUTOPLAY, h.clock.instant().plusSeconds(8)));
        assertThat(h.deadline.at()).isEqualTo(h.clock.instant().plusSeconds(8));

        h.advance(7.9);
        assertThat(h.game.getStatus()).isEqualTo(GameStatus.REVEAL);
        h.advance(0.1);
        assertThat(h.game.getStatus()).isEqualTo(GameStatus.SCOREBOARD);
        h.advance(6.9);
        assertThat(h.game.getStatus()).isEqualTo(GameStatus.SCOREBOARD);
        h.advance(0.1);
        assertThat(h.game.getStatus()).isEqualTo(GameStatus.COUNTDOWN);
        assertThat(h.game.getCurrentIndex()).isEqualTo(1);
        assertThat(h.game.getAutoplayAt()).isNull();

        h.advance(3);
        h.answer(ali, SubmissionStatus.SKIPPED);
        // Kod savolida yechimni o'qishga ko'proq vaqt
        h.advance(19.9);
        assertThat(h.game.getStatus()).isEqualTo(GameStatus.REVEAL);
        h.advance(0.1);
        h.advance(7);
        assertThat(h.game.getStatus()).isEqualTo(GameStatus.PODIUM);
        h.advance(3600);
        assertThat(h.game.getStatus()).isEqualTo(GameStatus.PODIUM);
        assertThat(h.drainGameEvents()).containsExactly("COUNTDOWN", "QUESTION", "GRADING", "REVEAL", "SCOREBOARD",
                "COUNTDOWN", "QUESTION", "GRADING", "REVEAL", "SCOREBOARD", "PODIUM");
    }

    /** Oxirgi savolda javob hali tekshirilmoqda: o'yin uni kutadi. */
    @Test
    void autoplayNeverSkipsGrading() {
        EngineHarness h = new EngineHarness(List.of(Fixtures.content("Kod")), AUTOPLAY, 1);
        Player ali = h.join("Ali");
        h.engine.start(h.game);
        h.advance(3);
        Submission answer = h.answer(ali, SubmissionStatus.PENDING);

        h.advance(40);
        assertThat(h.game.getStatus()).isEqualTo(GameStatus.GRADING);
        h.graded(answer, SubmissionStatus.CORRECT, 2);
        assertThat(h.game.getStatus()).isEqualTo(GameStatus.REVEAL);
        assertThat(ali.getScore()).isEqualTo(1000);
        h.advance(19);
        assertThat(h.game.getStatus()).isEqualTo(GameStatus.REVEAL);
    }

    /** Tugma bosilgach eski muddat hech narsa qilmaydi, yangi bosqich o'z vaqtini to'liq oladi. */
    @Test
    void manualPressRestartsTheTimer() {
        EngineHarness h = new EngineHarness(contents(), AUTOPLAY, 1);
        Player ali = h.join("Ali");
        h.engine.start(h.game);
        h.advance(8);
        h.choose(ali, 0);
        h.advance(7);
        h.engine.next(h.game);

        h.advance(6);
        assertThat(h.game.getStatus()).isEqualTo(GameStatus.SCOREBOARD);
        h.advance(1);
        assertThat(h.game.getStatus()).isEqualTo(GameStatus.COUNTDOWN);
        assertThat(h.game.getCurrentIndex()).isEqualTo(1);
    }

    @Test
    void autoplayIsSwitchedDuringTheGame() {
        EngineHarness h = new EngineHarness(contents());
        Player ali = h.join("Ali");
        h.engine.start(h.game);
        h.advance(8);
        h.engine.changeSettings(h.game, AUTOPLAY);
        assertThat(h.last(HostSettings.class).nextAt()).isNull();
        h.engine.changeSettings(h.game, GameSettings.DEFAULT);
        h.choose(ali, 0);
        h.advance(60);

        h.engine.changeSettings(h.game, AUTOPLAY);
        assertThat(h.deadline.at()).isEqualTo(h.clock.instant().plusSeconds(8));
        h.advance(4);
        // Takror saqlash vaqtni boshidan sanatmaydi
        h.engine.changeSettings(h.game, AUTOPLAY);
        assertThat(h.game.getAutoplayAt()).isEqualTo(h.clock.instant().plusSeconds(4));
        h.engine.changeSettings(h.game, GameSettings.DEFAULT);
        assertThat(h.last(HostSettings.class)).isEqualTo(new HostSettings(GameSettings.DEFAULT, null));
        h.advance(3600);
        assertThat(h.game.getStatus()).isEqualTo(GameStatus.REVEAL);
    }

    /** Server natija ochiq paytda o'chib yondi: qayta ulanganlar uni ko'rib ulgursin, keyin o'yin o'zi davom etadi. */
    @Test
    void restartLeavesTimeToReconnect() {
        Game game = Fixtures.game();
        game.changeSettings(AUTOPLAY, Fixtures.T0);
        game.start(2, Fixtures.T0);
        game.openQuestion(20, Fixtures.T0);
        game.closeQuestion(Fixtures.T0);
        game.reveal(Fixtures.T0);
        game.planNext(Duration.ofSeconds(8), Fixtures.T0);

        game.resume(Fixtures.T0.plusSeconds(1));
        assertThat(game.getAutoplayAt()).isEqualTo(Fixtures.T0.plusSeconds(8));
        game.resume(Fixtures.T0.plusSeconds(60));
        assertThat(game.getAutoplayAt()).isEqualTo(Fixtures.T0.plusSeconds(65));
        assertThat(game.isDue(Fixtures.T0.plusSeconds(64))).isFalse();
        assertThat(game.isDue(Fixtures.T0.plusSeconds(65))).isTrue();
    }

    @Test
    void afterTheStartOnlyAutoplayCanChange() {
        EngineHarness h = new EngineHarness(contents());
        h.engine.changeSettings(h.game, SHUFFLE_TASKS);
        h.engine.start(h.game);

        for (GameSettings settings : List.of(GameSettings.DEFAULT, SHUFFLE_ANSWERS.withAutoplay(true),
                new GameSettings(false, true, false, false, false), new GameSettings(true, true, false, true, true))) {
            assertThatThrownBy(() -> h.engine.changeSettings(h.game, settings)).isInstanceOfSatisfying(
                    ApiException.class, e -> assertThat(e.code()).isEqualTo(ErrorCode.WRONG_PHASE));
        }
        h.engine.changeSettings(h.game, SHUFFLE_TASKS.withAutoplay(true));
        assertThat(h.game.getSettings()).isEqualTo(SHUFFLE_TASKS.withAutoplay(true));
        h.engine.end(h.game);
        h.engine.end(h.game);
        for (GameSettings settings : List.of(SHUFFLE_TASKS, SHUFFLE_TASKS.withAutoplay(true))) {
            assertThatThrownBy(() -> h.engine.changeSettings(h.game, settings)).isInstanceOfSatisfying(
                    ApiException.class, e -> assertThat(e.code()).isEqualTo(ErrorCode.GAME_OVER));
        }
        assertThat(h.tasks).extracting(t -> t.getContent().type()).containsOnly(TaskType.QUIZ);
    }
}
