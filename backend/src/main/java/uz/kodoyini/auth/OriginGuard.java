package uz.kodoyini.auth;

import java.util.List;
import org.springframework.stereotype.Component;
import uz.kodoyini.common.ApiException;
import uz.kodoyini.common.AppProperties;
import uz.kodoyini.common.ErrorCode;

/** Cookie bilan ishlaydigan so'rovlar uchun CSRF himoyasi. Brauzer POST da Origin ni doim yuboradi. */
@Component
class OriginGuard {

    private final List<String> allowed;

    OriginGuard(AppProperties properties) {
        this.allowed = properties.allowedOrigins();
    }

    void check(String origin) {
        if (origin == null || !allowed.contains(origin)) {
            throw new ApiException(ErrorCode.ORIGIN_NOT_ALLOWED);
        }
    }
}
