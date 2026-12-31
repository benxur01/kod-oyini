package uz.kodoyini;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.security.core.authority.AuthorityUtils;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.JwtRequestPostProcessor;
import org.springframework.security.web.authentication.preauth.PreAuthenticatedAuthenticationToken;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import tools.jackson.databind.json.JsonMapper;
import uz.kodoyini.game.PlayerPrincipal;

/** To'liq kontekst bazasiz ko'tariladi: bean'lar, JPQL so'rovlar, xavfsizlik va xato javoblari. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles({"test", "nodb"})
class ApplicationContextTest {

    @Autowired
    private MockMvc mvc;

    private static JwtRequestPostProcessor teacher() {
        return jwt().jwt(j -> j.subject(UUID.randomUUID().toString()))
                .authorities(new SimpleGrantedAuthority("ROLE_TEACHER"));
    }

    @ParameterizedTest
    @ValueSource(strings = {"/api/auth/me", "/api/quizzes", "/api/library/tasks", "/api/library/tasks?lesson=49",
            "/api/library", "/api/library/catalog/49-1", "/api/games",
            "/api/games/7f1c1f0e-0000-4000-8000-000000000000/state",
            "/api/games/7f1c1f0e-0000-4000-8000-000000000000/report", "/boshqa", "/actuator/env"})
    void protectedPathsNeedAToken(String path) throws Exception {
        mvc.perform(get(path))
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith("application/problem+json"))
                .andExpect(jsonPath("$.code").value("UNAUTHENTICATED"))
                .andExpect(jsonPath("$.status").value(401));
    }

    @Test
    void invalidBearerTokenIsRejected() throws Exception {
        mvc.perform(get("/api/auth/me").header("Authorization", "Bearer yomon"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHENTICATED"));
    }

    @Test
    void teacherTokenDoesNotOpenPlayerEndpoints() throws Exception {
        mvc.perform(post("/api/games/" + UUID.randomUUID() + "/ready").with(teacher()))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHENTICATED"));
    }

    @Test
    void libraryIsReadable() throws Exception {
        mvc.perform(get("/api/library/tasks?lesson=49").with(teacher()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(5)))
                .andExpect(jsonPath("$[0].id").value("49-1"))
                .andExpect(jsonPath("$[0].solution").doesNotExist())
                .andExpect(jsonPath("$[0].hiddenTests").doesNotExist());
    }

    /** Ochiq ro'yxatda aynan shu to'rt maydon: shart, kod, natija yoki yechim qo'shilib qolsa test yiqiladi. */
    @Test
    void catalogIsPublicAndHasOnlyTitles() throws Exception {
        String body = mvc.perform(get("/api/library/catalog"))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "max-age=3600, public"))
                .andExpect(jsonPath("$", hasSize(50)))
                .andExpect(jsonPath("$[0].id").value("49-1"))
                .andExpect(jsonPath("$[0].lesson").value(49))
                .andExpect(jsonPath("$[0].lessonTitle").value("Class va Object"))
                .andExpect(jsonPath("$[0].title").value("Birinchi klass"))
                .andReturn().getResponse().getContentAsString();
        assertThat(JsonMapper.builder().build().readTree(body).valueStream())
                .allSatisfy(item -> assertThat(item.propertyNames())
                        .containsExactlyInAnyOrder("id", "lesson", "lessonTitle", "title"));
    }

    @Test
    void onlyReadingTheCatalogIsPublic() throws Exception {
        mvc.perform(get("/api/library/catalog").header("Authorization", "Bearer eskirgan")).andExpect(status().isOk());
        mvc.perform(post("/api/library/catalog")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/library/tasks")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/library/tasks").with(player())).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/quizzes/" + UUID.randomUUID() + "/tasks/import")).andExpect(status().isUnauthorized());
    }

    @Test
    void validationErrorsAreInUzbekWithFields() throws Exception {
        mvc.perform(post("/api/auth/register").contentType(APPLICATION_JSON).content("""
                        {"email": "xato", "password": "qisqa", "name": ""}"""))
                .andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith("application/problem+json"))
                .andExpect(jsonPath("$.type").value("about:blank"))
                .andExpect(jsonPath("$.title").value("Ma'lumot noto'g'ri"))
                .andExpect(jsonPath("$.code").value("VALIDATION"))
                .andExpect(jsonPath("$.errors[*].field", hasItem("password")))
                .andExpect(jsonPath("$.errors[*].message", hasItem("Email noto'g'ri yozilgan.")))
                .andExpect(jsonPath("$.errors[*].message", hasItem("To'ldirilishi shart.")));
    }

    @Test
    void taskLimitsAreChecked() throws Exception {
        mvc.perform(post("/api/quizzes/" + UUID.randomUUID() + "/tasks").with(teacher())
                        .contentType(APPLICATION_JSON).content("""
                        {"title": "%s", "statement": "s", "sampleCheck": "c", "sampleOutput": "o",
                         "hiddenTests": [{"check": "", "output": "1"}], "timeLimitSeconds": 19}"""
                                .formatted("a".repeat(81))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors[*].field", hasItem("title")))
                .andExpect(jsonPath("$.errors[*].field", hasItem("hiddenTests[0].check")))
                .andExpect(jsonPath("$.errors[*].field", hasItem("timeLimitSeconds")))
                .andExpect(jsonPath("$.errors[*].message", hasItem("Kamida 20 bo'lishi kerak.")))
                .andExpect(jsonPath("$.errors[*].message", hasItem("Uzunligi 0 dan 80 gacha bo'lishi kerak.")));
    }

    @Test
    void pageParametersAreChecked() throws Exception {
        mvc.perform(get("/api/quizzes?size=101").with(teacher()))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors[0].field").value("size"))
                .andExpect(jsonPath("$.detail").value("Ko'pi bilan 100 bo'lishi kerak."));
        mvc.perform(get("/api/games?state=boshqa").with(teacher()))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("open yoki finished bo'lishi kerak."));
        mvc.perform(get("/api/quizzes?page=abc").with(teacher()))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION"));
    }

    @ParameterizedTest
    @ValueSource(strings = {"{", "", "{\"title\": \"a\\u0000b\"}", "[]"})
    void unreadableBodyIsAValidationError(String body) throws Exception {
        mvc.perform(post("/api/quizzes").with(teacher()).contentType(APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION"));
    }

    @Test
    void commonHttpErrorsHaveCodes() throws Exception {
        mvc.perform(get("/api/quizzes/emas-uuid").with(teacher()))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("NOT_FOUND"));
        mvc.perform(get("/api/yoq").with(teacher()))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("NOT_FOUND"));
        mvc.perform(get("/api/auth/login").with(teacher()))
                .andExpect(status().isMethodNotAllowed()).andExpect(jsonPath("$.code").value("UNSUPPORTED"));
        mvc.perform(post("/api/quizzes").with(teacher()).contentType("text/plain").content("a"))
                .andExpect(status().isUnsupportedMediaType()).andExpect(jsonPath("$.code").value("UNSUPPORTED"));
    }

    private static String body(int kilobytes) {
        return "{\"title\":\"" + "1".repeat(kilobytes * 1024) + "\"}";
    }

    private static RequestPostProcessor player() {
        return authentication(new PreAuthenticatedAuthenticationToken(
                new PlayerPrincipal(UUID.randomUUID(), UUID.randomUUID()), null,
                AuthorityUtils.createAuthorityList("ROLE_PLAYER")));
    }

    private void sends(String path, int kilobytes, RequestPostProcessor who, int expected) throws Exception {
        mvc.perform(post(path).with(who).contentType(APPLICATION_JSON).content(body(kilobytes)))
                .andExpect(status().is(expected));
        mvc.perform(post(path).with(who).contentType(APPLICATION_JSON).content(body(kilobytes))
                .header("Transfer-Encoding", "chunked").with(r -> {
                    r.removeHeader("Content-Length");
                    return r;
                })).andExpect(status().is(expected));
    }

    /** Katta tana faqat o'qituvchining savollarida o'qiladi. Kirmagan odam 2 MB yuborib serverni band qila olmaydi. */
    @Test
    void bodyLimitDependsOnWhoSendsIt() throws Exception {
        String tasks = "/api/quizzes/" + UUID.randomUUID() + "/tasks";
        String answers = "/api/games/" + UUID.randomUUID() + "/submissions";
        RequestPostProcessor guest = r -> r;

        sends("/api/games/join", 17, guest, 413);
        sends("/api/games/join", 15, guest, 400);
        sends(tasks, 17, guest, 401);
        sends(tasks, 200, player(), 401);
        sends(answers, 65, player(), 413);
        sends(answers, 60, player(), 400);
        sends("/api/quizzes", 129, teacher(), 413);
        sends(tasks, 1500, teacher(), 400);
        sends(tasks, 2049, teacher(), 413);
        mvc.perform(post("/api/games/join").contentType(APPLICATION_JSON).content(body(17)))
                .andExpect(jsonPath("$.code").value("PAYLOAD_TOO_LARGE"));
    }

    @ParameterizedTest
    @ValueSource(strings = {"/api/auth/refresh", "/api/auth/logout"})
    void cookieEndpointsCheckOrigin(String path) throws Exception {
        mvc.perform(post(path))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("ORIGIN_NOT_ALLOWED"));
        mvc.perform(post(path).header("Origin", "https://yomon.example"))
                .andExpect(status().isForbidden());
    }

    @Test
    void refreshAndLogoutWithoutCookie() throws Exception {
        mvc.perform(post("/api/auth/refresh").header("Origin", "http://localhost:5173")
                        .header("Authorization", "Bearer eskirgan"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHENTICATED"));
        mvc.perform(post("/api/auth/logout").header("Origin", "http://localhost:5173"))
                .andExpect(status().isNoContent())
                .andExpect(header().string("Set-Cookie", containsString("refresh_token=;")))
                .andExpect(header().string("Set-Cookie", containsString("Max-Age=0")))
                .andExpect(header().string("Set-Cookie", containsString("HttpOnly")))
                .andExpect(header().string("Set-Cookie", containsString("SameSite=Strict")));
    }

    @Test
    void corsAllowsOnlyConfiguredOrigins() throws Exception {
        mvc.perform(options("/api/quizzes").header("Origin", "http://localhost:5173")
                        .header("Access-Control-Request-Method", "GET"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", "http://localhost:5173"));
        mvc.perform(options("/api/quizzes").header("Origin", "https://yomon.example")
                        .header("Access-Control-Request-Method", "GET"))
                .andExpect(status().isForbidden())
                .andExpect(header().doesNotExist("Access-Control-Allow-Origin"));
    }

    /** SMTP yo'q: yolg'on "yuborildi" emas, ochiq javob. U emailga bog'liq emas, ya'ni ro'yxatda borligini bildirmaydi. */
    @Test
    void forgotSaysHonestlyThatMailIsNotConfigured() throws Exception {
        for (String email : new String[] {"\"bor@maktab.example\"", "\"email emas\"", "null"}) {
            mvc.perform(post("/api/auth/password/forgot").contentType(APPLICATION_JSON)
                    .content("{\"email\": " + email + "}"))
                    .andExpect(status().isServiceUnavailable())
                    .andExpect(jsonPath("$.code").value("MAIL_UNAVAILABLE"));
        }
    }

    @Test
    void emailLengthIsLimited() throws Exception {
        String email = "a".repeat(250) + "@b.uz";
        for (String path : new String[] {"login", "register", "password/forgot"}) {
            mvc.perform(post("/api/auth/" + path).contentType(APPLICATION_JSON)
                    .content("{\"email\": \"" + email + "\", \"password\": \"juda-maxfiy-parol\", \"name\": \"Ali\"}"))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.errors[*].field", hasItem("email")));
        }
    }

    @Test
    void openApiIsAvailableOutsideProd() throws Exception {
        mvc.perform(get("/v3/api-docs"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.paths['/api/games/{id}/state'].get.parameters", hasSize(1)))
                .andExpect(jsonPath("$.paths['/api/games/{gameId}/submissions'].post.parameters", hasSize(1)))
                .andExpect(jsonPath("$.paths['/api/quizzes'].get.parameters", hasSize(4)));
    }
}
