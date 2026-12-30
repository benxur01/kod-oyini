package uz.kodoyini.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mock.env.MockEnvironment;
import uz.kodoyini.common.AppProperties;

@ExtendWith(OutputCaptureExtension.class)
class PasswordResetMailerTest {

    private final JavaMailSender sender = mock();
    private final ObjectProvider<JavaMailSender> provider = mock();

    private PasswordResetMailer mailer(String smtpHost, String... profiles) {
        when(provider.getObject()).thenReturn(sender);
        MockEnvironment environment = new MockEnvironment();
        environment.setActiveProfiles(profiles);
        AppProperties properties = new AppProperties(List.of(), "https://oyin.example/", false);
        return new PasswordResetMailer(provider, properties, environment, smtpHost, "oyin@oyin.example");
    }

    @Test
    void devLogsLinkWhenSmtpIsMissing(CapturedOutput output) {
        mailer("", "dev").send("a@b.uz", "TOKEN123");

        assertThat(output).contains("https://oyin.example/parol-tiklash#token=TOKEN123");
    }

    @Test
    void otherProfilesNeverLogTheLink(CapturedOutput output) {
        mailer("").send("a@b.uz", "TOKEN123");
        mailer("", "prod").send("a@b.uz", "TOKEN123");
        mailer("", "dev", "prod").send("a@b.uz", "TOKEN123");

        assertThat(output).contains("SMTP sozlanmagan").doesNotContain("TOKEN123").doesNotContain("a@b.uz");
    }

    @Test
    void sendsMailWithoutLogging(CapturedOutput output) {
        mailer("smtp.example", "dev").send("a@b.uz", "TOKEN123");

        ArgumentCaptor<SimpleMailMessage> message = ArgumentCaptor.captor();
        verify(sender).send(message.capture());
        assertThat(message.getValue().getTo()).containsExactly("a@b.uz");
        assertThat(message.getValue().getText()).contains("https://oyin.example/parol-tiklash#token=TOKEN123");
        assertThat(output).doesNotContain("TOKEN123");
    }
}
