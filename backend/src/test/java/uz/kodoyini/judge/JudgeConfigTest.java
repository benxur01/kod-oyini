package uz.kodoyini.judge;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.mock.env.MockEnvironment;
import uz.kodoyini.judge.TestOutcome.Reason;

@ExtendWith(OutputCaptureExtension.class)
class JudgeConfigTest {

    private static final UUID ID = UUID.randomUUID();

    private static Judge judge(String mode, String... profiles) {
        MockEnvironment environment = new MockEnvironment();
        environment.setActiveProfiles(profiles);
        return new JudgeConfig().judge(mode, environment, null, null, null);
    }

    @ParameterizedTest
    @ValueSource(strings = {"dev", "test"})
    void fakeIsActiveInDevAndTestWithWarning(String profile, CapturedOutput output) {
        assertThat(judge("fake", profile)).isInstanceOf(FakeJudge.class);
        assertThat(output).contains("WARN").contains("FakeJudge");
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "prod", "boshqa", "prod,dev", "test,prod", "dev,test,prod"})
    void fakeNeverStartsOutsideDevAndTest(String profiles) {
        assertThatThrownBy(() -> judge("fake", profiles.isEmpty() ? new String[0] : profiles.split(",")))
                .isInstanceOf(IllegalStateException.class).hasMessageContaining("app.judge=fake");
    }

    @Test
    void modeSelectsTheJudgeInAnyProfile() {
        assertThat(judge("redis", "prod")).isInstanceOf(RedisJudge.class);
        assertThat(judge("redis", "dev")).isInstanceOf(RedisJudge.class);
        assertThat(judge("none", "prod")).isInstanceOf(UnavailableJudge.class);
        assertThatThrownBy(() -> judge("", "prod")).hasMessageContaining("redis, fake yoki none");
        assertThatThrownBy(() -> judge("Redis", "prod")).hasMessageContaining("redis, fake yoki none");
    }

    @Test
    void fakeComparesTextOnly() {
        assertThat(fake("class A:\n    x = 1\n", 3)).isEqualTo(new JudgeResult.Graded(3, 3));
        assertThat(fake("class A:\r\n\tx  = 1", 3)).isEqualTo(new JudgeResult.Graded(3, 3));
        assertThat(fake("class A: # qisman", 4)).isEqualTo(new JudgeResult.Graded(2, 4));
        assertThat(fake("class B: pass", 3)).isEqualTo(new JudgeResult.Graded(0, 3));
    }

    @Test
    void emptySolutionNeverMatches() {
        JudgeRequest request = new JudgeRequest(ID, "", List.of(new JudgeTest("c", "o")), "");

        assertThat(new FakeJudge().judge(request).join()).isEqualTo(new JudgeResult.Graded(0, 1));
    }

    @Test
    void fakeCheckPassesUnlessMarked() {
        List<JudgeTest> tests = List.of(new JudgeTest("a", "1"), new JudgeTest("b", "2"));

        assertThat(new FakeJudge().check(new JudgeRequest(ID, "kod", tests, "kod")).join())
                .containsExactly(new TestOutcome(Reason.OK, "1"), new TestOutcome(Reason.OK, "2"));
        assertThat(new FakeJudge().check(new JudgeRequest(ID, "kod # qisman", tests, "kod # qisman")).join())
                .containsExactly(new TestOutcome(Reason.OK, "1"), new TestOutcome(Reason.DIFFERENT, "soxta natija"));
    }

    @Test
    void unavailableReportsUnavailable() {
        assertThat(new UnavailableJudge().isWorking()).isFalse();
        assertThat(new FakeJudge().isWorking()).isTrue();
        assertThat(new UnavailableJudge().check(new JudgeRequest(ID, "x", List.of(), "x")).join()).isEmpty();
        assertThat(new UnavailableJudge().judge(new JudgeRequest(ID, "x", List.of(), "x")).join())
                .isEqualTo(new JudgeResult.Unavailable());
    }

    private static JudgeResult fake(String code, int tests) {
        List<JudgeTest> list = java.util.Collections.nCopies(tests, new JudgeTest("c", "o"));
        return new FakeJudge().judge(new JudgeRequest(ID, code, list, "class A:\n    x = 1")).join();
    }
}
