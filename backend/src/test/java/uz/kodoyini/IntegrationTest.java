package uz.kodoyini;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.messaging.simp.user.SimpUserRegistry;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.postgresql.PostgreSQLContainer;
import tools.jackson.databind.JsonNode;
import uz.kodoyini.TestApi.Reply;

/** Haqiqiy PostgreSQL va Redis bilan ishlaydigan testlar asosi. Docker kerak. */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
@Import(IntegrationTest.TestClock.class)
public abstract class IntegrationTest {

    protected static final String SOLUTION = "class A:\n    x = 1";
    protected static final String PARTIAL = "class A: # qisman";
    protected static final String WRONG = "class B: pass";

    private static final String REDIS_PASSWORD = "test";
    // Hamma IT sinflari uchun bitta: oxirida Testcontainers (Ryuk) o'zi o'chiradi.
    private static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:18-alpine");
    private static final GenericContainer<?> REDIS = new GenericContainer<>("redis:8-alpine")
            .withCommand("redis-server", "--requirepass", REDIS_PASSWORD)
            .withExposedPorts(6379);

    static {
        POSTGRES.start();
        REDIS.start();
    }

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
        registry.add("spring.data.redis.host", REDIS::getHost);
        registry.add("spring.data.redis.port", () -> REDIS.getMappedPort(6379));
        registry.add("spring.data.redis.password", () -> REDIS_PASSWORD);
        registry.add("spring.mail.host", () -> "smtp.test");
    }

    @TestConfiguration
    static class TestClock {

        /** Haqiqiy vaqt bilan yuradi, lekin oldinga surish mumkin: 2 daqiqalik savolni kutmaymiz. */
        @Bean
        @Primary
        MutableClock mutableClock() {
            return new MutableClock(Clock.tickMillis(ZoneOffset.UTC));
        }
    }

    public record Teacher(String token, String email) {
    }

    public record Student(String gameId, String playerId, String nickname, String token) {
    }

    @LocalServerPort
    private int port;
    @MockitoBean
    protected JavaMailSender mailSender;
    @Autowired
    protected MutableClock clock;
    @Autowired
    protected StringRedisTemplate redis;
    @Autowired
    protected JdbcTemplate jdbc;
    @Autowired
    private SimpUserRegistry stompUsers;

    protected TestApi api;
    private final List<TestStomp> connections = new ArrayList<>();

    @BeforeEach
    void setUpApi() {
        api = new TestApi("http://localhost:" + port);
        // Hamma test bitta IP dan keladi, oldingi testning urinishlari xalaqit bermasin.
        Set<String> limits = redis.keys("rl:*");
        if (!limits.isEmpty()) {
            redis.delete(limits);
        }
    }

    @AfterEach
    void closeConnections() {
        connections.forEach(TestStomp::close);
    }

    protected Teacher teacher() {
        String email = "t" + UUID.randomUUID() + "@maktab.example";
        JsonNode body = api.post("/api/auth/register", null,
                Map.of("email", email, "password", "juda-maxfiy-parol", "name", "Dilnoza")).expect(201);
        return new Teacher(body.get("accessToken").asString(), email);
    }

    /** Har savolda 1 namuna + 3 yashirin test. */
    protected String quiz(Teacher teacher, int taskCount) {
        String id = api.post("/api/quizzes", teacher, Map.of("title", "Klass metodlari")).expect(201)
                .get("id").asString();
        for (int i = 0; i < taskCount; i++) {
            api.post("/api/quizzes/" + id + "/tasks", teacher, taskInput("Savol " + i)).expect(201);
        }
        return id;
    }

    protected static Map<String, Object> taskInput(String title) {
        Map<String, String> hidden = Map.of("check", "print(MAXFIY)", "output", "1");
        return new java.util.HashMap<>(Map.of("title", title, "statement", "shart", "starterCode", "class A:\n    pass",
                "sampleCheck", "print(A.x)", "sampleOutput", "1", "hiddenTests", List.of(hidden, hidden, hidden),
                "solution", SOLUTION, "timeLimitSeconds", 120));
    }

    /** 4 ta javobli test savoli, to'g'risi {@code correct}. Javoblarda MAXFIY yo'q: ular o'quvchiga ko'rinadi. */
    protected static Map<String, Object> choiceInput(String question, int correct) {
        List<Map<String, Object>> answers = List.of("list", "tuple", "dict", "set").stream()
                .map(text -> Map.<String, Object>of("text", text, "correct", List.of("list", "tuple", "dict", "set").indexOf(text) == correct))
                .toList();
        return new java.util.HashMap<>(Map.of("type", "QUIZ", "points", "STANDARD", "statement", question,
                "codeBlock", "x = [1]\nprint(type(x))", "answers", answers, "timeLimitSeconds", 20));
    }

    protected static Map<String, Object> trueFalseInput(String question, boolean correct) {
        return new java.util.HashMap<>(Map.of("type", "TRUE_FALSE", "statement", question, "answers",
                List.of(Map.of("text", "To'g'ri", "correct", correct), Map.of("text", "Noto'g'ri", "correct", !correct)),
                "timeLimitSeconds", 20));
    }

    /** Berilgan savollardan o'yin (quiz). */
    @SafeVarargs
    protected final String quizOf(Teacher teacher, Map<String, Object>... tasks) {
        String id = api.post("/api/quizzes", teacher, Map.of("title", "Klass metodlari")).expect(201).get("id").asString();
        for (Map<String, Object> task : tasks) {
            api.post("/api/quizzes/" + id + "/tasks", teacher, task).expect(201);
        }
        return id;
    }

    protected Reply choose(Student student, String gameTaskId, int answer) {
        return api.post("/api/games/" + student.gameId() + "/submissions", student,
                Map.of("gameTaskId", gameTaskId, "answer", answer));
    }

    protected JsonNode game(Teacher teacher, String quizId) {
        return api.post("/api/games", teacher, Map.of("quizId", quizId)).expect(201);
    }

    protected Reply tryJoin(String pin, String nickname) {
        return api.post("/api/games/join", null, Map.of("pin", pin, "nickname", nickname));
    }

    protected Student join(String pin, String nickname) {
        JsonNode body = tryJoin(pin, nickname).expect(201);
        return new Student(body.get("gameId").asString(), body.get("playerId").asString(),
                body.get("nickname").asString(), body.get("token").asString());
    }

    protected JsonNode state(String gameId, Object who) {
        return api.get("/api/games/" + gameId + "/state", who).expect(200);
    }

    protected Reply command(Teacher teacher, String gameId, String action, String expectedStatus, int expectedIndex) {
        return api.post("/api/games/" + gameId + "/" + action, teacher,
                Map.of("expectedStatus", expectedStatus, "expectedIndex", expectedIndex));
    }

    protected Reply submit(Student student, String gameTaskId, String code) {
        return api.post("/api/games/" + student.gameId() + "/submissions", student,
                Map.of("gameTaskId", gameTaskId, "code", code));
    }

    protected Reply skip(Student student, String gameTaskId) {
        return api.post("/api/games/" + student.gameId() + "/submissions", student,
                Map.of("gameTaskId", gameTaskId, "skip", true));
    }

    /** O'yinni boshlab, birinchi savol ochilishini kutadi. @return joriy savol id si */
    protected String startFirstQuestion(Teacher teacher, String gameId) {
        command(teacher, gameId, "start", "LOBBY", -1).expect(204);
        return openQuestion(teacher, gameId);
    }

    /** Test savolida 3-2-1 dan keyin yana 5 soniya faqat matn turadi. */
    protected String openQuestion(Teacher teacher, String gameId) {
        clock.advance(Duration.between(clock.instant(), Instant.parse(state(gameId, teacher).get("startsAt").asString())));
        awaitStatus(teacher, gameId, "QUESTION");
        return state(gameId, teacher).get("task").get("id").asString();
    }

    protected void awaitStatus(Teacher teacher, String gameId, String status) {
        await().atMost(Duration.ofSeconds(10)).untilAsserted(
                () -> assertThat(state(gameId, teacher).get("status").asString()).isEqualTo(status));
    }

    protected TestStomp stomp(Object who) {
        TestStomp stomp = new TestStomp("ws://localhost:" + port + "/ws", TestApi.authHeader(who), stompUsers);
        connections.add(stomp);
        return stomp;
    }
}
