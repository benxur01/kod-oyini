package uz.kodoyini.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.after;
import static org.mockito.Mockito.timeout;
import static org.mockito.Mockito.verify;

import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.mail.SimpleMailMessage;
import uz.kodoyini.IntegrationTest;
import uz.kodoyini.TestApi.Reply;
import uz.kodoyini.TestStomp;

class AuthIT extends IntegrationTest {

    private static final String PASSWORD = "juda-maxfiy-parol";
    private static final String ORIGIN = "http://localhost:5173";

    private final String email = "a" + UUID.randomUUID() + "@maktab.example";

    private Reply register(String email) {
        return api.post("/api/auth/register", null, Map.of("email", email, "password", PASSWORD, "name", "Dilnoza"));
    }

    private Reply login(String email, String password) {
        return api.post("/api/auth/login", null, Map.of("email", email, "password", password));
    }

    private Reply withCookie(String action, String cookie) {
        return api.send("POST", "/api/auth/" + action, null, Map.of("Cookie", cookie, "Origin", ORIGIN));
    }

    @Test
    void registerLoginMe() {
        Reply registered = register(email.toUpperCase());
        assertThat(registered.expect(201).get("teacher").get("email").asString()).isEqualTo(email);
        assertThat(registered.headers().firstValue("Set-Cookie").orElseThrow())
                .contains("HttpOnly", "Secure", "SameSite=Strict", "Path=/api/auth", "Max-Age=2592000");

        String token = login(email, PASSWORD).expect(200).get("accessToken").asString();

        assertThat(api.get("/api/auth/me", new Teacher(token, email)).expect(200).get("name").asString())
                .isEqualTo("Dilnoza");
        assertThat(jdbc.queryForObject("select password_hash from teacher where email = ?", String.class, email))
                .startsWith("$2");
    }

    @Test
    void emailIsUniqueIgnoringCase() {
        register(email).expect(201);
        register(email.toUpperCase()).expectError(409, "EMAIL_TAKEN");
    }

    @Test
    void wrongPasswordAndUnknownEmailLookTheSame() {
        register(email).expect(201);

        Reply wrong = login(email, "boshqa-parol-123");
        Reply unknown = login("yoq" + email, PASSWORD);

        wrong.expectError(401, "BAD_CREDENTIALS");
        assertThat(unknown.status()).isEqualTo(401);
        assertThat(unknown.body()).isEqualTo(wrong.body());
    }

    @Test
    void refreshRotatesAndLateReuseRevokesTheWholeFamily() {
        String first = register(email).refreshCookie();
        Reply rotated = withCookie("refresh", first);
        rotated.expect(200);
        String second = rotated.refreshCookie();
        assertThat(second).isNotEqualTo(first);
        String otherLogin = login(email, PASSWORD).refreshCookie();
        clock.advance(Duration.ofSeconds(11));

        withCookie("refresh", first).expectError(401, "UNAUTHENTICATED");

        withCookie("refresh", second).expectError(401, "UNAUTHENTICATED");
        // Boshqa qurilmadagi kirishga tegmaydi.
        withCookie("refresh", otherLogin).expect(200);
    }

    /** Sahifa yangi cookie yetib kelmasdan yangilangan: eski token bir necha soniya hali yaraydi. */
    @Test
    void justRotatedTokenStillWorksWithoutRevokingTheFamily() {
        String first = register(email).refreshCookie();
        String second = withCookie("refresh", first).refreshCookie();
        clock.advance(Duration.ofSeconds(5));

        Reply again = withCookie("refresh", first);

        again.expect(200);
        String third = again.refreshCookie();
        assertThat(third).isNotIn(first, second);
        withCookie("refresh", second).expect(200);
        withCookie("refresh", third).expect(200);
        // Imkon birinchi almashishdan sanaladi, qayta so'rash uni cho'zmaydi.
        clock.advance(Duration.ofSeconds(6));
        withCookie("refresh", first).expectError(401, "UNAUTHENTICATED");
        assertThat(aliveTokens()).isZero();
    }

    @Test
    void graceDoesNotReviveARevokedFamily() {
        String first = register(email).refreshCookie();
        String second = withCookie("refresh", first).refreshCookie();
        withCookie("logout", second).expect(204);

        withCookie("refresh", first).expectError(401, "UNAUTHENTICATED");

        assertThat(aliveTokens()).isZero();
    }

    @Test
    void parallelRefreshKeepsEveryoneSignedIn() throws Exception {
        String cookie = register(email).refreshCookie();
        Callable<Reply> refresh = () -> withCookie("refresh", cookie);
        List<Reply> replies;
        try (ExecutorService pool = Executors.newFixedThreadPool(8)) {
            replies = pool.invokeAll(java.util.Collections.nCopies(8, refresh)).stream()
                    .map(f -> f.resultNow()).toList();
        }

        assertThat(replies).allMatch(r -> r.status() == 200);
        assertThat(replies.stream().map(Reply::refreshCookie).distinct()).hasSize(8);
        assertThat(aliveTokens()).isEqualTo(9);
        // Zanjir bitta: imkon tugagach eski token kelsa, tarqatilganlarning hammasi bekor bo'ladi.
        clock.advance(Duration.ofSeconds(11));
        withCookie("refresh", cookie).expectError(401, "UNAUTHENTICATED");
        assertThat(aliveTokens()).isZero();
        withCookie("refresh", replies.getFirst().refreshCookie()).expectError(401, "UNAUTHENTICATED");
    }

    private int aliveTokens() {
        return jdbc.queryForObject("""
                select count(*) from refresh_token r join teacher t on t.id = r.teacher_id
                where t.email = ? and r.revoked_at is null""", Integer.class, email);
    }

    @Test
    void refreshExpiresAfterThirtyDays() {
        String cookie = register(email).refreshCookie();
        clock.advance(Duration.ofDays(30));

        withCookie("refresh", cookie).expectError(401, "UNAUTHENTICATED");
    }

    @Test
    void logoutRevokesTheToken() {
        String cookie = register(email).refreshCookie();

        withCookie("logout", cookie).expect(204);

        withCookie("refresh", cookie).expectError(401, "UNAUTHENTICATED");
    }

    @Test
    void foreignOriginCannotUseTheCookie() {
        String cookie = register(email).refreshCookie();

        assertThat(api.send("POST", "/api/auth/refresh", null,
                Map.of("Cookie", cookie, "Origin", "https://yomon.example")).status()).isEqualTo(403);
        api.send("POST", "/api/auth/refresh", null, Map.of("Cookie", cookie)).expectError(403, "ORIGIN_NOT_ALLOWED");
        withCookie("refresh", cookie).expect(200);
    }

    @Test
    void passwordResetIsOneTimeAndLogsOutEverywhere() {
        String cookie = register(email).refreshCookie();
        String token = requestResetToken();

        reset(token, "yangi-parol-123").expect(204);

        reset(token, "boshqa-parol-123").expectError(400, "RESET_TOKEN_INVALID");
        withCookie("refresh", cookie).expectError(401, "UNAUTHENTICATED");
        login(email, PASSWORD).expectError(401, "BAD_CREDENTIALS");
        login(email, "yangi-parol-123").expect(200);
    }

    @Test
    void resetLinkExpiresAfterThirtyMinutes() {
        register(email).expect(201);
        String token = requestResetToken();
        clock.advance(Duration.ofMinutes(30));

        reset(token, "yangi-parol-123").expectError(400, "RESET_TOKEN_INVALID");
    }

    @Test
    void forgotDoesNotRevealUnknownEmail() {
        api.post("/api/auth/password/forgot", null, Map.of("email", "yoq" + email)).expect(202);

        verify(mailSender, after(500).never()).send(any(SimpleMailMessage.class));
    }

    @Test
    void tenFailedLoginsLockTheEmail() {
        register(email).expect(201);
        for (int i = 0; i < 10; i++) {
            login(email, "xato-parol-123").expectError(401, "BAD_CREDENTIALS");
        }

        Reply limited = login(email, PASSWORD);

        limited.expectError(429, "RATE_LIMITED");
        assertThat(Integer.parseInt(limited.headers().firstValue("Retry-After").orElseThrow())).isBetween(1, 900);
    }

    /** Ochiq turgan WebSocket ham, eski access token bilan qayta ulanish ham to'xtaydi. */
    @Test
    void passwordResetCutsOffOpenConnections() {
        String old = register(email).expect(201).get("accessToken").asString();
        Teacher teacher = new Teacher(old, email);
        String gameId = game(teacher, quiz(teacher, 1)).get("id").asString();
        String topic = "/topic/game/" + gameId;
        TestStomp open = stomp(teacher).subscribe(topic, topic + "/host");

        reset(requestResetToken(), "yangi-parol-123").expect(204);

        open.awaitClosed();
        stomp(teacher).awaitError("UNAUTHENTICATED");
        String fresh = login(email, "yangi-parol-123").expect(200).get("accessToken").asString();
        stomp(new Teacher(fresh, email)).subscribe(topic, topic + "/host");
    }

    private Reply reset(String token, String password) {
        return api.post("/api/auth/password/reset", null, Map.of("token", token, "password", password));
    }

    private String requestResetToken() {
        api.post("/api/auth/password/forgot", null, Map.of("email", email)).expect(202);
        ArgumentCaptor<SimpleMailMessage> message = ArgumentCaptor.captor();
        verify(mailSender, timeout(5000)).send(message.capture());
        String text = message.getValue().getText();
        return text.substring(text.indexOf("#token=") + 7).lines().findFirst().orElseThrow();
    }
}
