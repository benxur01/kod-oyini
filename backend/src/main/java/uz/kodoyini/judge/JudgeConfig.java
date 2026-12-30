package uz.kodoyini.judge;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.data.redis.core.StringRedisTemplate;
import tools.jackson.databind.json.JsonMapper;

@Configuration
class JudgeConfig {

    private static final Logger log = LoggerFactory.getLogger(JudgeConfig.class);

    /** Soxta tekshiruvchi faqat dev yoki testda. prod qo'shilgan bo'lsa, server umuman ishga tushmaydi. */
    @Bean
    Judge judge(@Value("${app.judge}") String mode, Environment environment, StringRedisTemplate redis,
            JsonMapper json, ApplicationEventPublisher events) {
        return switch (mode) {
            case "redis" -> new RedisJudge(redis, json, events);
            case "fake" -> {
                if (!environment.acceptsProfiles(Profiles.of("(dev | test) & !prod"))) {
                    throw new IllegalStateException("app.judge=fake (APP_JUDGE) faqat dev yoki test profilida mumkin.");
                }
                log.warn("DIQQAT: soxta tekshiruvchi (FakeJudge) yoqilgan. Kod ishga tushirilmaydi, "
                        + "yechim matni bilan solishtiriladi. Haqiqiy darsda ishlatmang.");
                yield new FakeJudge();
            }
            case "none" -> {
                log.warn("Kod tekshiruvchi o'chirilgan (app.judge=none): hamma javob UNGRADED bo'ladi.");
                yield new UnavailableJudge();
            }
            default -> throw new IllegalStateException(
                    "app.judge (APP_JUDGE) faqat redis, fake yoki none bo'lishi mumkin.");
        };
    }
}
