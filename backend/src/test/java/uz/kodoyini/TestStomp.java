package uz.kodoyini;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

import java.lang.reflect.Type;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.TimeUnit;
import org.springframework.messaging.simp.stomp.StompFrameHandler;
import org.springframework.messaging.simp.stomp.StompHeaders;
import org.springframework.messaging.simp.stomp.StompSession;
import org.springframework.messaging.simp.stomp.StompSessionHandlerAdapter;
import org.springframework.messaging.simp.user.SimpUserRegistry;
import org.springframework.web.socket.WebSocketHttpHeaders;
import org.springframework.web.socket.client.standard.StandardWebSocketClient;
import org.springframework.web.socket.messaging.WebSocketStompClient;
import tools.jackson.databind.JsonNode;

/** Haqiqiy WebSocket orqali ulangan STOMP mijoz. */
public class TestStomp {

    private static final Duration TIMEOUT = Duration.ofSeconds(10);

    private final CompletableFuture<StompSession> connected = new CompletableFuture<>();
    /** ERROR kadrlaridagi xato kodlari. */
    private final List<String> errors = new CopyOnWriteArrayList<>();
    private final List<JsonNode> messages = new CopyOnWriteArrayList<>();
    private final CompletableFuture<Void> closed = new CompletableFuture<>();
    private final SimpUserRegistry users;

    public TestStomp(String url, Map<String, String> auth, SimpUserRegistry users) {
        this(url, auth, users, "http://localhost:5173");
    }

    public TestStomp(String url, Map<String, String> auth, SimpUserRegistry users, String origin) {
        this.users = users;
        WebSocketHttpHeaders handshake = new WebSocketHttpHeaders();
        handshake.setOrigin(origin);
        StompHeaders connect = new StompHeaders();
        auth.forEach(connect::add);
        new WebSocketStompClient(new StandardWebSocketClient())
                .connectAsync(url, handshake, connect, new StompSessionHandlerAdapter() {
                    @Override
                    public void afterConnected(StompSession session, StompHeaders headers) {
                        connected.complete(session);
                    }

                    @Override
                    public void handleFrame(StompHeaders headers, Object payload) {
                        errors.add(headers.getFirst("message"));
                    }

                    @Override
                    public void handleTransportError(StompSession session, Throwable error) {
                        connected.completeExceptionally(error);
                        closed.complete(null);
                    }
                }).exceptionally(error -> {
                    // Qo'l berishning o'zi rad etildi (masalan begona Origin).
                    connected.completeExceptionally(error);
                    closed.complete(null);
                    return null;
                });
    }

    public TestStomp subscribe(String... destinations) {
        long before = subscriptions();
        for (String destination : destinations) {
            session().subscribe(destination, new StompFrameHandler() {
                @Override
                public Type getPayloadType(StompHeaders headers) {
                    return byte[].class;
                }

                @Override
                public void handleFrame(StompHeaders headers, Object payload) {
                    messages.add(TestApi.JSON.readTree((byte[]) payload));
                }
            });
        }
        // Oddiy broker obunani tasdiqlamaydi, shuning uchun serverdagi ro'yxatdan kutamiz.
        await().atMost(TIMEOUT).pollDelay(Duration.ofMillis(100))
                .until(() -> subscriptions() >= before + destinations.length);
        return this;
    }

    private long subscriptions() {
        return users.findSubscriptions(s -> true).size();
    }

    public void sendTo(String destination, String text) {
        session().send(destination, text.getBytes());
    }

    /** Obunani kutmasdan yuboradi: rad etilishi kerak bo'lgan kanallar uchun. */
    public void trySubscribe(String destination) {
        session().subscribe(destination, new StompSessionHandlerAdapter() {
        });
    }

    public List<JsonNode> received() {
        return List.copyOf(messages);
    }

    /** Shu turdagi {@code count} ta hodisa kelishini kutadi va oxirgisining data qismini qaytaradi. */
    public JsonNode awaitEvent(String type, int count) {
        await().alias(type).atMost(TIMEOUT)
                .untilAsserted(() -> assertThat(events(type)).hasSizeGreaterThanOrEqualTo(count));
        return events(type).get(count - 1).get("data");
    }

    public List<JsonNode> events(String type) {
        return messages.stream().filter(m -> m.get("type").asString().equals(type)).toList();
    }

    public void awaitError(String code) {
        await().atMost(TIMEOUT).untilAsserted(() -> assertThat(errors).contains(code));
    }

    public void awaitClosed() {
        assertThat(closed).succeedsWithin(TIMEOUT);
    }

    public void close() {
        if (connected.isDone() && !connected.isCompletedExceptionally() && connected.join().isConnected()) {
            connected.join().disconnect();
        }
    }

    private StompSession session() {
        try {
            return connected.get(TIMEOUT.toSeconds(), TimeUnit.SECONDS);
        } catch (Exception e) {
            throw new IllegalStateException("STOMP ulanmadi: " + errors, e);
        }
    }
}
