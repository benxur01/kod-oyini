package uz.kodoyini;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpHeaders;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse;
import java.net.http.HttpResponse.BodyHandlers;
import java.util.Map;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import uz.kodoyini.IntegrationTest.Student;
import uz.kodoyini.IntegrationTest.Teacher;

/** Oddiy HTTP mijoz: cookie va sarlavhalar testda ochiq ko'rinib turadi. */
public class TestApi {

    static final JsonMapper JSON = JsonMapper.builder().build();
    private final HttpClient http = HttpClient.newHttpClient();
    private final String base;

    TestApi(String base) {
        this.base = base;
    }

    public record Reply(int status, String body, HttpHeaders headers) {

        /** Kutilgan status bilan tekshiradi va JSON qaytaradi (tana bo'sh bo'lsa null). */
        public JsonNode expect(int expected) {
            assertThat(status).as(body).isEqualTo(expected);
            return body.isEmpty() ? null : JSON.readTree(body);
        }

        public void expectError(int expected, String code) {
            assertThat(expect(expected).get("code").asString()).isEqualTo(code);
        }

        public String refreshCookie() {
            String header = headers.firstValue("Set-Cookie").orElseThrow();
            return header.substring(0, header.indexOf(';'));
        }
    }

    static Map<String, String> authHeader(Object who) {
        return switch (who) {
            case null -> Map.of();
            case Teacher t -> Map.of("Authorization", "Bearer " + t.token());
            case Student s -> Map.of("X-Player-Token", s.token());
            default -> throw new IllegalArgumentException(who.toString());
        };
    }

    public Reply get(String path, Object who) {
        return send("GET", path, null, authHeader(who));
    }

    public Reply post(String path, Object who, Object body) {
        return send("POST", path, body, authHeader(who));
    }

    public Reply put(String path, Object who, Object body) {
        return send("PUT", path, body, authHeader(who));
    }

    public Reply patch(String path, Object who, Object body) {
        return send("PATCH", path, body, authHeader(who));
    }

    public Reply delete(String path, Object who) {
        return send("DELETE", path, null, authHeader(who));
    }

    public Reply send(String method, String path, Object body, Map<String, String> headers) {
        HttpRequest.Builder request = HttpRequest.newBuilder(URI.create(base + path)).method(method,
                body == null ? BodyPublishers.noBody() : BodyPublishers.ofString(JSON.writeValueAsString(body)));
        if (body != null) {
            request.header("Content-Type", "application/json");
        }
        headers.forEach(request::header);
        try {
            HttpResponse<String> response = http.send(request.build(), BodyHandlers.ofString());
            return new Reply(response.statusCode(), response.body(), response.headers());
        } catch (IOException e) {
            throw new IllegalStateException(e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(e);
        }
    }
}
