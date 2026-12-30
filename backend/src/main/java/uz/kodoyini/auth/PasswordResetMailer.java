package uz.kodoyini.auth;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Component;
import uz.kodoyini.common.AppProperties;

@Component
class PasswordResetMailer {

    private static final Logger log = LoggerFactory.getLogger(PasswordResetMailer.class);

    private final ObjectProvider<JavaMailSender> sender;
    private final boolean smtpConfigured;
    private final boolean dev;
    private final String from;
    private final String publicUrl;

    PasswordResetMailer(ObjectProvider<JavaMailSender> sender, AppProperties properties, Environment environment,
            @Value("${spring.mail.host:}") String host, @Value("${app.mail-from:}") String from) {
        this.sender = sender;
        this.smtpConfigured = !host.isBlank();
        this.dev = environment.acceptsProfiles(Profiles.of("dev & !prod"));
        this.from = from;
        this.publicUrl = properties.publicUrl();
    }

    /** dev da havola logga chiqadi, ya'ni tiklash ishlaydi. */
    boolean isAvailable() {
        return smtpConfigured || dev;
    }

    void send(String email, String token) {
        // Token # dan keyin: brauzer uni serverga va Referer sarlavhasiga yubormaydi.
        String link = publicUrl + "/parol-tiklash#token=" + token;
        if (!smtpConfigured) {
            if (dev) {
                log.info("SMTP yo'q (dev). Parolni tiklash havolasi: {}", link);
            } else {
                log.warn("SMTP sozlanmagan, parolni tiklash xati yuborilmadi");
            }
            return;
        }
        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(from);
        message.setTo(email);
        message.setSubject("Kod o'yini: parolni tiklash");
        message.setText("""
                Assalomu alaykum!

                Yangi parol qo'yish uchun havolani oching:
                %s

                Havola 30 daqiqa ishlaydi va bir marta ishlatiladi.
                Buni siz so'ramagan bo'lsangiz, xatga e'tibor bermang.
                """.formatted(link));
        sender.getObject().send(message);
    }
}
