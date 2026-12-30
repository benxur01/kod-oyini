package uz.kodoyini.common;

import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.TypeMismatchException;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;
import uz.kodoyini.common.ApiException.FieldProblem;

@RestControllerAdvice
class GlobalExceptionHandler extends ResponseEntityExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    @ExceptionHandler
    ResponseEntity<ProblemDetail> onApiException(ApiException e) {
        HttpHeaders headers = new HttpHeaders();
        if (e.retryAfter() != null) {
            // Yuqoriga yaxlitlanadi: aytilgan vaqtdan keyin urinish albatta o'tsin.
            long seconds = Math.ceilDiv(e.retryAfter().toMillis(), 1000);
            headers.set(HttpHeaders.RETRY_AFTER, String.valueOf(Math.max(1, seconds)));
        }
        ProblemDetail body = Problems.of(e.code(), e.code().status(), e.getMessage(), e.errors());
        return new ResponseEntity<>(body, headers, e.code().status());
    }

    @ExceptionHandler
    ResponseEntity<ProblemDetail> onOptimisticLock(OptimisticLockingFailureException e) {
        return ResponseEntity.status(ErrorCode.VERSION_CONFLICT.status()).body(Problems.of(ErrorCode.VERSION_CONFLICT));
    }

    @ExceptionHandler
    ResponseEntity<ProblemDetail> onUnexpected(Exception e) {
        log.error("Kutilmagan xato", e);
        return ResponseEntity.status(ErrorCode.INTERNAL.status()).body(Problems.of(ErrorCode.INTERNAL));
    }

    @Override
    protected ResponseEntity<Object> handleMethodArgumentNotValid(MethodArgumentNotValidException e, HttpHeaders headers,
            HttpStatusCode status, WebRequest request) {
        return validation(e.getBindingResult().getFieldErrors().stream()
                .map(f -> new FieldProblem(f.getField(), f.getDefaultMessage()))
                .toList());
    }

    @Override
    protected ResponseEntity<Object> handleHandlerMethodValidationException(HandlerMethodValidationException e,
            HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        return validation(e.getParameterValidationResults().stream()
                .flatMap(r -> r.getResolvableErrors().stream()
                        .map(m -> new FieldProblem(r.getMethodParameter().getParameterName(), m.getDefaultMessage())))
                .toList());
    }

    @Override
    protected ResponseEntity<Object> handleTypeMismatch(TypeMismatchException e, HttpHeaders headers,
            HttpStatusCode status, WebRequest request) {
        // Yo'ldagi UUID noto'g'ri bo'lsa, bunday narsa yo'q degani.
        boolean inPath = e instanceof MethodArgumentTypeMismatchException m
                && m.getParameter().hasParameterAnnotation(PathVariable.class);
        ErrorCode code = inPath ? ErrorCode.NOT_FOUND : ErrorCode.VALIDATION;
        return ResponseEntity.status(code.status()).body(Problems.of(code));
    }

    /** Spring MVC ning o'z xatolari (o'qib bo'lmagan JSON, 404, 405, 415 ...). */
    @Override
    protected ResponseEntity<Object> handleExceptionInternal(Exception e, Object body, HttpHeaders headers,
            HttpStatusCode status, WebRequest request) {
        ErrorCode code = switch (HttpStatus.valueOf(status.value())) {
            case NOT_FOUND -> ErrorCode.NOT_FOUND;
            case METHOD_NOT_ALLOWED, NOT_ACCEPTABLE, UNSUPPORTED_MEDIA_TYPE -> ErrorCode.UNSUPPORTED;
            case CONTENT_TOO_LARGE -> ErrorCode.PAYLOAD_TOO_LARGE;
            default -> status.is4xxClientError() ? ErrorCode.VALIDATION : ErrorCode.INTERNAL;
        };
        if (code == ErrorCode.INTERNAL) {
            log.error("Kutilmagan xato", e);
        }
        return new ResponseEntity<>(Problems.of(code, status, code.detail(), List.of()), headers, status);
    }

    private static ResponseEntity<Object> validation(List<FieldProblem> errors) {
        ErrorCode code = ErrorCode.VALIDATION;
        String detail = errors.size() == 1 ? errors.getFirst().message() : code.detail();
        return ResponseEntity.status(code.status()).body(Problems.of(code, code.status(), detail, errors));
    }
}
