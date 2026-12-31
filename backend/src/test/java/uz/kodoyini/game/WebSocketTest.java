package uz.kodoyini.game;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;
import static org.mockito.Mockito.when;

import java.net.URI;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.messaging.simp.user.SimpUserRegistry;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketHttpHeaders;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.client.standard.StandardWebSocketClient;
import org.springframework.web.socket.handler.TextWebSocketHandler;
import tools.jackson.databind.JsonNode;
import uz.kodoyini.TestStomp;
import uz.kodoyini.auth.PasswordResetService.PasswordChanged;
import uz.kodoyini.auth.TeacherAuth;
import uz.kodoyini.auth.TeacherAuth.Login;
import uz.kodoyini.common.Tokens;
import uz.kodoyini.game.GameEvent.HostReveal;
import uz.kodoyini.game.GameEvent.Kicked;
import uz.kodoyini.game.GameEvent.Reveal;

/** Haqiqiy Tomcat va STOMP, repository'lar soxta: kanal huquqlari Docker'siz ham tekshiriladi. */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@ActiveProfiles({"test", "nodb"})
class WebSocketTest {

    @LocalServerPort
    private int port;
    @Autowired
    private SimpUserRegistry users;
    @Autowired
    private GameEventPublisher publisher;
    @Autowired
    private Sockets sockets;
    @MockitoBean
    private TeacherAuth teacherAuth;
    @MockitoBean
    private GameRepository games;
    @MockitoBean
    private PlayerRepository players;

    private final Game game = Fixtures.game();
    private final Player ali = Fixtures.player(game.getId(), "Ali", 0, 0);
    private final Player vali = Fixtures.player(game.getId(), "Vali", 0, 0);
    private final String topic = "/topic/game/" + game.getId();
    private final List<TestStomp> open = new ArrayList<>();

    @BeforeEach
    void setUp() {
        Login login = new Login(game.getTeacherId(), "belgi");
        when(teacherAuth.authenticate("Bearer yaxshi")).thenReturn(Optional.of(login));
        when(teacherAuth.isCurrent(login)).thenReturn(true);
        when(games.existsByIdAndTeacherId(game.getId(), game.getTeacherId())).thenReturn(true);
        for (Player player : List.of(ali, vali)) {
            when(players.findActiveByTokenHash(Tokens.hash(player.getNickname()))).thenReturn(Optional.of(player));
            when(players.findActive(game.getId(), player.getId())).thenReturn(Optional.of(player));
        }
    }

    @AfterEach
    void close() {
        open.forEach(TestStomp::close);
    }

    private TestStomp connect(Map<String, String> headers) {
        TestStomp stomp = new TestStomp("ws://localhost:" + port + "/ws", headers, users);
        open.add(stomp);
        return stomp;
    }

    private TestStomp student(Player player) {
        return connect(Map.of("X-Player-Token", player.getNickname()));
    }

    private TestStomp teacher() {
        return connect(Map.of("Authorization", "Bearer yaxshi"));
    }

    @Test
    void eventsReachOnlyTheirAudience() {
        TestStomp host = teacher().subscribe(topic, topic + "/host");
        TestStomp aliStomp = student(ali).subscribe(topic, "/user/queue/result");
        TestStomp valiStomp = student(vali).subscribe(topic, "/user/queue/result");
        Instant now = Fixtures.T0;
        Reveal reveal = new Reveal(0, 1, 0, 0, 0, 1, 0);

        publisher.toGame(game, now, reveal);
        publisher.toHost(game, now, new HostReveal(0, 1, 0, 0, 0, 1, 0, Fixtures.SECRET_SOLUTION, null));
        publisher.toPlayer(game, now, ali.getId(), new GameEvent.PlayerPodium(1, 900, 2, null));
        publisher.toGame(game, now, new GameEvent.Grading(1));

        host.awaitEvent("GRADING", 1);
        aliStomp.awaitEvent("GRADING", 1);
        valiStomp.awaitEvent("GRADING", 1);
        assertThat(types(host)).containsExactly("REVEAL", "REVEAL", "GRADING");
        assertThat(types(aliStomp)).containsExactly("REVEAL", "PODIUM", "GRADING");
        assertThat(types(valiStomp)).containsExactly("REVEAL", "GRADING");
        assertThat(host.received().get(1).get("data").get("solution").asString()).isEqualTo(Fixtures.SECRET_SOLUTION);
        assertThat(aliStomp.received().toString()).doesNotContain(Fixtures.SECRET_SOLUTION);

        JsonNode envelope = valiStomp.received().getFirst();
        assertThat(envelope.toString()).isEqualTo(("{'type':'REVEAL','gameId':'" + game.getId()
                + "','seq':1,'serverTime':'2026-12-29T18:00:00Z','data':{'index':0,'correct':1,'partial':0,'wrong':0,"
                + "'skipped':0,'missing':1,'ungraded':0}}").replace('\'', '"'));
    }

    private static List<String> types(TestStomp stomp) {
        return stomp.received().stream().map(m -> m.get("type").asString()).toList();
    }

    @Test
    void connectionWithoutValidTokenIsRefused() {
        TestStomp anonymous = connect(Map.of());
        anonymous.awaitError("UNAUTHENTICATED");
        anonymous.awaitClosed();
        connect(Map.of("X-Player-Token", "yoq")).awaitError("UNAUTHENTICATED");
        connect(Map.of("Authorization", "Bearer yoq")).awaitError("UNAUTHENTICATED");
    }

    @ParameterizedTest
    @ValueSource(strings = {"/host", "/../x", "/**"})
    void deniedSubscriptionClosesTheConnection(String suffix) {
        TestStomp stomp = student(ali);
        stomp.trySubscribe(topic + suffix);
        stomp.awaitError("NOT_FOUND");
        stomp.awaitClosed();
    }

    @Test
    void clientMessagesAreRejected() {
        TestStomp listener = student(vali).subscribe(topic);
        TestStomp sender = student(ali);

        sender.sendTo(topic, "{\"type\":\"FINISHED\"}");

        sender.awaitError("UNSUPPORTED");
        sender.awaitClosed();
        assertThat(listener.received()).isEmpty();
    }

    @Test
    void kickedPlayerGetsTheEventAndIsDisconnected() {
        TestStomp aliStomp = student(ali).subscribe("/user/queue/result");
        TestStomp valiStomp = student(vali).subscribe(topic);

        publisher.toPlayer(game, Fixtures.T0, ali.getId(), new Kicked());
        sockets.onKicked(new GameSignals.PlayerKicked(ali.getId()));

        assertThat(aliStomp.awaitEvent("KICKED", 1)).isEmpty();
        aliStomp.awaitClosed();
        publisher.toGame(game, Fixtures.T0, new GameEvent.Grading(0));
        valiStomp.awaitEvent("GRADING", 1);
    }

    @Test
    void foreignOriginCannotOpenTheSocket() {
        TestStomp foreign = new TestStomp("ws://localhost:" + port + "/ws",
                Map.of("X-Player-Token", "Ali"), users, "https://yomon.example");

        foreign.awaitClosed();
    }

    /** KICKED dan keyin ulanish yarim soniya ochiq turadi, lekin o'yin hodisalari unga ketmaydi. */
    @Test
    void kickedPlayerGetsNoMoreGameEvents() {
        TestStomp aliStomp = student(ali).subscribe(topic, "/user/queue/result");
        TestStomp valiStomp = student(vali).subscribe(topic);

        sockets.onKicked(new GameSignals.PlayerKicked(ali.getId()));
        publisher.toGame(game, Fixtures.T0, new GameEvent.Lobby(1, false));
        publisher.toPlayer(game, Fixtures.T0, ali.getId(), new Kicked());
        publisher.toGame(game, Fixtures.T0, new GameEvent.Grading(0));

        valiStomp.awaitEvent("GRADING", 1);
        aliStomp.awaitEvent("KICKED", 1);
        aliStomp.awaitClosed();
        assertThat(types(aliStomp)).containsExactly("KICKED");
    }

    @Test
    void newConnectionReplacesTheOldestOne() {
        TestStomp stranger = student(vali).subscribe(topic);
        TestStomp oldest = student(ali).subscribe(topic);
        List<TestStomp> rest = new ArrayList<>();
        for (int i = 1; i < Sockets.PER_PLAYER; i++) {
            rest.add(student(ali).subscribe(topic));
        }
        publisher.toGame(game, Fixtures.T0, new GameEvent.Grading(0));
        oldest.awaitEvent("GRADING", 1);

        TestStomp newest = student(ali);
        oldest.awaitClosed();
        // Eskisining obunasi ketgandan keyin: subscribe serverdagi obunalar sonini kutadi.
        await().until(() -> users.findSubscriptions(s -> true).size() == Sockets.PER_PLAYER);
        newest.subscribe(topic);

        publisher.toGame(game, Fixtures.T0, new GameEvent.Grading(1));
        newest.awaitEvent("GRADING", 1);
        rest.forEach(stomp -> stomp.awaitEvent("GRADING", 2));
        stranger.awaitEvent("GRADING", 2);
        assertThat(oldest.events("GRADING")).hasSize(1);
    }

    @Test
    void teacherHasAHigherButFiniteNumberOfConnections() {
        TestStomp oldest = teacher().subscribe(topic);
        for (int i = 1; i < Sockets.PER_TEACHER; i++) {
            teacher().subscribe(topic);
        }
        publisher.toGame(game, Fixtures.T0, new GameEvent.Grading(0));
        oldest.awaitEvent("GRADING", 1);

        teacher();

        oldest.awaitClosed();
    }

    @Test
    void passwordResetClosesTheTeachersConnections() {
        TestStomp host = teacher().subscribe(topic, topic + "/host");
        TestStomp aliStomp = student(ali).subscribe(topic);

        sockets.onPasswordChanged(new PasswordChanged(game.getTeacherId()));
        publisher.toGame(game, Fixtures.T0, new GameEvent.Grading(0));

        host.awaitClosed();
        aliStomp.awaitEvent("GRADING", 1);
        assertThat(host.received()).isEmpty();
    }

    @Test
    void deletedGameClosesItsConnections() {
        TestStomp aliStomp = student(ali).subscribe(topic);

        sockets.onGameDeleted(new GameSignals.GameDeleted(game.getId()));

        aliStomp.awaitClosed();
    }

    /** Ikkinchisi chala CONNECT yuboradi: "birinchi xabar keldi" degan belgi uni ochiq saqlab qolmasin. */
    @ParameterizedTest
    @ValueSource(strings = {"", "CONNECT\naccept-version:1.2\n"})
    void connectionThatNeverLogsInIsClosedAfterTenSeconds(String beginning) throws Exception {
        CompletableFuture<Void> closed = new CompletableFuture<>();
        WebSocketHttpHeaders headers = new WebSocketHttpHeaders();
        headers.setOrigin("http://localhost:5173");
        headers.setSecWebSocketProtocol("v12.stomp");
        long started = System.nanoTime();
        WebSocketSession socket = new StandardWebSocketClient().execute(new TextWebSocketHandler() {
            @Override
            public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
                closed.complete(null);
            }
        }, headers, URI.create("ws://localhost:" + port + "/ws")).get(5, TimeUnit.SECONDS);
        if (!beginning.isEmpty()) {
            socket.sendMessage(new TextMessage(beginning));
        }
        TestStomp known = student(ali).subscribe(topic);

        assertThat(closed).succeedsWithin(Duration.ofSeconds(14));
        assertThat(Duration.ofNanos(System.nanoTime() - started)).isGreaterThan(Duration.ofSeconds(9));
        publisher.toGame(game, Fixtures.T0, new GameEvent.Grading(0));
        known.awaitEvent("GRADING", 1);
    }
}
