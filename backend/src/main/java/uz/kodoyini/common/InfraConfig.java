package uz.kodoyini.common;

import io.lettuce.core.ClientOptions;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.ZoneOffset;
import java.util.concurrent.Executor;
import java.util.random.RandomGenerator;
import org.springframework.boot.data.redis.autoconfigure.LettuceClientOptionsBuilderCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

@Configuration
@EnableScheduling
class InfraConfig {

    /** Millisekundgacha: PostgreSQL nanosekundni saqlamaydi, bazadan qaytgan vaqt yozilganiga teng bo'lsin. */
    @Bean
    Clock clock() {
        return Clock.tickMillis(ZoneOffset.UTC);
    }

    /** Savol va javoblar tartibi, sayt beradigan taxalluslar: oldindan bilib bo'lmasin. */
    @Bean
    RandomGenerator random() {
        return new SecureRandom();
    }

    /** @Scheduled vazifalar va kechiktirilgan ishlar. */
    @Bean
    ThreadPoolTaskScheduler taskScheduler() {
        ThreadPoolTaskScheduler scheduler = new ThreadPoolTaskScheduler();
        scheduler.setPoolSize(4);
        scheduler.setThreadNamePrefix("rejali-");
        return scheduler;
    }

    @Bean
    Executor judgeExecutor() {
        return pool("tekshiruv-", 4, Integer.MAX_VALUE);
    }

    /** Navbat cheklangan: SMTP sekinlashsa yoki tiklash ko'p so'ralsa xotira to'lib ketmasin, ortig'i rad etiladi. */
    @Bean
    Executor mailExecutor() {
        return pool("xat-", 2, 200);
    }

    /** Redis uzilib qolsa buyruqlar 2 soniyadan kutib turmasin: darhol xato, o'yin bazadan davom etadi. */
    @Bean
    LettuceClientOptionsBuilderCustomizer rejectCommandsWhenDisconnected() {
        return options -> options.disconnectedBehavior(ClientOptions.DisconnectedBehavior.REJECT_COMMANDS);
    }

    @Bean
    CorsConfigurationSource corsConfigurationSource(AppProperties properties) {
        CorsConfiguration cors = new CorsConfiguration();
        cors.setAllowedOrigins(properties.allowedOrigins());
        cors.addAllowedMethod("*");
        cors.addAllowedHeader("*");
        cors.addExposedHeader("Retry-After");
        cors.addExposedHeader("Content-Disposition");
        cors.setAllowCredentials(true);
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/api/**", cors);
        return source;
    }

    private static ThreadPoolTaskExecutor pool(String name, int size, int queue) {
        ThreadPoolTaskExecutor executor = new ThreadPoolTaskExecutor();
        executor.setCorePoolSize(size);
        executor.setMaxPoolSize(size);
        executor.setQueueCapacity(queue);
        executor.setThreadNamePrefix(name);
        return executor;
    }
}
