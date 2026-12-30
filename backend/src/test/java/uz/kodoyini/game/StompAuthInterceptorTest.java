package uz.kodoyini.game;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.security.Principal;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.MessageBuilder;
import uz.kodoyini.auth.TeacherAuth;
import uz.kodoyini.auth.TeacherAuth.Login;
import uz.kodoyini.common.ApiException;
import uz.kodoyini.common.ErrorCode;
import uz.kodoyini.game.StompAuthInterceptor.TeacherPrincipal;

class StompAuthInterceptorTest {

    private final TeacherAuth teacherAuth = mock();
    private final PlayerAuth playerAuth = mock();
    private final GameRepository games = mock();
    private final PlayerRepository players = mock();
    private final Sockets sockets = mock();
    private final StompAuthInterceptor interceptor =
            new StompAuthInterceptor(teacherAuth, playerAuth, games, players, sockets);

    private final UUID gameId = UUID.randomUUID();
    private final TeacherPrincipal teacher = new TeacherPrincipal(new Login(UUID.randomUUID(), "belgi"));
    private final PlayerPrincipal player = new PlayerPrincipal(UUID.randomUUID(), gameId);

    @BeforeEach
    void setUp() {
        when(games.existsByIdAndTeacherId(gameId, teacher.login().teacherId())).thenReturn(true);
        when(players.findActive(gameId, player.playerId()))
                .thenReturn(Optional.of(Fixtures.player(gameId, "Ali", 0, 0)));
        when(teacherAuth.isCurrent(teacher.login())).thenReturn(true);
        when(sockets.opened(any(), any())).thenReturn(true);
    }

    private StompHeaderAccessor send(StompCommand command, Principal user, String destination,
            Map<String, String> headers) {
        StompHeaderAccessor accessor = StompHeaderAccessor.create(command);
        accessor.setSessionId("s1");
        accessor.setUser(user);
        if (destination != null) {
            accessor.setDestination(destination);
        }
        headers.forEach(accessor::addNativeHeader);
        accessor.setLeaveMutable(true);
        interceptor.preSend(MessageBuilder.createMessage(new byte[0], accessor.getMessageHeaders()), null);
        return accessor;
    }

    private boolean canSubscribe(Principal user, String destination) {
        try {
            send(StompCommand.SUBSCRIBE, user, destination, Map.of());
            return true;
        } catch (ApiException e) {
            return false;
        }
    }

    @Test
    void connectNeedsAValidToken() {
        when(teacherAuth.authenticate(any())).thenReturn(Optional.empty());
        when(playerAuth.authenticate(any())).thenReturn(Optional.empty());

        assertThatThrownBy(() -> send(StompCommand.CONNECT, null, null, Map.of())).isInstanceOf(ApiException.class);
        assertThatThrownBy(() -> send(StompCommand.CONNECT, null, null, Map.of("Authorization", "Bearer yomon")))
                .isInstanceOf(ApiException.class);
        assertThatThrownBy(() -> send(StompCommand.CONNECT, null, null, Map.of("Authorization", "Basic abc")))
                .isInstanceOf(ApiException.class);
        assertThatThrownBy(() -> send(StompCommand.STOMP, null, null, Map.of("X-Player-Token", "yomon")))
                .isInstanceOf(ApiException.class);
        verify(sockets, never()).opened(any(), any());
    }

    @Test
    void connectIdentifiesTeacherAndPlayer() {
        when(teacherAuth.authenticate("Bearer yaxshi")).thenReturn(Optional.of(teacher.login()));
        when(playerAuth.authenticate("token")).thenReturn(Optional.of(player));

        assertThat(send(StompCommand.CONNECT, null, null, Map.of("Authorization", "Bearer yaxshi")).getUser())
                .isEqualTo(teacher);
        assertThat(send(StompCommand.CONNECT, null, null, Map.of("X-Player-Token", "token")).getUser())
                .isEqualTo(player);
        verify(sockets).opened("s1", player);
        verify(sockets).opened("s1", teacher);
    }

    /** Aks holda chiqarilgan o'quvchi boshqa token bilan qayta tanilib, ulanishini saqlab qolardi. */
    @Test
    void identityOfAConnectionCannotBeReplaced() {
        when(playerAuth.authenticate("token")).thenReturn(Optional.of(player));
        when(sockets.opened("s1", player)).thenReturn(false);

        assertThatThrownBy(() -> send(StompCommand.CONNECT, teacher, null, Map.of("X-Player-Token", "token")))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.code()).isEqualTo(ErrorCode.UNSUPPORTED));
    }

    @Test
    void oldLoginCannotSubscribeAfterThePasswordWasReset() {
        when(teacherAuth.isCurrent(teacher.login())).thenReturn(false);

        assertThat(canSubscribe(teacher, "/topic/game/" + gameId + "/host")).isFalse();
    }

    @Test
    void teacherSubscribesOnlyToOwnGame() {
        assertThat(canSubscribe(teacher, "/topic/game/" + gameId)).isTrue();
        assertThat(canSubscribe(teacher, "/topic/game/" + gameId + "/host")).isTrue();
        assertThat(canSubscribe(teacher, "/user/queue/result")).isFalse();
        assertThat(canSubscribe(teacher, "/topic/game/" + UUID.randomUUID())).isFalse();
        assertThat(canSubscribe(teacher, "/topic/game/" + UUID.randomUUID() + "/host")).isFalse();
    }

    @Test
    void playerSubscribesOnlyToOwnGameAndResult() {
        assertThat(canSubscribe(player, "/topic/game/" + gameId)).isTrue();
        assertThat(canSubscribe(player, "/user/queue/result")).isTrue();
        assertThat(canSubscribe(player, "/topic/game/" + gameId + "/host")).isFalse();
        assertThat(canSubscribe(player, "/topic/game/" + UUID.randomUUID())).isFalse();
    }

    @ParameterizedTest
    @ValueSource(strings = {"/topic/**", "/topic/game/*", "/topic/game/*/host", "/queue/result",
            "/queue/result-users1", "/user/queue/**", "/user/boshqa/queue/result", ""})
    void patternsAndInternalQueuesAreDenied(String destination) {
        assertThat(canSubscribe(teacher, destination)).isFalse();
        assertThat(canSubscribe(player, destination)).isFalse();
        assertThat(canSubscribe(null, destination)).isFalse();
    }

    @Test
    void kickedOrAnonymousCannotSubscribe() {
        when(players.findActive(gameId, player.playerId())).thenReturn(Optional.empty());

        assertThat(canSubscribe(player, "/topic/game/" + gameId)).isFalse();
        assertThat(canSubscribe(player, "/user/queue/result")).isFalse();
        assertThat(canSubscribe(null, "/topic/game/" + gameId)).isFalse();
    }

    @ParameterizedTest
    @EnumSource(value = StompCommand.class, names = {"SEND", "BEGIN", "COMMIT", "ABORT", "ACK", "NACK"})
    void clientCannotSend(StompCommand command) {
        assertThatThrownBy(() -> send(command, teacher, "/topic/game/" + gameId, Map.of()))
                .isInstanceOf(ApiException.class);
    }

    @Test
    void disconnectIsAllowed() {
        assertThatCode(() -> send(StompCommand.DISCONNECT, player, null, Map.of())).doesNotThrowAnyException();
    }
}
