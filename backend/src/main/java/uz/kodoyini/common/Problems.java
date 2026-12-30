package uz.kodoyini.common;

import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.List;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;
import uz.kodoyini.common.ApiException.FieldProblem;

/** Hamma xato javoblari bir xil ko'rinishda bo'lishi uchun yagona joy. */
@Component
public class Problems {

    private static final URI BLANK = URI.create("about:blank");
    private final JsonMapper json;

    public Problems(JsonMapper json) {
        this.json = json;
    }

    public static ProblemDetail of(ErrorCode code) {
        return of(code, code.status(), code.detail(), List.of());
    }

    public static ProblemDetail of(ErrorCode code, HttpStatusCode status, String detail, List<FieldProblem> errors) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(status, detail);
        problem.setType(BLANK);
        problem.setTitle(code.title());
        problem.setProperty("code", code.name());
        if (!errors.isEmpty()) {
            problem.setProperty("errors", errors);
        }
        return problem;
    }

    /** Controller'gacha yetmagan so'rovlar (filtrlar) uchun. */
    public void write(HttpServletResponse response, ErrorCode code) throws IOException {
        byte[] body = json.writeValueAsBytes(of(code));
        response.setStatus(code.status().value());
        response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        response.setCharacterEncoding(StandardCharsets.UTF_8);
        response.setContentLength(body.length);
        response.getOutputStream().write(body);
    }
}
