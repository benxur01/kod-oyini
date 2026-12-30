package uz.kodoyini;

import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.builder.SpringApplicationBuilder;

class StartupTest {

    @ParameterizedTest
    @ValueSource(strings = {"", "almashtiring", "0123456789012345678901234567890"})
    void applicationRefusesToStartWithoutAStrongJwtSecret(String secret) {
        SpringApplicationBuilder app = new SpringApplicationBuilder(KodOyiniApplication.class).profiles("nodb");

        assertThatThrownBy(() -> app.run("--server.port=0", "--app.jwt-secret=" + secret))
                .rootCause().hasMessageContaining("JWT_SECRET");
    }

    @ParameterizedTest
    @CsvSource({"prod, fake", "'dev,prod', fake", "'prod,dev', fake", "prod, ''", "dev, boshqa"})
    void applicationRefusesToStartWithAWrongJudge(String profiles, String judge) {
        SpringApplicationBuilder app = new SpringApplicationBuilder(KodOyiniApplication.class)
                .profiles("nodb").profiles(profiles.split(","));

        assertThatThrownBy(() -> app.run("--server.port=0", "--app.jwt-secret=" + "x".repeat(32),
                "--app.judge=" + judge)).rootCause().hasMessageContaining("app.judge");
    }
}
