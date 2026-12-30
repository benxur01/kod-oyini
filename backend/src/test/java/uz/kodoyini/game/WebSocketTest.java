package uz.kodoyini.game;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.MACSigner;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.messaging.simp.user.SimpUserRegistry;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import tools.jackson.databind.JsonNode;
import uz.kodoyini.TestStomp;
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
    @Value("${app.jwt-secret}")
    private String secret;
    @Autowired
    private SimpUserRegistry users;
    @Autowired
    private GameEventPublisher publisher;
    @Autowired
    private PlayerSessions sessions;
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

    private TestStomp teacher() throws Exception {
        SignedJWT jwt = new SignedJWT(new JWSHeader(JWSAlgorithm.HS256), new JWTClaimsSet.Builder()
                .issuer("kod-oyini").subject(game.getTeacherId().toString())
                .expirationTime(Date.from(Instant.now().plusSeconds(600))).build());
        jwt.sign(new MACSigner(secret.getBytes()));
        return connect(Map.of("Authorization", "Bearer " + jwt.serialize()));
    }

    @Test
    void eventsReachOnlyTheirAudience() throws Exception {
        TestStomp host = teacher().subscribe(topic, topic + "/host");
        TestStomp aliStomp = student(ali).subscribe(topic, "/user/queue/result");
        TestStomp valiStomp = student(vali).subscribe(topic, "/user/queue/result");
        Instant now = Fixtures.T0;
        Reveal reveal = new Reveal(0, 1, 0, 0, 0, 1, 0);

        publisher.toGame(game, now, reveal);
        publisher.toHost(game, now, HostReveal.of(reveal, Fixtures.SECRET_SOLUTION));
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
        sessions.onKicked(new GameSignals.PlayerKicked(ali.getId()));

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
}
