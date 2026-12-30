package uz.kodoyini.common;

import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * @param allowedOrigins frontend manzillari: CORS, WebSocket va Origin tekshiruvi uchun
 * @param publicUrl      frontend manzili, parolni tiklash va o'yinga kirish havolalari shundan yasaladi
 * @param trustProxy     X-Forwarded-For ga ishonish (faqat o'zimizning proksi orqasida)
 */
@ConfigurationProperties("app")
public record AppProperties(List<String> allowedOrigins, String publicUrl, boolean trustProxy) {

    public AppProperties {
        allowedOrigins = allowedOrigins == null ? List.of() : allowedOrigins.stream()
                .map(o -> o.strip().replaceAll("/+$", ""))
                .filter(o -> !o.isEmpty())
                .toList();
        publicUrl = publicUrl == null ? "" : publicUrl.strip().replaceAll("/+$", "");
    }
}
