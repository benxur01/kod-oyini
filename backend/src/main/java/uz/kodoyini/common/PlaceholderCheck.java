package uz.kodoyini.common;

import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;
import org.springframework.beans.factory.config.BeanFactoryPostProcessor;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.core.env.Environment;

/** .env.example dagi namuna qiymatlar hammaga ma'lum: prod ular bilan ishga tushmaydi, bazaga ham ulanmaydi. */
@Configuration
@Profile("prod")
class PlaceholderCheck {

    /** .env.example dagi parol va kalitlar shu so'z bilan to'ldirilgan. */
    private static final String PLACEHOLDER = "almashtiring";
    private static final Map<String, String> SECRETS = new TreeMap<>(Map.of(
            "POSTGRES_PASSWORD", "spring.datasource.password",
            "REDIS_PASSWORD", "spring.data.redis.password",
            "JWT_SECRET", "app.jwt-secret",
            "SMTP_PASSWORD", "spring.mail.password"));

    /** Hamma bean'dan oldin ishlaydi. */
    @Bean
    static BeanFactoryPostProcessor rejectPlaceholders(Environment environment) {
        return factory -> {
            List<String> left = SECRETS.entrySet().stream()
                    .filter(e -> environment.getProperty(e.getValue(), "").toLowerCase(Locale.ROOT).contains(PLACEHOLDER))
                    .map(Map.Entry::getKey).toList();
            if (!left.isEmpty()) {
                throw new IllegalStateException(".env faylida namuna qiymat qolgan: " + String.join(", ", left)
                        + ". Haqiqiy qiymat yozing, yaratish: openssl rand -hex 32");
            }
        };
    }
}
