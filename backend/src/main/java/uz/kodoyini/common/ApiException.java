package uz.kodoyini.common;

import java.time.Duration;
import java.util.List;

/** Mijozga ma'lum kod bilan qaytadigan kutilgan xato. */
public class ApiException extends RuntimeException {

    private final ErrorCode code;
    private final transient List<FieldProblem> errors;
    private final Duration retryAfter;

    public record FieldProblem(String field, String message) {
    }

    private ApiException(ErrorCode code, String detail, List<FieldProblem> errors, Duration retryAfter) {
        // Kutilgan xato: stack trace kerak emas.
        super(detail, null, false, false);
        this.code = code;
        this.errors = errors;
        this.retryAfter = retryAfter;
    }

    public ApiException(ErrorCode code) {
        this(code, code.detail(), List.of(), null);
    }

    /** Bitta maydonga tegishli xato. */
    public static ApiException field(ErrorCode code, String field, String message) {
        return new ApiException(code, message, List.of(new FieldProblem(field, message)), null);
    }

    public static ApiException field(ErrorCode code, String field) {
        return field(code, field, code.detail());
    }

    public static ApiException validation(String field, String message) {
        return field(ErrorCode.VALIDATION, field, message);
    }

    public static ApiException rateLimited(Duration retryAfter) {
        return rateLimited(ErrorCode.RATE_LIMITED.detail(), retryAfter);
    }

    public static ApiException rateLimited(String detail, Duration retryAfter) {
        return new ApiException(ErrorCode.RATE_LIMITED, detail, List.of(), retryAfter);
    }

    public static ApiException notFound() {
        return new ApiException(ErrorCode.NOT_FOUND);
    }

    public ErrorCode code() {
        return code;
    }

    public List<FieldProblem> errors() {
        return errors;
    }

    public Duration retryAfter() {
        return retryAfter;
    }
}
